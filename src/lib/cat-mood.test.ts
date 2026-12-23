import {describe, expect, it} from 'vitest';
import {getCatReaction, type CatScene} from './cat-mood.js';

const scene = (over: Partial<CatScene>): CatScene => ({
  view: 'buat',
  form: 'idle',
  stats: 'idle',
  historyCount: 0,
  ...over,
});

describe('getCatReaction', () => {
  it('menutup mata saat kata sandi diketik, tapi tidak saat sandi ditampilkan', () => {
    expect(getCatReaction(scene({form: 'password'})).mood).toBe('sandi');
    expect(getCatReaction(scene({form: 'password-shown'})).mood).toBe('biasa');
  });

  it('bereaksi pada hasil dan kesalahan form', () => {
    expect(getCatReaction(scene({form: 'done'})).mood).toBe('senang');
    expect(getCatReaction(scene({form: 'error'})).mood).toBe('bingung');
  });

  it('tidur hanya saat riwayat kosong', () => {
    expect(getCatReaction(scene({view: 'riwayat'})).mood).toBe('tidur');
    expect(getCatReaction(scene({view: 'riwayat', historyCount: 2})).mood).toBe('intip');
  });

  it('mengikuti tampilan yang terbuka, bukan keadaan form di belakangnya', () => {
    const reaction = getCatReaction(scene({view: 'statistik', form: 'error', stats: 'found'}));
    expect(reaction).toEqual({mood: 'senang', say: 'Ketemu!'});
  });
});
