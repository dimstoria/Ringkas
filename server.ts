import 'dotenv/config';
import express, {type NextFunction, type Request, type Response} from 'express';
import {timingSafeEqual} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import QRCode from 'qrcode';
import type {ViteDevServer} from 'vite';
import {checkUrlAbuse} from './lib/abuse.js';
import {
  DEFAULT_ABUSE_AUTO_SUSPEND_THRESHOLD,
  disableLink,
  enableLink,
  findLinkByCode,
  incrementClicks,
  recordAbuseReportAndMaybeSuspend,
} from './lib/db.js';
import {
  getLinkStatus,
  hashLinkPassword,
  isLinkDisabled,
  isLinkExpired,
  MAX_PASSWORD_LENGTH,
  NO_STORE_HTML_HEADERS,
  parseExpiresIn,
  renderDisabledLinkHtml,
  renderExpiredLinkHtml,
  renderPasswordGateHtml,
  validateLinkPassword,
  verifyLinkPassword,
} from './lib/link-security.js';
import {NOT_FOUND_HEADERS, NOT_FOUND_HTML} from './lib/not-found.js';
import {
  checkAbuseReportRateLimit,
  checkRateLimit,
  checkStatsRateLimit,
  checkUnlockRateLimit,
  hashClientKey,
  rateLimitHeaders,
  rateLimitMessage,
} from './lib/rate-limit.js';
import {
  isAllowedRedirectMethod,
  REDIRECT_CACHE_CONTROL,
  shouldCountClick,
} from './lib/redirect-helper.js';
import {
  extractReportedCode,
  isValidAbuseReason,
  renderReportAbuseHtml,
} from './lib/report-abuse.js';
import {isReservedCode} from './lib/reserved-codes.js';
import {getSecurityHeaders} from './lib/security-headers.js';
import {
  createShortLink,
  isValidCustomCode,
  isValidHttpUrl,
  isValidShortCode,
  ShortenError,
} from './lib/shorten.js';
import {getTrustProxyHops, resolveExpressClientIp} from './lib/trust-proxy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST?.trim() || '127.0.0.1';

// Single-segment paths that belong to Vite dev internals or static files — skip
// DB lookup and let static/Vite middleware handle them.
function isShortCodeCandidate(segment: string): boolean {
  if (isReservedCode(segment)) return false;
  if (segment === 'src' || segment === 'assets' || segment === 'node_modules') return false;
  if (segment.startsWith('@')) return false; // Vite dev client paths (@vite, @react-refresh, ...)
  if (segment.includes('.')) return false; // static files (robots.txt, anything.ext)
  return true;
}

function resolveBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
}

function sendNotFound(res: Response): void {
  res.set(NOT_FOUND_HEADERS);
  res.status(404).send(NOT_FOUND_HTML);
}

function wantsJson(req: Request): boolean {
  const accept = String(req.headers.accept ?? '');
  const contentType = String(req.headers['content-type'] ?? '');
  return (
    contentType.includes('application/json') ||
    (accept.includes('application/json') && !accept.includes('text/html'))
  );
}

