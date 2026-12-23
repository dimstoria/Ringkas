import type {VercelRequest, VercelResponse} from '@vercel/node';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {hashLinkPassword} from '../../lib/link-security.js';

const db = vi.hoisted(() => ({
  findLinkByCode: vi.fn(),
  incrementClicks: vi.fn(),
}));

const rateLimit = vi.hoisted(() => ({
  checkUnlockRateLimit: vi.fn(),
}));

vi.mock('../../lib/db.js', () => db);
vi.mock('../../lib/rate-limit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/rate-limit.js')>();
  return {...actual, checkUnlockRateLimit: rateLimit.checkUnlockRateLimit};
});

import {resetClickDedupe} from '../../lib/redirect-helper.js';
import handler from '../../api/unlock.js';

interface FakeResponse {
  statusCode: number;
  body?: unknown;
  headers: Record<string, string | number>;
  redirectStatus?: number;
  redirectUrl?: string;
  status(code: number): FakeResponse;
  send(body: unknown): FakeResponse;
  json(body: unknown): FakeResponse;
  setHeader(name: string, value: string | number): FakeResponse;
  redirect(status: number, url: string): FakeResponse;
}

function createResponse(): FakeResponse {
  return {
    statusCode: 0,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(body) {
      this.body = body;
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
    redirect(status, url) {
      this.redirectStatus = status;
      this.redirectUrl = url;
      return this;
    },
  };
}

function createRequest(
  body: unknown,
  options: {method?: string; headers?: Record<string, string>} = {},
): VercelRequest {
  return {
    method: options.method ?? 'POST',
    body,
    headers: options.headers ?? {'user-agent': 'Mozilla/5.0 Chrome/120.0'},
  } as unknown as VercelRequest;
}

describe('POST /api/unlock', () => {
  beforeEach(() => {
    resetClickDedupe();
    db.findLinkByCode.mockReset();
    db.incrementClicks.mockReset();
    rateLimit.checkUnlockRateLimit.mockReset();
    rateLimit.checkUnlockRateLimit.mockResolvedValue({
      allowed: true,
      limit: 10,
      remaining: 9,
      retryAfterSeconds: 300,
    });
  });

  it('rejects non-POST methods with 405', async () => {
    const res = createResponse();
    await handler(createRequest({}, {method: 'GET'}), res as unknown as VercelResponse);
    expect(res.statusCode).toBe(405);
    expect(res.headers['Allow']).toBe('POST');
  });

  it('returns 429 when unlock rate limit is exceeded', async () => {
    rateLimit.checkUnlockRateLimit.mockResolvedValue({
      allowed: false,
      limit: 10,
      remaining: 0,
      retryAfterSeconds: 120,
    });

    const res = createResponse();
    await handler(createRequest({code: 'vip12', password: 'secret'}), res as unknown as VercelResponse);
    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('120');
  });

  it('returns 401 on wrong password and forwards + counts the click on valid password', async () => {
    const passwordHash = hashLinkPassword('rahasia');
    db.findLinkByCode.mockResolvedValue({
      code: 'vip12',
      originalUrl: 'https://example.com/rahasia',
      clicks: 0,
      createdAt: '2026-12-13T10:00:00.000Z',
      passwordHash,
    });

    const wrongRes = createResponse();
    await handler(
      createRequest({code: 'vip12', password: 'salah'}),
      wrongRes as unknown as VercelResponse,
    );
    expect(wrongRes.statusCode).toBe(401);
    expect(String(wrongRes.body)).toContain('Kata sandi salah');
    expect(db.incrementClicks).not.toHaveBeenCalled();

    const okRes = createResponse();
    await handler(
      createRequest({code: 'vip12', password: 'rahasia'}),
      okRes as unknown as VercelResponse,
    );
    expect(okRes.statusCode).toBe(200);
    expect(String(okRes.body)).toContain('content="0;url=https://example.com/rahasia"');
    expect(db.incrementClicks).toHaveBeenCalledWith('vip12');
  });

  it('returns 451 for disabled links and 410 for expired links', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'bad12',
      originalUrl: 'https://example.com',
      clicks: 0,
      createdAt: '2026-12-13T10:00:00.000Z',
      disabledAt: '2026-12-13T11:00:00.000Z',
      passwordHash: hashLinkPassword('rahasia'),
    });

    const disabledRes = createResponse();
    await handler(
      createRequest({code: 'bad12', password: 'rahasia'}),
      disabledRes as unknown as VercelResponse,
    );
    expect(disabledRes.statusCode).toBe(451);

    db.findLinkByCode.mockResolvedValue({
      code: 'exp12',
      originalUrl: 'https://example.com',
      clicks: 0,
      createdAt: '2026-12-13T10:00:00.000Z',
      expiresAt: '2020-01-01T00:00:00.000Z',
      passwordHash: hashLinkPassword('rahasia'),
    });

    const expiredRes = createResponse();
    await handler(
      createRequest({code: 'exp12', password: 'rahasia'}),
      expiredRes as unknown as VercelResponse,
    );
    expect(expiredRes.statusCode).toBe(410);
  });
});
