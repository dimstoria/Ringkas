import {randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';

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

function renderBrandedCard(options: {
  title: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
}): string {
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${escapeHtml(options.title)} | Ringkas</title>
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
        max-width: 480px;
        border: 1px solid #e4e4e7;
        border-radius: 24px;
        padding: 32px 28px;
        background: #ffffff;
        box-shadow: 0 24px 60px -32px rgba(24, 24, 27, 0.25);
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        font-size: 13px;
        font-weight: 600;
        color: #18181b;
        text-decoration: none;
      }
      .dot { width: 8px; height: 8px; border-radius: 9999px; background: #18181b; }
      .eyebrow {
        margin-top: 24px;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: #71717a;
      }
      h1 {
        margin: 8px 0 0;
        font-size: clamp(26px, 6vw, 34px);
        line-height: 1.12;
        letter-spacing: -0.03em;
        color: #09090b;
      }
      p { margin: 14px 0 0; color: #52525b; font-size: 15px; }
      .code-pill {
        display: inline-block;
        margin-top: 14px;
        padding: 6px 12px;
        border-radius: 9999px;
        border: 1px solid #e4e4e7;
        background: #fafafa;
        font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
        font-size: 13px;
        font-weight: 600;
        color: #18181b;
      }
      .banner {
        margin-top: 16px;
        padding: 12px 14px;
        border-radius: 12px;
        font-size: 14px;
        font-weight: 500;
      }
      .banner.err { background: #fff1f2; border: 1px solid #fecdd3; color: #9f1239; }
      .banner.warn { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
      form { margin-top: 20px; display: grid; gap: 14px; }
      label { display: block; font-size: 14px; font-weight: 600; color: #18181b; margin-bottom: 6px; }
      input[type="password"] {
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
      input:focus-visible, button:focus-visible, a:focus-visible {
        outline: 2px solid #18181b;
        outline-offset: 2px;
      }
      .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 24px; }
      .actions.compact { margin-top: 4px; }
      button, .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        padding: 0 20px;
        border-radius: 9999px;
        text-decoration: none;
        font: inherit;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }
      .primary { border: 0; background: #111111; color: #ffffff; }
      .primary:hover { background: #27272a; }
      .secondary { border: 1px solid #e4e4e7; color: #18181b; background: #fafafa; }
      .secondary:hover { border-color: #a1a1aa; }
    </style>
  </head>
  <body>
    <main>
      <a class="brand" href="/"><span class="dot" aria-hidden="true"></span><span>Ringkas &middot; rks.biz.id</span></a>
      <div class="eyebrow">${escapeHtml(options.eyebrow)}</div>
      <h1>${escapeHtml(options.heading)}</h1>
      ${options.bodyHtml}
    </main>
  </body>
</html>`;
}

export function renderExpiredLinkHtml(code: string): string {
  const safeCode = escapeHtml(code);
  return renderBrandedCard({
    title: 'Tautan kedaluwarsa',
    eyebrow: '410 · Masa berlaku berakhir',
    heading: 'Tautan ini sudah kedaluwarsa.',
    bodyHtml: `
      <div class="code-pill">rks.biz.id/${safeCode}</div>
      <p>Pembuat tautan mengatur batas waktu aktif dan masa berlakunya kini telah berakhir. Kamu tetap bisa membuat tautan pendek baru kapan saja.</p>
      <div class="actions">
        <a class="btn primary" href="/">Buat tautan baru</a>
        <a class="btn secondary" href="https://rks.biz.id/">Kembali ke beranda</a>
      </div>`,
  });
}

export function renderDisabledLinkHtml(code: string, reason?: string | null): string {
  const safeCode = escapeHtml(code);
  const safeReason = reason?.trim() ? escapeHtml(reason.trim()) : '';
  const reasonBanner = safeReason
    ? `<div class="banner warn" role="status">Catatan: ${safeReason}</div>`
    : '';
  return renderBrandedCard({
    title: 'Tautan ditangguhkan',
    eyebrow: '451 · Dinonaktifkan untuk keamanan',
    heading: 'Tautan ini telah ditangguhkan.',
    bodyHtml: `
      <div class="code-pill">rks.biz.id/${safeCode}</div>
      <p>Demi menjaga keamanan pengguna Ringkas, akses ke tautan ini dinonaktifkan karena terindikasi melanggar kebijakan atau menerima laporan penyalahgunaan.</p>
      ${reasonBanner}
      <div class="actions">
        <a class="btn primary" href="/">Kembali ke beranda</a>
        <a class="btn secondary" href="/report-abuse?code=${encodeURIComponent(code)}">Laporkan atau banding</a>
      </div>`,
  });
}

export function renderPasswordGateHtml(options: {code: string; error?: string}): string {
  const safeCode = escapeHtml(options.code);
  const errorBanner = options.error
    ? `<div class="banner err" role="alert">${escapeHtml(options.error)}</div>`
    : '';
  return renderBrandedCard({
    title: 'Tautan dilindungi sandi',
    eyebrow: 'Akses terbatas · Kata sandi diperlukan',
    heading: 'Masukkan kata sandi tautan.',
    bodyHtml: `
      <div class="code-pill">rks.biz.id/${safeCode}</div>
      <p>Tautan ini dilindungi kata sandi oleh pembuatnya. Masukkan sandi yang benar untuk melanjutkan ke halaman tujuan.</p>
      ${errorBanner}
      <form method="POST" action="/api/unlock">
        <input type="hidden" name="code" value="${safeCode}" />
        <div>
          <label for="password">Kata sandi</label>
          <input id="password" name="password" type="password" required minlength="${MIN_PASSWORD_LENGTH}" maxlength="${MAX_PASSWORD_LENGTH}" autocomplete="current-password" autofocus placeholder="Masukkan kata sandi..." />
        </div>
        <div class="actions compact">
          <button type="submit" class="primary">Buka Tautan</button>
          <a class="btn secondary" href="/">Batal</a>
        </div>
      </form>`,
  });
}
