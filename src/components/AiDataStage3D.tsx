import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';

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
    float wave = sin(r * 3.8 - uTime * 1.9) * 0.16 * smoothstep(0.5, 1.4, r) * (1.0 - smoothstep(3.2, 4.4, r));
    float pointerWave = sin(length(xy - uPointer * 2.2) * 4.5 - uTime * 2.6) * 0.08;
    float disp = (wave + pointerWave) * uWaveAmp;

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
    float crest = smoothstep(-0.14, 0.16, vWave);
    vec3 innerCol = vec3(1.0, 1.0, 1.0);
    vec3 outerCol = vec3(0.42, 0.46, 0.98);
    vec3 col = mix(innerCol, outerCol, vRingT * 0.85);
    col = mix(col, vec3(1.0), crest * 0.35);

    float radialFade = 1.0 - vRingT * 0.72;
    float alpha = uOpacity * radialFade * (0.28 + 0.42 * crest);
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

  void main() {
    vColor = color;
    vec2 xy = position.xy * uScale;
    float r = length(xy);
    float wave = sin(r * 3.8 - uTime * 1.9) * 0.16 * smoothstep(0.5, 1.4, r) * (1.0 - smoothstep(3.2, 4.4, r));
    float pointerWave = sin(length(xy - uPointer * 2.2) * 4.5 - uTime * 2.6) * 0.08;
    vec3 pos = vec3(xy, position.z + (wave + pointerWave) * uWaveAmp);

    float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aPhase);
    vAlpha = twinkle;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BOKEH_FRAGMENT_SHADER = `
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, dist);
    gl_FragColor = vec4(vColor, glow * vAlpha * uOpacity);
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

    float wave1 = sin(pos.x * 2.4 + uTime * 1.1) * cos(pos.y * 2.2 - uTime * 0.9);
    float wave2 = sin(pos.z * 2.8 - uTime * 1.4) * 0.55;
    float pointerInfluence = dot(dir.xy, uPointer) * 0.16;
    float ripple = (wave1 * 0.10 + wave2 * 0.05 + pointerInfluence * 0.25) * uEnergy;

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
    float verticalMix = smoothstep(-2.2, 1.9, vElevation);
    vec3 indigo = vec3(0.40, 0.44, 0.98);
    vec3 periwinkle = vec3(0.66, 0.72, 1.0);
    vec3 pureWhite = vec3(1.0, 1.0, 1.0);

    vec3 col = mix(indigo, periwinkle, smoothstep(0.0, 0.55, verticalMix));
    col = mix(col, pureWhite, smoothstep(0.45, 0.92, verticalMix));

    float rim = 1.0 - abs(vNormalPos.z);
    float alpha = uOpacity * (0.36 + 0.50 * verticalMix + 0.14 * rim);
    alpha = clamp(alpha * (0.9 + 0.12 * uEnergy), 0.0, 1.0);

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

  void main() {
    vColor = color;
    vec3 pos = position;
    vec3 dir = normalize(pos);
    float wave1 = sin(pos.x * 2.4 + uTime * 1.1) * cos(pos.y * 2.2 - uTime * 0.9);
    float wave2 = sin(pos.z * 2.8 - uTime * 1.4) * 0.55;
    float pointerInfluence = dot(dir.xy, uPointer) * 0.16;
    pos += dir * (wave1 * 0.10 + wave2 * 0.05 + pointerInfluence * 0.25) * uEnergy;

    vAlpha = 0.55 + 0.45 * sin(uTime * 1.5 + aPhase);
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

function createSculptedDomeGeometry(): THREE.LatheGeometry {
  // Cute flat-bottomed dome / bell-capsule silhouette matching the reference spirit
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.24, -0.34),
    new THREE.Vector2(0.37, -0.30),
    new THREE.Vector2(0.44, -0.20),
    new THREE.Vector2(0.46, -0.04),
    new THREE.Vector2(0.43, 0.14),
    new THREE.Vector2(0.35, 0.28),
    new THREE.Vector2(0.22, 0.37),
    new THREE.Vector2(0.08, 0.41),
    new THREE.Vector2(0.0, 0.42),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();
  return geo;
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
    camera.position.set(0, 0.45, 7.6);
    camera.lookAt(0, 0, 0);

    // Sculptural 3-point + indigo under-bounce lighting for unmistakable 3D form
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.18));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
    keyLight.position.set(2.4, 4.2, 3.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x94a3b8, 0.55);
    fillLight.position.set(-3.2, 0.6, 1.8);
    scene.add(fillLight);

    const underBounce = new THREE.PointLight(0x6366f1, 2.2, 6.0);
    underBounce.position.set(0, -1.6, 1.2);
    scene.add(underBounce);

    const rimLight = new THREE.DirectionalLight(0xe0e7ff, 1.8);
    rimLight.position.set(0, 3.0, -3.2);
    scene.add(rimLight);

    // =========================================================================
    // 1. ORBIT STATE: 16 3D-Wave Rings + 220 Riding Bokeh + Sculpted 3D Spirit
    // =========================================================================
    const orbitPlane = new THREE.Group();
    orbitPlane.rotation.x = 1.24;
    orbitPlane.position.y = -0.14;
    scene.add(orbitPlane);

    const ringCount = 16;
    const ringSegments = 128;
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
      const radius = 0.85 + ringT * 3.35;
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

    // 220 bokeh particles riding the 3D wave
    const bokehCount = 220;
    const bokehPositions = new Float32Array(bokehCount * 3);
    const bokehColors = new Float32Array(bokehCount * 3);
    const bokehSizes = new Float32Array(bokehCount);
    const bokehPhases = new Float32Array(bokehCount);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#93c5fd'),
      new THREE.Color('#818cf8'),
      new THREE.Color('#6366f1'),
    ];

    for (let i = 0; i < bokehCount; i++) {
      const r = 0.82 + Math.random() * 3.35;
      const angle = Math.random() * Math.PI * 2;
      bokehPositions[i * 3] = Math.cos(angle) * r;
      bokehPositions[i * 3 + 1] = Math.sin(angle) * r;
      bokehPositions[i * 3 + 2] = (Math.random() - 0.5) * 0.08;
      const c = palette[i % palette.length];
      bokehColors[i * 3] = c.r;
      bokehColors[i * 3 + 1] = c.g;
      bokehColors[i * 3 + 2] = c.b;
      bokehSizes[i] = 1.8 + Math.random() * 4.4;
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
      uOpacity: {value: 0.9},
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

    // Sculpted 3D White Dome Spirit
    const spiritGroup = new THREE.Group();
    scene.add(spiritGroup);

    const spiritBodyGeo = createSculptedDomeGeometry();
    const spiritBodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f4f4f8'),
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const spiritBody = new THREE.Mesh(spiritBodyGeo, spiritBodyMat);
    spiritBody.scale.set(1.02, 1.0, 0.96);
    spiritGroup.add(spiritBody);

    const eyeGeo = new THREE.CapsuleGeometry(0.036, 0.095, 10, 18);
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#09090b'),
      roughness: 0.1,
      clearcoat: 1.0,
    });
    const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    eyeLeft.position.set(-0.11, 0.03, 0.435);
    const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    eyeRight.position.set(0.11, 0.03, 0.435);
    spiritGroup.add(eyeLeft, eyeRight);

    // =========================================================================
    // 2. SPHERE STATE: Geodesic Wireframe Sphere + Wave Nodes + Telemetry
    // =========================================================================
    const sphereGroup = new THREE.Group();
    sphereGroup.position.y = -5.2;
    scene.add(sphereGroup);

    const outerIco = new THREE.IcosahedronGeometry(2.2, 2);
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

    const innerIco = new THREE.IcosahedronGeometry(1.74, 1);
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
        THREE.MathUtils.clamp((y + 2.2) / 4.4, 0, 1),
      );
      nodeColors[i * 3] = col.r;
      nodeColors[i * 3 + 1] = col.g;
      nodeColors[i * 3 + 2] = col.b;
      nodeSizes[i] = 2.8;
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

    let disposed = false;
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
        // Deterministic 1.45s page-glide timeline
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

      // Smooth camera vertical glide like sliding a page
      camera.position.y = THREE.MathUtils.lerp(0.45, 0.05, cameraGlide);
      camera.lookAt(0, 0, 0);

      smoothPointer.lerp(pointer, 0.06);

      const act = activityRef.current;
      const targetEnergy =
        act === 'loading' ? 1.85 : act === 'success' ? 1.35 : act === 'typing' ? 1.15 : 0.9;
      sphereUniforms.uEnergy.value += (targetEnergy - sphereUniforms.uEnergy.value) * 0.06;
      nodesUniforms.uEnergy.value = sphereUniforms.uEnergy.value;

      // 1. Update Orbit State (3D Wave Rings + Riding Bokeh + 3D Dome Spirit)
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
        bokehUniforms.uOpacity.value = 0.9 * orbitVisibility;

        orbitPlane.rotation.z = reducedMotion ? 0 : t * 0.05;
      }

      const spiritScale = Math.max(0.001, 1 - orbitOut * 0.92);
      spiritGroup.scale.setScalar(spiritScale);
      spiritGroup.visible = orbitVisibility > 0.02;
      if (spiritGroup.visible) {
        const bob = reducedMotion ? 0 : Math.sin(t * 1.4) * 0.06;
        spiritGroup.position.y = bob + orbitOut * 1.1;
        spiritGroup.position.z = -orbitOut * 1.8;
        spiritGroup.rotation.y += (smoothPointer.x * 0.52 - spiritGroup.rotation.y) * 0.08;
        spiritGroup.rotation.x += (-smoothPointer.y * 0.28 - spiritGroup.rotation.x) * 0.08;

        if (now > nextBlinkAt) {
          blinkUntil = now + 130;
          nextBlinkAt = now + 2800 + Math.random() * 2200;
        }
        const eyeScaleY = now < blinkUntil ? 0.1 : 1;
        eyeLeft.scale.y += (eyeScaleY - eyeLeft.scale.y) * 0.35;
        eyeRight.scale.y += (eyeScaleY - eyeRight.scale.y) * 0.35;
      }

      // 2. Update Sphere State (rising smoothly from below like a page slide)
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

      ringGeo.dispose();
      ringMat.dispose();
      bokehGeo.dispose();
      bokehMat.dispose();
      spiritBodyGeo.dispose();
      spiritBodyMat.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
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
