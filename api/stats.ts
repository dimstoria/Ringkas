import type {VercelRequest, VercelResponse} from '@vercel/node';
import {findLinkByCode} from '../lib/db.js';
import {getLinkStatus} from '../lib/link-security.js';
import {checkStatsRateLimit, rateLimitHeaders, rateLimitMessage} from '../lib/rate-limit.js';
import {isValidShortCode} from '../lib/shorten.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ok: false, error: 'Method not allowed.'});
    return;
  }

  try {
    const limit = await checkStatsRateLimit(req.headers ?? {});
    for (const [name, value] of Object.entries(rateLimitHeaders(limit))) {
      res.setHeader(name, value);
    }
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({ok: false, error: rateLimitMessage(limit)});
      return;
    }
  } catch (err) {
    console.error('Stats rate limit check failed:', err);
    res.status(500).json({ok: false, error: 'Gagal memuat statistik tautan.'});
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!code || !isValidShortCode(code)) {
    res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
    return;
  }

  try {
    const link = await findLinkByCode(code);
    if (!link) {
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=30');
      res.status(404).json({ok: false, error: 'Tautan tidak ditemukan.'});
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    if (req.query.detail === '1') {
      res.status(200).json({
        ok: true,
        code: link.code,
        clicks: link.clicks,
        status: getLinkStatus(link),
        expiresAt: link.expiresAt ?? null,
        hasPassword: Boolean(link.passwordHash),
      });
      return;
    }

    res.status(200).json({
      ok: true,
      code: link.code,
      clicks: link.clicks,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ok: false, error: 'Gagal memuat statistik tautan.'});
  }
}
