import 'dotenv/config';
import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {ViteDevServer} from 'vite';
import {checkUrlAbuse} from './lib/abuse.js';
import {findLinkByCode, incrementClicks, insertAbuseReport} from './lib/db.js';
import {NOT_FOUND_HEADERS, NOT_FOUND_HTML} from './lib/not-found.js';
import {
  checkAbuseReportRateLimit,
  checkRateLimit,
  checkStatsRateLimit,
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

  app.post('/api/shorten', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {url?: unknown; customCode?: unknown};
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
      const link = await createShortLink(url, customCodeRaw || undefined);

      const baseUrl = resolveBaseUrl(req);
      res.status(201).json({
        ok: true,
        code: link.code,
        originalUrl: link.originalUrl,
        shortUrl: `${baseUrl}/${link.code}`,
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
      await insertAbuseReport(code, reason, details, reporterKey);
      const okMsg = `Laporan untuk rks.biz.id/${code} diterima. Terima kasih sudah membantu menjaga Ringkas tetap aman.`;
      if (jsonMode) res.status(201).json({ok: true, message: okMsg});
      else res.status(201).type('html').send(renderReportAbuseHtml({status: 'success', message: okMsg}));
    } catch (err) {
      console.error('Failed to store abuse report:', err);
      const msg = 'Laporan belum dapat disimpan saat ini. Silakan coba lagi.';
      if (jsonMode) res.status(500).json({ok: false, error: msg});
      else res.status(500).type('html').send(renderReportAbuseHtml({status: 'error', message: msg, code}));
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

    if (shouldCountClick(req.method, req.headers, link.code, resolveExpressClientIp(req))) {
      try {
        await incrementClicks(link.code);
      } catch (err) {
        console.error('Failed to increment clicks:', err);
      }
    }

    res.setHeader('Cache-Control', REDIRECT_CACHE_CONTROL);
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
