import {getClientIp, hashClientKey, type HeaderBag} from './rate-limit.js';

const BOT_UA_PATTERN =
  /bot\b|crawler|spider|whatsapp|telegram|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|linkedinbot|pinterest|skypeuripreview|applebot|bingpreview|embedly|quora link preview|headlesschrome|lighthouse|pagespeed|uptimerobot|pingdom|datadog|statuscake|curl\/|wget\/|python-requests|python-urllib|go-http-client|axios\/|node-fetch|undici|httpclient|java\/|postmanruntime|insomnia|ahrefs|semrush|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|anthropic-ai|oai-searchbot/i;

const DEDUPE_WINDOW_MS = 10_000;
const DEDUPE_MAX_ENTRIES = 2_000;
const recentClicks = new Map<string, number>();

function firstHeader(headers: HeaderBag, name: string): string {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? '';
  return typeof raw === 'string' ? raw : '';
}

export function isBotOrPrefetchRequest(headers: HeaderBag): boolean {
  const purpose = [
    firstHeader(headers, 'sec-purpose'),
    firstHeader(headers, 'purpose'),
    firstHeader(headers, 'x-purpose'),
    firstHeader(headers, 'x-moz'),
  ]
    .join(' ')
    .toLowerCase();

  if (purpose.includes('prefetch') || purpose.includes('preview') || purpose.includes('prerender')) {
    return true;
  }

  const ua = firstHeader(headers, 'user-agent').trim();
  if (!ua) return false;
  return BOT_UA_PATTERN.test(ua);
}

export function isAllowedRedirectMethod(method: string | undefined): boolean {
  const upper = (method || 'GET').toUpperCase();
  return upper === 'GET' || upper === 'HEAD';
}

export function shouldCountClick(
  method: string | undefined,
  headers: HeaderBag,
  code: string,
  clientIp?: string,
  nowMs = Date.now(),
): boolean {
  const upper = (method || 'GET').toUpperCase();
  if (upper !== 'GET') return false;
  if (isBotOrPrefetchRequest(headers)) return false;

  const ip = clientIp?.trim() ? clientIp : getClientIp(headers);
  const key = `${hashClientKey(ip, 'click')}:${code.toLowerCase()}`;
  const lastSeen = recentClicks.get(key);
  if (lastSeen !== undefined && nowMs - lastSeen < DEDUPE_WINDOW_MS) {
    return false;
  }

  if (recentClicks.size >= DEDUPE_MAX_ENTRIES) {
    for (const [entryKey, timestamp] of recentClicks) {
      if (nowMs - timestamp >= DEDUPE_WINDOW_MS || recentClicks.size >= DEDUPE_MAX_ENTRIES) {
        recentClicks.delete(entryKey);
      }
      if (recentClicks.size < DEDUPE_MAX_ENTRIES) break;
    }
  }
  recentClicks.set(key, nowMs);
  return true;
}

export function resetClickDedupe(): void {
  recentClicks.clear();
}

// Redirect yang dilayani cache CDN/browser tidak pernah sampai ke server,
// jadi kliknya tidak tercatat dan penangguhan tautan terlambat berlaku.
export const REDIRECT_CACHE_CONTROL = 'no-store';
