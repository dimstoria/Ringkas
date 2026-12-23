import type {View} from './views.js';

export type CatMood = 'biasa' | 'intip' | 'sandi' | 'ngantuk' | 'senang' | 'bingung' | 'tidur';

/** Apa yang sedang terjadi di form pembuat link. */
export type FormActivity =
  | 'idle'
  | 'typing'
  | 'alias'
  | 'expiry'
  | 'password'
  | 'password-shown'
  | 'utm'
  | 'error'
  | 'done';

export type StatsActivity = 'idle' | 'loading' | 'found' | 'error';

export interface CatScene {
  view: View;
  form: FormActivity;
  stats: StatsActivity;
  historyCount: number;
}

export interface CatReaction {
  mood: CatMood;
  say: string;
}

const FORM_REACTIONS: Record<FormActivity, CatReaction> = {
  idle: {mood: 'biasa', say: 'Mana link panjangnya?'},
  typing: {mood: 'intip', say: 'Wah, panjang juga.'},
  alias: {mood: 'intip', say: 'Kasih nama yang gampang diingat.'},
  expiry: {mood: 'ngantuk', say: 'Mau aktif sampai kapan?'},
  // Tidak mengintip kata sandi, kecuali pemiliknya sendiri yang menampilkannya.
  password: {mood: 'sandi', say: 'Aku nggak ngintip, janji.'},
  'password-shown': {mood: 'biasa', say: 'Eh, sandinya kelihatan.'},
  utm: {mood: 'biasa', say: 'Biar tahu pengunjungmu dari mana.'},
  error: {mood: 'bingung', say: 'Hmm, ada yang keliru.'},
  done: {mood: 'senang', say: 'Jadi! Tinggal disalin.'},
};

const STATS_REACTIONS: Record<StatsActivity, CatReaction> = {
  idle: {mood: 'intip', say: 'Link yang mana?'},
  loading: {mood: 'intip', say: 'Sebentar, aku hitung.'},
  found: {mood: 'senang', say: 'Ketemu!'},
  error: {mood: 'bingung', say: 'Hmm, coba cek lagi.'},
};

export function getCatReaction({view, form, stats, historyCount}: CatScene): CatReaction {
  switch (view) {
    case 'contoh':
      return {mood: 'intip', say: 'Yang mana, ya?'};
    case 'bantuan':
      return {mood: 'bingung', say: 'Mau tanya apa?'};
    case 'riwayat':
      return historyCount > 0
        ? {mood: 'intip', say: 'Ini semua buatanmu.'}
        : {mood: 'tidur', say: 'Zzz...'};
    case 'statistik':
      return STATS_REACTIONS[stats];
    case 'buat':
      return FORM_REACTIONS[form];
  }
}
