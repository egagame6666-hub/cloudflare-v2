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
    const refNotes = body.refNotes && typeof body.refNotes === "object" ? body.refNotes : {};

    if (!prompt) {
      return res.status(400).json({ error: "Prompt tidak boleh kosong." });
    }

    function toByteArray(dataUrl) {
      if (typeof dataUrl !== "string" || !dataUrl.includes(",")) return null;
      const b64 = dataUrl.split(",")[1];
      if (!b64) return null;
      try {
        const buf = Buffer.from(b64, "base64");
        if (!buf || buf.length === 0) return null;
        return Array.from(new Uint8Array(buf));
      } catch (_) {
        return null;
      }
    }

    async function inspectImage(dataUrl, promptText) {
      const bytes = toByteArray(dataUrl);
      if (!bytes) return "";
      try {
        const visionModel = "@cf/meta/llama-3.2-11b-vision-instruct";
        const visionUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${visionModel}`;
        const vRes = await fetch(visionUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prompt: promptText,
            image: bytes,
            max_tokens: 140
          })
        });
        if (!vRes.ok) return "";
        const vJson = await vRes.json().catch(() => null);
        const out = vJson?.result?.response || vJson?.result?.description || "";
        return typeof out === "string" ? out.replace(/\s+/g, " ").trim() : "";
      } catch (_) {
        return "";
      }
    }

    const [charVision, propVision, bgVision] = await Promise.all([
      refs.char
        ? inspectImage(
            refs.char,
            "Describe this character/person in concise English visual attributes: gender, age range, hair/hijab style and color, facial features, expression, and outfit style/color. Only factual visual details."
          )
        : Promise.resolve(""),
      refs.prop
        ? inspectImage(
            refs.prop,
            "Describe this product/object in concise English visual attributes: shape, container/packaging type, cap/pump/applicator, main colors, and visual design. Only factual visual details."
          )
        : Promise.resolve(""),
      refs.bg
        ? inspectImage(
            refs.bg,
            "Describe this background/scene environment in concise English visual attributes: setting/room type, surfaces/furniture, color palette, and lighting mood. Only factual visual details."
          )
        : Promise.resolve("")
    ]);

    const charCombined = [refNotes.char || "", charVision].filter(Boolean).join(" — ");
    const propCombined = [refNotes.prop || "", propVision].filter(Boolean).join(" — ");
    const bgCombined   = [refNotes.bg   || "", bgVision].filter(Boolean).join(" — ");

    const lockedBlocks = [];
    if (charCombined) {
      lockedBlocks.push(`LOCKED CHARACTER IDENTITY (from uploaded character reference): ${charCombined}`);
    }
    if (propCombined) {
      lockedBlocks.push(`LOCKED PRODUCT IDENTITY (from uploaded product reference): ${propCombined}`);
    }
    if (bgCombined) {
      lockedBlocks.push(`LOCKED BACKGROUND IDENTITY (from uploaded background reference): ${bgCombined}`);
    }

    const finalPrompt = [
      lockedBlocks.length
        ? `UNIFIED VISUAL LOCK (apply these exact combined character, product, and background traits consistently across every panel in the grid):\n${lockedBlocks.join("\n")}`
        : "",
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
      body: JSON.stringify({ prompt: finalPrompt })
    });

    const contentType = (cfRes.headers.get("content-type") || "").toLowerCase();

    if (!cfRes.ok) {
      const errTxt = await cfRes.text().catch(() => "");
      return res.status(cfRes.status).json({
        error: `Cloudflare error (${cfRes.status}): ${errTxt.slice(0, 260)}`
      });
    }

    if (contentType.includes("application/json")) {
      const json = await cfRes.json().catch(() => null);
      const img = json?.result?.image ?? json?.image ?? null;
      if (typeof img === "string" && img.length > 0) {
        const dataUrl = img.startsWith("data:") ? img : `data:image/png;base64,${img}`;
        return res.status(200).json({ image: dataUrl });
      }
      return res.status(502).json({ error: "Respons JSON Cloudflare tidak memuat gambar." });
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
