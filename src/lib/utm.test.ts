import {describe, expect, it} from 'vitest';
import {appendUtmParams, countActiveUtm, EMPTY_UTM} from './utm.js';

describe('utm helpers', () => {
  it('counts active UTM fields', () => {
    expect(countActiveUtm(EMPTY_UTM)).toBe(0);
    expect(
      countActiveUtm({source: 'instagram', medium: 'social', campaign: ' ', content: ''}),
    ).toBe(2);
  });

  it('appends UTM params while preserving existing query params and hash fragments', () => {
    const merged = appendUtmParams('https://toko.id/produk?ref=123#atas', {
      source: 'instagram',
      medium: 'social',
      campaign: 'bio',
      content: '',
    });
    expect(merged).toBe(
      'https://toko.id/produk?ref=123&utm_source=instagram&utm_medium=social&utm_campaign=bio#atas',
    );
  });

  it('returns trimmed input unchanged for invalid URLs or empty UTM', () => {
    expect(appendUtmParams('  not-a-url  ', {source: 'ig', medium: '', campaign: '', content: ''})).toBe(
      'not-a-url',
    );
    expect(appendUtmParams('https://toko.id/a', EMPTY_UTM)).toBe('https://toko.id/a');
  });
});
