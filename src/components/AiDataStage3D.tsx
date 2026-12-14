import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

export type StageMode = 'orbit' | 'sphere';
export type StageActivity = 'idle' | 'typing' | 'loading' | 'success' | 'error';

interface AiDataStage3DProps {
  mode: StageMode;
  activity: StageActivity;
  onSpiritClick?: () => void;
}

function easeInOutCubic(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const WAVE_RING_VERTEX_SHADER = `
  attribute float aRingT;
  uniform float uTime;
  uniform float uRingScale;
  uniform float uWaveAmp;
  uniform vec2 uPointer;
  varying float vWave;
  varying float vRingT;

  void main() {
    vec2 xy = position.xy * uRingScale;
    float r = length(xy);
    float env = smoothstep(0.55, 1.2, r) * (1.0 - smoothstep(2.6, 3.8, r));
    float liquidWave = sin(r * 3.2 - uTime * 2.1) * 0.14 * env;

    float d = length(xy - uPointer * 1.9);
    float cursorWave = exp(-d * 0.9) * sin(d * 3.5 - uTime * 2.4) * 0.08 * env;

    float disp = (liquidWave + cursorWave) * uWaveAmp;
    vWave = disp;
    vRingT = aRingT;

    vec3 pos = vec3(xy, disp);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const WAVE_RING_FRAGMENT_SHADER = `
  uniform float uOpacity;
  varying float vWave;
  varying float vRingT;

  void main() {
    float crest = smoothstep(-0.12, 0.14, vWave);
    vec3 innerCol = vec3(1.0, 1.0, 1.0);
    vec3 midCol = vec3(0.58, 0.64, 0.99);
    vec3 outerCol = vec3(0.32, 0.36, 0.88);

    vec3 col = mix(innerCol, midCol, smoothstep(0.0, 0.45, vRingT));
    col = mix(col, outerCol, smoothstep(0.45, 1.0, vRingT));
    col = mix(col, vec3(1.0), crest * 0.28);

    float radialFade = pow(max(0.0, 1.0 - vRingT * 0.85), 1.6);
    float alpha = uOpacity * radialFade * (0.34 + 0.36 * crest);
    gl_FragColor = vec4(col, alpha);
  }
`;

const BOKEH_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform float uWaveAmp;
  uniform vec2 uPointer;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSize;

  void main() {
    vColor = color;
    vec2 xy = position.xy * uScale;
    float r = length(xy);
    float env = smoothstep(0.55, 1.2, r) * (1.0 - smoothstep(2.6, 3.8, r));
    float liquidWave = sin(r * 3.2 - uTime * 2.1) * 0.14 * env;
    float d = length(xy - uPointer * 1.9);
    float cursorWave = exp(-d * 0.9) * sin(d * 3.5 - uTime * 2.4) * 0.08 * env;

    vec3 pos = vec3(xy, position.z + (liquidWave + cursorWave) * uWaveAmp);

    vAlpha = 0.52 + 0.48 * sin(uTime * 1.4 + aPhase);
    vSize = aSize;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (11.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BOKEH_FRAGMENT_SHADER = `
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSize;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float softness = vSize > 4.0 ? 0.02 : 0.12;
    float glow = pow(smoothstep(0.5, softness, dist), vSize > 4.0 ? 1.8 : 1.1);
    float tierAlpha = vSize > 4.0 ? 0.52 : 0.88;
    gl_FragColor = vec4(vColor, glow * vAlpha * uOpacity * tierAlpha);
  }
