export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) {
    return res.status(500).json({
      error: "CLOUDFLARE_ACCOUNT_ID atau CLOUDFLARE_API_TOKEN belum diset di Environment Variables Vercel."
    });
  }

  try {
    const { prompt, aspect } = req.body || {};
    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "Prompt tidak valid atau kosong." });
    }

    const sizeMap = {
      "9:16": { width: 768, height: 1344 },
      "16:9": { width: 1344, height: 768 },
      "1:1": { width: 1024, height: 1024 }
    };
    const dim = sizeMap[aspect] || sizeMap["9:16"];

    const cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          prompt,
          width: dim.width,
          height: dim.height,
          num_steps: 4
        })
      }
    );

    const contentType = cfRes.headers.get("content-type") || "";
    if (!cfRes.ok) {
      const errText = await cfRes.text();
      return res.status(cfRes.status).json({
        error: errText || "Gagal memanggil Cloudflare Workers AI."
      });
    }

    if (contentType.includes("application/json")) {
      const data = await cfRes.json();
      const b64 = data?.result?.image;
      if (!b64) {
        return res.status(500).json({
          error: "Respons JSON dari Cloudflare tidak memuat field result.image."
        });
      }
      const dataUrl = b64.startsWith("data:") ? b64 : `data:image/png;base64,${b64}`;
      return res.status(200).json({ image: dataUrl });
    }

    const arrBuf = await cfRes.arrayBuffer();
    const base64 = Buffer.from(arrBuf).toString("base64");
    return res.status(200).json({ image: `data:image/png;base64,${base64}` });
  } catch (err) {
    return res.status(500).json({
      error: err.message || "Terjadi kesalahan internal server."
    });
  }
}
