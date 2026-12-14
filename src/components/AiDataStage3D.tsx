import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';

export type StageMode = 'orbit' | 'sphere';
export type StageActivity = 'idle' | 'typing' | 'loading' | 'success' | 'error';

interface AiDataStage3DProps {
  mode: StageMode;
  activity: StageActivity;
  onSpiritClick?: () => void;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

const SPHERE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uEnergy;
  uniform vec2 uPointer;
  varying float vElevation;
  varying vec3 vNormalPos;

  void main() {
    vec3 pos = position;
    vec3 dir = normalize(pos);

    float wave1 = sin(pos.x * 2.2 + uTime * 1.4) * cos(pos.y * 2.0 - uTime * 1.1);
    float wave2 = sin(pos.z * 2.8 - uTime * 1.8) * 0.5;
    float pointerInfluence = dot(dir.xy, uPointer) * 0.14;
    float ripple = (wave1 * 0.055 + wave2 * 0.035 + pointerInfluence * 0.28) * uEnergy;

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
    float verticalMix = smoothstep(-2.1, 1.8, vElevation);
    vec3 indigo = vec3(0.42, 0.45, 0.98);
    vec3 periwinkle = vec3(0.66, 0.72, 1.0);
    vec3 pureWhite = vec3(1.0, 1.0, 1.0);

    vec3 col = mix(indigo, periwinkle, smoothstep(0.0, 0.55, verticalMix));
    col = mix(col, pureWhite, smoothstep(0.48, 0.95, verticalMix));

    float rim = 1.0 - abs(vNormalPos.z);
    float alpha = uOpacity * (0.34 + 0.52 * verticalMix + 0.14 * rim);
    alpha = clamp(alpha * (0.9 + 0.15 * uEnergy), 0.0, 1.0);

    gl_FragColor = vec4(col, alpha);
  }
`;

const BOKEH_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vColor = color;
    vec3 pos = position * uScale;
    float twinkle = 0.55 + 0.45 * sin(uTime * 1.8 + aPhase);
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
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, 0.25, 7.6);
    camera.lookAt(0, 0, 0);

    // Subtle lighting for the white dome spirit
    scene.add(new THREE.AmbientLight(0xffffff, 1.05));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(2.5, 4.0, 4.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x818cf8, 1.1);
    rimLight.position.set(-3.0, -1.5, 2.5);
    scene.add(rimLight);

    // =========================================================================
    // 1. ORBIT STATE: Concentric Tilted Rings + Bokeh Particles + White Spirit
    // =========================================================================
    const orbitPlane = new THREE.Group();
    orbitPlane.rotation.x = 1.24;
    orbitPlane.position.y = -0.1;
    scene.add(orbitPlane);

    const ringCount = 12;
    const ringSegments = 96;
    const ringMaterials: THREE.LineBasicMaterial[] = [];
    const ringGeometries: THREE.BufferGeometry[] = [];
    const ringMeshes: THREE.LineLoop[] = [];

    for (let i = 0; i < ringCount; i++) {
      const t = i / (ringCount - 1);
      const radius = 0.88 + t * 2.85;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s < ringSegments; s++) {
        const theta = (s / ringSegments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, Math.sin(theta) * radius, 0));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const color = new THREE.Color().lerpColors(
        new THREE.Color('#ffffff'),
        new THREE.Color('#6366f1'),
        t * 0.85,
      );
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: (1 - t * 0.72) * 0.42,
      });
      const loop = new THREE.LineLoop(geo, mat);
      ringGeometries.push(geo);
      ringMaterials.push(mat);
      ringMeshes.push(loop);
      orbitPlane.add(loop);
    }

    // Orbiting bokeh particles
    const bokehCount = 160;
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
      const r = 0.8 + Math.random() * 2.95;
      const angle = Math.random() * Math.PI * 2;
      bokehPositions[i * 3] = Math.cos(angle) * r;
      bokehPositions[i * 3 + 1] = Math.sin(angle) * r;
      bokehPositions[i * 3 + 2] = (Math.random() - 0.5) * 0.16;
      const c = palette[i % palette.length];
      bokehColors[i * 3] = c.r;
      bokehColors[i * 3 + 1] = c.g;
      bokehColors[i * 3 + 2] = c.b;
      bokehSizes[i] = 1.6 + Math.random() * 4.4;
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
      uOpacity: {value: 0.85},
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

    // Cute glowing white dome spirit
    const spiritGroup = new THREE.Group();
    scene.add(spiritGroup);

    const spiritBodyGeo = new THREE.SphereGeometry(0.42, 48, 36);
    const spiritBodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      emissive: new THREE.Color('#d4d4d8'),
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.05,
    });
    const spiritBody = new THREE.Mesh(spiritBodyGeo, spiritBodyMat);
    spiritBody.scale.set(1.06, 0.94, 0.98);
    spiritGroup.add(spiritBody);

    const eyeGeo = new THREE.CapsuleGeometry(0.032, 0.09, 8, 16);
    const eyeMat = new THREE.MeshBasicMaterial({color: 0x09090b});
    const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    eyeLeft.position.set(-0.105, 0.015, 0.395);
    const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    eyeRight.position.set(0.105, 0.015, 0.395);
    spiritGroup.add(eyeLeft, eyeRight);

    // =========================================================================
    // 2. SPHERE STATE: Geodesic Wireframe Sphere + Nodes + Telemetry Streaks
    // =========================================================================
    const sphereGroup = new THREE.Group();
    sphereGroup.position.y = -4.2;
    scene.add(sphereGroup);

    const outerIco = new THREE.IcosahedronGeometry(2.15, 2);
    const outerWireGeo = new THREE.WireframeGeometry(outerIco);
    const sphereUniforms = {
      uTime: {value: 0},
      uEnergy: {value: 0.6},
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

    const innerIco = new THREE.IcosahedronGeometry(1.72, 1);
    const innerWireGeo = new THREE.WireframeGeometry(innerIco);
    const innerWireMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#6366f1'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const innerSphere = new THREE.LineSegments(innerWireGeo, innerWireMat);
    sphereGroup.add(innerSphere);

    // Sparkling geodesic vertex nodes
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
        THREE.MathUtils.clamp((y + 2.1) / 4.2, 0, 1),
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
      uScale: {value: 1},
      uOpacity: {value: 0},
    };
    const nodesMat = new THREE.ShaderMaterial({
      uniforms: nodesUniforms,
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
    });
    const nodesPoints = new THREE.Points(nodesGeo, nodesMat);
    sphereGroup.add(nodesPoints);

    // Horizontal telemetry streaks across backdrop
    const streakCount = 72;
    const streakGeo = new THREE.BufferGeometry();
    const streakPos = new Float32Array(streakCount * 6);
    const streakMeta: {speed: number; y: number; z: number; len: number}[] = [];
    for (let i = 0; i < streakCount; i++) {
      const x = (Math.random() - 0.5) * 14;
      const y = (Math.random() - 0.5) * 5.2;
      const z = -1.5 - Math.random() * 2.5;
      const len = 0.25 + Math.random() * 0.55;
      streakMeta.push({speed: (0.4 + Math.random() * 0.9) * (Math.random() > 0.5 ? 1 : -1), y, z, len});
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
    const pointer = {x: 0, y: 0};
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
    let progress = modeRef.current === 'sphere' ? 1 : 0;
    let nextBlinkAt = performance.now() + 2600;
    let blinkUntil = 0;

    function animate(now: number) {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      if (paused) return;

      const t = now * 0.001;
      const targetProgress = modeRef.current === 'sphere' ? 1 : 0;
      progress += (targetProgress - progress) * (reducedMotion ? 1 : 0.065);
      const easedP = easeOutCubic(THREE.MathUtils.clamp(progress, 0, 1));

      const act = activityRef.current;
      const targetEnergy =
        act === 'loading' ? 2.1 : act === 'success' ? 1.5 : act === 'typing' ? 1.15 : 0.65;
      sphereUniforms.uEnergy.value += (targetEnergy - sphereUniforms.uEnergy.value) * 0.08;
      sphereUniforms.uTime.value = t;
      sphereUniforms.uPointer.value.lerp(new THREE.Vector2(pointer.x, pointer.y), 0.08);

      // Update Orbit State
      const orbitVisibility = THREE.MathUtils.clamp(1 - easedP * 1.15, 0, 1);
      const orbitScale = 1 - easedP * 0.82;
      orbitPlane.scale.setScalar(Math.max(0.05, orbitScale));
      orbitPlane.rotation.z = reducedMotion ? 0 : t * 0.08;
      orbitPlane.visible = orbitVisibility > 0.01;

      for (let i = 0; i < ringCount; i++) {
        const ringT = i / (ringCount - 1);
        ringMaterials[i].opacity = (1 - ringT * 0.72) * 0.42 * orbitVisibility;
      }

      bokehUniforms.uTime.value = t;
      bokehUniforms.uOpacity.value = 0.9 * orbitVisibility;

      // Update White Spirit
      const spiritScale = Math.max(0.001, 1 - easedP * 1.1);
      spiritGroup.scale.setScalar(spiritScale);
      spiritGroup.visible = spiritScale > 0.02;
      if (spiritGroup.visible) {
        spiritGroup.position.y = reducedMotion ? 0 : Math.sin(t * 2.0) * 0.05;
        spiritGroup.rotation.y += (pointer.x * 0.45 - spiritGroup.rotation.y) * 0.1;
        spiritGroup.rotation.x += (-pointer.y * 0.25 - spiritGroup.rotation.x) * 0.1;

        if (now > nextBlinkAt) {
          blinkUntil = now + 130;
          nextBlinkAt = now + 2600 + Math.random() * 2400;
        }
        const eyeScaleY = now < blinkUntil ? 0.1 : 1;
        eyeLeft.scale.y += (eyeScaleY - eyeLeft.scale.y) * 0.35;
        eyeRight.scale.y += (eyeScaleY - eyeRight.scale.y) * 0.35;
      }

      // Update Sphere State
      const sphereVisibility = THREE.MathUtils.clamp((easedP - 0.08) / 0.92, 0, 1);
      sphereGroup.visible = sphereVisibility > 0.01;
      sphereGroup.position.y = -4.2 * (1 - easedP);
      sphereUniforms.uOpacity.value = sphereVisibility;
      innerWireMat.opacity = 0.22 * sphereVisibility;
      nodesUniforms.uTime.value = t;
      nodesUniforms.uOpacity.value = 0.78 * sphereVisibility;

      const rotSpeed = act === 'loading' ? 0.012 : 0.0022;
      if (!reducedMotion && sphereGroup.visible) {
        outerSphere.rotation.y += rotSpeed;
        nodesPoints.rotation.y = outerSphere.rotation.y;
        innerSphere.rotation.y -= rotSpeed * 1.3;
        sphereGroup.rotation.x += (-pointer.y * 0.18 - sphereGroup.rotation.x) * 0.06;
        sphereGroup.rotation.y += (pointer.x * 0.22 - sphereGroup.rotation.y) * 0.06;
      }

      // Update Horizontal Telemetry Streaks
      streakMat.opacity = 0.28 * sphereVisibility;
      streakLines.visible = sphereVisibility > 0.02;
      if (streakLines.visible && !reducedMotion) {
        const posArr = streakGeo.getAttribute('position') as THREE.BufferAttribute;
        const speedBoost = act === 'loading' ? 3.2 : 1;
        for (let i = 0; i < streakCount; i++) {
          const meta = streakMeta[i];
          let x = posArr.getX(i * 2) + meta.speed * 0.015 * speedBoost;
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
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      ringGeometries.forEach((g) => g.dispose());
      ringMaterials.forEach((m) => m.dispose());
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
