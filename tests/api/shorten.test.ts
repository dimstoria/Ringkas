import type {VercelRequest, VercelResponse} from '@vercel/node';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const rateLimit = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
}));

const abuse = vi.hoisted(() => ({
  checkUrlAbuse: vi.fn(),
}));

const shorten = vi.hoisted(() => {
  class ShortenError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  }
  return {
    ShortenError,
    createShortLink: vi.fn(),
    isValidHttpUrl: vi.fn(),
    isValidCustomCode: vi.fn(),
  };
});

vi.mock('../../lib/rate-limit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/rate-limit.js')>();
  return {
    ...actual,
    checkRateLimit: rateLimit.checkRateLimit,
  };
});
vi.mock('../../lib/abuse.js', () => abuse);
vi.mock('../../lib/shorten.js', () => shorten);

import handler from '../../api/shorten.js';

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

function createRequest(body: unknown, headers: Record<string, string> = {}): VercelRequest {
  return {method: 'POST', body, headers} as unknown as VercelRequest;
}

const LINK = {
  code: 'abc12',
  originalUrl: 'https://example.com/tujuan',
  clicks: 0,
  createdAt: '2026-12-12T10:00:00.000Z',
};

describe('POST /api/shorten', () => {
  const originalAppUrl = process.env.APP_URL;

  beforeEach(() => {
    delete process.env.APP_URL;
    rateLimit.checkRateLimit.mockReset();
    abuse.checkUrlAbuse.mockReset();
    shorten.createShortLink.mockReset();
    shorten.isValidHttpUrl.mockReset();
    shorten.isValidCustomCode.mockReset();
    shorten.isValidHttpUrl.mockImplementation(
      (value: string) => value.startsWith('http://') || value.startsWith('https://'),
    );
    shorten.isValidCustomCode.mockReturnValue(true);
    abuse.checkUrlAbuse.mockResolvedValue({allowed: true});
    rateLimit.checkRateLimit.mockResolvedValue({
      allowed: true,
      limit: 20,
      remaining: 19,
      retryAfterSeconds: 600,
    });
  });

  afterEach(() => {
    if (originalAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = originalAppUrl;
  });

  it('returns 429 with Retry-After and rate-limit headers when over the limit', async () => {
    rateLimit.checkRateLimit.mockResolvedValue({
      allowed: false,
      limit: 20,
      remaining: 0,
      retryAfterSeconds: 300,
    });

    const res = createResponse();
    await handler(
      createRequest({url: 'https://example.com'}, {'x-forwarded-for': '203.0.113.7'}),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('300');
    expect(res.headers['X-RateLimit-Remaining']).toBe('0');
    expect(res.body).toMatchObject({ok: false});
    expect((res.body as {error: string}).error).toContain('Terlalu banyak permintaan');
    expect(shorten.createShortLink).not.toHaveBeenCalled();
  });

  it('returns a server error instead of silently allowing requests when the limiter fails', async () => {
    rateLimit.checkRateLimit.mockRejectedValue(new Error('db down'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = createResponse();
    await handler(createRequest({url: 'https://example.com'}), res as unknown as VercelResponse);

    expect(res.statusCode).toBe(500);
    expect(shorten.createShortLink).not.toHaveBeenCalled();
    expect((res.body as {error: string}).error).not.toContain('db down');
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('builds shortUrl from the API request host, consumes quota on success, and sets headers', async () => {
    shorten.createShortLink.mockResolvedValue(LINK);

    const res = createResponse();
    await handler(
      createRequest(
        {url: 'https://example.com/tujuan'},
        {host: 'ringkas.example', 'x-forwarded-proto': 'https'},
      ),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(201);
    expect(res.headers['X-RateLimit-Limit']).toBe('20');
    expect(res.headers['X-RateLimit-Remaining']).toBe('19');
    expect(rateLimit.checkRateLimit).toHaveBeenCalledTimes(1);
    expect(res.body).toMatchObject({
      ok: true,
      code: 'abc12',
      shortUrl: 'https://ringkas.example/abc12',
    });
  });

  it('rejects invalid URLs with 400 without consuming rate limit', async () => {
    shorten.isValidHttpUrl.mockReturnValue(false);

    const res = createResponse();
    await handler(createRequest({url: 'not a url'}), res as unknown as VercelResponse);

    expect(res.statusCode).toBe(400);
    expect(rateLimit.checkRateLimit).not.toHaveBeenCalled();
    expect(shorten.createShortLink).not.toHaveBeenCalled();
  });

  it('consumes rate limit atomically before checking alias conflicts (prevents enumeration)', async () => {
    shorten.createShortLink.mockRejectedValue(
      new shorten.ShortenError('Alias sudah dipakai.', 409),
    );

    const res = createResponse();
    await handler(
      createRequest({url: 'https://example.com', customCode: 'sudah-ada'}),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(409);
    expect(rateLimit.checkRateLimit).toHaveBeenCalledTimes(1);
  });

  it('blocks abusive or phishing URLs with 400 after atomic rate limit check', async () => {
    abuse.checkUrlAbuse.mockResolvedValue({
      allowed: false,
      reason: 'Domain tujuan ada di daftar blokir Ringkas.',
    });

    const res = createResponse();
    await handler(
      createRequest({url: 'https://phish.example/login'}),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(400);
    expect((res.body as {error: string}).error).toContain('daftar blokir');
    expect(shorten.createShortLink).not.toHaveBeenCalled();
    expect(rateLimit.checkRateLimit).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid expiresIn or short password with 400 before consuming quota', async () => {
    const badExpiryRes = createResponse();
    await handler(
      createRequest({url: 'https://example.com', expiresIn: '99y'}),
      badExpiryRes as unknown as VercelResponse,
    );
    expect(badExpiryRes.statusCode).toBe(400);
    expect(rateLimit.checkRateLimit).not.toHaveBeenCalled();

    const badPassRes = createResponse();
    await handler(
      createRequest({url: 'https://example.com', password: '12'}),
      badPassRes as unknown as VercelResponse,
    );
    expect(badPassRes.statusCode).toBe(400);
    expect(rateLimit.checkRateLimit).not.toHaveBeenCalled();
  });

  it('forwards expiry and hashed password when provided', async () => {
    shorten.createShortLink.mockResolvedValue({
      ...LINK,
      expiresAt: '2026-12-14T10:00:00.000Z',
      passwordHash: 'scrypt$salt$hash',
    });

    const res = createResponse();
    await handler(
      createRequest(
        {url: 'https://example.com/tujuan', expiresIn: '24h', password: 'rahasia'},
        {host: 'ringkas.example', 'x-forwarded-proto': 'https'},
      ),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(201);
    expect(shorten.createShortLink).toHaveBeenCalledWith(
      'https://example.com/tujuan',
      undefined,
      expect.objectContaining({
        expiresAt: expect.any(Date),
        passwordHash: expect.stringMatching(/^scrypt\$/),
      }),
    );
    expect(res.body).toMatchObject({
      ok: true,
      code: 'abc12',
      expiresAt: '2026-12-14T10:00:00.000Z',
      hasPassword: true,
    });
  });
});
