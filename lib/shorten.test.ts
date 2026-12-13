import {describe, expect, it} from 'vitest';
import {isValidCustomCode, isValidHttpUrl, isValidShortCode, MAX_URL_LENGTH} from './shorten.js';

describe('isValidHttpUrl', () => {
  it('accepts http and https URLs', () => {
    expect(isValidHttpUrl('https://example.com')).toBe(true);
    expect(isValidHttpUrl('http://example.com/path?query=1')).toBe(true);
  });

  it('rejects non-http(s) protocols and malformed input', () => {
    expect(isValidHttpUrl('ftp://example.com')).toBe(false);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('not a url')).toBe(false);
    expect(isValidHttpUrl('')).toBe(false);
  });

  it('rejects overly long URLs', () => {
    const longUrl = `https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`;
    expect(isValidHttpUrl(longUrl)).toBe(false);
  });

  it('rejects localhost, private IPs, and self-redirect domains', () => {
    expect(isValidHttpUrl('http://localhost:3000/test')).toBe(false);
    expect(isValidHttpUrl('http://127.0.0.1/admin')).toBe(false);
    expect(isValidHttpUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isValidHttpUrl('http://192.168.1.1/')).toBe(false);
    expect(isValidHttpUrl('http://[::1]/')).toBe(false);
    expect(isValidHttpUrl('https://rks.biz.id/abc12')).toBe(false);
    expect(isValidHttpUrl('https://sub.rks.biz.id/abc12')).toBe(false);
  });
});

describe('isValidCustomCode', () => {
  it('accepts alphanumeric codes with dashes/underscores, 3-32 chars', () => {
    expect(isValidCustomCode('my-link')).toBe(true);
    expect(isValidCustomCode('my_link_123')).toBe(true);
  });

  it('rejects codes that are too short, too long, contain invalid characters, or are reserved', () => {
    expect(isValidCustomCode('ab')).toBe(false);
    expect(isValidCustomCode('a'.repeat(33))).toBe(false);
    expect(isValidCustomCode('has space')).toBe(false);
    expect(isValidCustomCode('has.dot')).toBe(false);
    expect(isValidCustomCode('favicon.svg')).toBe(false);
    expect(isValidCustomCode('logo-ringkas-lockup.png')).toBe(false);
    expect(isValidCustomCode('api')).toBe(false);
  });
});

describe('isValidShortCode', () => {
  it('accepts generated 5-char codes and custom aliases', () => {
    expect(isValidShortCode('aB3_x')).toBe(true);
    expect(isValidShortCode('jadwal-acara')).toBe(true);
  });

  it('rejects invalid or reserved codes for stats lookup', () => {
    expect(isValidShortCode('')).toBe(false);
    expect(isValidShortCode('ab')).toBe(false);
    expect(isValidShortCode('robots.txt')).toBe(false);
    expect(isValidShortCode('../etc')).toBe(false);
  });
});
