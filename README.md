<div align="center">

<img src="public/favicon.svg" alt="Ringkas icon" width="96" height="96" />

# Ringkas

<p>
  <strong>Pemendek tautan (<em>URL shortener</em>) &amp; QR Code Studio modern — cepat, ringan, dan gratis.</strong><br />
  <sub>Tempel URL panjang, atur alias, masa berlaku, kata sandi, atau UTM, lalu bagikan atau unduh QR siap cetak tanpa daftar akun.</sub>
</p>

<p>
  <a href="https://github.com/dimstoria/Ringkas/actions/workflows/ci.yml"><img src="https://github.com/dimstoria/Ringkas/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://rks.biz.id"><img src="https://img.shields.io/badge/live-rks.biz.id-2563eb.svg" alt="Live rks.biz.id" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/TypeScript-React%2019-3178c6.svg" alt="TypeScript React 19" />
  <img src="https://img.shields.io/badge/PostgreSQL-Vercel-0f172a.svg" alt="PostgreSQL Vercel" />
  <img src="https://img.shields.io/badge/Extension-v1.3.0-8b5cf6.svg" alt="Extension v1.3.0" />
</p>

<p>
  <a href="https://rks.biz.id"><strong>🌐 Buka rks.biz.id</strong></a><br />
  <a href="#fitur-utama">Fitur</a> ·
  <a href="#tech-stack">Tech Stack</a> ·
  <a href="#struktur-proyek">Struktur</a> ·
  <a href="#menjalankan-di-lokal">Lokal</a> ·
  <a href="#api-endpoints">API</a> ·
  <a href="#environment-variables">Environment</a> ·
  <a href="#deploy-vercel">Deploy</a> ·
  <a href="#lisensi">Lisensi</a>
</p>

</div>

---

## Fitur Utama

- **Tautan Pendek & Alias Kustom** — Kode acak 5 karakter otomatis atau alias pilihan sendiri (3–32 karakter).
- **Masa Berlaku (*Link Expiration*)** — Pilihan durasi aktif `1 jam`, `24 jam`, `7 hari`, `30 hari`, atau permanen.
- **Proteksi Kata Sandi** — Kunci tautan sensitif dengan kata sandi (4–64 karakter, di-hash dengan `scrypt` + verifikasi `timingSafeEqual`).
- **UTM Builder Bawaan** — Tambah parameter `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` lengkap dengan preset cepat (`Instagram Bio`, `TikTok`, `WhatsApp`, `Newsletter`).
- **QR Code Studio** — Pratinjau langsung dengan 4 preset warna + pemilih warna kustom, latar transparan, logo tengah, bingkai cetak, serta unduh **PNG** (512/1024/2048px), **SVG**, atau salin langsung ke papan klip.
- **Statistik Klik** — Lacak jumlah klik manusia (menyaring bot/prefetch) langsung di riwayat perangkat maupun lewat modal **Cek Statistik**.
- **Keamanan & Anti-Abuse** — Rate limiting atomik per IP ter-hash SHA-256, validasi URL (blokir localhost/IP privat/self-redirect), Google Safe Browsing opsional, `/report-abuse` dengan auto-suspend, dan moderasi admin.
- **Browser Extension (v1.3.0)** — Extension Chrome/Edge di folder `extension/` dengan shortcut `Alt+Shift+R`, opsi masa berlaku & kata sandi, statistik klik, dan unduh QR SVG.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, Lucide Icons
- **Backend (Production):** Vercel Serverless Functions (`api/`) + Cron
- **Backend (Local Dev):** Express (`server.ts`)
- **Database:** PostgreSQL (`pg`) — tabel `links`, `rate_limits`, dan `abuse_reports` dibuat otomatis saat pertama kali dijalankan
- **Testing:** Vitest (`npm test`) & Node Test Runner (`extension/lib.test.mjs`)

---

## Struktur Proyek

```text
ringkas/
├── api/                 # Vercel serverless functions (shorten, redirect, unlock, stats, qr, cleanup, dll.)
├── lib/                 # Logika inti backend (db, rate-limit, link-security, shorten, abuse, headers)
├── src/
│   ├── components/      # Komponen UI React (ShortenForm, LinkHistory, StatsCheckerModal, dll.)
│   └── lib/             # Helper frontend (api, history, links, qr, qr-prefs, utm)
├── extension/           # Browser extension Chrome/Edge (Manifest V3, v1.3.0)
├── public/              # Aset statis (favicon.svg, logo-ringkas-lockup.svg)
├── tests/api/           # Unit test untuk seluruh endpoint API
└── server.ts            # Server Express untuk development lokal
```

