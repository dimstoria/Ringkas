import type {VercelRequest, VercelResponse} from '@vercel/node';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  findLinkByCode: vi.fn(),
  incrementClicks: vi.fn(),
}));

vi.mock('../../lib/db.js', () => db);

import {resetClickDedupe} from '../../lib/redirect-helper.js';
import handler from '../../api/redirect.js';

interface FakeResponse {
  statusCode: number;
  body?: unknown;
  headers: Record<string, string | number>;
  redirectStatus?: number;
  redirectUrl?: string;
  status(code: number): FakeResponse;
  send(body: unknown): FakeResponse;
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
  code?: string,
  options: {method?: string; headers?: Record<string, string>} = {},
): VercelRequest {
  return {
    method: options.method ?? 'GET',
    headers: options.headers ?? {'user-agent': 'Mozilla/5.0 Chrome/120.0'},
    query: code === undefined ? {} : {code},
  } as unknown as VercelRequest;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('GET /api/redirect', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetClickDedupe();
    db.findLinkByCode.mockReset();
    db.incrementClicks.mockReset();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('rejects methods other than GET and HEAD with 405', async () => {
    const res = createResponse();
    await handler(createRequest('abc12', {method: 'POST'}), res as unknown as VercelResponse);
    expect(res.statusCode).toBe(405);
    expect(res.headers['Allow']).toBe('GET, HEAD');
    expect(db.findLinkByCode).not.toHaveBeenCalled();
  });

  it('answers branded 404 HTML with negative cache when code is missing, invalid, or unknown', async () => {
    const missing = createResponse();
    await handler(createRequest(), missing as unknown as VercelResponse);
    expect(missing.statusCode).toBe(404);
    expect(String(missing.body)).toContain('<!doctype html>');
    expect(missing.headers['Cache-Control']).toContain('max-age=30');

    const invalid = createResponse();
    await handler(createRequest('x'), invalid as unknown as VercelResponse);
    expect(invalid.statusCode).toBe(404);
    expect(db.findLinkByCode).not.toHaveBeenCalled();

    db.findLinkByCode.mockResolvedValue(null);
    const unknown = createResponse();
    await handler(createRequest('nope1'), unknown as unknown as VercelResponse);
    expect(unknown.statusCode).toBe(404);
    expect(db.incrementClicks).not.toHaveBeenCalled();
  });

  it('waits for the click update before redirecting on human GET', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'abc12',
      originalUrl: 'https://example.com/tujuan',
      clicks: 0,
      createdAt: '2026-12-12T10:00:00.000Z',
    });

    let finishUpdate: (() => void) | undefined;
    db.incrementClicks.mockReturnValue(
      new Promise<void>((resolve) => {
        finishUpdate = resolve;
      }),
    );

    const res = createResponse();
    const pending = handler(createRequest('abc12'), res as unknown as VercelResponse);
    await flush();

    expect(db.incrementClicks).toHaveBeenCalledWith('abc12');
    expect(res.redirectUrl).toBeUndefined();

    finishUpdate?.();
    await pending;
    expect(res.redirectStatus).toBe(302);
    expect(res.redirectUrl).toBe('https://example.com/tujuan');
    expect(res.headers['Cache-Control']).toBe('public, max-age=30, s-maxage=30');
  });

  it('does not count clicks for HEAD requests or WhatsApp/bot link previews', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'abc12',
      originalUrl: 'https://example.com/tujuan',
      clicks: 0,
      createdAt: '2026-12-12T10:00:00.000Z',
    });

    const headRes = createResponse();
    await handler(createRequest('abc12', {method: 'HEAD'}), headRes as unknown as VercelResponse);
    expect(headRes.redirectStatus).toBe(302);
    expect(db.incrementClicks).not.toHaveBeenCalled();

    const botRes = createResponse();
    await handler(
      createRequest('abc12', {headers: {'user-agent': 'WhatsApp/2.23.20.0 A'}}),
      botRes as unknown as VercelResponse,
    );
    expect(botRes.redirectStatus).toBe(302);
    expect(db.incrementClicks).not.toHaveBeenCalled();
  });

  it('still redirects when the click update fails', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'abc12',
      originalUrl: 'https://example.com/tujuan',
      clicks: 0,
      createdAt: '2026-12-12T10:00:00.000Z',
    });
    db.incrementClicks.mockRejectedValue(new Error('write failed'));

    const res = createResponse();
    await handler(createRequest('abc12'), res as unknown as VercelResponse);

    expect(res.redirectStatus).toBe(302);
    expect(res.redirectUrl).toBe('https://example.com/tujuan');
    expect(res.headers['Cache-Control']).toBe('public, max-age=30, s-maxage=30');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('answers a clean 500 when the database lookup fails', async () => {
    db.findLinkByCode.mockRejectedValue(new Error('password=supersecret connection refused'));

    const res = createResponse();
    await handler(createRequest('abc12'), res as unknown as VercelResponse);

    expect(res.statusCode).toBe(500);
    expect(res.body).toBe('Gagal memuat tautan. Silakan coba lagi.');
    expect(String(res.body)).not.toContain('supersecret');
    expect(res.redirectUrl).toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('serves 451 for disabled links, 410 for expired links, and password gate without counting clicks', async () => {
    db.findLinkByCode.mockResolvedValue({
      code: 'bad12',
      originalUrl: 'https://example.com/bad',
      clicks: 0,
      createdAt: '2026-12-12T10:00:00.000Z',
      disabledAt: '2026-12-13T10:00:00.000Z',
      disabledReason: 'Phishing terdeteksi',
    });
    const disabledRes = createResponse();
    await handler(createRequest('bad12'), disabledRes as unknown as VercelResponse);
    expect(disabledRes.statusCode).toBe(451);
    expect(String(disabledRes.body)).toContain('Phishing terdeteksi');
    expect(db.incrementClicks).not.toHaveBeenCalled();

    db.findLinkByCode.mockResolvedValue({
      code: 'exp12',
      originalUrl: 'https://example.com/exp',
      clicks: 0,
      createdAt: '2026-12-12T10:00:00.000Z',
      expiresAt: '2020-01-01T00:00:00.000Z',
    });
    const expiredRes = createResponse();
    await handler(createRequest('exp12'), expiredRes as unknown as VercelResponse);
    expect(expiredRes.statusCode).toBe(410);
    expect(db.incrementClicks).not.toHaveBeenCalled();

    db.findLinkByCode.mockResolvedValue({
      code: 'vip12',
      originalUrl: 'https://example.com/vip',
      clicks: 0,
      createdAt: '2026-12-12T10:00:00.000Z',
      passwordHash: 'scrypt$salt$0000000000000000000000000000000000000000000000000000000000000000',
    });
    const gateRes = createResponse();
    await handler(createRequest('vip12'), gateRes as unknown as VercelResponse);
    expect(gateRes.statusCode).toBe(200);
    expect(String(gateRes.body)).toContain('action="/api/unlock"');
    expect(gateRes.redirectUrl).toBeUndefined();
    expect(db.incrementClicks).not.toHaveBeenCalled();
  });
});
