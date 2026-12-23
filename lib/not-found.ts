import {renderBrandPage} from './brand.js';

export const NOT_FOUND_HTML = renderBrandPage({
  title: 'Tautan tidak ditemukan',
  cat: 'kucing-bingung',
  bodyHtml: `
        <h1>Tautan ini tidak ada.</h1>
        <p>Mungkin kodenya salah ketik atau belum pernah dibuat. Kalau kamu mendapatkannya dari orang lain, minta pengirimnya memeriksa kembali alamatnya.</p>
        <div class="actions">
          <a class="btn primary" href="/">Buat tautan baru</a>
        </div>`,
});

export const NOT_FOUND_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=30, s-maxage=30',
  'X-Robots-Tag': 'noindex',
} as const;
