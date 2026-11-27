# Storyboard Builder Studio — Cloudflare Workers AI Edition

## Struktur Folder
```text
storyboard-cloudflare/
├── index.html          # Frontend UI, pemecah skrip multi-scene proporsional & grid dinamis
├── api/
│   └── generate.js     # Vercel Serverless Function untuk Cloudflare Workers AI
└── README.md           # Panduan deploy
```

## Langkah Deploy di Vercel (Branch Baru)
1. Buat branch baru di repository GitHub (misalnya `cloudflare-v2`) dan ekstrak isi ZIP ini ke dalam repository tersebut.
2. Buka dashboard **Vercel**, pilih project atau klik **Add New... -> Project** lalu pilih branch `cloudflare-v2`.
3. Masuk ke **Settings -> Environment Variables**, lalu tambahkan:
   - `CLOUDFLARE_ACCOUNT_ID`: Account ID dari dashboard Cloudflare Workers AI
   - `CLOUDFLARE_API_TOKEN`: API Token dengan izin Workers AI
4. Klik **Deploy** (atau **Redeploy** jika project sudah terhubung).
