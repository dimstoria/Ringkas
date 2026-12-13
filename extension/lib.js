/* Fungsi murni bersama untuk popup dan background extension Ringkas.
   Format UMD ringan: di browser menjadi globalThis.RingkasLib,
   di Node (untuk tes) juga mengisi module.exports bila tersedia. */
(function (global) {
  'use strict';

  var PUBLIC_DOMAIN = 'rks.biz.id';
  var API_ENDPOINT = 'https://' + PUBLIC_DOMAIN + '/api/shorten';
  var STATS_ENDPOINT = 'https://' + PUBLIC_DOMAIN + '/api/stats';
  var QR_ENDPOINT = 'https://' + PUBLIC_DOMAIN + '/api/qr';
  var WEBSITE_URL = 'https://' + PUBLIC_DOMAIN + '/';

  var RESERVED_CODES = new Set([
    'api',
    'favicon.ico',
    'favicon.svg',
    'logo-ringkas-lockup.png',
    'logo-ringkas-lockup.svg',
    'og-image.png',
    'report-abuse',
    'robots.txt',
    'sitemap.xml',
  ]);
  var CODE_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/;

  function isHttpUrl(value) {
    try {
      var parsed = new URL(String(value == null ? '' : value).trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (e) {
      return false;
    }
  }

  /* Hanya URL http/https yang boleh diringkas (menolak chrome://, edge://, about:, dll). */
  function isShortenableUrl(value) {
    return isHttpUrl(value);
  }

  function isValidClientUrl(value) {
    return isHttpUrl(value);
  }

  function isValidClientAlias(code) {
    return CODE_PATTERN.test(code) && !RESERVED_CODES.has(String(code).toLowerCase());
  }

  /* Pesan error mengikuti src/lib/links.ts pada website. */
  function validateUrl(raw) {
    var url = String(raw == null ? '' : raw).trim();
    if (!url) return 'Tempel tautan yang ingin diringkas terlebih dahulu.';
    if (!isValidClientUrl(url)) {
      return 'Masukkan alamat URL lengkap yang diawali https:// atau http://.';
    }
    return null;
  }

  function validateAlias(raw) {
    var alias = String(raw == null ? '' : raw).trim();
    if (!alias) return null;
    if (!isValidClientAlias(alias)) {
      return 'Alias harus berisi 3-32 karakter berupa huruf, angka, tanda hubung (-), atau garis bawah (_), dan bukan kata sistem.';
    }
    return null;
  }

  function validatePassword(raw) {
    var pwd = raw == null ? '' : String(raw);
    if (!pwd) return null;
    if (pwd.length < 4 || pwd.length > 64) {
      return 'Kata sandi harus terdiri dari 4-64 karakter.';
    }
    return null;
  }

  function validateShortenInput(urlRaw, customCodeRaw, passwordRaw) {
    var urlError = validateUrl(urlRaw);
    if (urlError) return urlError;
    var aliasError = validateAlias(customCodeRaw == null ? '' : customCodeRaw);
    if (aliasError) return aliasError;
    return validatePassword(passwordRaw);
  }

  function formatDisplay(input) {
    return String(input == null ? '' : input)
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
  }

  function formatFull(input) {
    var value = String(input == null ? '' : input).trim();
    return /^https?:\/\//i.test(value) ? value.replace(/\/+$/, '') : 'https://' + value.replace(/\/+$/, '');
  }

  function displayFromCode(code) {
    return PUBLIC_DOMAIN + '/' + String(code == null ? '' : code).trim().replace(/^\/+/, '');
  }

  function fullFromCode(code) {
    return 'https://' + displayFromCode(code);
  }

  function extractCode(input) {
    var display = formatDisplay(input);
    var slash = display.lastIndexOf('/');
    return slash >= 0 ? display.slice(slash + 1) : display;
  }

  function buildPayload(url, customCode, options) {
    var payload = { url: String(url == null ? '' : url).trim() };
    var alias = String(customCode == null ? '' : customCode).trim();
    if (alias) payload.customCode = alias;
    if (options && typeof options === 'object') {
      var expiresIn = String(options.expiresIn == null ? '' : options.expiresIn).trim();
      if (expiresIn) payload.expiresIn = expiresIn;
      var password = options.password == null ? '' : String(options.password);
      if (password) payload.password = password;
    }
    return payload;
  }

  function buildShortenRequest(url, customCode, options) {
    return {
      endpoint: API_ENDPOINT,
      options: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(url, customCode, options)),
      },
    };
  }

  function buildQrUrl(code) {
    return QR_ENDPOINT + '?code=' + encodeURIComponent(String(code == null ? '' : code).trim());
  }

  function fallbackErrorForStatus(status) {
    if (status === 400) return 'Permintaan tidak valid. Periksa tautanmu lalu coba lagi.';
    if (status === 409) return 'Alias sudah dipakai. Pilih alias lain.';
    if (status === 429) return 'Batas laju tercapai. Tunggu sebentar lalu coba lagi.';
    return 'Gagal meringkas tautan. Coba lagi sebentar lagi.';
  }

  function parseApiResponse(status, data) {
    var body = data && typeof data === 'object' ? data : {};
    if (status >= 200 && status < 300 && body.ok && body.code) {
      var full = body.shortUrl ? formatFull(body.shortUrl) : fullFromCode(body.code);
      var out = {
        ok: true,
        code: String(body.code),
        originalUrl: body.originalUrl ? String(body.originalUrl) : '',
        shortUrl: full,
        display: formatDisplay(full),
        full: full,
      };
      if (Object.prototype.hasOwnProperty.call(body, 'expiresAt')) {
        out.expiresAt = body.expiresAt || null;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'hasPassword')) {
        out.hasPassword = Boolean(body.hasPassword);
      }
      return out;
    }
    var serverError = typeof body.error === 'string' && body.error.trim() ? body.error : '';
    return { ok: false, error: serverError || fallbackErrorForStatus(status), status: status };
  }

  async function shortenWithFetch(fetchFn, url, customCode, options) {
    var doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!doFetch) {
      return { ok: false, error: 'Tidak dapat terhubung ke server Ringkas. Periksa koneksi internetmu.' };
    }
    var request = buildShortenRequest(url, customCode, options);
    var response;
    try {
      response = await doFetch(request.endpoint, request.options);
    } catch (e) {
      return { ok: false, error: 'Tidak dapat terhubung ke server Ringkas. Periksa koneksi internetmu.' };
    }
    var data = null;
    try {
      data = await response.json();
    } catch (e) {
      data = null;
    }
    var status = typeof response.status === 'number' ? response.status : response.ok ? 200 : 500;
    return parseApiResponse(status, data);
  }

  async function fetchStatsWithFetch(fetchFn, code) {
    var doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!doFetch || !code) return { ok: false };
    try {
      var res = await doFetch(STATS_ENDPOINT + '?code=' + encodeURIComponent(String(code).trim()));
      if (!res || !res.ok) return { ok: false };
      var body = await res.json();
      if (!body || body.ok !== true || typeof body.clicks !== 'number') return { ok: false };
      return { ok: true, clicks: body.clicks };
    } catch (e) {
      return { ok: false };
    }
  }

  /* Kunci storage untuk preferensi salin otomatis & ringkas otomatis pada popup. */
  var SETTINGS_KEY = 'ringkasExtSettings:v1';
  var DEFAULT_SETTINGS = { autoCopy: true, autoShorten: false };

  /* Parsing settings dari storage: nilai korup/hilang kembali ke default
     (autoCopy aktif, autoShorten nonaktif agar membuka popup tidak langsung
     memakai kuota). Hanya boolean sejati yang dihormati. */
  function parseSettings(raw) {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return {
        autoCopy: typeof raw.autoCopy === 'boolean' ? raw.autoCopy : DEFAULT_SETTINGS.autoCopy,
        autoShorten:
          typeof raw.autoShorten === 'boolean' ? raw.autoShorten : DEFAULT_SETTINGS.autoShorten,
      };
    }
    return {
      autoCopy: DEFAULT_SETTINGS.autoCopy,
      autoShorten: DEFAULT_SETTINGS.autoShorten,
    };
  }

  function normalizeSettings(raw) {
    return parseSettings(raw);
  }

  /* Normalisasi URL untuk pencocokan cache riwayat: parser URL menyamakan
     huruf besar host dan port bawaan (80/443). Protokol, pathname, dan query
     tetap dibedakan; fragmen (#...) diabaikan karena tidak mengubah tujuan
     yang diringkas dari sisi server. Mengembalikan null bila bukan http/https. */
  function normalizeUrlForCache(value) {
    try {
      var parsed = new URL(String(value == null ? '' : value).trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return parsed.origin + parsed.pathname + parsed.search;
    } catch (e) {
      return null;
    }
  }

  function urlsMatchForCache(a, b) {
    var na = normalizeUrlForCache(a);
    var nb = normalizeUrlForCache(b);
    return na !== null && nb !== null && na === nb;
  }

  /* Cari item riwayat dengan originalUrl yang sama setelah dinormalisasi.
     Item tanpa originalUrl yang sah dilewati; riwayat kosong selalu null. */
  function findHistoryByUrl(history, url) {
    if (!Array.isArray(history)) return null;
    var target = normalizeUrlForCache(url);
    if (target === null) return null;
    for (var i = 0; i < history.length; i++) {
      var item = history[i];
      if (item && normalizeUrlForCache(item.originalUrl) === target) return item;
    }
    return null;
  }

  var api = {
    PUBLIC_DOMAIN: PUBLIC_DOMAIN,
    API_ENDPOINT: API_ENDPOINT,
    STATS_ENDPOINT: STATS_ENDPOINT,
    QR_ENDPOINT: QR_ENDPOINT,
    WEBSITE_URL: WEBSITE_URL,
    RESERVED_CODES: Array.from(RESERVED_CODES),
    isHttpUrl: isHttpUrl,
    isShortenableUrl: isShortenableUrl,
    isValidClientUrl: isValidClientUrl,
    isValidClientAlias: isValidClientAlias,
    validateUrl: validateUrl,
    validateAlias: validateAlias,
    validatePassword: validatePassword,
    validateShortenInput: validateShortenInput,
    formatDisplay: formatDisplay,
    formatFull: formatFull,
    formatDisplayShortUrl: formatDisplay,
    formatFullShortUrl: formatFull,
    displayFromCode: displayFromCode,
    fullFromCode: fullFromCode,
    extractCode: extractCode,
    buildPayload: buildPayload,
    buildShortenRequest: buildShortenRequest,
    buildQrUrl: buildQrUrl,
    parseApiResponse: parseApiResponse,
    shortenWithFetch: shortenWithFetch,
    fetchStatsWithFetch: fetchStatsWithFetch,
    SETTINGS_KEY: SETTINGS_KEY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    parseSettings: parseSettings,
    normalizeSettings: normalizeSettings,
    normalizeUrlForCache: normalizeUrlForCache,
    urlsMatchForCache: urlsMatchForCache,
    findHistoryByUrl: findHistoryByUrl,
  };

  global.RingkasLib = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(globalThis);
