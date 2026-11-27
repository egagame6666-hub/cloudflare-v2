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

    if (!prompt) {
      return res.status(400).json({ error: "Prompt tidak boleh kosong." });
    }

    const finalPrompt = `${prompt.slice(0, 1600)}\nAspect ratio: ${aspect}.`;
    const model = "@cf/black-forest-labs/flux-1-schnell";
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;

    const cfRes = await fetch(endpoint, {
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
      return res.status(502).json({
        error: "Respons JSON Cloudflare tidak berisi field gambar."
      });
    }

    const arrBuf = await cfRes.arrayBuffer();
    const base64 = Buffer.from(arrBuf).toString("base64");
    const mime = contentType.includes("jpeg") || contentType.includes("jpg")
      ? "image/jpeg"
      : "image/png";

    return res.status(200).json({ image: `data:${mime};base64,${base64}` });
  } catch (err) {
    return res.status(500).json({
      error: `Handler error: ${err && err.message ? err.message : String(err)}`
    });
  }
}
