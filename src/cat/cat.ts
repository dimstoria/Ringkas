import * as THREE from 'three';
import {eyeMaterial, furMaterial, shadowMaterial} from './materials.js';
import {
  dress,
  EYE,
  lerp,
  sat,
  smooth,
  type CatShapes,
  type FurData,
  type MeshData,
} from './shape.js';
import type {CatMood} from '../lib/cat-mood.js';

const HEAD = new THREE.Vector3(-0.95, 1.2, 1.0);

interface Pose {
  /** 0 = mata terbuka, 1 = tertutup. */
  close: number;
  /** Lengkung garis mata tertutup: positif = senyum, negatif = tidur. */
  arc: number;
  pupil: number;
  roll: number;
  pitch: number;
  drop: number;
  tail: number;
  wag: number;
  earL: number;
  earR: number;
  /** Seberapa kuat mata mengikuti kursor. */
  follow: number;
  gx: number;
  gy: number;
}

const BASE: Pose = {
  close: 0, arc: 0, pupil: 0.62, roll: 0.05, pitch: 0.02, drop: 0, tail: 1, wag: 1, earL: 0, earR: 0, follow: 1, gx: 0, gy: 0,
};

const MOODS: Record<CatMood, Pose> = {
  biasa: BASE,
  intip: {...BASE, pupil: 0.8, roll: 0.14, pitch: 0.1, tail: 1.05, wag: 1.5, earL: -0.12, earR: -0.12, follow: 0.25, gx: -0.5, gy: -0.36},
  sandi: {...BASE, close: 1, arc: -0.35, roll: -0.06, pitch: 0.14, drop: -0.05, wag: 0.5, earL: 0.25, earR: 0.25, follow: 0.15},
  ngantuk: {...BASE, close: 0.55, arc: -0.3, pupil: 0.55, roll: 0.12, pitch: 0.14, drop: -0.07, tail: 1.08, wag: 0.4, earL: 0.14, earR: 0.14, follow: 0.4},
  senang: {...BASE, close: 1, arc: 0.75, roll: 0.1, pitch: -0.1, drop: 0.05, tail: 1.05, wag: 2, earL: -0.05, earR: -0.05, follow: 0.5},
  bingung: {...BASE, pupil: 0.44, roll: -0.32, pitch: -0.05, drop: 0.05, tail: 0.98, wag: 0.8, earL: 0.55, earR: -0.08, follow: 0.6},
  tidur: {...BASE, close: 1, arc: -0.45, roll: 0.13, pitch: 0.24, drop: -0.12, tail: 1.12, wag: 0.25, earL: 0.18, earR: 0.18, follow: 0},
};

/** Lapisan terluar digambar dulu supaya lapisan di bawahnya cepat terbuang. */
function shells(geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial, count: number) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geometry.index;
  for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a);
  const layer = new Float32Array(count);
  for (let i = 0; i < count; i++) layer[i] = 1 - i / (count - 1);
  g.setAttribute('layer', new THREE.InstancedBufferAttribute(layer, 1));
  g.instanceCount = count;
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

