/**
 * Bentuk kucing ditulis sebagai fungsi jarak (SDF), lalu diubah jadi mesh halus.
 * Tidak memakai three.js supaya bisa dihitung di web worker.
 */
type Sdf = (x: number, y: number, z: number) => number;
type Vec3 = readonly number[];

export interface MeshData {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
}

export interface FurData extends MeshData {
  /** Arah sisir bulu. */
  comb: Float32Array;
  /** Panjang bulu. */
  flen: Float32Array;
  /** 1 = kulit telinga dalam, 0 = bulu hitam. */
  tint: Float32Array;
}

export interface CatShapes {
  body: FurData;
  head: FurData;
  ear: FurData;
  nose: MeshData;
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const sphere = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) =>
  Math.hypot(x - cx, y - cy, z - cz) - r;
const ellipsoid = (
  x: number, y: number, z: number,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number,
) => {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const capsule = (x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb: number) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
};

function gradient(f: Sdf, x: number, y: number, z: number, e = 0.004) {
  return [
    (f(x + e, y, z) - f(x - e, y, z)) / (2 * e),
    (f(x, y + e, z) - f(x, y - e, z)) / (2 * e),
    (f(x, y, z + e) - f(x, y, z - e)) / (2 * e),
  ];
}

/** Surface nets: satu titik per sel yang dilewati permukaan. */
function polygonize(f: Sdf, min: Vec3, max: Vec3, step: number): MeshData {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / step) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++)
        val[at(i, j, k)] = f(min[0] + i * step, min[1] + j * step, min[2] + k * step);

  const id = new Int32Array(val.length).fill(-1);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const corners: number[][] = [];
  for (let c = 0; c < 8; c++) corners.push([c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges: number[][] = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);

  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        const v = corners.map(([a, b, c]) => val[at(i + a, j + b, k + c)]);
        const inside = v.filter((q) => q < 0).length;
        if (inside === 0 || inside === 8) continue;
        let sx = 0, sy = 0, sz = 0, m = 0;
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t;
          sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t;
          sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t;
          m++;
        }
        let x = min[0] + (i + sx / m) * step, y = min[1] + (j + sy / m) * step, z = min[2] + (k + sz / m) * step;
        let g = [0, 1, 0];
        for (let it = 0; it < 3; it++) {
          g = gradient(f, x, y, z);
          const l2 = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1;
          const s = Math.max(-step * 0.5, Math.min(step * 0.5, f(x, y, z) / Math.sqrt(l2))) / Math.sqrt(l2);
          x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
        }
        const l = Math.hypot(...g) || 1;
        id[at(i, j, k)] = pos.length / 3;
        pos.push(x, y, z);
        nor.push(g[0] / l, g[1] / l, g[2] / l);
      }

  const tri = (a: number, b: number, c: number) => {
    const p = (q: number, o: number) => pos[q * 3 + o];
    const ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2);
    const wx = p(c, 0) - p(a, 0), wy = p(c, 1) - p(a, 1), wz = p(c, 2) - p(a, 2);
    const d = (uy * wz - uz * wy) * nor[a * 3] + (uz * wx - ux * wz) * nor[a * 3 + 1] + (ux * wy - uy * wx) * nor[a * 3 + 2];
    if (d >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, d: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    tri(a, b, c); tri(a, c, d);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const s = val[at(i, j, k)] < 0;
        if (s !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
        if (s !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i - 1, j, k)]);
        if (s !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
      }

  return {
    position: new Float32Array(pos),
    normal: new Float32Array(nor),
    index: new Uint32Array(idx),
  };
}

/** Tambah arah sisir, panjang bulu, dan warna per titik. */
export function dress(
  mesh: MeshData,
  groom: (x: number, y: number, z: number, nz: number) => {comb: Vec3; len: number; tint?: number},
): FurData {
  const {position: p, normal: n} = mesh;
  const count = p.length / 3;
  const comb = new Float32Array(p.length);
  const flen = new Float32Array(count);
  const tint = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    const r = groom(p[k], p[k + 1], p[k + 2], n[k + 2]);
    const d = r.comb[0] * n[k] + r.comb[1] * n[k + 1] + r.comb[2] * n[k + 2];
    for (let o = 0; o < 3; o++) comb[k + o] = r.comb[o] - d * n[k + o];
    flen[i] = r.len;
    tint[i] = r.tint ?? 0;
  }
  return {...mesh, comb, flen, tint};
}

