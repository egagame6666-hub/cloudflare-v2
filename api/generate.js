export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Gunakan metode POST." });
  }

  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();

  if (!accountId || !apiToken) {
    return res.status(500).json({
      error: "CLOUDFLARE_ACCOUNT_ID atau CLOUDFLARE_API_TOKEN belum diatur di Vercel."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { prompt, aspect = "9:16" } = body;

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "Prompt tidak boleh kosong." });
    }

    const finalPrompt = `${prompt.slice(0, 1800)}\nAspect ratio: ${aspect}.`;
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

    const rawText = await cfRes.text();

    if (!cfRes.ok) {
      return res.status(cfRes.status).json({
        error: `Cloudflare API error (${cfRes.status}): ${rawText.slice(0, 300)}`
      });
    }

    // Coba parse sebagai JSON terlebih dahulu
    try {
      const parsed = JSON.parse(rawText);
      const imgField = parsed?.result?.image ?? parsed?.image ?? null;

      if (typeof imgField === "string" && imgField.length > 0) {
        const dataUrl = imgField.startsWith("data:")
          ? imgField
          : `data:image/png;base64,${imgField}`;
        return res.status(200).json({ image: dataUrl });
      }

      return res.status(502).json({
        error: "Respons JSON Cloudflare tidak berisi field gambar yang diharapkan."
      });
    } catch (_) {
      // Jika bukan JSON, anggap rawText adalah string base64 gambar atau raw binary
      const trimmed = rawText.trim();
      if (/^[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length > 100) {
        return res.status(200).json({ image: `data:image/png;base64,${trimmed}` });
      }

      const buf = Buffer.from(rawText, "binary");
      if (buf.length > 100) {
        return res.status(200).json({ image: `data:image/png;base64,${buf.toString("base64")}` });
      }

      return res.status(502).json({ error: "Format respons Cloudflare tidak dikenali." });
    }
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Kesalahan internal pada /api/generate."
    });
  }
}
