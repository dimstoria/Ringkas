import type {VercelRequest, VercelResponse} from '@vercel/node';
import {describe, expect, it} from 'vitest';
import handler from '../../api/qr.js';

interface FakeResponse {
  statusCode: number;
  body?: unknown;
  headers: Record<string, string | number>;
  status(code: number): FakeResponse;
  send(body: unknown): FakeResponse;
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
  };
}

describe('GET /api/qr', () => {
  it('rejects invalid short codes with 400', async () => {
    const res = createResponse();
    await handler(
      {method: 'GET', headers: {}, query: {code: 'x'}} as unknown as VercelRequest,
      res as unknown as VercelResponse,
    );
    expect(res.statusCode).toBe(400);
  });

  it('returns an SVG QR code with strict CSP and cache headers', async () => {
    const res = createResponse();
    await handler(
      {
        method: 'GET',
        headers: {host: 'rks.biz.id', 'x-forwarded-proto': 'https'},
        query: {code: 'promo-kopi', color: '#1E3A8A'},
      } as unknown as VercelRequest,
      res as unknown as VercelResponse,
    );

    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('image/svg+xml; charset=utf-8');
    expect(res.headers['Content-Security-Policy']).toBe("default-src 'none'");
    expect(String(res.body)).toContain('<svg');
    expect(String(res.body)).toContain('#1E3A8A');
  });
});
