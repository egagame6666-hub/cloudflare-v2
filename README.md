# Storyboard Builder Studio (Cloudflare Workers AI + Vercel)

Paket lengkap siap deploy ke branch baru di GitHub (`cloudflare-workers-ai`) agar aplikasi utama di branch `main` tetap utuh tanpa perubahan.

## Struktur File
- `index.html` — Aplikasi Storyboard Builder Studio lengkap (12 babak kronologis anti-pengulangan, grid proporsional sesuai durasi, prompt gambar & Flow, VO & `.SRT`, terhubung ke `/api/generate`).
- `api/generate.js` — Serverless function Vercel yang memanggil Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`).
- `package.json` — Konfigurasi ES Module untuk Vercel Serverless Function.
- `vercel.json` — Konfigurasi batas waktu eksekusi (`maxDuration: 30` detik) untuk endpoint `/api/generate`.

## Langkah Singkat Deploy
1. Buat branch baru di GitHub (misalnya `cloudflare-workers-ai`) dari branch `main`.
2. Upload/commit seluruh isi folder ini ke branch `cloudflare-workers-ai`.
3. Di **Vercel** → **Settings → Environment Variables**, tambahkan:
   - `CLOUDFLARE_ACCOUNT_ID` = Account ID Cloudflare kamu
   - `CLOUDFLARE_API_TOKEN` = API Token Cloudflare Workers AI kamu
4. Deploy branch `cloudflare-workers-ai` di Vercel dan klik tombol **Generate** pada pratinjau scene.
