import {createHash} from 'node:crypto';
import {
  getRateLimit,
  incrementRateLimit,
  RATE_LIMIT_CLEANUP_BATCH_SIZE,
  RATE_LIMIT_CLEANUP_MAX_ROWS,
} from './db.js';

export const DEFAULT_RATE_LIMIT_MAX = 20;
export const DEFAULT_RATE_LIMIT_WINDOW_MINUTES = 10;
export const DEFAULT_STATS_RATE_LIMIT_MAX = 60;
export const DEFAULT_STATS_RATE_LIMIT_WINDOW_MINUTES = 1;
export const RATE_LIMIT_MIN_ROW_AGE_SECONDS = 24 * 60 * 60;
export {RATE_LIMIT_CLEANUP_BATCH_SIZE, RATE_LIMIT_CLEANUP_MAX_ROWS};

export type HeaderBag = Record<string, string | string[] | undefined>;

export interface RateLimitConfig {
  max: number;
  windowSeconds: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

function positiveNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function getRateLimitConfig(
  env: NodeJS.ProcessEnv = process.env,
  overrides: Partial<RateLimitConfig> = {},
): RateLimitConfig {
  const max = positiveNumber(env.RATE_LIMIT_MAX);
  const windowMinutes = positiveNumber(env.RATE_LIMIT_WINDOW_MINUTES);
  return {
    max: overrides.max ?? (max === null ? DEFAULT_RATE_LIMIT_MAX : Math.max(1, Math.floor(max))),
    windowSeconds:
      overrides.windowSeconds ??
      (windowMinutes === null
        ? DEFAULT_RATE_LIMIT_WINDOW_MINUTES * 60
        : Math.max(1, Math.round(windowMinutes * 60))),
  };
}

export function getStatsRateLimitConfig(env: NodeJS.ProcessEnv = process.env): RateLimitConfig {
  const max = positiveNumber(env.STATS_RATE_LIMIT_MAX);
  const windowMinutes = positiveNumber(env.STATS_RATE_LIMIT_WINDOW_MINUTES);
  return {
    max:
      max === null ? DEFAULT_STATS_RATE_LIMIT_MAX : Math.max(1, Math.floor(max)),
    windowSeconds:
      windowMinutes === null
        ? DEFAULT_STATS_RATE_LIMIT_WINDOW_MINUTES * 60
        : Math.max(1, Math.round(windowMinutes * 60)),
  };
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(decision.limit),
    'X-RateLimit-Remaining': String(decision.remaining),
  };
}

export function normalizeIp(raw: string | undefined | null): string {
  let value = (raw ?? '').trim();
  if (!value) return 'unknown';

  if (value.startsWith('[')) {
    const closingBracket = value.indexOf(']');
    if (closingBracket > 0) value = value.slice(1, closingBracket);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(value)) {
    value = value.slice(0, value.lastIndexOf(':'));
  }

  value = value.toLowerCase();
  return unmapIpv4MappedIpv6(value) ?? (value || 'unknown');
}

function parseIpv4Groups(value: string): [number, number] | null {
  const octets = value.split('.');
  if (octets.length !== 4 || octets.some((octet) => !/^\d{1,3}$/.test(octet))) return null;

  const numbers = octets.map(Number);
  if (numbers.some((octet) => octet > 255)) return null;
  return [numbers[0] * 256 + numbers[1], numbers[2] * 256 + numbers[3]];
}

function expandIpv6Groups(value: string): number[] | null {
  let expanded = value;

  if (expanded.includes('.')) {
    const separatorIndex = expanded.lastIndexOf(':');
    if (separatorIndex < 0) return null;
    const ipv4Groups = parseIpv4Groups(expanded.slice(separatorIndex + 1));
    if (!ipv4Groups) return null;
    expanded = `${expanded.slice(0, separatorIndex + 1)}${ipv4Groups[0].toString(16)}:${ipv4Groups[1].toString(16)}`;
  }

  const compressionParts = expanded.split('::');
  if (compressionParts.length > 2) return null;

  const parseGroups = (part: string): number[] | null => {
    if (!part) return [];
    const groups: number[] = [];
    for (const group of part.split(':')) {
      if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
      groups.push(Number.parseInt(group, 16));
    }
    return groups;
  };

  if (compressionParts.length === 2) {
    const left = parseGroups(compressionParts[0]);
    const right = parseGroups(compressionParts[1]);
    if (!left || !right) return null;

    const missing = 8 - left.length - right.length;
    if (missing < 0) return null;
    return [...left, ...Array<number>(missing).fill(0), ...right];
  }

  const groups = parseGroups(expanded);
  return groups && groups.length === 8 ? groups : null;
}

