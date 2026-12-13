import type {VercelRequest, VercelResponse} from '@vercel/node';
import {checkUrlAbuse} from '../lib/abuse.js';
import {
  hashLinkPassword,
  parseExpiresIn,
  validateLinkPassword,
} from '../lib/link-security.js';
import {
  checkRateLimit,
  rateLimitHeaders,
  rateLimitMessage,
} from '../lib/rate-limit.js';
import {
  createShortLink,
  isValidCustomCode,
  isValidHttpUrl,
  ShortenError,
} from '../lib/shorten.js';

function resolveBaseUrl(req: VercelRequest): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string | undefined) || 'https';
  const host = req.headers.host || '';
  return `${proto}://${host}`;
}

function applyHeaders(res: VercelResponse, headers: Record<string, string>): void {
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ok: false, error: 'Method not allowed.'});
    return;
  }

  const body = (req.body || {}) as {
    url?: unknown;
    customCode?: unknown;
    expiresIn?: unknown;
    password?: unknown;
  };
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  const customCodeRaw = typeof body.customCode === 'string' ? body.customCode.trim() : '';

  if (!url || !isValidHttpUrl(url)) {
    res.status(400).json({
      ok: false,
      error: 'Masukkan alamat URL lengkap yang diawali https:// atau http://.',
    });
    return;
  }

  if (customCodeRaw && !isValidCustomCode(customCodeRaw)) {
    res.status(400).json({
      ok: false,
      error:
        'Alias harus berisi 3-32 karakter berupa huruf, angka, tanda hubung (-), atau garis bawah (_), dan bukan kata sistem.',
    });
    return;
  }

  const expiry = parseExpiresIn(body.expiresIn);
  if (!expiry.valid) {
    res.status(400).json({ok: false, error: expiry.error || 'Masa berlaku tidak valid.'});
    return;
  }

  const passwordCheck = validateLinkPassword(body.password);
  if (!passwordCheck.valid) {
    res.status(400).json({ok: false, error: passwordCheck.error || 'Kata sandi tidak valid.'});
    return;
  }

  let limitDecision;
  try {
    limitDecision = await checkRateLimit(req.headers);
    applyHeaders(res, rateLimitHeaders(limitDecision));
    if (!limitDecision.allowed) {
      res.setHeader('Retry-After', String(limitDecision.retryAfterSeconds));
      res.status(429).json({ok: false, error: rateLimitMessage(limitDecision)});
      return;
    }
  } catch (err) {
    console.error('Rate limit check failed:', err);
    res.status(500).json({
      ok: false,
      error: 'Belum berhasil membuat link karena kendala koneksi atau server. Silakan coba lagi.',
    });
    return;
  }

  const abuse = await checkUrlAbuse(url);
  if (!abuse.allowed) {
    res.status(400).json({
      ok: false,
      error: abuse.reason || 'URL tujuan tidak diizinkan oleh kebijakan keamanan Ringkas.',
    });
    return;
  }

  try {
    const passwordHash = passwordCheck.password ? hashLinkPassword(passwordCheck.password) : null;
    const linkOptions =
      expiry.expiresAt || passwordHash
        ? {expiresAt: expiry.expiresAt, passwordHash}
        : undefined;
    const link = await createShortLink(url, customCodeRaw || undefined, linkOptions);

    const baseUrl = resolveBaseUrl(req);
    res.status(201).json({
      ok: true,
      code: link.code,
      originalUrl: link.originalUrl,
      shortUrl: `${baseUrl}/${link.code}`,
      expiresAt: link.expiresAt ?? null,
      hasPassword: Boolean(link.passwordHash),
    });
  } catch (err) {
    if (err instanceof ShortenError) {
      res.status(err.status).json({ok: false, error: err.message});
      return;
    }
    console.error(err);
    res.status(500).json({
      ok: false,
      error: 'Belum berhasil membuat link karena kendala koneksi atau server. Silakan coba lagi.',
    });
  }
}
