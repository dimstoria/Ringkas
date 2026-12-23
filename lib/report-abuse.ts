export const ABUSE_REASONS = [
  'phishing',
  'penipuan',
  'malware',
  'spam',
  'lainnya',
] as const;

export type AbuseReason = (typeof ABUSE_REASONS)[number];

export function isValidAbuseReason(value: string): value is AbuseReason {
  return (ABUSE_REASONS as readonly string[]).includes(value);
}

export function extractReportedCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const segment = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] ?? '';
    if (segment) return segment.toLowerCase();
  } catch {
    // Fallback to raw short code below.
  }
  return trimmed.replace(/^\/+|\/+$/g, '').toLowerCase();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderReportAbuseHtml(options: {
  status?: 'form' | 'success' | 'error';
  message?: string;
  code?: string;
} = {}): string {
  const status = options.status ?? 'form';
  const message = options.message ? escapeHtml(options.message) : '';
  const codeValue = options.code ? escapeHtml(options.code) : '';

  const banner =
    status === 'success'
      ? `<div class="banner ok" role="status">${message || 'Laporan diterima. Tim pengelola Ringkas akan meninjau tautan tersebut.'}</div>`
      : status === 'error'
        ? `<div class="banner err" role="alert">${message || 'Periksa kembali data laporanmu.'}</div>`
        : '';

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Laporkan Penyalahgunaan | Ringkas</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px 16px;
        background: #ffffff;
        color: #18181b;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
        line-height: 1.6;
      }
      main {
        width: 100%;
        max-width: 520px;
        border: 1px solid #e4e4e7;
        border-radius: 20px;
        padding: 28px 24px;
        background: #ffffff;
      }
      .brand { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; color: #18181b; text-decoration: none; }
      .dot { width: 8px; height: 8px; border-radius: 9999px; background: #18181b; }
      h1 { margin: 20px 0 0; font-size: clamp(26px, 6vw, 34px); line-height: 1.15; letter-spacing: -0.025em; }
      .lead { margin: 10px 0 0; font-size: 15px; color: #52525b; }
      .banner { margin-top: 18px; padding: 12px 14px; border-radius: 12px; font-size: 14px; font-weight: 500; }
      .banner.ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }
      .banner.err { background: #fff1f2; border: 1px solid #fecdd3; color: #9f1239; }
      form { margin-top: 22px; display: grid; gap: 16px; }
      label { display: block; font-size: 14px; font-weight: 600; color: #18181b; margin-bottom: 6px; }
      input, select, textarea {
        width: 100%;
        min-height: 44px;
        padding: 10px 14px;
        border: 1px solid #d4d4d8;
        border-radius: 12px;
        font: inherit;
        font-size: 15px;
        color: #18181b;
        background: #ffffff;
      }
      textarea { min-height: 96px; resize: vertical; }
      input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, a:focus-visible {
        outline: 2px solid #18181b;
        outline-offset: 2px;
      }
      .hint { margin: 6px 0 0; font-size: 13px; color: #52525b; }
      .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 4px; }
      button, .back-link {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        padding: 0 20px;
        border-radius: 9999px;
        font: inherit;
        font-size: 14px;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
      }
      button { border: 0; background: #111111; color: #ffffff; }
      button:hover { background: #27272a; }
      .back-link { border: 1px solid #d4d4d8; color: #18181b; background: #fafafa; }
      .back-link:hover { border-color: #71717a; }
    </style>
  </head>
  <body>
    <main>
      <a class="brand" href="/"><span class="dot" aria-hidden="true"></span><span>Ringkas &middot; rks.biz.id</span></a>
      <h1>Laporkan tautan mencurigakan</h1>
      <p class="lead">Temukan tautan <strong>rks.biz.id</strong> yang mengarah ke phishing, penipuan, malware, atau spam? Laporkan di sini agar bisa segera kami tinjau.</p>
      ${banner}
      <form method="POST" action="/api/report-abuse">
        <div>
          <label for="code">Tautan pendek atau kode rks.biz.id</label>
          <input id="code" name="code" type="text" required value="${codeValue}" placeholder="contoh: rks.biz.id/promo-palsu atau promo-palsu" />
          <p class="hint">Masukkan tautan rks.biz.id lengkap atau cukup kode di belakang garis miring.</p>
        </div>
        <div>
          <label for="reason">Jenis penyalahgunaan</label>
          <select id="reason" name="reason" required>
            <option value="phishing">Phishing / pencurian akun</option>
            <option value="penipuan">Penipuan / scam</option>
            <option value="malware">Malware / unduhan berbahaya</option>
            <option value="spam">Spam massal</option>
            <option value="lainnya">Lainnya</option>
          </select>
        </div>
        <div>
          <label for="details">Keterangan singkat (opsional)</label>
          <textarea id="details" name="details" maxlength="500" placeholder="Jelaskan singkat mengapa tautan ini berbahaya atau di mana kamu menemukannya."></textarea>
        </div>
        <div class="actions">
          <button type="submit">Kirim Laporan</button>
          <a class="back-link" href="/">Kembali ke Beranda</a>
        </div>
      </form>
    </main>
  </body>
</html>`;
}