async function startServer(): Promise<void> {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', getTrustProxyHops());
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set(getSecurityHeaders(isProd));
    next();
  });
  app.use(express.json({limit: '100kb'}));
  app.use(express.urlencoded({extended: false, limit: '20kb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ok: true, service: 'ringkas'});
  });

  app.get('/api/stats', async (req: Request, res: Response) => {
    try {
      const limit = await checkStatsRateLimit(
        req.headers,
        process.env,
        resolveExpressClientIp(req),
      );
      res.set(rateLimitHeaders(limit));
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
  });

  app.get('/api/qr', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!code || !isValidShortCode(code)) {
      res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
      return;
    }
    const rawColor = typeof req.query.color === 'string' ? req.query.color.trim() : '';
    const darkColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#181613';
    const transparent = req.query.transparent === '1' || req.query.transparent === 'true';

    try {
      const shortUrl = `${resolveBaseUrl(req)}/${code}`;
      const svg = await QRCode.toString(shortUrl, {
        type: 'svg',
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: darkColor,
          light: transparent ? '#00000000' : '#FFFFFF',
        },
      });
      res
        .status(200)
        .set({
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
          'Content-Security-Policy': "default-src 'none'",
          'X-Content-Type-Options': 'nosniff',
          'X-Robots-Tag': 'noindex',
        })
        .send(svg);
    } catch (err) {
      console.error('QR generation failed:', err);
      res.status(500).json({ok: false, error: 'Gagal membuat kode QR.'});
    }
  });

  app.post('/api/shorten', async (req: Request, res: Response) => {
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

    const clientIp = resolveExpressClientIp(req);
    try {
      const limitDecision = await checkRateLimit(req.headers, process.env, clientIp);
      res.set(rateLimitHeaders(limitDecision));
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
  });

  app.get(['/report-abuse', '/api/report-abuse'], (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? extractReportedCode(req.query.code) : '';
    res
      .status(200)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'X-Robots-Tag': 'noindex',
        'Cache-Control': 'no-store',
      })
      .send(renderReportAbuseHtml({status: 'form', code}));
  });

  app.post('/api/report-abuse', async (req: Request, res: Response) => {
    const jsonMode = wantsJson(req);
    const clientIp = resolveExpressClientIp(req);

    try {
      const limit = await checkAbuseReportRateLimit(req.headers, process.env, clientIp);
      if (!limit.allowed) {
        const msg = rateLimitMessage(limit);
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        if (jsonMode) res.status(429).json({ok: false, error: msg});
        else res.status(429).type('html').send(renderReportAbuseHtml({status: 'error', message: msg}));
        return;
      }
    } catch (err) {
      console.error('Abuse report rate limit failed:', err);
      const msg = 'Laporan belum dapat diproses saat ini. Silakan coba lagi sebentar lagi.';
      if (jsonMode) res.status(500).json({ok: false, error: msg});
      else res.status(500).type('html').send(renderReportAbuseHtml({status: 'error', message: msg}));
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
      else res.status(400).type('html').send(renderReportAbuseHtml({status: 'error', message: msg, code: rawCode}));
      return;
    }

    if (!isValidAbuseReason(reason)) {
      const msg = 'Pilih jenis penyalahgunaan yang tersedia.';
      if (jsonMode) res.status(400).json({ok: false, error: msg});
      else res.status(400).type('html').send(renderReportAbuseHtml({status: 'error', message: msg, code}));
      return;
    }

    try {
      const reporterKey = hashClientKey(clientIp, 'abuse');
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
        res.status(201).type('html').send(renderReportAbuseHtml({status: 'success', message: okMsg}));
      }
    } catch (err) {
      console.error('Failed to store abuse report:', err);
      const msg = 'Laporan belum dapat disimpan saat ini. Silakan coba lagi.';
      if (jsonMode) res.status(500).json({ok: false, error: msg});
      else res.status(500).type('html').send(renderReportAbuseHtml({status: 'error', message: msg, code}));
    }
  });

  app.post('/api/unlock', async (req: Request, res: Response) => {
    const jsonMode = wantsJson(req);
    const body = (req.body || {}) as {code?: unknown; password?: unknown};
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const clientIp = resolveExpressClientIp(req);

    if (!code || !isValidShortCode(code)) {
      if (jsonMode) res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
      else sendNotFound(res);
      return;
    }

    try {
      const limit = await checkUnlockRateLimit(req.headers, process.env, clientIp);
      if (!limit.allowed) {
        const msg = rateLimitMessage(limit);
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        if (jsonMode) res.status(429).json({ok: false, error: msg});
        else res.status(429).set(NO_STORE_HTML_HEADERS).send(renderPasswordGateHtml({code, error: msg}));
        return;
      }
    } catch (err) {
      console.error('Unlock rate limit check failed:', err);
      const msg = 'Gagal memverifikasi kata sandi. Silakan coba lagi.';
      if (jsonMode) res.status(500).json({ok: false, error: msg});
      else res.status(500).set(NO_STORE_HTML_HEADERS).send(renderPasswordGateHtml({code, error: msg}));
      return;
    }

    if (!password || password.length > MAX_PASSWORD_LENGTH) {
      const msg = 'Masukkan kata sandi tautan yang valid.';
      if (jsonMode) res.status(400).json({ok: false, error: msg});
      else res.status(400).set(NO_STORE_HTML_HEADERS).send(renderPasswordGateHtml({code, error: msg}));
      return;
    }

    let link;
    try {
      link = await findLinkByCode(code);
    } catch (err) {
      console.error('Unlock lookup failed:', err);
      const msg = 'Gagal memuat tautan. Silakan coba lagi.';
      if (jsonMode) res.status(500).json({ok: false, error: msg});
      else res.status(500).set(NO_STORE_HTML_HEADERS).send(renderPasswordGateHtml({code, error: msg}));
      return;
    }

    if (!link) {
      if (jsonMode) res.status(404).json({ok: false, error: 'Tautan tidak ditemukan.'});
      else sendNotFound(res);
      return;
    }

    if (isLinkDisabled(link.disabledAt)) {
      if (jsonMode) res.status(451).json({ok: false, error: 'Tautan ini telah ditangguhkan.'});
      else res.status(451).set(NO_STORE_HTML_HEADERS).send(renderDisabledLinkHtml(link.code, link.disabledReason));
      return;
    }

    if (isLinkExpired(link.expiresAt)) {
      if (jsonMode) res.status(410).json({ok: false, error: 'Tautan ini sudah kedaluwarsa.'});
      else res.status(410).set(NO_STORE_HTML_HEADERS).send(renderExpiredLinkHtml(link.code));
      return;
    }

    if (link.passwordHash && !verifyLinkPassword(password, link.passwordHash)) {
      const msg = 'Kata sandi salah. Periksa kembali lalu coba lagi.';
      if (jsonMode) res.status(401).json({ok: false, error: msg});
      else res.status(401).set(NO_STORE_HTML_HEADERS).send(renderPasswordGateHtml({code: link.code, error: msg}));
      return;
    }

    if (shouldCountClick('GET', req.headers, link.code, clientIp)) {
      try {
        await incrementClicks(link.code);
      } catch (err) {
        console.error('Failed to increment clicks on unlock:', err);
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    if (jsonMode) res.status(200).json({ok: true, originalUrl: link.originalUrl});
    else res.redirect(303, link.originalUrl);
  });

  app.post('/api/admin-links', async (req: Request, res: Response) => {
    const secret = process.env.ADMIN_SECRET?.trim();
    if (!secret) {
      res.status(503).json({ok: false, error: 'Moderasi admin belum dikonfigurasi.'});
      return;
    }
    const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const candidate = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : '';
    const candBuf = Buffer.from(candidate);
    const secBuf = Buffer.from(secret);
    if (!auth.startsWith('Bearer ') || candBuf.length !== secBuf.length || !timingSafeEqual(candBuf, secBuf)) {
      res.status(401).json({ok: false, error: 'Tidak terotorisasi.'});
      return;
    }

    const body = (req.body || {}) as {code?: unknown; action?: unknown; reason?: unknown};
    const code = typeof body.code === 'string' ? body.code.trim().toLowerCase() : '';
    const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : '';

    if (!code || !isValidShortCode(code)) {
      res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
      return;
    }
    if (action !== 'disable' && action !== 'enable') {
      res.status(400).json({ok: false, error: 'Aksi harus berupa disable atau enable.'});
      return;
    }

    try {
      const updated =
        action === 'disable'
          ? await disableLink(code, reason || 'Dinonaktifkan oleh pengelola Ringkas.')
          : await enableLink(code);
      if (!updated) {
        res.status(404).json({ok: false, error: 'Tautan tidak ditemukan.'});
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ok: true, code, status: action === 'disable' ? 'disabled' : 'active'});
    } catch (err) {
      console.error('Admin link action failed:', err);
      res.status(500).json({ok: false, error: 'Gagal memperbarui status tautan.'});
    }
  });

  // Short-link redirect — checked before static/SPA handling so a real
  // Vite dev asset request is never shadowed by a DB lookup, and unknown
  // single-segment codes answer 404 just like Vercel production.
  app.all('/:code', async (req: Request, res: Response, next: NextFunction) => {
    const {code} = req.params;
    if (!isShortCodeCandidate(code)) {
      next();
      return;
    }

    if (!isAllowedRedirectMethod(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      res.status(405).send('Method not allowed.');
      return;
    }

    if (!isValidShortCode(code)) {
      sendNotFound(res);
      return;
    }

    let link;
    try {
      link = await findLinkByCode(code);
    } catch (err) {
      console.error('Redirect lookup failed:', err);
      res.status(500).send('Gagal memuat tautan. Silakan coba lagi.');
      return;
    }

    if (!link) {
      sendNotFound(res);
      return;
    }

    if (isLinkDisabled(link.disabledAt)) {
      res
        .status(451)
        .set(NO_STORE_HTML_HEADERS)
        .send(renderDisabledLinkHtml(link.code, link.disabledReason));
      return;
    }

    if (isLinkExpired(link.expiresAt)) {
      res.status(410).set(NO_STORE_HTML_HEADERS).send(renderExpiredLinkHtml(link.code));
      return;
    }

    if (link.passwordHash) {
      res.status(200).set(NO_STORE_HTML_HEADERS).send(renderPasswordGateHtml({code: link.code}));
      return;
    }

    if (shouldCountClick(req.method, req.headers, link.code, resolveExpressClientIp(req))) {
      try {
        await incrementClicks(link.code);
      } catch (err) {
        console.error('Failed to increment clicks:', err);
      }
    }

    let cacheControl = REDIRECT_CACHE_CONTROL;
    if (link.expiresAt) {
      const remainingSec = Math.floor((Date.parse(link.expiresAt) - Date.now()) / 1000);
      cacheControl =
        !Number.isFinite(remainingSec) || remainingSec < 5
          ? 'no-store'
          : `public, max-age=${Math.min(30, remainingSec)}, s-maxage=${Math.min(30, remainingSec)}`;
    }
    res.setHeader('Cache-Control', cacheControl);
    res.redirect(302, link.originalUrl);
  });

  let vite: ViteDevServer | undefined;

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, {index: false}));
  }

  app.get(['/', '/index.html'], async (req: Request, res: Response, next: NextFunction) => {
    try {
      const indexPath = isProd
        ? path.join(path.resolve(__dirname, 'dist'), 'index.html')
        : path.resolve(__dirname, 'index.html');
      if (isProd && !fs.existsSync(indexPath)) {
        res.status(404).send('Build output not found.');
        return;
      }
      const rawHtml = fs.readFileSync(indexPath, 'utf8');
      const html = isProd ? rawHtml : await vite!.transformIndexHtml(req.originalUrl, rawHtml);
      res.status(200).set({'Content-Type': 'text/html; charset=utf-8'}).end(html);
    } catch (err) {
      if (!isProd) vite!.ssrFixStacktrace(err as Error);
      next(err);
    }
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    sendNotFound(res);
  });

  app.listen(PORT, HOST, () => {
    console.log(`Ringkas server running at http://${HOST}:${PORT}`);
  });
}

void startServer();
