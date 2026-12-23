import {BRAND_ACCENT, BRAND_ACCENT_STRONG, BRAND_CSS, BRAND_HTML} from './brand.js';

export const NOT_FOUND_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Tautan tidak ditemukan | Ringkas</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px;
        background: #ffffff;
        color: #18181b;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      }
      main {
        width: 100%;
        max-width: 460px;
        border: 1px solid #e4e4e7;
        border-radius: 24px;
        padding: 32px 28px;
        box-shadow: 0 24px 60px -32px rgba(24, 24, 27, 0.3);
      }
      ${BRAND_CSS}
      .code { margin-top: 28px; font-size: 12px; letter-spacing: 0.16em; text-transform: uppercase; color: #71717a; }
      h1 { margin: 8px 0 0; font-size: clamp(30px, 7vw, 42px); line-height: 1.08; letter-spacing: -0.03em; }
      p { margin: 14px 0 0; color: #52525b; font-size: 15px; line-height: 1.65; }
      .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 26px; }
      a {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        padding: 0 20px;
        border-radius: 9999px;
        text-decoration: none;
        font-size: 14px;
        font-weight: 600;
      }
      .primary { background: ${BRAND_ACCENT}; color: #ffffff; }
      .primary:hover { background: ${BRAND_ACCENT_STRONG}; }
      .tiny { margin-top: 22px; font-size: 12px; color: #71717a; }
    </style>
  </head>
  <body>
    <main>
      <div class="brand">${BRAND_HTML}</div>
      <div class="code">404 &middot; Tautan tidak ditemukan</div>
      <h1>Tautan ini sudah tidak ada.</h1>
      <p>Mungkin kodenya salah ketik, sudah dihapus, atau belum pernah dibuat. Kamu bisa membuat tautan pendek baru dalam hitungan detik.</p>
      <div class="actions">
        <a class="primary" href="/">Buat tautan baru</a>
      </div>
      <p class="tiny">Kalau tautan ini kamu dapat dari orang lain, minta pengirimnya memeriksa kembali alamatnya.</p>
    </main>
  </body>
</html>`;

export const NOT_FOUND_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=30, s-maxage=30',
  'X-Robots-Tag': 'noindex',
} as const;
