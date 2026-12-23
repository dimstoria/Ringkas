export const VIEWS = ['buat', 'contoh', 'riwayat', 'statistik', 'bantuan'] as const;
export type View = (typeof VIEWS)[number];

export const VIEW_HASH: Record<View, string> = {
  buat: '#shorten',
  contoh: '#contoh-pakai',
  riwayat: '#riwayat',
  statistik: '#statistik',
  bantuan: '#bantuan',
};

const HASH_VIEW: Record<string, View> = {
  '': 'buat',
  '#': 'buat',
  // Alamat lama tetap berlaku.
  '#cara-kerja': 'bantuan',
  '#faq': 'bantuan',
  ...Object.fromEntries(VIEWS.map((view) => [VIEW_HASH[view], view])),
};

/** null berarti hash itu bukan milik navigasi, misalnya tautan lompat ke isi. */
export function viewFromHash(hash: string): View | null {
  return Object.hasOwn(HASH_VIEW, hash) ? HASH_VIEW[hash] : null;
}
