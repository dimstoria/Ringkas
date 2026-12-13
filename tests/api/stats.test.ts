import type {VercelRequest, VercelResponse} from '@vercel/node';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  findLinkByCode: vi.fn(),
}));

const rateLimit = vi.hoisted(() => ({
  checkStatsRateLimit: vi.fn(),
}));

vi.mock('../../lib/db.js', () => db);
vi.mock('../../lib/rate-limit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/rate-limit.js')>();
  return {...actual, checkStatsRateLimit: rateLimit.checkStatsRateLimit};
});

import handler from '../../api/stats.js';

interface FakeResponse {
  statusCode: number;
  body?: unknown;
  headers: Record<string, string | number>;
  status(code: number): FakeResponse;
  json(body: unknown): FakeResponse;
  setHeader(name: string, value: string | number): FakeResponse;
}

function createResponse(): FakeResponse {
  return {
    statusCode: 0,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
  };
}

function createRequest(code?: string): VercelRequest {
  return {
    method: 'GET',
    headers: {'x-forwarded-for': '203.0.113.7'},
    query: code === undefined ? {} : {code},
  } as unknown as VercelRequest;
}

describe('GET /api/stats', () => {
  beforeEach(() => {
    db.findLinkByCode.mockReset();
    rateLimit.checkStatsRateLimit.mockReset();
    rateLimit.checkStatsRateLimit.mockResolvedValue({
      allowed: true,
      limit: 60,
      remaining: 59,
      retryAfterSeconds: 60,
    });
  });

  it('returns 429 when stats rate limit is exceeded', async () => {
    rateLimit.checkStatsRateLimit.mockResolvedValue({
      allowed: false,
      limit: 60,
      remaining: 0,
      retryAfterSeconds: 45,
    });

    const res = createResponse();
    await handler(createRequest('abc12'), res as unknown as VercelResponse);

    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('45');
    expect(db.findLinkByCode).not.toHaveBeenCalled();
  });

  it('returns clicks without exposing createdAt and caches 404 briefly', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'abc12',
      originalUrl: 'https://example.com',
      clicks: 7,
      createdAt: '2026-12-12T10:00:00.000Z',
    });

    const okRes = createResponse();
    await handler(createRequest('abc12'), okRes as unknown as VercelResponse);
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body).toEqual({ok: true, code: 'abc12', clicks: 7});
    expect(okRes.headers['X-RateLimit-Remaining']).toBe('59');

    db.findLinkByCode.mockResolvedValue(null);
    const missRes = createResponse();
    await handler(createRequest('none1'), missRes as unknown as VercelResponse);
    expect(missRes.statusCode).toBe(404);
    expect(missRes.headers['Cache-Control']).toBe('public, max-age=30, s-maxage=30');
  });

  it('returns status, expiresAt, and hasPassword when detail=1 without leaking originalUrl', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'vip12',
      originalUrl: 'https://secret.example.com',
      clicks: 12,
      createdAt: '2026-12-12T10:00:00.000Z',
      expiresAt: '2099-01-01T00:00:00.000Z',
      passwordHash: 'scrypt$salt$hash',
      disabledAt: null,
    });

    const req = {
      method: 'GET',
      headers: {'x-forwarded-for': '203.0.113.7'},
      query: {code: 'vip12', detail: '1'},
    } as unknown as VercelRequest;
    const res = createResponse();
    await handler(req, res as unknown as VercelResponse);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      code: 'vip12',
      clicks: 12,
      status: 'active',
      expiresAt: '2099-01-01T00:00:00.000Z',
      hasPassword: true,
    });
    expect(JSON.stringify(res.body)).not.toContain('secret.example.com');
  });
});
