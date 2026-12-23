import {customAlphabet} from 'nanoid';
import {insertLink, type InsertLinkOptions, type LinkRecord} from './db.js';
import {normalizeIp} from './rate-limit.js';
import {isReservedCode} from './reserved-codes.js';

const CODE_LENGTH = 5;
const MAX_ATTEMPTS = 5;
// Hanya huruf kecil dan angka, supaya kode acak tidak diawali - atau _.
const generateCode = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', CODE_LENGTH);
export const MAX_URL_LENGTH = 2048;

export class ShortenError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) return false;
  const [a, b, c, d] = parts.map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return false;

  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateOrLocalHost(rawHostname: string): boolean {
  const host = normalizeIp(rawHostname).replace(/\.+$/, '');
  if (!host || host === 'unknown') return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (isPrivateIpv4(host)) return true;
  if (host === '::' || host === '::1') return true;
  if (host.startsWith('fe80:') || /^f[cd][0-9a-f]{2}:/.test(host)) return true;
  return false;
}

function isSelfHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/\.+$/, '');
  const selfDomains = ['rks.biz.id'];
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      const appHost = new URL(appUrl).hostname.toLowerCase().replace(/\.+$/, '');
      if (appHost && !selfDomains.includes(appHost)) {
        selfDomains.push(appHost);
      }
    } catch {
      // Ignore malformed APP_URL.
    }
  }
  return selfDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function isValidHttpUrl(value: string): boolean {
  if (!value || value.length > MAX_URL_LENGTH) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (isPrivateOrLocalHost(parsed.hostname)) return false;
    if (isSelfHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isValidShortCode(code: string): boolean {
  return /^[a-zA-Z0-9_-]{3,32}$/.test(code) && !isReservedCode(code);
}

export function isValidCustomCode(code: string): boolean {
  return isValidShortCode(code);
}

function isUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'code' in err && err.code === '23505');
}

export async function createShortLink(
  originalUrl: string,
  customCode?: string,
  options?: InsertLinkOptions,
): Promise<LinkRecord> {
  const hasOptions = Boolean(options?.expiresAt || options?.passwordHash);
  const saveLink = (code: string) =>
    hasOptions ? insertLink(code, originalUrl, options) : insertLink(code, originalUrl);

  if (customCode) {
    if (!isValidCustomCode(customCode)) {
      throw new ShortenError(
        'Alias harus berisi 3-32 karakter berupa huruf, angka, tanda hubung (-), atau garis bawah (_), dan bukan kata sistem.',
        400,
      );
    }
    try {
      return await saveLink(customCode.toLowerCase());
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ShortenError(
          'Alias tersebut sudah dipakai tautan lain. Coba tulis variasi nama yang berbeda.',
          409,
        );
      }
      throw err;
    }
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const code = generateCode();
    if (isReservedCode(code)) continue;
    try {
      return await saveLink(code);
    } catch (err) {
      if (isUniqueViolation(err)) continue;
      throw err;
    }
  }
  throw new ShortenError('Gagal membuat kode unik, coba lagi.', 500);
}
