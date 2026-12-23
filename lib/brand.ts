/** Kerangka halaman HTML yang dirender server (404, 410, 451, sandi, laporan).
    Warnanya sama dengan @theme di src/index.css. */

interface BrandPage {
  title: string;
  /** Gambar kucing dari public/ yang rebahan di atas kartu. */
  cat: 'kucing' | 'kucing-sandi' | 'kucing-bingung';
  /** Isi kartu. Sudah harus aman: nilai dari pengguna di-escape oleh pemanggil. */
  bodyHtml: string;
  /** Langsung pindah ke alamat ini. Sudah di-escape oleh pemanggil. */
  refreshTo?: string;
}

export function renderBrandPage({title, cat, bodyHtml, refreshTo}: BrandPage): string {
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <meta name="theme-color" content="#ffc62b" />${refreshTo ? `
    <meta http-equiv="refresh" content="0;url=${refreshTo}" />` : ''}
    <title>${title} | Ringkas</title>
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700&family=Gabarito:wght@700;800&display=swap" />
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        padding: 16px 20px 40px;
        background: #ffc62b;
        color: #1a1714;
        font: 400 16px/1.6 Figtree, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      }
      main { width: 100%; max-width: 520px; margin: auto; }
      .brand { display: inline-flex; align-items: center; gap: 10px; align-self: flex-start; min-height: 44px; color: inherit; font: 800 24px/1 Gabarito, Figtree, ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.03em; text-decoration: none; }
      .cat { display: block; width: 230px; height: 128px; margin: 12px 8px -17px auto; position: relative; pointer-events: none; }
      .card { padding: 28px 24px 24px; border-radius: 28px; background: #ffffff; }
      h1 { margin: 0; font: 800 clamp(30px, 8vw, 42px)/1.02 Gabarito, Figtree, ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.03em; text-wrap: balance; }
      p { margin: 12px 0 0; color: #5f5646; }
      .link { color: #1a1714; font-weight: 700; overflow-wrap: anywhere; }
      .hint { margin-top: 6px; font-size: 14px; }
      .banner { margin-top: 18px; padding: 12px 16px; border-radius: 16px; background: #fff2cb; font-weight: 600; overflow-wrap: anywhere; }
      .banner.err { background: #ffe4e6; color: #881337; }
      form { display: grid; gap: 18px; margin-top: 22px; }
      label { display: block; margin-bottom: 6px; font-weight: 600; }
      input, select, textarea { width: 100%; min-height: 56px; padding: 12px 16px; border: 0; border-radius: 16px; background: #fff2cb; color: inherit; font: inherit; }
      textarea { min-height: 112px; resize: vertical; }
      ::placeholder { color: #5f5646; opacity: 1; }
      input::-ms-reveal { display: none; }
      .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
      form .actions { margin-top: 0; }
      .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 52px; padding: 0 22px; border: 0; border-radius: 16px; background: #fff2cb; color: #1a1714; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
      .btn:hover { background: #ffc62b; }
      .btn.primary { background: #1a1714; color: #ffffff; }
      .btn.primary:hover { background: #3a342d; }
      :focus-visible { outline: 3px solid #1a1714; outline-offset: 3px; }
      input:focus-visible, select:focus-visible, textarea:focus-visible { outline-offset: 0; }
    </style>
  </head>
  <body>
    <a class="brand" href="/"><svg viewBox="0 0 64 64" width="36" height="36" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#1a1714"/><path transform="translate(13 14) scale(0.104)" d="M150 14H278L192 202L237 289H272L229 202L315 14H360L275 202L339 331H210L146 202L212 56H177L49 331H3L150 14Z" fill="#ffffff"/></svg>Ringkas</a>
    <main>
      <img class="cat" src="/${cat}.webp" alt="" width="230" height="128" />
      <div class="card">
        ${bodyHtml.trim()}
      </div>
    </main>
  </body>
</html>`;
}
