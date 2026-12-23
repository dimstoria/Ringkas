import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  insertLink: vi.fn(),
}));

vi.mock('./db.js', () => db);

import {createShortLink, ShortenError} from './shorten.js';

const LINK = {
  code: 'promo-kopi',
  originalUrl: 'https://example.com/menu',
  clicks: 0,
  createdAt: '2026-12-12T10:00:00.000Z',
};

describe('createShortLink random code', () => {
  it('uses only lowercase letters and digits', async () => {
    db.insertLink.mockReset();
    db.insertLink.mockResolvedValue(LINK);
    for (let i = 0; i < 300; i++) await createShortLink('https://example.com/menu');
    for (const [code] of db.insertLink.mock.calls) expect(code).toMatch(/^[a-z0-9]{5}$/);
  });
});

describe('createShortLink alias path', () => {
  beforeEach(() => {
    db.insertLink.mockReset();
  });

  it('inserts the alias directly and returns the created link', async () => {
    db.insertLink.mockResolvedValue(LINK);

    const link = await createShortLink('https://example.com/menu', 'promo-kopi');

    expect(link).toEqual(LINK);
    expect(db.insertLink).toHaveBeenCalledTimes(1);
    expect(db.insertLink).toHaveBeenCalledWith('promo-kopi', 'https://example.com/menu');
  });

  it('maps a unique violation on insert to the same 409 alias error', async () => {
    db.insertLink.mockRejectedValue(Object.assign(new Error('duplicate key'), {code: '23505'}));

    let caught: unknown;
    try {
      await createShortLink('https://example.com/menu', 'promo-kopi');
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ShortenError);
    expect(caught).toMatchObject({
      status: 409,
      message: 'Alias tersebut sudah dipakai tautan lain. Coba tulis variasi nama yang berbeda.',
    });
    expect(db.insertLink).toHaveBeenCalledTimes(1);
  });

  it('normalizes uppercase custom aliases to lowercase before inserting', async () => {
    db.insertLink.mockResolvedValue(LINK);

    await createShortLink('https://example.com/menu', 'Promo-Kopi');

    expect(db.insertLink).toHaveBeenCalledWith('promo-kopi', 'https://example.com/menu');
  });

  it('does not map other database errors to 409', async () => {
    db.insertLink.mockRejectedValue(new Error('connection lost'));

    await expect(createShortLink('https://example.com/menu', 'promo-kopi')).rejects.toThrow(
      'connection lost',
    );
  });
});
