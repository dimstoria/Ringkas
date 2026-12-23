import {describe, expect, it, vi} from 'vitest';
import {
  copyFullShortUrl,
  formatDisplayShortUrl,
  formatFullShortUrl,
  formatRelativeTimeId,
  isValidClientAlias,
  resolveShortUrl,
  validateShortenInput,
} from './links.js';

describe('clipboard copy behaviour', () => {
  function fakeClipboard() {
    return {writeText: vi.fn().mockResolvedValue(undefined)};
  }

  it('copies the complete https:// URL so every app links it', async () => {
    const clipboard = fakeClipboard();

    const copied = await copyFullShortUrl('https://rks.biz.id/abc12', clipboard);

    expect(clipboard.writeText).toHaveBeenCalledWith('https://rks.biz.id/abc12');
    expect(copied).toBe('https://rks.biz.id/abc12');
  });

  it('QR/open targets stay on the full https:// URL', () => {
    expect(formatFullShortUrl('rks.biz.id/abc12')).toBe('https://rks.biz.id/abc12');
    expect(formatFullShortUrl('https://ringkas.example/abc12')).toBe(
      'https://ringkas.example/abc12',
    );
  });

  it('propagates clipboard failures to the caller', async () => {
    const clipboard = {writeText: vi.fn().mockRejectedValue(new Error('denied'))};
    await expect(copyFullShortUrl('https://rks.biz.id/abc12', clipboard)).rejects.toThrow(
      'denied',
    );
  });
});

describe('short URL formatting', () => {
  it('strips the protocol for display and keeps a full URL for copy/open', () => {
    expect(formatDisplayShortUrl('https://rks.biz.id/menu-kopisusu')).toBe(
      'rks.biz.id/menu-kopisusu',
    );
    expect(formatFullShortUrl('https://rks.biz.id/menu-kopisusu')).toBe(
      'https://rks.biz.id/menu-kopisusu',
    );
    expect(formatDisplayShortUrl('http://localhost:3000/abc12')).toBe('localhost:3000/abc12');
    expect(formatFullShortUrl('rks.biz.id/abc12')).toBe('https://rks.biz.id/abc12');
  });
});

describe('resolveShortUrl', () => {
  it('prefers the shortUrl returned by the API, including a custom domain', () => {
    expect(
      resolveShortUrl('abc12', 'https://ringkas.example/abc12', 'https://rks.biz.id'),
    ).toBe('https://ringkas.example/abc12');
  });

  it('falls back to the current origin for old history items or invalid values', () => {
    expect(resolveShortUrl('abc12', undefined, 'https://rks.biz.id')).toBe(
      'https://rks.biz.id/abc12',
    );
    expect(resolveShortUrl('abc12', '', 'https://mirror.example/')).toBe(
      'https://mirror.example/abc12',
    );
    expect(resolveShortUrl('abc12', 'javascript:alert(1)', 'https://rks.biz.id')).toBe(
      'https://rks.biz.id/abc12',
    );
  });

  it('uses the public domain as a safe fallback outside the browser', () => {
    expect(resolveShortUrl('abc12')).toBe('https://rks.biz.id/abc12');
  });
});

describe('isValidClientAlias', () => {
  it('rejects reserved asset names such as the favicon and logo lockup', () => {
    expect(isValidClientAlias('favicon.svg')).toBe(false);
    expect(isValidClientAlias('logo-ringkas-lockup.png')).toBe(false);
    expect(isValidClientAlias('favicon.ico')).toBe(false);
    expect(isValidClientAlias('promo-kopi')).toBe(true);
  });
});

describe('validateShortenInput', () => {
  it('returns Indonesian inline error when URL is empty', () => {
    expect(validateShortenInput('   ')).toBe(
      'Tempel tautan yang ingin diringkas terlebih dahulu.',
    );
  });

  it('returns error when URL is not http or https', () => {
    expect(validateShortenInput('example.com')).toBe(
      'Masukkan alamat URL lengkap yang diawali https:// atau http://.',
    );
    expect(validateShortenInput('javascript:alert(1)')).toBe(
      'Masukkan alamat URL lengkap yang diawali https:// atau http://.',
    );
  });

  it('returns error when custom alias is invalid or reserved', () => {
    const expected =
      'Alias harus berisi 3-32 karakter berupa huruf, angka, tanda hubung (-), atau garis bawah (_), dan bukan kata sistem.';
    expect(validateShortenInput('https://example.com', 'ab')).toBe(expected);
    expect(validateShortenInput('https://example.com', 'pakai spasi')).toBe(expected);
    expect(validateShortenInput('https://example.com', 'api')).toBe(expected);
  });

  it('returns null for valid URL and optional valid alias', () => {
    expect(validateShortenInput('https://docs.google.com/document/d/123')).toBeNull();
    expect(validateShortenInput('http://example.com', 'jadwal-acara_26')).toBeNull();
  });
});

describe('formatRelativeTimeId', () => {
  it('formats recent timestamps in Indonesian', () => {
    const now = Date.parse('2026-12-11T10:00:00.000Z');
    expect(formatRelativeTimeId('2026-12-11T09:59:30.000Z', now)).toBe('Baru saja');
    expect(formatRelativeTimeId('2026-12-11T09:45:00.000Z', now)).toBe('15 mnt lalu');
    expect(formatRelativeTimeId('2026-12-11T07:00:00.000Z', now)).toBe('3 jam lalu');
    expect(formatRelativeTimeId('2026-12-09T10:00:00.000Z', now)).toBe('2 hari lalu');
  });
});
