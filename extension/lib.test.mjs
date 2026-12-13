import { test } from 'node:test';
import assert from 'node:assert/strict';

// lib.js adalah script klasik (UMD): memuatnya mengisi globalThis.RingkasLib.
await import('./lib.js');
const lib = globalThis.RingkasLib;

test('payload tanpa alias hanya berisi url yang sudah dipangkas', () => {
  assert.deepEqual(lib.buildPayload('  https://example.com/a  '), {
    url: 'https://example.com/a',
  });
  assert.deepEqual(lib.buildPayload('https://example.com/a', '   '), {
    url: 'https://example.com/a',
  });
});

test('payload dengan alias menyertakan customCode', () => {
  assert.deepEqual(lib.buildPayload('https://example.com/a', ' promoku '), {
    url: 'https://example.com/a',
    customCode: 'promoku',
  });
});

test('request builder mengarah ke endpoint produksi dengan POST JSON', () => {
  const req = lib.buildShortenRequest('https://example.com/a', 'promoku');
  assert.equal(req.endpoint, 'https://rks.biz.id/api/shorten');
  assert.equal(req.options.method, 'POST');
  assert.equal(req.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(req.options.body), {
    url: 'https://example.com/a',
    customCode: 'promoku',
  });
});

test('format tampil tanpa https dan format lengkap dengan https', () => {
  assert.equal(lib.formatDisplay('https://rks.biz.id/abc123'), 'rks.biz.id/abc123');
  assert.equal(lib.formatDisplay('http://rks.biz.id/abc123/'), 'rks.biz.id/abc123');
  assert.equal(lib.formatFull('rks.biz.id/abc123'), 'https://rks.biz.id/abc123');
  assert.equal(lib.formatFull('https://rks.biz.id/abc123'), 'https://rks.biz.id/abc123');
  assert.equal(lib.displayFromCode('abc123'), 'rks.biz.id/abc123');
  assert.equal(lib.fullFromCode('abc123'), 'https://rks.biz.id/abc123');
  assert.equal(lib.extractCode('https://rks.biz.id/abc123'), 'abc123');
});

test('validasi alias: yang sah lolos, reserved dan bentuk invalid ditolak', () => {
  assert.equal(lib.isValidClientAlias('promoku'), true);
  assert.equal(lib.isValidClientAlias('Promo_2026-x'), true);
  assert.equal(lib.isValidClientAlias('api'), false);
  assert.equal(lib.isValidClientAlias('API'), false);
  assert.equal(lib.isValidClientAlias('favicon.ico'), false);
  assert.equal(lib.isValidClientAlias('favicon.svg'), false);
  assert.equal(lib.isValidClientAlias('robots.txt'), false);
  assert.equal(lib.isValidClientAlias('report-abuse'), false);
  assert.equal(lib.isValidClientAlias('logo-ringkas-lockup.svg'), false);
  assert.equal(lib.isValidClientAlias('ab'), false);
  assert.equal(lib.isValidClientAlias('a'.repeat(33)), false);
  assert.equal(lib.isValidClientAlias('ada spasi'), false);
  assert.equal(lib.validateAlias('promoku'), null);
  assert.match(lib.validateAlias('api'), /Alias harus berisi 3-32 karakter/);
});

