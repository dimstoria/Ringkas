import type {VercelRequest, VercelResponse} from '@vercel/node';
import {findLinkByCode, incrementClicks} from '../lib/db.js';
import {
  isLinkDisabled,
  isLinkExpired,
  MAX_PASSWORD_LENGTH,
  NO_STORE_HTML_HEADERS,
  renderDisabledLinkHtml,
  renderExpiredLinkHtml,
  renderPasswordGateHtml,
  renderUnlockedHtml,
  verifyLinkPassword,
} from '../lib/link-security.js';
import {NOT_FOUND_HEADERS, NOT_FOUND_HTML} from '../lib/not-found.js';
import {checkUnlockRateLimit, rateLimitMessage} from '../lib/rate-limit.js';
import {shouldCountClick} from '../lib/redirect-helper.js';
import {isValidShortCode} from '../lib/shorten.js';

function wantsJson(req: VercelRequest): boolean {
  const accept = String(req.headers.accept ?? '');
  const contentType = String(req.headers['content-type'] ?? '');
  return (
    contentType.includes('application/json') ||
    (accept.includes('application/json') && !accept.includes('text/html'))
  );
}

function sendHtml(
  res: VercelResponse,
  status: number,
  headers: Record<string, string>,
  html: string,
): void {
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
  res.status(status).send(html);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ok: false, error: 'Method not allowed.'});
    return;
  }

  const jsonMode = wantsJson(req);

  const body = (req.body || {}) as {code?: unknown; password?: unknown};
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!code || !isValidShortCode(code)) {
    if (jsonMode) {
      res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
    } else {
      sendHtml(res, 404, NOT_FOUND_HEADERS, NOT_FOUND_HTML);
    }
    return;
  }

  try {
    const limit = await checkUnlockRateLimit(req.headers ?? {});
    if (!limit.allowed) {
      const msg = rateLimitMessage(limit);
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      if (jsonMode) {
        res.status(429).json({ok: false, error: msg});
      } else {
        sendHtml(
          res,
          429,
          NO_STORE_HTML_HEADERS,
          renderPasswordGateHtml({code, error: msg}),
        );
      }
      return;
    }
  } catch (err) {
    console.error('Unlock rate limit check failed:', err);
    const msg = 'Gagal memverifikasi kata sandi. Silakan coba lagi.';
    if (jsonMode) {
      res.status(500).json({ok: false, error: msg});
    } else {
      sendHtml(
        res,
        500,
        NO_STORE_HTML_HEADERS,
        renderPasswordGateHtml({code, error: msg}),
      );
    }
    return;
  }

  if (!password || password.length > MAX_PASSWORD_LENGTH) {
    const msg = 'Masukkan kata sandi tautan yang valid.';
    if (jsonMode) {
      res.status(400).json({ok: false, error: msg});
    } else {
      sendHtml(
        res,
        400,
        NO_STORE_HTML_HEADERS,
        renderPasswordGateHtml({code, error: msg}),
      );
    }
    return;
  }

  let link;
  try {
    link = await findLinkByCode(code);
  } catch (err) {
    console.error('Unlock lookup failed:', err);
    const msg = 'Gagal memuat tautan. Silakan coba lagi.';
    if (jsonMode) {
      res.status(500).json({ok: false, error: msg});
    } else {
      sendHtml(
        res,
        500,
        NO_STORE_HTML_HEADERS,
        renderPasswordGateHtml({code, error: msg}),
      );
    }
    return;
  }

  if (!link) {
    if (jsonMode) res.status(404).json({ok: false, error: 'Tautan tidak ditemukan.'});
    else sendHtml(res, 404, NOT_FOUND_HEADERS, NOT_FOUND_HTML);
    return;
  }

  if (isLinkDisabled(link.disabledAt)) {
    if (jsonMode) {
      res.status(451).json({ok: false, error: 'Tautan ini telah ditangguhkan.'});
    } else {
      sendHtml(
        res,
        451,
        NO_STORE_HTML_HEADERS,
        renderDisabledLinkHtml(link.code, link.disabledReason),
      );
    }
    return;
  }

  if (isLinkExpired(link.expiresAt)) {
    if (jsonMode) {
      res.status(410).json({ok: false, error: 'Tautan ini sudah kedaluwarsa.'});
    } else {
      sendHtml(res, 410, NO_STORE_HTML_HEADERS, renderExpiredLinkHtml(link.code));
    }
    return;
  }

  if (link.passwordHash && !verifyLinkPassword(password, link.passwordHash)) {
    const msg = 'Kata sandi salah. Periksa kembali lalu coba lagi.';
    if (jsonMode) {
      res.status(401).json({ok: false, error: msg});
    } else {
      sendHtml(
        res,
        401,
        NO_STORE_HTML_HEADERS,
        renderPasswordGateHtml({code: link.code, error: msg}),
      );
    }
    return;
  }

  if (shouldCountClick('GET', req.headers ?? {}, link.code)) {
    try {
      await incrementClicks(link.code);
    } catch (err) {
      console.error('Failed to increment clicks on unlock:', err);
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  if (jsonMode) {
    res.status(200).json({ok: true, originalUrl: link.originalUrl});
  } else {
    sendHtml(res, 200, NO_STORE_HTML_HEADERS, renderUnlockedHtml(link.originalUrl));
  }
}
