import * as THREE from 'three';

export const LIGHT = {
  key: new THREE.Vector3(-0.55, 0.95, 0.75).normalize(),
  rim: new THREE.Vector3(0.75, 0.75, -0.75).normalize(),
};

const lightGLSL = /* glsl */ `
  uniform vec3 uKey; uniform vec3 uRim;
`;

/** Bulu: beberapa lapis kulit tipis yang dilubangi jadi helai rambut. */
export function furMaterial({density = 40, headShadow = false} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uKey: {value: LIGHT.key},
      uRim: {value: LIGHT.rim},
      uDensity: {value: density},
      uHead: {value: new THREE.Vector4(0, 0, 0, headShadow ? 1 : 0)},
      uLid: {value: new THREE.Vector4(0, 0, 0, 0)}, // aktif, tutup, lengkung, sisi
    },
    vertexShader: /* glsl */ `
      attribute vec3 comb; attribute float flen; attribute float tint;
      attribute vec3 rest; attribute vec3 restN; attribute float layer;
      varying float vH; varying vec3 vRest; varying vec3 vRestN; varying vec3 vN; varying vec3 vW; varying vec3 vT; varying float vTint; varying float vLen;
      void main() {
        vH = layer; vRest = rest; vRestN = restN; vTint = tint; vLen = flen;
        vec3 dir = normalize(normal + comb * (0.35 + 1.1 * layer));
        vec3 p = position + dir * flen * layer;
        vec4 w = modelMatrix * vec4(p, 1.0);
        w.y -= flen * 0.18 * layer * layer;
        w.y = max(w.y, 0.004 + 0.01 * layer);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vT = normalize(mat3(modelMatrix) * (normal * 0.5 + comb));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${lightGLSL}
      uniform float uDensity; uniform vec4 uHead; uniform vec4 uLid;
      varying float vH; varying vec3 vRest; varying vec3 vRestN; varying vec3 vN; varying vec3 vW; varying vec3 vT; varying float vTint; varying float vLen;
      vec4 hash(vec3 p) {
        vec4 q = fract(vec4(p.xyzx) * vec4(.1031, .1030, .0973, .1099));
        q += dot(q, q.wzxy + 33.33);
        return fract((q.xxyz + q.yzzw) * q.zywx);
      }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        #define H(a) hash(i + a).x
        return mix(mix(mix(H(vec3(0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
                   mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        vec3 rn = normalize(vRestN);
        if (uLid.x > .5) {
          vec3 lp = normalize(vRest);
          float ln = -.12 + uLid.z * (.30 - 1.15 * lp.x * lp.x);
          float tp = mix(1.25, ln, uLid.y) - .10 * (1. - uLid.y) * lp.x * uLid.w, bt = mix(-1.25, ln, uLid.y);
          float gap = mix(.075, .035, smoothstep(-.2, .4, uLid.z)) * smoothstep(.8, 1., uLid.y) * smoothstep(1., .7, abs(lp.x));
          if (lp.y < tp + gap && lp.y > bt - gap) discard;
        }
        vec3 q = vRest * uDensity + 100.;
        vec4 r = hash(floor(q));
        float clump = noise(vRest * 7. + 40.);
        if (vH > 0.001) {
          vec3 l = fract(q) - .5 - (r.xyz - .5) * .45;
          l -= rn * dot(l, rn);
          float tall = mix(.45, 1., r.w) * mix(.72, 1.05, clump);
          float w = .56 * (1. - pow(vH / tall, 1.4));
          if (vH > tall || length(l) > w || vLen < .002) discard;
        }
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), T = normalize(vT);
        float kd = max(0., dot(N, uKey) * .6 + .4);
        float ndv = max(0., dot(N, V));
        vec3 Hk = normalize(uKey + V), Hr = normalize(uRim + V);
        float sk = pow(sqrt(max(0., 1. - pow(dot(T, Hk), 2.))), 22.) * max(0., dot(N, uKey) + .15);
        float sr = pow(sqrt(max(0., 1. - pow(dot(T, Hr), 2.))), 10.) * max(0., dot(N, uRim) + .25);
        float rim = pow(1. - ndv, 2.6);
        float ao = mix(.35, 1., vH) * mix(.55, 1., smoothstep(0., .7, vW.y));
        if (uHead.w > .5) ao *= mix(.42, 1., smoothstep(.95, 1.75, distance(vW * vec3(1., .9, 1.), uHead.xyz * vec3(1., .9, 1.))));
        vec3 dark = vec3(.0045, .004, .0055), tip = vec3(.026, .024, .030);
        vec3 pinkA = vec3(.24, .085, .08), pinkB = vec3(.50, .23, .205);
        vec3 base = mix(mix(dark, tip, vH * .8 + .1), mix(pinkA, pinkB, vH * .6 + .4), vTint);
        base *= mix(mix(.8, 1.25, r.y), 1., vTint * .7);
        vec3 c = base * (.42 + 1.05 * kd);
        c += vec3(.20, .19, .215) * sk * .42 * mix(.6, 1.3, r.y) * (1. - vTint * .7);
        c += vec3(.46, .46, .52) * (sr * .20 + rim * .13 * (.25 + .75 * max(0., N.y * .5 + .5))) * (1. - vTint * .5);
        c *= ao;
        gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.);
      }`,
  });
}

