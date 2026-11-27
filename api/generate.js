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

    function dataUrlToByteArray(dataUrl) {
      if (typeof dataUrl !== "string" || !dataUrl.includes(",")) return null;
      const b64 = dataUrl.split(",")[1];
      if (!b64) return null;
      const buf = Buffer.from(b64, "base64");
      return Array.from(new Uint8Array(buf));
    }

    async function describeUploadedImage(dataUrl, instruction) {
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
          prompt: instruction,
          image: imageBytes,
          max_tokens: 150
        })
      });

      if (!vRes.ok) return "";
      const vJson = await vRes.json().catch(() => null);
      const text = vJson?.result?.response || vJson?.result?.description || "";
      return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
    }

    const [charDesc, propDesc, bgDesc] = await Promise.all([
      refs.char
        ? describeUploadedImage(
            refs.char,
            "Describe this person in concise English visual details: gender, approximate age, hijab or hair style and exact color, facial features, expression, and clothing color/style. Only visual facts."
          )
        : Promise.resolve(""),
      refs.prop
        ? describeUploadedImage(
            refs.prop,
            "Describe this skincare/product item in concise English visual details: bottle/jar/tube shape, material (glass/plastic/dropper/pump), exact colors of cap and body, label color layout, and size. Only visual facts."
          )
        : Promise.resolve(""),
      refs.bg
        ? describeUploadedImage(
            refs.bg,
            "Describe this setting/background in concise English visual details: room or location type, key objects/surfaces, wall/table tones, and lighting style. Only environment facts."
          )
        : Promise.resolve("")
    ]);

    const combinedRefLines = [];
    if (charDesc) combinedRefLines.push(`- Character: ${charDesc}`);
    if (propDesc) combinedRefLines.push(`- Product (skincare/serum): ${propDesc}`);
    if (bgDesc)   combinedRefLines.push(`- Background/Setting: ${bgDesc}`);

    const fusionInstruction = combinedRefLines.length
      ? `COMBINED REFERENCE COMPOSITION (fuse all uploaded references naturally into every panel):\n${combinedRefLines.join("\n")}\nEvery panel must combine the same character, the same product, and the same background setting coherently.`
      : "";

    const finalPrompt = [
      fusionInstruction,
      prompt.slice(0, 1350),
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
      body: JSON.stringify({ prompt: finalPrompt })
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
        return res.status(200).json({ image: dataUrl });
      }
      return res.status(502).json({ error: "Respons JSON Cloudflare tidak berisi gambar." });
    }

    const arrBuf = await cfRes.arrayBuffer();
    const base64 = Buffer.from(arrBuf).toString("base64");
    const mime = contentType.includes("jpeg") || contentType.includes("jpg") ? "image/jpeg" : "image/png";
    return res.status(200).json({ image: `data:${mime};base64,${base64}` });
  } catch (err) {
    return res.status(500).json({
      error: `Handler error: ${err && err.message ? err.message : String(err)}`
    });
  }
}
