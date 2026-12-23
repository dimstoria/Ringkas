/** Ukuran kanvas kucing, dipisah dari three.js supaya bisa dipakai sebelum 3D-nya dimuat. */
export const CAT_ASPECT = 1.8;

export interface CatFrame {
  /** Letak lantai (telapak kaki depan) dari atas kanvas, 0..1. */
  floor: number;
  /** Letak kepala di kanvas, 0..1. */
  head: {x: number; y: number};
}

/** Dihitung dari kamera di stage.ts; ikut diubah bila kameranya diubah. */
export const CAT_FRAME: CatFrame = {floor: 0.932, head: {x: 0.231, y: 0.54}};
