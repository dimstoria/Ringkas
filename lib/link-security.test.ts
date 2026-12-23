import {describe, expect, it} from 'vitest';
import {
  getLinkStatus,
  hashLinkPassword,
  isLinkDisabled,
  isLinkExpired,
  parseExpiresIn,
  renderDisabledLinkHtml,
  renderExpiredLinkHtml,
  renderPasswordGateHtml,
  renderUnlockedHtml,
  validateLinkPassword,
  verifyLinkPassword,
} from './link-security.js';

describe('parseExpiresIn & status helpers', () => {
  it('accepts empty or never as permanent links', () => {
    expect(parseExpiresIn(undefined)).toEqual({valid: true, expiresAt: null, preset: null});
    expect(parseExpiresIn('')).toEqual({valid: true, expiresAt: null, preset: null});
    expect(parseExpiresIn('never')).toEqual({valid: true, expiresAt: null, preset: null});
  });

  it('computes exact future dates for valid presets and rejects invalid ones', () => {
    const now = Date.UTC(2026, 11, 13, 12, 0, 0);
    const res1h = parseExpiresIn('1h', now);
    expect(res1h.valid).toBe(true);
    expect(res1h.preset).toBe('1h');
    expect(res1h.expiresAt?.getTime()).toBe(now + 3600 * 1000);

    const res7d = parseExpiresIn('7d', now);
    expect(res7d.valid).toBe(true);
    expect(res7d.expiresAt?.getTime()).toBe(now + 604800 * 1000);

    expect(parseExpiresIn('99y', now).valid).toBe(false);
    expect(parseExpiresIn(123, now).valid).toBe(false);
  });

  it('evaluates expired, disabled, and active link states', () => {
    const now = Date.UTC(2026, 11, 13, 12, 0, 0);
    expect(isLinkExpired(new Date(now - 1000).toISOString(), now)).toBe(true);
    expect(isLinkExpired(new Date(now + 60_000).toISOString(), now)).toBe(false);
    expect(isLinkDisabled('2026-12-13T10:00:00.000Z')).toBe(true);
    expect(isLinkDisabled(null)).toBe(false);

    expect(
      getLinkStatus(
        {
          expiresAt: new Date(now - 1000).toISOString(),
          disabledAt: '2026-12-13T10:00:00.000Z',
        },
        now,
      ),
    ).toBe('disabled');
    expect(getLinkStatus({expiresAt: new Date(now - 1000).toISOString()}, now)).toBe('expired');
    expect(getLinkStatus({expiresAt: new Date(now + 60_000).toISOString()}, now)).toBe('active');
  });
});

describe('password validation and scrypt hashing', () => {
  it('validates optional passwords (4-64 chars)', () => {
    expect(validateLinkPassword(undefined)).toEqual({valid: true, password: null});
    expect(validateLinkPassword('')).toEqual({valid: true, password: null});
    expect(validateLinkPassword('abc').valid).toBe(false);
    expect(validateLinkPassword('a'.repeat(65)).valid).toBe(false);
    expect(validateLinkPassword('rahasia123')).toEqual({valid: true, password: 'rahasia123'});
  });

  it('hashes and verifies passwords with scrypt and timingSafeEqual', () => {
    const hash = hashLinkPassword('rahasia-ringkas');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyLinkPassword('rahasia-ringkas', hash)).toBe(true);
    expect(verifyLinkPassword('salah', hash)).toBe(false);
    expect(verifyLinkPassword('rahasia-ringkas', 'corrupt-hash')).toBe(false);
  });
});

describe('HTML page renderers', () => {
  it('escapes code and messages with zero inline scripts', () => {
    const expired = renderExpiredLinkHtml('promo<script>');
    expect(expired).toContain('rks.biz.id/promo&lt;script&gt;');
    expect(expired).not.toContain('<script>');

    const disabled = renderDisabledLinkHtml('bad1', 'Phishing <img onerror=alert(1)>');
    expect(disabled).toContain('Phishing &lt;img onerror=alert(1)&gt;');
    expect(disabled).not.toContain('<script>');

    const gate = renderPasswordGateHtml({code: 'vip1', error: 'Sandi <salah>'});
    expect(gate).toContain('action="/api/unlock"');
    expect(gate).toContain('Sandi &lt;salah&gt;');
    expect(gate).not.toContain('<script>');

    const unlocked = renderUnlockedHtml('https://example.com/?a=1&b="><script>');
    expect(unlocked).toContain(
      '<meta http-equiv="refresh" content="0;url=https://example.com/?a=1&amp;b=&quot;&gt;&lt;script&gt;" />',
    );
    expect(unlocked).not.toContain('<script>');
  });
});