`;

const SPHERE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uEnergy;
  uniform vec2 uPointer;
  varying float vElevation;
  varying vec3 vNormalPos;

  void main() {
    vec3 pos = position;
    vec3 dir = normalize(pos);

    float wave1 = sin(pos.x * 2.0 + uTime * 1.05) * cos(pos.y * 1.9 - uTime * 0.85);
    float wave2 = sin(pos.z * 2.4 - uTime * 1.25) * 0.5;
    float pointerInfluence = dot(dir.xy, uPointer) * 0.25;
    float ripple = (wave1 * 0.038 + wave2 * 0.02 + pointerInfluence * 0.06) * uEnergy;

    pos += dir * ripple;

    vElevation = pos.y;
    vNormalPos = dir;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SPHERE_FRAGMENT_SHADER = `
  uniform float uOpacity;
  uniform float uEnergy;
  varying float vElevation;
  varying vec3 vNormalPos;

  void main() {
    float verticalMix = smoothstep(-2.15, 1.85, vElevation);
    vec3 indigo = vec3(0.40, 0.44, 0.98);
    vec3 periwinkle = vec3(0.66, 0.72, 1.0);
    vec3 pureWhite = vec3(1.0, 1.0, 1.0);

    vec3 col = mix(indigo, periwinkle, smoothstep(0.0, 0.55, verticalMix));
    col = mix(col, pureWhite, smoothstep(0.45, 0.92, verticalMix));

    float rim = 1.0 - abs(vNormalPos.z);
    float alpha = uOpacity * (0.36 + 0.50 * verticalMix + 0.14 * rim);
    alpha = clamp(alpha * (0.9 + 0.1 * uEnergy), 0.0, 1.0);

    gl_FragColor = vec4(col, alpha);
  }
