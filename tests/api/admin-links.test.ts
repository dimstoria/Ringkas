import type {VercelRequest, VercelResponse} from '@vercel/node';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  disableLink: vi.fn(),
  enableLink: vi.fn(),
}));

vi.mock('../../lib/db.js', () => db);

import handler from '../../api/admin-links.js';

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

function createRequest(
  body: unknown,
  headers: Record<string, string> = {},
  method = 'POST',
): VercelRequest {
  return {method, body, headers} as unknown as VercelRequest;
}

describe('POST /api/admin-links', () => {
  const originalSecret = process.env.ADMIN_SECRET;

  beforeEach(() => {
    db.disableLink.mockReset();
    db.enableLink.mockReset();
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  });

  it('returns 503 when ADMIN_SECRET is not configured', async () => {
    delete process.env.ADMIN_SECRET;
    const res = createResponse();
    await handler(createRequest({code: 'abc12', action: 'disable'}), res as unknown as VercelResponse);
    expect(res.statusCode).toBe(503);
  });

  it('returns 401 when bearer token is missing or invalid', async () => {
    process.env.ADMIN_SECRET = 'super-secret-token';
    const res = createResponse();
    await handler(
      createRequest({code: 'abc12', action: 'disable'}, {authorization: 'Bearer wrong'}),
      res as unknown as VercelResponse,
    );
    expect(res.statusCode).toBe(401);
  });

  it('disables and re-enables links with valid admin token', async () => {
    process.env.ADMIN_SECRET = 'super-secret-token';
    db.disableLink.mockResolvedValue(true);
    db.enableLink.mockResolvedValue(true);

    const disableRes = createResponse();
    await handler(
      createRequest(
        {code: 'abc12', action: 'disable', reason: 'Phishing'},
        {authorization: 'Bearer super-secret-token'},
      ),
      disableRes as unknown as VercelResponse,
    );
    expect(disableRes.statusCode).toBe(200);
    expect(db.disableLink).toHaveBeenCalledWith('abc12', 'Phishing');
    expect(disableRes.body).toEqual({ok: true, code: 'abc12', status: 'disabled'});

    const enableRes = createResponse();
    await handler(
      createRequest(
        {code: 'abc12', action: 'enable'},
        {authorization: 'Bearer super-secret-token'},
      ),
      enableRes as unknown as VercelResponse,
    );
    expect(enableRes.statusCode).toBe(200);
    expect(db.enableLink).toHaveBeenCalledWith('abc12');
    expect(enableRes.body).toEqual({ok: true, code: 'abc12', status: 'active'});
  });
});
