export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Gunakan metode POST." });
  }

  try {
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
    const apiToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();

    if (!accountId || !apiToken) {
      return res.status(500).json({
        error: "CLOUDFLARE_ACCOUNT_ID atau CLOUDFLARE_API_TOKEN belum diatur di Vercel."
      });
    }

    let body = req.body;
    if (typeof body === "string") {
      body = body ? JSON.parse(body) : {};
    } else if (!body || typeof body !== "object") {
      body = {};
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const aspect = typeof body.aspect === "string" ? body.aspect.trim() : "9:16";
    const refs = body.refs && typeof body.refs === "object" ? body.refs : {};

    if (!prompt) {
      return res.status(400).json({ error: "Prompt tidak boleh kosong." });
    }

    // Helper: ubah Data URL menjadi array byte untuk Cloudflare Vision
    function dataUrlToByteArray(dataUrl) {
      if (typeof dataUrl !== "string" || !dataUrl.includes(",")) return null;
      const b64 = dataUrl.split(",")[1];
      if (!b64) return null;
      const buf = Buffer.from(b64, "base64");
      return Array.from(new Uint8Array(buf));
    }

    // Helper: ekstrak ciri visual nyata dari gambar yang di-upload user
    async function describeUploadedImage(dataUrl, roleInstruction) {
      const imageBytes = dataUrlToByteArray(dataUrl);
      if (!imageBytes) return "";

      const visionModel = "@cf/meta/llama-3.2-11b-vision-instruct";
      const visionUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${visionModel}`;

      const vRes = await fetch(visionUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          prompt: roleInstruction,
          image: imageBytes,
          max_tokens: 140
        })
      });

      if (!vRes.ok) return "";
      const vJson = await vRes.json().catch(() => null);
      const desc = vJson?.result?.response || vJson?.result?.description || "";
      return typeof desc === "string" ? desc.replace(/\s+/g, " ").trim() : "";
    }

    // Baca foto referensi yang di-upload secara paralel
    const [charVisual, propVisual, bgVisual] = await Promise.all([
      refs.char
        ? describeUploadedImage(
            refs.char,
            "Describe the person/character in this image in concise English visual terms for an image generator: gender, age range, ethnicity, face features, hijab or hair style and color, and exact clothing color/style. Only physical appearance, no intro."
          )
        : Promise.resolve(""),
      refs.prop
        ? describeUploadedImage(
            refs.prop,
            "Describe the product or object in this image in concise English visual terms: container type, shape, material, colors, cap/pump style, and visual design. Only object appearance, no intro."
          )
        : Promise.resolve(""),
      refs.bg
        ? describeUploadedImage(
            refs.bg,
            "Describe the background/location in this image in concise English visual terms: setting type, furniture/elements, colors, and lighting mood. Only environment details, no intro."
          )
        : Promise.resolve("")
    ]);

    const extractedRefBlocks = [];
    if (charVisual) {
      extractedRefBlocks.push(`EXACT CHARACTER APPEARANCE FROM UPLOADED PHOTO: ${charVisual}`);
    }
    if (propVisual) {
      extractedRefBlocks.push(`EXACT PRODUCT APPEARANCE FROM UPLOADED PHOTO: ${propVisual}`);
    }
    if (bgVisual) {
      extractedRefBlocks.push(`EXACT BACKGROUND SETTING FROM UPLOADED PHOTO: ${bgVisual}`);
    }

    const combinedPrompt = [
      extractedRefBlocks.length ? extractedRefBlocks.join("\n") : "",
      prompt.slice(0, 1400),
      `Aspect ratio: ${aspect}.`
    ].filter(Boolean).join("\n\n");

    const imageModel = "@cf/black-forest-labs/flux-1-schnell";
    const imageUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${imageModel}`;

    const cfRes = await fetch(imageUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt: combinedPrompt })
    });

    const contentType = (cfRes.headers.get("content-type") || "").toLowerCase();

    if (!cfRes.ok) {
      const errText = await cfRes.text().catch(() => "");
      return res.status(cfRes.status).json({
        error: `Cloudflare error (${cfRes.status}): ${errText.slice(0, 260)}`
      });
    }

    if (contentType.includes("application/json")) {
      const json = await cfRes.json().catch(() => null);
      const img = json?.result?.image ?? json?.image ?? null;
      if (typeof img === "string" && img.length > 0) {
        const dataUrl = img.startsWith("data:") ? img : `data:image/png;base64,${img}`;
        return res.status(200).json({
          image: dataUrl,
          detectedRefs: { charVisual, propVisual, bgVisual }
        });
      }
      return res.status(502).json({
        error: "Respons JSON Cloudflare tidak berisi field gambar."
      });
    }

    const arrBuf = await cfRes.arrayBuffer();
    const base64 = Buffer.from(arrBuf).toString("base64");
    const mime = contentType.includes("jpeg") || contentType.includes("jpg")
      ? "image/jpeg"
      : "image/png";

    return res.status(200).json({
      image: `data:${mime};base64,${base64}`,
      detectedRefs: { charVisual, propVisual, bgVisual }
    });
  } catch (err) {
    return res.status(500).json({
      error: `Handler error: ${err && err.message ? err.message : String(err)}`
    });
  }
}
