import {timingSafeEqual} from 'node:crypto';
import type {VercelRequest, VercelResponse} from '@vercel/node';
import {disableLink, enableLink} from '../lib/db.js';
import {isValidShortCode} from '../lib/shorten.js';

function tokenMatches(candidate: string, secret: string): boolean {
  const candidateBuffer = Buffer.from(candidate);
  const secretBuffer = Buffer.from(secret);
  return (
    candidateBuffer.length === secretBuffer.length &&
    timingSafeEqual(candidateBuffer, secretBuffer)
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ok: false, error: 'Method not allowed.'});
    return;
  }

  const secret = process.env.ADMIN_SECRET?.trim();
  if (!secret) {
    res.status(503).json({ok: false, error: 'Moderasi admin belum dikonfigurasi.'});
    return;
  }

  const authorization = req.headers.authorization;
  const candidate = typeof authorization === 'string' ? authorization : '';
  if (!candidate.startsWith('Bearer ') || !tokenMatches(candidate.slice('Bearer '.length), secret)) {
    res.status(401).json({ok: false, error: 'Tidak terotorisasi.'});
    return;
  }

  const body = (req.body || {}) as {code?: unknown; action?: unknown; reason?: unknown};
  const code = typeof body.code === 'string' ? body.code.trim().toLowerCase() : '';
  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : '';

  if (!code || !isValidShortCode(code)) {
    res.status(400).json({ok: false, error: 'Kode tautan tidak valid.'});
    return;
  }

  if (action !== 'disable' && action !== 'enable') {
    res.status(400).json({ok: false, error: 'Aksi harus berupa disable atau enable.'});
    return;
  }

  try {
    const updated =
      action === 'disable'
        ? await disableLink(code, reason || 'Dinonaktifkan oleh pengelola Ringkas.')
        : await enableLink(code);
    if (!updated) {
      res.status(404).json({ok: false, error: 'Tautan tidak ditemukan.'});
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      code,
      status: action === 'disable' ? 'disabled' : 'active',
    });
  } catch (err) {
    console.error('Admin link action failed:', err);
    res.status(500).json({ok: false, error: 'Gagal memperbarui status tautan.'});
  }
}
