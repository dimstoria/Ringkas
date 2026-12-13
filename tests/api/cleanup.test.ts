import type {VercelRequest, VercelResponse} from '@vercel/node';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  incrementRateLimit: vi.fn(),
  cleanupExpiredRateLimits: vi.fn(),
  RATE_LIMIT_CLEANUP_BATCH_SIZE: 500,
  RATE_LIMIT_CLEANUP_MAX_ROWS: 5000,
}));

vi.mock('../../lib/db.js', () => db);

import handler from '../../api/cleanup.js';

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

function createRequest(method = 'GET', authorization?: string): VercelRequest {
  return {
    method,
    headers: authorization === undefined ? {} : {authorization},
  } as unknown as VercelRequest;
}

describe('GET /api/cleanup', () => {
  const originalSecret = process.env.CRON_SECRET;
  const originalMax = process.env.RATE_LIMIT_MAX;
  const originalWindow = process.env.RATE_LIMIT_WINDOW_MINUTES;

  beforeEach(() => {
    db.cleanupExpiredRateLimits.mockReset();
    delete process.env.CRON_SECRET;
    delete process.env.RATE_LIMIT_MAX;
    delete process.env.RATE_LIMIT_WINDOW_MINUTES;
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
    if (originalMax === undefined) delete process.env.RATE_LIMIT_MAX;
    else process.env.RATE_LIMIT_MAX = originalMax;
    if (originalWindow === undefined) delete process.env.RATE_LIMIT_WINDOW_MINUTES;
    else process.env.RATE_LIMIT_WINDOW_MINUTES = originalWindow;
    vi.restoreAllMocks();
  });

  it('answers 503 when CRON_SECRET is not configured', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createResponse();

    await handler(createRequest('GET', 'Bearer anything'), res as unknown as VercelResponse);

    expect(res.statusCode).toBe(503);
    expect(db.cleanupExpiredRateLimits).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('answers 401 for a wrong or missing bearer token', async () => {
    process.env.CRON_SECRET = 'test-secret-value';
    const wrong = createResponse();
    await handler(createRequest('GET', 'Bearer wrong-token'), wrong as unknown as VercelResponse);
    expect(wrong.statusCode).toBe(401);

    const missing = createResponse();
    await handler(createRequest('GET'), missing as unknown as VercelResponse);
    expect(missing.statusCode).toBe(401);
    expect(db.cleanupExpiredRateLimits).not.toHaveBeenCalled();
  });

  it('runs cleanup and returns the deleted count for the right token', async () => {
    process.env.CRON_SECRET = 'test-secret-value';
    db.cleanupExpiredRateLimits.mockResolvedValue(42);
    const res = createResponse();

    await handler(
      createRequest('GET', 'Bearer test-secret-value'),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ok: true, deleted: 42});
    expect(db.cleanupExpiredRateLimits).toHaveBeenCalledWith(86_400, {
      batchSize: 500,
      maxRows: 5000,
    });
  });

  it('answers a generic 500 without internal details when the database fails', async () => {
    process.env.CRON_SECRET = 'test-secret-value';
    db.cleanupExpiredRateLimits.mockRejectedValue(new Error('password=supersecret'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createResponse();

    await handler(
      createRequest('GET', 'Bearer test-secret-value'),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(500);
    expect((res.body as {error: string}).error).not.toContain('supersecret');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('rejects non-GET methods', async () => {
    process.env.CRON_SECRET = 'test-secret-value';
    const res = createResponse();

    await handler(
      createRequest('POST', 'Bearer test-secret-value'),
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(405);
    expect(db.cleanupExpiredRateLimits).not.toHaveBeenCalled();
  });
});
