import {renderBrandPage} from './brand.js';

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
      ? `<div class="banner" role="status">${message || 'Laporan diterima. Tim pengelola Ringkas akan meninjau tautan tersebut.'}</div>`
      : status === 'error'
        ? `<div class="banner err" role="alert">${message || 'Periksa kembali data laporanmu.'}</div>`
        : '';

  return renderBrandPage({
    title: 'Laporkan penyalahgunaan',
    cat: 'kucing',
    bodyHtml: `
      <h1>Laporkan tautan mencurigakan</h1>
      <p>Temukan tautan <strong>rks.biz.id</strong> yang mengarah ke phishing, penipuan, malware, atau spam? Laporkan di sini agar bisa segera kami tinjau.</p>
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
          <button type="submit" class="btn primary">Kirim laporan</button>
          <a class="btn" href="/">Kembali ke beranda</a>
        </div>
      </form>`,
  });
}