export const EYE = {x: 0.43, y: 0.0, z: 0.66, r: 0.335};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sat = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const bodySDF: Sdf = (x, y, z) => {
  let d = ellipsoid(x, y, z, -0.55, 0.86, 0.1, 1.0, 0.86, 0.95);
  d = smin(d, ellipsoid(x, y, z, 0.55, 1.0, -0.25, 1.25, 0.98, 1.0), 0.6);
  d = smin(d, ellipsoid(x, y, z, 1.55, 0.92, -0.3, 1.05, 0.98, 1.05), 0.5);
  d = smin(d, ellipsoid(x, y, z, 1.5, 0.62, 0.42, 0.78, 0.62, 0.5), 0.22);
  d = smin(d, capsule(x, y, z, [1.35, 0.2, 0.75], [0.62, 0.19, 1.02], 0.24, 0.23), 0.16);
  for (const [a, b] of [[[-1.35, 0.34, 0.5], [-1.62, 0.25, 1.86]], [[-0.5, 0.34, 0.6], [-0.42, 0.25, 1.9]]]) {
    d = smin(d, capsule(x, y, z, a, b, 0.34, 0.27), 0.18);
    for (const o of [-0.15, 0, 0.15]) d = smin(d, sphere(x, y, z, b[0] + o, 0.19, b[2] + 0.2 - Math.abs(o) * 0.35, 0.125), 0.05);
  }
  return smax(d, -y + 0.01, 0.06);
};

const headSDF: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.08, 0, 1.12, 0.9, 0.9);
  d = smin(d, sphere(ax, y, z, 0.55, -0.27, 0.26, 0.52), 0.35);
  d = smin(d, sphere(ax, y, z, 0.135, -0.35, 0.82, 0.17), 0.16);
  d = smin(d, sphere(x, y, z, 0, -0.5, 0.7, 0.16), 0.16);
  d = smin(d, sphere(x, y, z, 0, -0.17, 0.83, 0.1), 0.2);
  return smax(d, -sphere(ax, y, z, EYE.x + 0.01, EYE.y, EYE.z + 0.1, EYE.r * 0.9), 0.08);
};

const earSDF: Sdf = (x, y, z) => {
  const t = sat((y + 0.25) / 1.1);
  const r = 0.5 * Math.pow(1 - t, 0.72) + 0.012;
  let d = (Math.hypot(x, z / 0.42) - r) * 0.42;
  d = smax(d, -y - 0.24, 0.05);
  d = smax(d, y - 0.84, 0.05);
  return smax(d, -ellipsoid(x, y, z, 0, 0.2, 0.22, 0.29, 0.47, 0.2), 0.05);
};

const noseSDF: Sdf = (x, y, z) =>
  smin(
    capsule(Math.abs(x), y, z, [0, 0.02, 0], [0.062, 0.028, -0.012], 0.045, 0.036),
    sphere(x, y, z, 0, -0.03, 0, 0.034),
    0.05,
  );

export function buildCatShapes(): CatShapes {
  const body = dress(polygonize(bodySDF, [-2.2, -0.1, -1.6], [2.9, 2.3, 2.5], 0.08), (x, y, z) => {
    const paw = smooth(1.15, 1.5, z) + smooth(0.55, 0.75, z) * smooth(0.55, 0.35, y);
    return {comb: [0.75, -0.35, z > 1 ? 0.5 : -0.1], len: lerp(0.2, 0.06, sat(paw))};
  });
  const head = dress(polygonize(headSDF, [-1.4, -1.1, -1.2], [1.4, 1.2, 1.25], 0.06), (x, y, z) => {
    const toEye = Math.hypot(Math.abs(x) - EYE.x, y - EYE.y, z - EYE.z - 0.05);
    const muzzle = smooth(0.42, 0.22, Math.hypot(x, y + 0.3)) * smooth(0.6, 0.8, z);
    const len = lerp(0.15 * smooth(EYE.r, EYE.r * 1.55, toEye), 0.035, muzzle);
    const l = Math.hypot(x, y + 0.1) || 1;
    return {comb: [(x / l) * 0.8, ((y + 0.1) / l) * 0.55 - 0.15, -0.35], len};
  });
  const ear = dress(polygonize(earSDF, [-0.7, -0.35, -0.4], [0.7, 1.0, 0.4], 0.04), (x, y, z, nz) => {
    const inner =
      smooth(0.1, 0.55, nz) * smooth(0.36, 0.2, Math.abs(x) + y * 0.2) * smooth(0.7, 0.5, y);
    return {comb: [x * 0.6, 0.8, 0], len: lerp(0.075, 0.05, inner), tint: inner};
  });
  const nose = polygonize(noseSDF, [-0.16, -0.12, -0.1], [0.16, 0.12, 0.1], 0.016);
  return {body, head, ear, nose};
}
