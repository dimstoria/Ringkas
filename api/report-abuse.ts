import type {VercelRequest, VercelResponse} from '@vercel/node';
import {
  DEFAULT_ABUSE_AUTO_SUSPEND_THRESHOLD,
  recordAbuseReportAndMaybeSuspend,
} from '../lib/db.js';
import {
  checkAbuseReportRateLimit,
  getClientIp,
  hashClientKey,
  rateLimitMessage,
} from '../lib/rate-limit.js';
import {
  extractReportedCode,
  isValidAbuseReason,
  renderReportAbuseHtml,
} from '../lib/report-abuse.js';
import {isValidShortCode} from '../lib/shorten.js';

function wantsJson(req: VercelRequest): boolean {
  const accept = String(req.headers.accept ?? '');
  const contentType = String(req.headers['content-type'] ?? '');
  return contentType.includes('application/json') || (accept.includes('application/json') && !accept.includes('text/html'));
}

function sendHtml(res: VercelResponse, status: number, html: string): void {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).send(html);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method === 'GET') {
    const code = typeof req.query.code === 'string' ? extractReportedCode(req.query.code) : '';
    sendHtml(res, 200, renderReportAbuseHtml({status: 'form', code}));
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ok: false, error: 'Method not allowed.'});
    return;
  }

  const jsonMode = wantsJson(req);

  try {
    const limit = await checkAbuseReportRateLimit(req.headers ?? {});
    if (!limit.allowed) {
      const msg = rateLimitMessage(limit);
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      if (jsonMode) {
        res.status(429).json({ok: false, error: msg});
      } else {
        sendHtml(res, 429, renderReportAbuseHtml({status: 'error', message: msg}));
      }
      return;
    }
  } catch (err) {
    console.error('Abuse report rate limit failed:', err);
    const msg = 'Laporan belum dapat diproses saat ini. Silakan coba lagi sebentar lagi.';
    if (jsonMode) res.status(500).json({ok: false, error: msg});
    else sendHtml(res, 500, renderReportAbuseHtml({status: 'error', message: msg}));
    return;
  }

  const body = (req.body || {}) as {code?: unknown; reason?: unknown; details?: unknown};
  const rawCode = typeof body.code === 'string' ? body.code : '';
  const code = extractReportedCode(rawCode);
  const reason = typeof body.reason === 'string' ? body.reason.trim().toLowerCase() : '';
  const details = typeof body.details === 'string' ? body.details.trim().slice(0, 500) : '';

  if (!code || !isValidShortCode(code)) {
    const msg = 'Masukkan tautan rks.biz.id atau kode tautan pendek yang valid (3-32 karakter).';
    if (jsonMode) res.status(400).json({ok: false, error: msg});
    else sendHtml(res, 400, renderReportAbuseHtml({status: 'error', message: msg, code: rawCode}));
    return;
  }

  if (!isValidAbuseReason(reason)) {
    const msg = 'Pilih jenis penyalahgunaan yang tersedia.';
    if (jsonMode) res.status(400).json({ok: false, error: msg});
    else sendHtml(res, 400, renderReportAbuseHtml({status: 'error', message: msg, code}));
    return;
  }

  try {
    const reporterKey = hashClientKey(getClientIp(req.headers ?? {}), 'abuse');
    const rawThreshold = Number(process.env.ABUSE_AUTO_SUSPEND_THRESHOLD);
    const threshold =
      Number.isInteger(rawThreshold) && rawThreshold > 0
        ? rawThreshold
        : DEFAULT_ABUSE_AUTO_SUSPEND_THRESHOLD;
    const result = await recordAbuseReportAndMaybeSuspend(
      code,
      reason,
      details,
      reporterKey,
      threshold,
    );
    const okMsg = result.autoSuspended
      ? `Laporan untuk rks.biz.id/${code} diterima. Karena beberapa laporan masuk, tautan ini ditangguhkan sementara untuk peninjauan.`
      : `Laporan untuk rks.biz.id/${code} diterima. Terima kasih sudah membantu menjaga Ringkas tetap aman.`;
    if (jsonMode) {
      res.status(201).json({ok: true, message: okMsg, autoSuspended: result.autoSuspended});
    } else {
      sendHtml(res, 201, renderReportAbuseHtml({status: 'success', message: okMsg}));
    }
  } catch (err) {
    console.error('Failed to store abuse report:', err);
    const msg = 'Laporan belum dapat disimpan saat ini. Silakan coba lagi.';
    if (jsonMode) res.status(500).json({ok: false, error: msg});
    else sendHtml(res, 500, renderReportAbuseHtml({status: 'error', message: msg, code}));
  }
}
