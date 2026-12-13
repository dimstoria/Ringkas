import type {VercelRequest, VercelResponse} from '@vercel/node';
import QRCode from 'qrcode';
import {isValidShortCode} from '../lib/shorten.js';

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function resolvePublicBaseUrl(req: VercelRequest): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const host = req.headers.host || 'rks.biz.id';
  const proto = (req.headers['x-forwarded-proto'] as string | undefined) || 'https';
  return `${proto}://${host}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ok: false, error: 'Method not allowed.'});
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!code || !isValidShortCode(code)) {
    res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
    return;
  }

  const rawColor = typeof req.query.color === 'string' ? req.query.color.trim() : '';
  const darkColor = HEX_COLOR_PATTERN.test(rawColor) ? rawColor : '#181613';
  const transparent = req.query.transparent === '1' || req.query.transparent === 'true';

  try {
    const shortUrl = `${resolvePublicBaseUrl(req)}/${code}`;
    const svg = await QRCode.toString(shortUrl, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: darkColor,
        light: transparent ? '#00000000' : '#FFFFFF',
      },
    });

    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.status(200).send(svg);
  } catch (err) {
    console.error('QR generation failed:', err);
    res.status(500).json({ok: false, error: 'Gagal membuat kode QR.'});
  }
}