`;

const NODES_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uEnergy;
  uniform vec2 uPointer;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSize;

  void main() {
    vColor = color;
    vec3 pos = position;
    vec3 dir = normalize(pos);
    float wave1 = sin(pos.x * 2.0 + uTime * 1.05) * cos(pos.y * 1.9 - uTime * 0.85);
    float wave2 = sin(pos.z * 2.4 - uTime * 1.25) * 0.5;
    float pointerInfluence = dot(dir.xy, uPointer) * 0.25;
    pos += dir * (wave1 * 0.038 + wave2 * 0.02 + pointerInfluence * 0.06) * uEnergy;

    vAlpha = 0.55 + 0.45 * sin(uTime * 1.5 + aPhase);
    vSize = aSize;
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

function createHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    grad.addColorStop(0, 'rgba(199, 210, 254, 0.26)');
    grad.addColorStop(0.45, 'rgba(99, 102, 241, 0.12)');
    grad.addColorStop(1, 'rgba(4, 4, 7, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function AiDataStage3D({
  mode,
  activity,
  onSpiritClick,
}: AiDataStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<StageMode>(mode);
  const activityRef = useRef<StageActivity>(activity);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    activityRef.current = activity;
  }, [activity]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const getDpr = () =>
      Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);

    const width = container.clientWidth || window.innerWidth || 1024;
    const height = container.clientHeight || 620;
    renderer.setPixelRatio(getDpr());
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, 0.42, 7.6);
    camera.lookAt(0, 0, 0);

    // Studio Softbox IBL via RoomEnvironment + PMREMGenerator
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envRT.texture;

    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x312e81, 0.85));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(2.2, 3.8, 4.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc7d2fe, 1.1);
    rimLight.position.set(-2.0, 2.5, -3.2);
    scene.add(rimLight);

    // =========================================================================
    // 1. ORBIT STATE: 14 Liquid Wave Rings + 180 Dreamy Bokeh + Forma Spirit
    // =========================================================================
    const orbitPlane = new THREE.Group();
    orbitPlane.rotation.x = 1.26;
    orbitPlane.position.y = -0.14;
    scene.add(orbitPlane);

    const haloTexture = createHaloTexture();
    const haloGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.z = -0.04;
    orbitPlane.add(haloMesh);

    const ringCount = 14;
    const ringSegments = 160;
    const ringUniforms = {
      uTime: {value: 0},
      uRingScale: {value: 1},
      uWaveAmp: {value: 1},
      uPointer: {value: new THREE.Vector2(0, 0)},
      uOpacity: {value: 1},
    };

    const ringPositions: number[] = [];
    const ringTs: number[] = [];
    for (let i = 0; i < ringCount; i++) {
      const ringT = i / (ringCount - 1);
      const radius = 0.68 + ringT * 2.97;
      for (let s = 0; s < ringSegments; s++) {
        const a0 = (s / ringSegments) * Math.PI * 2;
        const a1 = ((s + 1) / ringSegments) * Math.PI * 2;
        ringPositions.push(Math.cos(a0) * radius, Math.sin(a0) * radius, 0);
        ringPositions.push(Math.cos(a1) * radius, Math.sin(a1) * radius, 0);
        ringTs.push(ringT, ringT);
      }
    }

    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPositions, 3));
    ringGeo.setAttribute('aRingT', new THREE.Float32BufferAttribute(ringTs, 1));

    const ringMat = new THREE.ShaderMaterial({
      uniforms: ringUniforms,
      vertexShader: WAVE_RING_VERTEX_SHADER,
      fragmentShader: WAVE_RING_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringSegmentsMesh = new THREE.LineSegments(ringGeo, ringMat);
    orbitPlane.add(ringSegmentsMesh);

    // 180 Two-tier Bokeh Orbs (crisp inner star-dots + soft-blurred blue/indigo orbs)
    const bokehCount = 180;
    const bokehPositions = new Float32Array(bokehCount * 3);
    const bokehColors = new Float32Array(bokehCount * 3);
    const bokehSizes = new Float32Array(bokehCount);
    const bokehPhases = new Float32Array(bokehCount);
    const softPalette = [
      new THREE.Color('#60a5fa'),
      new THREE.Color('#6366f1'),
      new THREE.Color('#a5b4fc'),
    ];
    const crispWhite = new THREE.Color('#ffffff');

    for (let i = 0; i < bokehCount; i++) {
      const isLargeOrb = i % 3 === 0;
      const r = isLargeOrb ? 1.1 + Math.random() * 2.6 : 0.72 + Math.random() * 2.75;
      const angle = Math.random() * Math.PI * 2;
      bokehPositions[i * 3] = Math.cos(angle) * r;
      bokehPositions[i * 3 + 1] = Math.sin(angle) * r;
      bokehPositions[i * 3 + 2] = isLargeOrb
        ? (Math.random() - 0.5) * 0.28
        : (Math.random() - 0.5) * 0.06;

      const c = isLargeOrb ? softPalette[i % softPalette.length] : crispWhite;
      bokehColors[i * 3] = c.r;
      bokehColors[i * 3 + 1] = c.g;
      bokehColors[i * 3 + 2] = c.b;
      bokehSizes[i] = isLargeOrb ? 5.2 + Math.random() * 5.0 : 1.4 + Math.random() * 1.8;
      bokehPhases[i] = Math.random() * Math.PI * 2;
    }

    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPositions, 3));
    bokehGeo.setAttribute('color', new THREE.BufferAttribute(bokehColors, 3));
    bokehGeo.setAttribute('aSize', new THREE.BufferAttribute(bokehSizes, 1));
    bokehGeo.setAttribute('aPhase', new THREE.BufferAttribute(bokehPhases, 1));

    const bokehUniforms = {
      uTime: {value: 0},
      uPixelRatio: {value: getDpr()},
      uScale: {value: 1},
      uWaveAmp: {value: 1},
      uPointer: {value: new THREE.Vector2(0, 0)},
      uOpacity: {value: 1},
    };
    const bokehMat = new THREE.ShaderMaterial({
      uniforms: bokehUniforms,
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
    });
    const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    orbitPlane.add(bokehPoints);

    // Load smooth Forma MCP spirit.glb
    const spiritGroup = new THREE.Group();
    scene.add(spiritGroup);

    let eyeLeft: THREE.Object3D | null = null;
    let eyeRight: THREE.Object3D | null = null;
    let disposed = false;

    const spiritCeramicMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f8fafc'),
      roughness: 0.24,
      metalness: 0.02,
      envMapIntensity: 0.75,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    });
    const spiritEyeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#09090b'),
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
    });

    const loader = new GLTFLoader();
    loader.load('/models/spirit.glb', (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      model.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center);
      model.updateMatrixWorld(true);

      const eyeL = model.getObjectByName('eye_left');
      if (eyeL) {
        const eyeCenter = new THREE.Box3().setFromObject(eyeL).getCenter(new THREE.Vector3());
        if (eyeCenter.z < 0) {
          model.rotation.y = Math.PI;
          model.updateMatrixWorld(true);
        }
      }

      eyeLeft = model.getObjectByName('eye_left') ?? null;
      eyeRight = model.getObjectByName('eye_right') ?? null;

      model.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        if (child.name === 'spirit_body') {
          child.material = spiritCeramicMat;
        } else if (child.name === 'eye_left' || child.name === 'eye_right') {
          child.material = spiritEyeMat;
        }
      });

      spiritGroup.add(model);
    });

    // =========================================================================
    // 2. SPHERE STATE: Sleek Reference Geodesic Sphere + Nodes + Telemetry
    // =========================================================================
    const sphereGroup = new THREE.Group();
    sphereGroup.position.y = -5.2;
    scene.add(sphereGroup);

    const outerIco = new THREE.IcosahedronGeometry(2.15, 2);
    const outerWireGeo = new THREE.WireframeGeometry(outerIco);
    const sphereUniforms = {
      uTime: {value: 0},
      uEnergy: {value: 0.9},
      uPointer: {value: new THREE.Vector2(0, 0)},
      uOpacity: {value: 0},
    };
    const outerWireMat = new THREE.ShaderMaterial({
      uniforms: sphereUniforms,
      vertexShader: SPHERE_VERTEX_SHADER,
      fragmentShader: SPHERE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerSphere = new THREE.LineSegments(outerWireGeo, outerWireMat);
    sphereGroup.add(outerSphere);

    const innerIco = new THREE.IcosahedronGeometry(1.75, 1);
    const innerWireGeo = new THREE.WireframeGeometry(innerIco);
    const innerWireMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#6366f1'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const innerSphere = new THREE.LineSegments(innerWireGeo, innerWireMat);
    sphereGroup.add(innerSphere);

    const nodePosAttr = outerIco.getAttribute('position');
    const nodeCount = nodePosAttr.count;
    const nodeColors = new Float32Array(nodeCount * 3);
    const nodeSizes = new Float32Array(nodeCount);
    const nodePhases = new Float32Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const y = nodePosAttr.getY(i);
      const col = new THREE.Color().lerpColors(
        new THREE.Color('#818cf8'),
        new THREE.Color('#ffffff'),
        THREE.MathUtils.clamp((y + 2.15) / 4.3, 0, 1),
      );
      nodeColors[i * 3] = col.r;
      nodeColors[i * 3 + 1] = col.g;
      nodeColors[i * 3 + 2] = col.b;
      nodeSizes[i] = 2.6;
      nodePhases[i] = i * 0.35;
    }
    const nodesGeo = new THREE.BufferGeometry();
    nodesGeo.setAttribute('position', nodePosAttr.clone());
    nodesGeo.setAttribute('color', new THREE.BufferAttribute(nodeColors, 3));
    nodesGeo.setAttribute('aSize', new THREE.BufferAttribute(nodeSizes, 1));
    nodesGeo.setAttribute('aPhase', new THREE.BufferAttribute(nodePhases, 1));

    const nodesUniforms = {
      uTime: {value: 0},
      uPixelRatio: {value: getDpr()},
      uEnergy: {value: 0.9},
      uPointer: {value: new THREE.Vector2(0, 0)},
      uOpacity: {value: 0},
    };
    const nodesMat = new THREE.ShaderMaterial({
      uniforms: nodesUniforms,
      vertexShader: NODES_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
    });
    const nodesPoints = new THREE.Points(nodesGeo, nodesMat);
    sphereGroup.add(nodesPoints);

    // Horizontal telemetry streaks
    const streakCount = 72;
    const streakGeo = new THREE.BufferGeometry();
    const streakPos = new Float32Array(streakCount * 6);
    const streakMeta: {speed: number; y: number; z: number; len: number}[] = [];
    for (let i = 0; i < streakCount; i++) {
      const x = (Math.random() - 0.5) * 14;
      const y = (Math.random() - 0.5) * 5.2;
      const z = -1.5 - Math.random() * 2.5;
      const len = 0.25 + Math.random() * 0.55;
      streakMeta.push({
        speed: (0.35 + Math.random() * 0.75) * (Math.random() > 0.5 ? 1 : -1),
        y,
        z,
        len,
      });
      streakPos[i * 6] = x;
      streakPos[i * 6 + 1] = y;
      streakPos[i * 6 + 2] = z;
      streakPos[i * 6 + 3] = x + len;
      streakPos[i * 6 + 4] = y;
      streakPos[i * 6 + 5] = z;
    }
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    const streakMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#a5b4fc'),
      transparent: true,
      opacity: 0,
    });
    const streakLines = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(streakLines);

    // Pointer tracking
    const pointer = new THREE.Vector2(0, 0);
    const smoothPointer = new THREE.Vector2(0, 0);
    function onPointerMove(event: PointerEvent) {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      pointer.x = (event.clientX / vw) * 2 - 1;
      pointer.y = -((event.clientY / vh) * 2 - 1);
    }
    window.addEventListener('pointermove', onPointerMove, {passive: true});

    function onResize() {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth || 1024;
      const h = container.clientHeight || 620;
      const dpr = getDpr();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      bokehUniforms.uPixelRatio.value = dpr;
      nodesUniforms.uPixelRatio.value = dpr;
    }
    window.addEventListener('resize', onResize);

    let paused = false;
    let rafId = 0;
    let rawProgress = modeRef.current === 'sphere' ? 1 : 0;
    let lastNow = performance.now();
    let nextBlinkAt = lastNow + 2600;
    let blinkUntil = 0;

    function animate(now: number) {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;
      if (paused) return;

      const t = now * 0.001;
      const targetProgress = modeRef.current === 'sphere' ? 1 : 0;

      if (reducedMotion) {
        rawProgress = targetProgress;
      } else {
        const step = dt / 1.45;
        if (rawProgress < targetProgress) {
          rawProgress = Math.min(targetProgress, rawProgress + step);
        } else if (rawProgress > targetProgress) {
          rawProgress = Math.max(targetProgress, rawProgress - step);
        }
      }

      const orbitOut = easeInOutCubic(THREE.MathUtils.clamp(rawProgress / 0.55, 0, 1));
      const sphereIn = easeInOutCubic(THREE.MathUtils.clamp((rawProgress - 0.25) / 0.75, 0, 1));
      const cameraGlide = easeInOutCubic(rawProgress);

      camera.position.y = THREE.MathUtils.lerp(0.42, 0.05, cameraGlide);
      camera.lookAt(0, 0, 0);

      smoothPointer.lerp(pointer, 0.06);

      const act = activityRef.current;
      const targetEnergy =
        act === 'loading' ? 1.85 : act === 'success' ? 1.35 : act === 'typing' ? 1.15 : 0.9;
      sphereUniforms.uEnergy.value += (targetEnergy - sphereUniforms.uEnergy.value) * 0.06;
      nodesUniforms.uEnergy.value = sphereUniforms.uEnergy.value;

      // 1. Update Orbit State
      const orbitVisibility = 1 - orbitOut;
      orbitPlane.visible = orbitVisibility > 0.005;
      if (orbitPlane.visible) {
        const ringScale = 1 - orbitOut * 0.86;
        ringUniforms.uTime.value = t;
        ringUniforms.uRingScale.value = ringScale;
        ringUniforms.uWaveAmp.value = reducedMotion ? 0 : 1 - orbitOut * 0.6;
        ringUniforms.uPointer.value.copy(smoothPointer);
        ringUniforms.uOpacity.value = orbitVisibility;

        bokehUniforms.uTime.value = t;
        bokehUniforms.uScale.value = ringScale;
        bokehUniforms.uWaveAmp.value = ringUniforms.uWaveAmp.value;
        bokehUniforms.uPointer.value.copy(smoothPointer);
        bokehUniforms.uOpacity.value = orbitVisibility;

        haloMat.opacity = orbitVisibility;
        orbitPlane.rotation.z = reducedMotion ? 0 : t * 0.04;
      }

      const spiritScale = Math.max(0.001, 1 - orbitOut * 0.92);
      spiritGroup.scale.setScalar(spiritScale);
      spiritGroup.visible = orbitVisibility > 0.02;
      if (spiritGroup.visible) {
        const bob = reducedMotion ? 0 : Math.sin(t * 1.4) * 0.055;
        spiritGroup.position.y = bob + orbitOut * 1.1;
        spiritGroup.position.z = -orbitOut * 1.8;
        spiritGroup.rotation.y += (smoothPointer.x * 0.46 - spiritGroup.rotation.y) * 0.08;
        spiritGroup.rotation.x += (-smoothPointer.y * 0.24 - spiritGroup.rotation.x) * 0.08;

        if (now > nextBlinkAt) {
          blinkUntil = now + 130;
          nextBlinkAt = now + 2800 + Math.random() * 2200;
        }
        const eyeScaleY = now < blinkUntil ? 0.1 : 1;
        if (eyeLeft && eyeRight) {
          eyeLeft.scale.y += (eyeScaleY - eyeLeft.scale.y) * 0.35;
          eyeRight.scale.y += (eyeScaleY - eyeRight.scale.y) * 0.35;
        }
      }

      // 2. Update Sphere State
      sphereGroup.visible = sphereIn > 0.005;
      sphereGroup.position.y = -5.2 * (1 - sphereIn);
      sphereUniforms.uTime.value = t;
      sphereUniforms.uPointer.value.copy(smoothPointer);
      sphereUniforms.uOpacity.value = sphereIn;
      innerWireMat.opacity = 0.24 * sphereIn;
      nodesUniforms.uTime.value = t;
      nodesUniforms.uPointer.value.copy(smoothPointer);
      nodesUniforms.uOpacity.value = 0.82 * sphereIn;

      const rotSpeed = act === 'loading' ? 0.0085 : 0.0018;
      if (!reducedMotion && sphereGroup.visible) {
        outerSphere.rotation.y += rotSpeed;
        nodesPoints.rotation.y = outerSphere.rotation.y;
        innerSphere.rotation.y -= rotSpeed * 1.25;
        sphereGroup.rotation.x += (-smoothPointer.y * 0.16 - sphereGroup.rotation.x) * 0.05;
        sphereGroup.rotation.y += (smoothPointer.x * 0.2 - sphereGroup.rotation.y) * 0.05;
      }

      // 3. Horizontal Telemetry Streaks
      streakMat.opacity = 0.26 * sphereIn;
      streakLines.visible = sphereIn > 0.02;
      if (streakLines.visible && !reducedMotion) {
        const posArr = streakGeo.getAttribute('position') as THREE.BufferAttribute;
        const speedBoost = act === 'loading' ? 2.8 : 1;
        for (let i = 0; i < streakCount; i++) {
          const meta = streakMeta[i];
          let x = posArr.getX(i * 2) + meta.speed * 0.014 * speedBoost;
          if (x > 7.5) x = -7.5;
          if (x < -7.5) x = 7.5;
          posArr.setXYZ(i * 2, x, meta.y, meta.z);
          posArr.setXYZ(i * 2 + 1, x + meta.len, meta.y, meta.z);
        }
        posArr.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }

    function onVisibilityChange() {
      paused = document.hidden;
      if (!paused) {
        lastNow = performance.now();
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      envRT.dispose();
      pmrem.dispose();
      haloTexture.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      bokehGeo.dispose();
      bokehMat.dispose();
      spiritCeramicMat.dispose();
      spiritEyeMat.dispose();
      outerIco.dispose();
      outerWireGeo.dispose();
      outerWireMat.dispose();
      innerIco.dispose();
      innerWireGeo.dispose();
      innerWireMat.dispose();
      nodesGeo.dispose();
      nodesMat.dispose();
      streakGeo.dispose();
      streakMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      onClick={mode === 'orbit' ? onSpiritClick : undefined}
      className={`relative h-full w-full ${mode === 'orbit' ? 'cursor-pointer' : ''}`}
    >
      {webglFailed ? (
        <div className="flex h-full w-full items-center justify-center">
          <div className="h-32 w-32 rounded-full bg-indigo-500/20 blur-2xl" />
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full" aria-hidden="true" />
      )}
    </div>
  );
}
