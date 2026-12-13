import type {VercelRequest, VercelResponse} from '@vercel/node';
import {findLinkByCode, incrementClicks} from '../lib/db.js';
import {
  isLinkDisabled,
  isLinkExpired,
  NO_STORE_HTML_HEADERS,
  renderDisabledLinkHtml,
  renderExpiredLinkHtml,
  renderPasswordGateHtml,
} from '../lib/link-security.js';
import {NOT_FOUND_HEADERS, NOT_FOUND_HTML} from '../lib/not-found.js';
import {
  isAllowedRedirectMethod,
  REDIRECT_CACHE_CONTROL,
  shouldCountClick,
} from '../lib/redirect-helper.js';
import {isValidShortCode} from '../lib/shorten.js';

const UNAVAILABLE_MESSAGE = 'Gagal memuat tautan. Silakan coba lagi.';

function sendHtmlPage(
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

function sendNotFound(res: VercelResponse): void {
  sendHtmlPage(res, 404, NOT_FOUND_HEADERS, NOT_FOUND_HTML);
}

function resolveRedirectCacheControl(expiresAt?: string | null): string {
  if (!expiresAt) return REDIRECT_CACHE_CONTROL;
  const remainingSec = Math.floor((Date.parse(expiresAt) - Date.now()) / 1000);
  if (!Number.isFinite(remainingSec) || remainingSec < 5) {
    return 'no-store';
  }
  const capped = Math.min(30, remainingSec);
  return `public, max-age=${capped}, s-maxage=${capped}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!isAllowedRedirectMethod(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).send('Method not allowed.');
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!code || !isValidShortCode(code)) {
    sendNotFound(res);
    return;
  }

  let link;
  try {
    link = await findLinkByCode(code);
  } catch (err) {
    console.error('Redirect lookup failed:', err);
    res.status(500).send(UNAVAILABLE_MESSAGE);
    return;
  }

  if (!link) {
    sendNotFound(res);
    return;
  }

  if (isLinkDisabled(link.disabledAt)) {
    sendHtmlPage(
      res,
      451,
      NO_STORE_HTML_HEADERS,
      renderDisabledLinkHtml(link.code, link.disabledReason),
    );
    return;
  }

  if (isLinkExpired(link.expiresAt)) {
    sendHtmlPage(res, 410, NO_STORE_HTML_HEADERS, renderExpiredLinkHtml(link.code));
    return;
  }

  if (link.passwordHash) {
    sendHtmlPage(res, 200, NO_STORE_HTML_HEADERS, renderPasswordGateHtml({code: link.code}));
    return;
  }

  if (shouldCountClick(req.method, req.headers ?? {}, link.code)) {
    try {
      await incrementClicks(link.code);
    } catch (err) {
      console.error('Failed to increment clicks:', err);
    }
  }

  res.setHeader('Cache-Control', resolveRedirectCacheControl(link.expiresAt));
  res.redirect(302, link.originalUrl);
}
