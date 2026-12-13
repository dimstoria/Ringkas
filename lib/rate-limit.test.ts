import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  getRateLimit: vi.fn(),
  incrementRateLimit: vi.fn(),
  cleanupExpiredRateLimits: vi.fn(),
  RATE_LIMIT_CLEANUP_BATCH_SIZE: 500,
  RATE_LIMIT_CLEANUP_MAX_ROWS: 5000,
}));

vi.mock('./db.js', () => db);

import {
  checkRateLimit,
  checkStatsRateLimit,
  evaluateRateLimit,
  getClientIp,
  getRateLimitConfig,
  hashClientKey,
  normalizeIp,
  peekRateLimit,
  RATE_LIMIT_CLEANUP_BATCH_SIZE,
  RATE_LIMIT_CLEANUP_MAX_ROWS,
  rateLimitCleanupAgeSeconds,
  rateLimitMessage,
} from './rate-limit.js';

describe('normalizeIp', () => {
  it('trims addresses and drops IPv4 ports', () => {
    expect(normalizeIp(' 203.0.113.7 ')).toBe('203.0.113.7');
    expect(normalizeIp('203.0.113.7:51234')).toBe('203.0.113.7');
  });

  it('unwraps bracketed IPv6 and lowercases it', () => {
    expect(normalizeIp('[2001:DB8::1]')).toBe('2001:db8::1');
    expect(normalizeIp('[2001:DB8::1]:443')).toBe('2001:db8::1');
  });

  it('unmaps IPv4-mapped IPv6 addresses', () => {
    expect(normalizeIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIp('[::FFFF:203.0.113.7]:443')).toBe('203.0.113.7');
    expect(normalizeIp('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('unifies long and hex IPv4-mapped IPv6 spellings', () => {
    expect(normalizeIp('0:0:0:0:0:ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIp('0000:0000:0000:0000:0000:FFFF:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIp('::ffff:7f00:1')).toBe('127.0.0.1');
    expect(normalizeIp('::ffff:7f00:0001')).toBe('127.0.0.1');
    expect(normalizeIp('0:0:0:0:0:ffff:7f00:1')).toBe('127.0.0.1');
    expect(normalizeIp('[::FFFF:7F00:1]:443')).toBe('127.0.0.1');
    expect(normalizeIp('[0:0:0:0:0:ffff:7f00:0001]')).toBe('127.0.0.1');
    expect(hashClientKey('::ffff:7f00:1')).toBe(hashClientKey('127.0.0.1'));
  });

  it('does not unmap IPv6 addresses outside the IPv4-mapped prefix', () => {
    expect(normalizeIp('::fffe:7f00:1')).toBe('::fffe:7f00:1');
    expect(normalizeIp('0:0:0:0:0:fffe:127.0.0.1')).toBe('0:0:0:0:0:fffe:127.0.0.1');
    expect(normalizeIp('64:ff9b::7f00:1')).toBe('64:ff9b::7f00:1');
    expect(normalizeIp('2001:db8::1')).toBe('2001:db8::1');
  });

  it('falls back to unknown for empty values', () => {
    expect(normalizeIp('')).toBe('unknown');
    expect(normalizeIp(undefined)).toBe('unknown');
  });
});

describe('getClientIp', () => {
  it('prefers x-vercel-forwarded-for and x-real-ip over x-forwarded-for', () => {
    expect(
      getClientIp({
        'x-vercel-forwarded-for': '198.51.100.10, 10.0.0.1',
        'x-real-ip': '198.51.100.4',
        'x-forwarded-for': '203.0.113.99',
      }),
    ).toBe('198.51.100.10');
    expect(
      getClientIp({
        'x-real-ip': '198.51.100.4',
        'x-forwarded-for': '203.0.113.99',
      }),
    ).toBe('198.51.100.4');
  });

  it('uses the first x-forwarded-for entry when trusted headers are absent', () => {
    expect(getClientIp({'x-forwarded-for': '198.51.100.2, 10.0.0.1'})).toBe('198.51.100.2');
    expect(getClientIp({'x-forwarded-for': ['198.51.100.3', '10.0.0.2']})).toBe('198.51.100.3');
  });

  it('falls back to unknown when no IP header is present', () => {
    expect(getClientIp({})).toBe('unknown');
  });
});

describe('rate limit cleanup bounds', () => {
  it('caps each cleanup run at 500 rows per batch and 5000 rows total', () => {
    expect(RATE_LIMIT_CLEANUP_BATCH_SIZE).toBe(500);
    expect(RATE_LIMIT_CLEANUP_MAX_ROWS).toBe(5000);
  });

  it('keeps rows for at least 24 hours, or twice the window when longer', () => {
    expect(rateLimitCleanupAgeSeconds(600)).toBe(86_400);
    expect(rateLimitCleanupAgeSeconds(43_200)).toBe(86_400);
    expect(rateLimitCleanupAgeSeconds(50_000)).toBe(100_000);
  });
});

describe('hashClientKey', () => {
  it('hashes the normalized IP with SHA-256 and never returns the raw IP', () => {
    const hash = hashClientKey('203.0.113.7');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain('203.0.113.7');
    expect(hashClientKey(' 203.0.113.7 ')).toBe(hash);
  });
});

describe('getRateLimitConfig', () => {
  it('uses 20 requests per 10 minutes by default', () => {
    expect(getRateLimitConfig({})).toEqual({max: 20, windowSeconds: 600});
  });

  it('reads overrides from env and ignores invalid values', () => {
    expect(
      getRateLimitConfig({RATE_LIMIT_MAX: '25', RATE_LIMIT_WINDOW_MINUTES: '2'}),
    ).toEqual({max: 25, windowSeconds: 120});
    expect(
      getRateLimitConfig({RATE_LIMIT_MAX: '0', RATE_LIMIT_WINDOW_MINUTES: 'abc'}),
    ).toEqual({max: 20, windowSeconds: 600});
  });

  it('clamps a fractional max of 0.5 up to one request instead of zero', () => {
    expect(getRateLimitConfig({RATE_LIMIT_MAX: '0.5'})).toEqual({max: 1, windowSeconds: 600});
  });
});

describe('evaluateRateLimit', () => {
  const windowStart = new Date('2026-12-12T10:00:00.000Z');
  const now = windowStart.getTime() + 60_000;

  it('allows requests up to the limit', () => {
    expect(evaluateRateLimit(10, windowStart, 600, 10, now)).toEqual({
      allowed: true,
      limit: 10,
      remaining: 0,
      retryAfterSeconds: 540,
    });
  });

  it('blocks requests over the limit and reports a retry window', () => {
    const decision = evaluateRateLimit(11, windowStart, 600, 10, now);
    expect(decision.allowed).toBe(false);
    expect(decision.remaining).toBe(0);
    expect(decision.retryAfterSeconds).toBe(540);
  });

  it('never returns a retry window below one second', () => {
    const decision = evaluateRateLimit(11, windowStart, 600, 10, windowStart.getTime() + 600_000);
    expect(decision.retryAfterSeconds).toBe(1);
  });
});

describe('rateLimitMessage', () => {
  it('writes a short Indonesian message', () => {
    expect(
      rateLimitMessage({allowed: false, limit: 10, remaining: 0, retryAfterSeconds: 300}),
    ).toBe('Terlalu banyak permintaan. Coba lagi dalam 5 menit.');
    expect(
      rateLimitMessage({allowed: false, limit: 10, remaining: 0, retryAfterSeconds: 20}),
    ).toBe('Terlalu banyak permintaan. Coba lagi dalam 20 detik.');
  });
});

describe('checkRateLimit', () => {
  beforeEach(() => {
    db.incrementRateLimit.mockReset();
    db.cleanupExpiredRateLimits.mockReset();
    db.cleanupExpiredRateLimits.mockResolvedValue(0);
  });

  it('stores only a hashed IP and applies the configured limit', async () => {
    db.incrementRateLimit.mockResolvedValue({
      count: 3,
      windowStart: new Date('2026-12-12T10:00:00.000Z'),
    });

    const decision = await checkRateLimit(
      {'x-forwarded-for': '203.0.113.9'},
      {RATE_LIMIT_MAX: '5', RATE_LIMIT_WINDOW_MINUTES: '1'},
    );

    const [clientKey, windowSeconds] = db.incrementRateLimit.mock.calls[0];
    expect(clientKey).toBe(hashClientKey('203.0.113.9'));
    expect(clientKey).not.toContain('203.0.113.9');
    expect(windowSeconds).toBe(60);
    expect(decision.allowed).toBe(true);
    expect(decision.remaining).toBe(2);
    expect(db.cleanupExpiredRateLimits).not.toHaveBeenCalled();
  });

  it('prefers an explicit client IP from the local Express server', async () => {
    db.incrementRateLimit.mockResolvedValue({
      count: 1,
      windowStart: new Date('2026-12-12T10:00:00.000Z'),
    });

    await checkRateLimit({'x-forwarded-for': '203.0.113.99'}, {}, '::ffff:198.51.100.7');
    await checkRateLimit({'x-forwarded-for': '203.0.113.99'}, {}, '::ffff:198.51.100.7');

    expect(db.incrementRateLimit.mock.calls[0][0]).toBe(hashClientKey('198.51.100.7'));
    expect(db.incrementRateLimit.mock.calls[0][0]).not.toBe(hashClientKey('203.0.113.99'));
    expect(db.incrementRateLimit.mock.calls[1][0]).toBe(hashClientKey('198.51.100.7'));
    expect(db.cleanupExpiredRateLimits).not.toHaveBeenCalled();
  });


  it('propagates database errors so the caller can answer with a server error', async () => {
    db.incrementRateLimit.mockRejectedValue(new Error('db down'));
    await expect(checkRateLimit({'x-real-ip': '203.0.113.10'}, {})).rejects.toThrow('db down');
  });

  it('isolates stats rate limit keys from shorten rate limit keys', async () => {
    db.incrementRateLimit.mockResolvedValue({
      count: 1,
      windowStart: new Date('2026-12-12T10:00:00.000Z'),
    });

    await checkStatsRateLimit({'x-forwarded-for': '203.0.113.9'}, {});
    const [statsKey, windowSeconds] = db.incrementRateLimit.mock.calls[0];
    expect(statsKey).not.toBe(hashClientKey('203.0.113.9'));
    expect(statsKey).toBe(hashClientKey('203.0.113.9', 'stats'));
    expect(windowSeconds).toBe(60);
  });

  it('peeks without incrementing and blocks when already at max', async () => {
    db.getRateLimit.mockResolvedValue({
      count: 20,
      windowStart: new Date('2026-12-12T10:00:00.000Z'),
    });

    const decision = await peekRateLimit({'x-forwarded-for': '203.0.113.9'}, {});
    expect(decision.allowed).toBe(false);
    expect(db.incrementRateLimit).not.toHaveBeenCalled();
  });
});
