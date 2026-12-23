import {randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {renderBrandPage} from './brand.js';

export type ExpiryPreset = '1h' | '24h' | '7d' | '30d';

export const EXPIRY_PRESET_SECONDS: Record<ExpiryPreset, number> = {
  '1h': 3600,
  '24h': 86400,
  '7d': 604800,
  '30d': 2592000,
};

export const MIN_PASSWORD_LENGTH = 4;
export const MAX_PASSWORD_LENGTH = 64;

export const NO_STORE_HTML_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
} as const;

export function parseExpiresIn(
  raw: unknown,
  nowMs = Date.now(),
): {valid: boolean; expiresAt: Date | null; preset: ExpiryPreset | null; error?: string} {
  if (raw === undefined || raw === null || raw === '' || raw === 'never') {
    return {valid: true, expiresAt: null, preset: null};
  }
  if (typeof raw !== 'string') {
    return {
      valid: false,
      expiresAt: null,
      preset: null,
      error: 'Pilihan masa berlaku tidak valid. Gunakan 1h, 24h, 7d, atau 30d.',
    };
  }
  const key = raw.trim() as ExpiryPreset;
  if (key === ('never' as string) || key === ('' as string)) {
    return {valid: true, expiresAt: null, preset: null};
  }
  if (!Object.prototype.hasOwnProperty.call(EXPIRY_PRESET_SECONDS, key)) {
    return {
      valid: false,
      expiresAt: null,
      preset: null,
      error: 'Pilihan masa berlaku tidak valid. Gunakan 1h, 24h, 7d, atau 30d.',
    };
  }
  const seconds = EXPIRY_PRESET_SECONDS[key];
  return {
    valid: true,
    expiresAt: new Date(nowMs + seconds * 1000),
    preset: key,
  };
}

export function isLinkExpired(expiresAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  if (!Number.isFinite(ts)) return false;
  return ts <= nowMs;
}

export function isLinkDisabled(disabledAt: string | null | undefined): boolean {
  return Boolean(disabledAt && disabledAt.trim().length > 0);
}

export function getLinkStatus(
  link: {expiresAt?: string | null; disabledAt?: string | null},
  nowMs = Date.now(),
): 'active' | 'expired' | 'disabled' {
  if (isLinkDisabled(link.disabledAt)) return 'disabled';
  if (isLinkExpired(link.expiresAt, nowMs)) return 'expired';
  return 'active';
}

export function validateLinkPassword(
  raw: unknown,
): {valid: boolean; password: string | null; error?: string} {
  if (raw === undefined || raw === null) {
    return {valid: true, password: null};
  }
  if (typeof raw !== 'string') {
    return {
      valid: false,
      password: null,
      error: `Kata sandi harus terdiri dari ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} karakter.`,
    };
  }
  if (raw.length === 0) {
    return {valid: true, password: null};
  }
  if (raw.length < MIN_PASSWORD_LENGTH || raw.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      password: null,
      error: `Kata sandi harus terdiri dari ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} karakter.`,
    };
  }
  return {valid: true, password: raw};
}

export function hashLinkPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyLinkPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !/^[0-9a-f]{64}$/i.test(expectedHex)) return false;

  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = scryptSync(password, salt, 32);
    return actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderExpiredLinkHtml(code: string): string {
  return renderBrandPage({
    title: 'Tautan kedaluwarsa',
    cat: 'kucing-sandi',
    bodyHtml: `
        <h1>Tautan ini sudah kedaluwarsa.</h1>
        <p>Pembuat <span class="link">rks.biz.id/${escapeHtml(code)}</span> mengatur batas waktu, dan waktunya sudah lewat.</p>
        <div class="actions">
          <a class="btn primary" href="/">Buat tautan baru</a>
        </div>`,
  });
}

export function renderDisabledLinkHtml(code: string, reason?: string | null): string {
  const safeReason = reason?.trim() ? escapeHtml(reason.trim()) : '';
  const reasonBanner = safeReason
    ? `<div class="banner" role="status">Catatan: ${safeReason}</div>`
    : '';
  return renderBrandPage({
    title: 'Tautan ditangguhkan',
    cat: 'kucing-bingung',
    bodyHtml: `
        <h1>Tautan ini ditangguhkan.</h1>
        <p><span class="link">rks.biz.id/${escapeHtml(code)}</span> dinonaktifkan demi keamanan karena terindikasi melanggar kebijakan atau menerima laporan penyalahgunaan.</p>
        ${reasonBanner}
        <div class="actions">
          <a class="btn primary" href="/">Kembali ke beranda</a>
          <a class="btn" href="/report-abuse?code=${encodeURIComponent(code)}">Laporkan atau banding</a>
        </div>`,
  });
}

/**
 * Balasan setelah sandi benar. Bukan pengalihan 303, karena CSP
 * `form-action 'self'` membuat Chrome memblokir pengalihan formulir ke situs lain.
 */
export function renderUnlockedHtml(originalUrl: string): string {
  const safeUrl = escapeHtml(originalUrl);
  return renderBrandPage({
    title: 'Membuka tautan',
    cat: 'kucing',
    refreshTo: safeUrl,
    bodyHtml: `
        <h1>Sandinya cocok.</h1>
        <p>Kamu sedang diarahkan ke <span class="link">${safeUrl}</span></p>
        <div class="actions">
          <a class="btn primary" href="${safeUrl}">Buka sekarang</a>
        </div>`,
  });
}

export function renderPasswordGateHtml(options: {code: string; error?: string}): string {
  const safeCode = escapeHtml(options.code);
  const errorBanner = options.error
    ? `<div class="banner err" role="alert">${escapeHtml(options.error)}</div>`
    : '';
  return renderBrandPage({
    title: 'Tautan dilindungi sandi',
    cat: 'kucing-sandi',
    bodyHtml: `
        <h1>Ada sandinya.</h1>
        <p>Pembuat <span class="link">rks.biz.id/${safeCode}</span> melindunginya dengan kata sandi. Masukkan sandinya untuk lanjut ke halaman tujuan.</p>
        ${errorBanner}
        <form method="POST" action="/api/unlock">
          <input type="hidden" name="code" value="${safeCode}" />
          <div>
            <label for="password">Kata sandi</label>
            <input id="password" name="password" type="password" required minlength="${MIN_PASSWORD_LENGTH}" maxlength="${MAX_PASSWORD_LENGTH}" autocomplete="current-password" autofocus />
          </div>
          <div class="actions">
            <button type="submit" class="btn primary">Buka tautan</button>
            <a class="btn" href="/">Batal</a>
          </div>
        </form>`,
  });
}