function toGeometry(mesh: MeshData | FurData) {
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(mesh.index, 1));
  g.setAttribute('position', new THREE.BufferAttribute(mesh.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(mesh.normal, 3));
  if ('comb' in mesh) {
    g.setAttribute('comb', new THREE.BufferAttribute(mesh.comb, 3));
    g.setAttribute('flen', new THREE.BufferAttribute(mesh.flen, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(mesh.tint, 1));
    g.setAttribute('rest', g.attributes.position);
    g.setAttribute('restN', g.attributes.normal);
  }
  return g;
}

export function createCat(shapes: CatShapes, {layers = 18, density = 0.6} = {}) {
  const cat = new THREE.Group();

  // Badan
  const bodyM = furMaterial({density: 34 * density, headShadow: true});
  const body = shells(toGeometry(shapes.body), bodyM, layers);
  cat.add(body);

  // Kepala
  const head = new THREE.Group();
  head.position.copy(HEAD);
  cat.add(head);
  const headM = furMaterial({density: 42 * density});
  head.add(shells(toGeometry(shapes.head), headM, layers));

  // Telinga
  const earG = toGeometry(shapes.ear);
  const ears = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * 0.66, 0.66, 0.05);
        p.add(shells(earG, furMaterial({density: 46 * density}), Math.round(layers * 0.6)));
    head.add(p);
    return p;
  });

  // Mata
  const eyes = [-1, 1].map((s) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 64, 48), eyeMaterial(s));
    m.position.set(s * EYE.x, EYE.y, EYE.z);
    m.rotation.y = s * 0.2;
    head.add(m);
    return m;
  });
  const ball = new THREE.SphereGeometry(EYE.r * 1.004, 48, 36);
  const lidG = toGeometry(
    dress(
      {
        position: ball.attributes.position.array as Float32Array,
        normal: ball.attributes.normal.array as Float32Array,
        index: new Uint32Array(ball.index!.array),
      },
      (x, _y, z) => ({comb: [x * 1.2, -0.7, 0], len: 0.045 * smooth(-0.1, 0.12, z) + 0.004}),
    ),
  );
  const lids = eyes.map((e, i) => {
    const m = shells(lidG, furMaterial({density: 42 * density}), Math.round(layers * 0.4));
    m.material.uniforms.uLid.value.set(1, 0, 0, i ? 1 : -1);
    e.add(m);
    return m;
  });

  // Hidung, mulut, kumis
  const nose = new THREE.Mesh(
    toGeometry(shapes.nose),
    new THREE.MeshPhysicalMaterial({color: 0xb4584a, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3}),
  );
  nose.position.set(0, -0.2, 0.985);
  head.add(nose);
  const line = (pts: number[][], r: number, color: number) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 24, r, 6), new THREE.MeshBasicMaterial({color}));
    head.add(m);
  };
  for (const s of [-1, 1]) {
    line([[0, -0.25, 1.012], [s * 0.004, -0.325, 1.022], [s * 0.05, -0.385, 1.03], [s * 0.125, -0.4, 1.03], [s * 0.2, -0.365, 1.005], [s * 0.235, -0.315, 0.975]], 0.0105, 0x8a7f86);
    for (const [i, y] of [[0, -0.27], [1, -0.33], [2, -0.39]])
      line([[s * 0.24, y, 0.95], [s * 0.7, y + 0.07 - i * 0.06, 0.98], [s * 1.32, y + 0.1 - i * 0.16, 0.72]], 0.0045, 0xa8a4ad);
  }

  // Ekor: tabung yang dibengkokkan tiap frame
  const RINGS = 46, SIDES = 18, L = 3.0;
  const tp: number[] = [], tn: number[] = [], ti: number[] = [], tc: number[] = [], tl: number[] = [], rest: number[] = [];
  const radius = (t: number) => (0.2 + 0.05 * Math.sin(t * Math.PI)) * Math.sqrt(1 - Math.pow(sat((t - 0.88) / 0.12), 2) * 0.999);
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
    const t = i / RINGS, a = (j / SIDES) * Math.PI * 2;
    tp.push(0, 0, 0); tn.push(0, 1, 0); tc.push(0, 0, 0);
    tl.push(0.17);
    rest.push(t * L, Math.cos(a) * radius(t), Math.sin(a) * radius(t));
    if (i < RINGS && j < SIDES) { const p = i * (SIDES + 1) + j; ti.push(p, p + 1, p + SIDES + 1, p + 1, p + SIDES + 2, p + SIDES + 1); }
  }
  const tailG = new THREE.BufferGeometry();
  const at = (n: string, v: number[], s: number) => { const b = new THREE.Float32BufferAttribute(v, s); tailG.setAttribute(n, b); return b; };
  const tPos = at('position', tp, 3), tNor = at('normal', tn, 3), tComb = at('comb', tc, 3);
  at('flen', tl, 1); at('tint', new Array(tl.length).fill(0), 1); at('rest', rest, 3);
  at('restN', rest.flatMap((_, i) => (i % 3 ? [] : [0, rest[i + 1] * 5, rest[i + 2] * 5])).map((v) => v || 0.0001), 3);
  for (const b of [tPos, tNor, tComb]) b.setUsage(THREE.DynamicDrawUsage);
  tailG.setIndex(ti);
  const tail = shells(tailG, furMaterial({density: 34 * density}), layers);
  tail.material.side = THREE.DoubleSide;
  cat.add(tail);

  const c = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), v = new THREE.Vector3();
  function bendTail(time: number, mood: Pose) {
    c.set(2.25, 0.42, -0.45);
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;
      const curl = lerp(0.1, 2.75, smooth(0.18, 1.0, t)) * mood.tail + Math.sin(time * 1.5 - t * 2.6) * 0.34 * t * mood.wag;
      const yaw = -0.35 + Math.sin(time * 0.85 - t * 1.8) * 0.3 * t * mood.wag;
      T.set(Math.cos(curl) * Math.cos(yaw), Math.sin(curl), -Math.sin(yaw) * Math.cos(curl)).normalize();
      if (i) c.addScaledVector(T, L / RINGS);
      B.set(0, 0, 1).addScaledVector(T, -T.z).normalize();
      N.crossVectors(B, T).normalize();
      const r = radius(t);
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, k = i * (SIDES + 1) + j;
        v.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        if (t > 0.9) v.addScaledVector(T, ((t - 0.9) / 0.1) * 1.6).normalize();
        tNor.setXYZ(k, v.x, v.y, v.z);
        const cy = c.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * r;
        tPos.setXYZ(k, c.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * r, Math.max(0.02, cy), c.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * r);
        tComb.setXYZ(k, T.x * 0.9, T.y * 0.9, T.z * 0.9);
      }
    }
    tPos.needsUpdate = tNor.needsUpdate = tComb.needsUpdate = true;
  }

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), shadowMaterial());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.5, 0.001, 0.4);
  shadow.renderOrder = -1;
  cat.add(shadow);

  const now: Pose = {...MOODS.biasa};
  const look = {x: 0, y: 0}, aim = {x: 0, y: 0};
  let mood: CatMood = 'biasa', blinkAt = 2.4, twitchAt = 4, twitchEar = 0;

  function update(time: number, dt: number) {
    const m = MOODS[mood], k = 1 - Math.exp(-dt * 7);
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] = lerp(now[key], m[key], key === 'close' ? 1 - Math.exp(-dt * 14) : k);
    const s = 1 - Math.exp(-dt * 9);
    look.x = lerp(look.x, aim.x, s); look.y = lerp(look.y, aim.y, s);
    const gx = look.x * now.follow + now.gx, gy = look.y * now.follow + now.gy;

    let blink = 0;
    if (time > blinkAt) {
      const b = (time - blinkAt) / 0.2;
      if (b >= 1) blinkAt = time + (Math.random() < 0.2 ? 0.15 : 2.2 + Math.random() * 3.5);
      else blink = Math.sin(b * Math.PI);
    }
    const close = Math.max(now.close, blink);
    const breath = Math.sin(time * (mood === 'tidur' ? 1.2 : 1.9));
    body.scale.set(1 + breath * 0.004, 1 + breath * 0.013, 1 + breath * 0.006);

    const purr = mood === 'senang' ? Math.sin(time * 7) * 0.035 : 0;
    head.rotation.set(now.pitch - gy * 0.24, gx * 0.42, now.roll + purr - gx * 0.05, 'YXZ');
    head.position.set(HEAD.x + gx * 0.07, HEAD.y + now.drop + breath * 0.014 + gy * 0.05, HEAD.z);
    bodyM.uniforms.uHead.value.set(head.position.x, head.position.y, head.position.z, 1);

    lids.forEach((l) => {
      l.visible = close > 0.02;
      l.material.uniforms.uLid.value.y = close;
      l.material.uniforms.uLid.value.z = now.arc;
    });
    eyes.forEach((e) => {
      const u = e.material.uniforms;
      u.uGaze.value.set(gx * 0.42 - e.rotation.y * 0.55, gy * 0.38, 1).normalize();
      u.uPupil.value = now.pupil;
      u.uClose.value = close;
      u.uArc.value = now.arc;
    });

    if (time > twitchAt + 0.35) { twitchAt = time + 2.5 + Math.random() * 5; twitchEar = Math.random() < 0.5 ? 0 : 1; }
    ears.forEach((p, i) => {
      const side = i ? 1 : -1, tw = time > twitchAt && i === twitchEar ? Math.sin(((time - twitchAt) / 0.35) * Math.PI * 3) * 0.13 : 0;
      const down = i ? now.earR : now.earL;
      p.rotation.set(-0.08 - down * 0.3, side * (0.22 + tw), -side * (0.36 + down + tw * 0.5));
    });
    bendTail(time, now);
  }

  return {
    object: cat,
    update,
    /** Arah pandang -1..1 relatif terhadap kepala. */
    lookAt(x: number, y: number) {
      aim.x = Math.max(-1, Math.min(1, x));
      aim.y = Math.max(-1, Math.min(1, y));
    },
    setMood(next: CatMood) {
      mood = next;
    },
  };
}