---

## Menjalankan di Lokal

```sh
npm install
cp .env.example .env
# Edit .env dan isi DATABASE_URL ke instance Postgres Anda
npm run dev
```

### Script Tersedia

| Perintah | Deskripsi |
| --- | --- |
| `npm run dev` | Menjalankan server Express + Vite dev middleware di lokal |
| `npm run build` | Build produksi frontend ke folder `dist/` |
| `npm start` | Menjalankan server Express mode produksi untuk self-host (jalankan `npm run build` dulu) |
| `npm run preview` | Pratinjau hasil build produksi |
| `npm run lint` | Typecheck TypeScript (`tsc --noEmit`) |
| `npm test` | Menjalankan seluruh unit test Vitest |
| `node --test extension/lib.test.mjs` | Menjalankan unit test untuk browser extension |

---

## API Endpoints

| Method & Path | Fungsi |
| --- | --- |
| `POST /api/shorten` | Membuat tautan pendek (`url`, `customCode?`, `expiresIn?`, `password?`) |
| `GET/HEAD /:code` | Redirect `302` ke URL tujuan, atau tampilkan halaman `410` (kedaluwarsa), `451` (ditangguhkan), atau gerbang sandi |
| `POST /api/unlock` | Memverifikasi kata sandi tautan dan mengarahkan ke URL tujuan (`303`) |
| `GET /api/stats?code=...` | Mengambil jumlah klik (`&detail=1` untuk status, masa berlaku, dan status sandi) |
| `GET /api/qr?code=...` | Menghasilkan kode QR format SVG |
| `GET/POST /report-abuse` | Halaman dan endpoint pelaporan penyalahgunaan tautan |
| `POST /api/admin-links` | Menonaktifkan/mengaktifkan kembali tautan (`Authorization: Bearer <ADMIN_SECRET>`) |
| `GET /api/cleanup` | Cron harian pembersihan tabel `rate_limits` (`Authorization: Bearer <CRON_SECRET>`) |
| `GET /api/health` | Health check layanan |

---

## Environment Variables

Salin `.env.example` dan atur variabel berikut di Vercel (**Settings > Environment Variables**) untuk produksi:

| Variabel | Wajib | Deskripsi |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL (Vercel Postgres, Neon, Supabase, dll.) |
| `APP_URL` | Ya | URL kanonik deployment, misal `https://rks.biz.id` |
| `CRON_SECRET` | Ya (Prod) | Token Bearer untuk otorisasi cron `/api/cleanup` |
| `RATE_LIMIT_MAX` | Tidak | Maksimal request `POST /api/shorten` per IP per jendela (default `20`) |
| `RATE_LIMIT_WINDOW_MINUTES` | Tidak | Durasi jendela rate limit dalam menit (default `10`) |
| `STATS_RATE_LIMIT_MAX` | Tidak | Maksimal request `GET /api/stats` per IP per jendela (default `60`) |
| `STATS_RATE_LIMIT_WINDOW_MINUTES` | Tidak | Durasi jendela rate limit statistik dalam menit (default `1`) |
| `BLOCKED_DOMAINS` | Tidak | Daftar domain yang diblokir (dipisah koma) |
| `GOOGLE_SAFE_BROWSING_API_KEY` | Tidak | API key Google Safe Browsing v4 untuk pengecekan URL berbahaya |
| `ABUSE_AUTO_SUSPEND_THRESHOLD` | Tidak | Jumlah pelapor unik sebelum tautan otomatis ditangguhkan (default `3`) |
| `ADMIN_SECRET` | Tidak | Token Bearer untuk endpoint moderasi `POST /api/admin-links` |
| `TRUST_PROXY_HOPS` | Tidak | Khusus Express/self-host: jumlah proxy tepercaya di depan server (`0`–`10`, default `0`) |

---

## Deploy (Vercel)

Deployment otomatis berjalan setiap kali ada push ke branch `main` melalui integrasi GitHub–Vercel dan konfigurasi di `vercel.json`.

---

## Lisensi

Seluruh kode sumber proyek ini dirilis di bawah [MIT License](LICENSE) — Copyright © 2026 DmsLabs.
