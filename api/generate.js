export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Gunakan metode POST." });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    return res.status(500).json({
      error: "CLOUDFLARE_ACCOUNT_ID atau CLOUDFLARE_API_TOKEN belum diatur di Vercel."
    });
  }

  try {
    const { prompt, aspect = "9:16" } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: "Prompt tidak boleh kosong." });
    }

    const finalPrompt = `${prompt}\nAspect ratio: ${aspect}.`;
    const model = "@cf/black-forest-labs/flux-1-schnell";
    const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;

    const cfRes = await fetch(cfUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt: finalPrompt })
    });

    if (!cfRes.ok) {
      const errText = await cfRes.text();
      return res.status(cfRes.status).json({ error: `Cloudflare Error: ${errText}` });
    }

    const contentType = cfRes.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const json = await cfRes.json();
      const b64 = json?.result?.image;
      if (!b64) {
        return res.status(502).json({ error: "Gambar tidak ditemukan dalam respons Cloudflare." });
      }
      const dataUrl = b64.startsWith("data:") ? b64 : `data:image/png;base64,${b64}`;
      return res.status(200).json({ image: dataUrl });
    }

    const arrayBuffer = await cfRes.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const mime = contentType.split(";")[0] || "image/png";
    return res.status(200).json({ image: `data:${mime};base64,${base64}` });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Terjadi kesalahan server." });
  }
}
