import {describe, expect, it} from 'vitest';
import {VIEW_HASH, VIEWS, viewFromHash} from './views.js';

describe('viewFromHash', () => {
  it('mengenali setiap tampilan dari hash-nya', () => {
    for (const view of VIEWS) expect(viewFromHash(VIEW_HASH[view])).toBe(view);
  });

  it('membuka form saat hash kosong', () => {
    expect(viewFromHash('')).toBe('buat');
  });

  it('mengarahkan alamat lama ke Bantuan', () => {
    expect(viewFromHash('#cara-kerja')).toBe('bantuan');
    expect(viewFromHash('#faq')).toBe('bantuan');
  });

  it('mengabaikan hash yang bukan tampilan', () => {
    expect(viewFromHash('#main-content')).toBeNull();
    expect(viewFromHash('#toString')).toBeNull();
  });
});