function unmapIpv4MappedIpv6(value: string): string | null {
  if (!value.includes(':')) return null;

  const groups = expandIpv6Groups(value);
  if (!groups) return null;
  if (groups.slice(0, 5).some((group) => group !== 0) || groups[5] !== 0xffff) return null;

  const high = groups[6];
  const low = groups[7];
  return `${Math.floor(high / 256)}.${high % 256}.${Math.floor(low / 256)}.${low % 256}`;
}

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function getClientIp(headers: HeaderBag): string {
  const vercelForwarded = firstHeaderValue(headers['x-vercel-forwarded-for']);
  const vercelIp = vercelForwarded?.split(',')[0];
  if (vercelIp?.trim()) return normalizeIp(vercelIp);

  const realIp = firstHeaderValue(headers['x-real-ip']);
  if (realIp?.trim()) return normalizeIp(realIp);

  const forwarded = firstHeaderValue(headers['x-forwarded-for']);
  const forwardedIp = forwarded?.split(',')[0];
  if (forwardedIp?.trim()) return normalizeIp(forwardedIp);

  return 'unknown';
}

export function hashClientKey(ip: string, scope?: string): string {
  const normalized = normalizeIp(ip);
  const input = scope && scope !== 'shorten' ? `${scope}:${normalized}` : normalized;
  return createHash('sha256').update(input).digest('hex');
}

export function evaluateRateLimit(
  count: number,
  windowStart: Date | string,
  windowSeconds: number,
  max: number,
  nowMs = Date.now(),
): RateLimitDecision {
  const startMs = windowStart instanceof Date ? windowStart.getTime() : Date.parse(windowStart);
  const secondsLeft = Number.isFinite(startMs)
    ? Math.ceil((startMs + windowSeconds * 1000 - nowMs) / 1000)
    : windowSeconds;

  return {
    allowed: count <= max,
    limit: max,
    remaining: Math.max(0, max - count),
    retryAfterSeconds: Math.max(1, secondsLeft),
  };
}

export function rateLimitMessage(decision: RateLimitDecision): string {
  const seconds = Math.max(1, Math.ceil(decision.retryAfterSeconds));
  const wait = seconds < 60 ? `${seconds} detik` : `${Math.ceil(seconds / 60)} menit`;
  return `Terlalu banyak permintaan. Coba lagi dalam ${wait}.`;
}

export function rateLimitCleanupAgeSeconds(windowSeconds: number): number {
  return Math.max(RATE_LIMIT_MIN_ROW_AGE_SECONDS, windowSeconds * 2);
}

export async function peekRateLimit(
  headers: HeaderBag,
  env: NodeJS.ProcessEnv = process.env,
  clientIp?: string,
  overrides: Partial<RateLimitConfig> = {},
  scope?: string,
): Promise<RateLimitDecision> {
  const config = getRateLimitConfig(env, overrides);
  const ip = clientIp?.trim() ? clientIp : getClientIp(headers);
  const clientKey = hashClientKey(ip, scope);
  const record = await getRateLimit(clientKey, config.windowSeconds);
  if (!record) {
    return {
      allowed: true,
      limit: config.max,
      remaining: config.max,
      retryAfterSeconds: config.windowSeconds,
    };
  }
  if (record.count >= config.max) {
    return evaluateRateLimit(record.count + 1, record.windowStart, config.windowSeconds, config.max);
  }
  return evaluateRateLimit(record.count, record.windowStart, config.windowSeconds, config.max);
}

export async function checkRateLimit(
  headers: HeaderBag,
  env: NodeJS.ProcessEnv = process.env,
  clientIp?: string,
  overrides: Partial<RateLimitConfig> = {},
  scope?: string,
): Promise<RateLimitDecision> {
  const config = getRateLimitConfig(env, overrides);
  const ip = clientIp?.trim() ? clientIp : getClientIp(headers);
  const clientKey = hashClientKey(ip, scope);
  const record = await incrementRateLimit(clientKey, config.windowSeconds);
  return evaluateRateLimit(record.count, record.windowStart, config.windowSeconds, config.max);
}

export async function checkStatsRateLimit(
  headers: HeaderBag,
  env: NodeJS.ProcessEnv = process.env,
  clientIp?: string,
): Promise<RateLimitDecision> {
  return checkRateLimit(headers, env, clientIp, getStatsRateLimitConfig(env), 'stats');
}

export async function checkAbuseReportRateLimit(
  headers: HeaderBag,
  env: NodeJS.ProcessEnv = process.env,
  clientIp?: string,
): Promise<RateLimitDecision> {
  return checkRateLimit(headers, env, clientIp, {max: 5, windowSeconds: 600}, 'abuse');
}

export async function checkUnlockRateLimit(
  headers: HeaderBag,
  env: NodeJS.ProcessEnv = process.env,
  clientIp?: string,
): Promise<RateLimitDecision> {
  return checkRateLimit(headers, env, clientIp, {max: 10, windowSeconds: 300}, 'unlock');
}