/** Bola mata: iris, pupil, pantulan cahaya, dan kelopak digambar di shader. */
export function eyeMaterial(side: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uGaze: {value: new THREE.Vector3(0, 0, 1)},
      uPupil: {value: 0.5},
      uClose: {value: 0},
      uArc: {value: 0},
      uSide: {value: side},
      uKey: {value: LIGHT.key},
    },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main() { vP = normalize(position); vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uGaze; uniform float uPupil, uClose, uArc, uSide; uniform vec3 uKey;
      varying vec3 vP; varying vec3 vN; varying vec3 vW;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        vec3 p = normalize(vP), g = normalize(uGaze), N = normalize(vN), V = normalize(cameraPosition - vW);
        vec3 r = normalize(cross(vec3(0., 1., 0.), g)), u = cross(g, r);
        float a = acos(clamp(dot(p, g), -1., 1.));
        vec2 q = vec2(dot(p, r), dot(p, u)); q = normalize(q + 1e-5) * a;
        float fw = fwidth(a) * 1.2 + .004;
        float pup = length(q * vec2(1.12, 1.)) ;
        float ang = atan(q.y, q.x);
        float fib = .5 + .5 * sin(ang * 46. + 5. * hash(floor(ang * 9.)));
        vec3 amber = mix(vec3(1., .60, .10), vec3(.93, .30, .035), smoothstep(uPupil, 1.12, a));
        amber = mix(amber, vec3(1., .80, .28), .55 * smoothstep(.25, -.75, q.y) * smoothstep(1.15, .6, a));
        amber *= .92 + .10 * fib * smoothstep(uPupil, uPupil + .35, a);
        amber *= mix(1., .55, smoothstep(.1, .9, p.y));
        vec3 c = mix(amber, vec3(.10, .035, .012), smoothstep(1.02, 1.22, a));
        c = mix(vec3(.008, .007, .010), c, smoothstep(uPupil - fw, uPupil + fw, pup));
        vec3 h1 = normalize(vec3(-.36, .46, .80)), h2 = normalize(vec3(.34, -.30, .88));
        float d1 = acos(clamp(dot(p, h1), -1., 1.)), d2 = acos(clamp(dot(p, h2), -1., 1.));
        c = mix(c, vec3(1.), smoothstep(.215 + fw, .215 - fw, d1));
        c = mix(c, vec3(1.), .75 * smoothstep(.095 + fw, .095 - fw, d2));
        c += vec3(.25) * pow(1. - max(0., dot(N, V)), 4.);
        // Kelopak
        float line = -.12 + uArc * (.30 - 1.15 * p.x * p.x);
        float top = mix(1.25, line, uClose) - .10 * (1. - uClose) * p.x * uSide;
        float bot = mix(-1.25, line, uClose);
        float lid = max(smoothstep(top - fw, top + fw, p.y), smoothstep(bot + fw, bot - fw, p.y));
        float kd = max(0., dot(N, uKey) * .6 + .4);
        vec3 lidC = pow(vec3(.035, .032, .040) * (.5 + 1.2 * kd), vec3(1. / 2.2));
        lid = mix(lid, 1., smoothstep(.9, .97, uClose));
        float crease = smoothstep(.09, .06, abs(p.y - line)) * smoothstep(.9, .97, uClose);
        lidC = mix(lidC, vec3(.86, .42, .17), crease);
        float shade = smoothstep(.20, 0., top - p.y) * (1. - lid);
        c = mix(c * (1. - .55 * shade), lidC, lid);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
}

/** Bayangan lembut di bawah badan dan kaki. */
export function shadowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW;
      float blob(vec2 c, vec2 r, float k) { vec2 d = (vW.xz - c) / r; return k * exp(-dot(d, d) * 1.6); }
      void main() {
        float a = blob(vec2(.55, .1), vec2(2.1, 1.05), .85) + blob(vec2(-1.55, 1.3), vec2(.5, .95), .75) + blob(vec2(-.45, 1.3), vec2(.5, .95), .75) + blob(vec2(-1., .9), vec2(1.2, .9), .35) + blob(vec2(.9, .95), vec2(.75, .4), .7) + blob(vec2(2.7, -.3), vec2(.9, .45), .32);
        // Memudar sebelum tepi kanvas supaya tidak terpotong lurus.
        a = min(a, .82) * smoothstep(2.75, 1.9, vW.z) * smoothstep(-2.3, -1.6, vW.x) * smoothstep(3.7, 2.6, vW.x);
        gl_FragColor = vec4(.05, .045, .06, a);
      }`,
  });
}