test('validasi URL hanya menerima http/https', () => {
  assert.equal(lib.validateUrl('https://example.com'), null);
  assert.equal(lib.validateUrl('http://example.com/a?b=1'), null);
  assert.match(lib.validateUrl(''), /Tempel tautan/);
  assert.match(lib.validateUrl('example.com'), /diawali https:\/\//);
  assert.match(lib.validateUrl('chrome://extensions'), /diawali https:\/\//);
  assert.equal(lib.isShortenableUrl('chrome://extensions'), false);
  assert.equal(lib.isShortenableUrl('edge://settings'), false);
  assert.equal(lib.isShortenableUrl('about:blank'), false);
  assert.equal(lib.isShortenableUrl('https://example.com'), true);
});

test('validateShortenInput mengikuti pesan website', () => {
  assert.equal(lib.validateShortenInput('https://example.com', ''), null);
  assert.match(lib.validateShortenInput('', ''), /Tempel tautan/);
  assert.match(lib.validateShortenInput('https://example.com', 'api'), /bukan kata sistem/);
});

test('parseApiResponse sukses memetakan display dan full', () => {
  const result = lib.parseApiResponse(201, {
    ok: true,
    code: 'abc123',
    originalUrl: 'https://example.com/a',
    shortUrl: 'https://rks.biz.id/abc123',
  });
  assert.deepEqual(result, {
    ok: true,
    code: 'abc123',
    originalUrl: 'https://example.com/a',
    shortUrl: 'https://rks.biz.id/abc123',
    display: 'rks.biz.id/abc123',
    full: 'https://rks.biz.id/abc123',
  });
});

test('parseApiResponse mempertahankan pesan error server (409 dan 429)', () => {
  const conflict = lib.parseApiResponse(409, { ok: false, error: 'Alias sudah dipakai.' });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.error, 'Alias sudah dipakai.');

  const limited = lib.parseApiResponse(429, { ok: false, error: 'Terlalu banyak permintaan.' });
  assert.equal(limited.ok, false);
  assert.equal(limited.error, 'Terlalu banyak permintaan.');
});

test('parseApiResponse tanpa pesan server memakai fallback yang sopan', () => {
  assert.match(lib.parseApiResponse(500, null).error, /Gagal meringkas/);
  assert.match(lib.parseApiResponse(429, {}).error, /Batas laju/);
  assert.match(lib.parseApiResponse(400, {}).error, /tidak valid/i);
});

test('shortenWithFetch memakai fetch injeksi dan mengembalikan hasil sukses', async () => {
  let seen = null;
  const fakeFetch = async (url, options) => {
    seen = { url, options };
    return {
      status: 201,
      ok: true,
      json: async () => ({
        ok: true,
        code: 'xyz789',
        originalUrl: 'https://example.com/a',
        shortUrl: 'https://rks.biz.id/xyz789',
      }),
    };
  };
  const result = await lib.shortenWithFetch(fakeFetch, 'https://example.com/a', '');
  assert.equal(result.ok, true);
  assert.equal(result.display, 'rks.biz.id/xyz789');
  assert.equal(seen.url, 'https://rks.biz.id/api/shorten');
  assert.deepEqual(JSON.parse(seen.options.body), { url: 'https://example.com/a' });
});

test('shortenWithFetch meneruskan error server dan menangani gagal jaringan', async () => {
  const limited = await lib.shortenWithFetch(
    async () => ({ status: 429, ok: false, json: async () => ({ ok: false, error: 'Pelan-pelan ya.' }) }),
    'https://example.com/a',
  );
  assert.equal(limited.ok, false);
  assert.equal(limited.error, 'Pelan-pelan ya.');

  const offline = await lib.shortenWithFetch(
    async () => {
      throw new Error('network down');
    },
    'https://example.com/a',
  );
  assert.equal(offline.ok, false);
  assert.match(offline.error, /Tidak dapat terhubung/);
});

test('parseSettings: autoCopy default aktif, autoShorten default nonaktif, nilai korup kembali ke default', () => {
  assert.deepEqual(lib.parseSettings(undefined), { autoCopy: true, autoShorten: false });
  assert.deepEqual(lib.parseSettings(null), { autoCopy: true, autoShorten: false });
  assert.deepEqual(lib.parseSettings({}), { autoCopy: true, autoShorten: false });
  assert.deepEqual(lib.parseSettings('korup'), { autoCopy: true, autoShorten: false });
  assert.deepEqual(lib.parseSettings([]), { autoCopy: true, autoShorten: false });
  assert.deepEqual(lib.parseSettings({ autoCopy: false }), { autoCopy: false, autoShorten: false });
  assert.deepEqual(lib.parseSettings({ autoCopy: true, autoShorten: true }), { autoCopy: true, autoShorten: true });
  assert.deepEqual(lib.parseSettings({ autoCopy: 'false', autoShorten: 'true' }), { autoCopy: true, autoShorten: false });
  assert.equal(lib.SETTINGS_KEY, 'ringkasExtSettings:v1');
  assert.deepEqual(lib.DEFAULT_SETTINGS, { autoCopy: true, autoShorten: false });
});

test('normalizeUrlForCache menyamakan host dan port bawaan, membedakan path/query/protokol', () => {
  assert.equal(lib.normalizeUrlForCache('  HTTPS://Example.COM:443/A?b=1#frag '), 'https://example.com/A?b=1');
  assert.equal(lib.normalizeUrlForCache('http://example.com:80/a'), 'http://example.com/a');
  assert.equal(lib.normalizeUrlForCache('https://example.com'), 'https://example.com/');
  assert.equal(lib.normalizeUrlForCache('chrome://extensions'), null);
  assert.equal(lib.normalizeUrlForCache(''), null);
  assert.equal(lib.normalizeUrlForCache('example.com/tanpa-scheme'), null);
  assert.equal(lib.urlsMatchForCache('https://EXAMPLE.com/a#satu', 'https://example.com/a#dua'), true);
  assert.equal(lib.urlsMatchForCache('http://example.com/a', 'https://example.com/a'), false);
  assert.equal(lib.urlsMatchForCache('https://example.com/a?x=1', 'https://example.com/a?x=2'), false);
  assert.equal(lib.urlsMatchForCache('https://example.com/a', 'https://example.com/b'), false);
});

test('findHistoryByUrl memakai URL ternormalisasi dan tidak memakai yang sudah dihapus', () => {
  const history = [
    { code: 'lama111', shortUrl: 'https://rks.biz.id/lama111', originalUrl: 'https://example.com/artikel?ref=wa' },
    { code: 'baru222', shortUrl: 'https://rks.biz.id/baru222', originalUrl: 'https://example.com/lain' },
    { code: 'tanpaurl', shortUrl: 'https://rks.biz.id/tanpaurl' },
  ];
  assert.equal(lib.findHistoryByUrl(history, 'https://EXAMPLE.com:443/artikel?ref=wa').code, 'lama111');
  assert.equal(lib.findHistoryByUrl(history, 'https://example.com/artikel?ref=email'), null);
  assert.equal(lib.findHistoryByUrl(history, 'chrome://settings'), null);
  assert.equal(lib.findHistoryByUrl([], 'https://example.com/lain'), null);
  assert.equal(lib.findHistoryByUrl(null, 'https://example.com/lain'), null);
  assert.equal(lib.findHistoryByUrl('bukan array', 'https://example.com/lain'), null);
});

test('opsi masa berlaku, kata sandi, QR URL, dan stats helper pada extension', async () => {
  assert.deepEqual(
    lib.buildPayload('https://example.com/a', 'vip', {expiresIn: '24h', password: 'secret'}),
    {url: 'https://example.com/a', customCode: 'vip', expiresIn: '24h', password: 'secret'},
  );
  assert.equal(lib.validatePassword(''), null);
  assert.equal(lib.validatePassword('rahasia'), null);
  assert.match(lib.validatePassword('12'), /4-64 karakter/);
  assert.equal(lib.buildQrUrl('abc 12'), 'https://rks.biz.id/api/qr?code=abc%2012');

  const stats = await lib.fetchStatsWithFetch(
    async () => ({ok: true, json: async () => ({ok: true, code: 'abc12', clicks: 42})}),
    'abc12',
  );
  assert.deepEqual(stats, {ok: true, clicks: 42});
});
