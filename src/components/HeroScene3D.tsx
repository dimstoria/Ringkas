import {useCallback, useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const GLB_URL = '/models/ai-data-opening.glb';

type LoadStatus = 'loading' | 'ready' | 'error';
type ExpressionId = 'happy' | 'wink' | 'excited' | 'surprised' | 'chill';

interface ExpressionDef {
  id: ExpressionId;
  face: string;
  label: string;
  durationMs: number;
}

const EXPRESSIONS: readonly ExpressionDef[] = [
  {id: 'happy', face: '^ ᴗ ^', label: 'Senang!', durationMs: 950},
  {id: 'wink', face: '◕ ‿ ◕', label: 'Halo!', durationMs: 850},
  {id: 'excited', face: '✦ ‿ ✦', label: 'Siap meringkas!', durationMs: 1050},
  {id: 'surprised', face: '⊙ _ ⊙', label: 'Eh, diklik!', durationMs: 850},
  {id: 'chill', face: '˘ ◡ ˘', label: 'Santai...', durationMs: 1150},
];

interface RingEntry {
  index: number;
  group: THREE.Object3D;
  baseY: number;
  baseRotY: number;
  speed: number;
  dir: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ObjectPose {
  pos: Vec3;
  rot: Vec3;
  scale: Vec3;
}

function getBaseHalfHeight(width: number, aspect: number): number {
  if (width >= 1280) return 2.65;
  if (width >= 768) return 3.05;
  return Math.max(3.4, 4.3 / Math.max(aspect, 0.45));
}

function updateOrthoCamera(camera: THREE.OrthographicCamera, width: number, height: number): void {
  const safeHeight = Math.max(1, height);
  const aspect = Math.max(0.25, width / safeHeight);
  const halfH = getBaseHalfHeight(width, aspect);
  camera.left = -halfH * aspect;
  camera.right = halfH * aspect;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();
}

function getAncestorNames(obj: THREE.Object3D): string[] {
  const names: string[] = [];
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.name) names.push(cur.name);
    cur = cur.parent;
  }
  return names;
}

function parseRingIndex(names: string[]): number | null {
  for (const name of names) {
    const match = /^cc(\d+)$/i.exec(name);
    if (match) return Number(match[1]);
  }
  return null;
}

function snapshotPose(obj: THREE.Object3D | undefined): ObjectPose | null {
  if (!obj) return null;
  return {
    pos: {x: obj.position.x, y: obj.position.y, z: obj.position.z},
    rot: {x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z},
    scale: {x: obj.scale.x, y: obj.scale.y, z: obj.scale.z},
  };
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function bellCurve(t: number): number {
  return Math.sin(Math.PI * t);
}

function createSceneMaterials(root: THREE.Object3D): THREE.Material[] {
  const created: THREE.Material[] = [];

  const ballMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0f4ff,
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    emissive: 0xdbe4ff,
    emissiveIntensity: 0.16,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x07080d,
    roughness: 0.14,
    metalness: 0.12,
  });

  const badgeTextMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8ff,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });

  const badgeBgMat = new THREE.MeshStandardMaterial({
    color: 0x12131d,
    roughness: 0.45,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });

  const badgeBorderMat = new THREE.MeshStandardMaterial({
    color: 0x6366f1,
    emissive: 0x818cf8,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.42,
  });

  const uiDiscMat = new THREE.MeshBasicMaterial({
    color: 0x040407,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const cobaltOrbMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x4f7cff,
    emissiveIntensity: 2.3,
    roughness: 0.15,
    metalness: 0.1,
  });

  const iceOrbMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5ff,
    emissive: 0xdbeafe,
    emissiveIntensity: 1.55,
    roughness: 0.15,
    metalness: 0.1,
  });

  created.push(
    ballMat,
    eyeMat,
    badgeTextMat,
    badgeBgMat,
    badgeBorderMat,
    uiDiscMat,
    cobaltOrbMat,
    iceOrbMat,
  );

  const ringInnerColor = new THREE.Color(0xdbe4ff);
  const ringOuterColor = new THREE.Color(0x6c7ae0);
  const ringMaterials = new Map<number, THREE.MeshStandardMaterial>();
  let sphereCounter = 0;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const names = getAncestorNames(obj);
    const meshName = obj.name;

    if (meshName === 'ball' || names.includes('ball')) {
      obj.material = ballMat;
      return;
    }

    if (
      meshName === 'Rectangle' &&
      names.some((n) => n === 'eyes' || n.includes('眼睛'))
    ) {
      obj.material = eyeMat;
      return;
    }

    if (meshName === 'Text' && names.includes('biaoqian')) {
      obj.material = badgeTextMat;
      return;
    }

    if (meshName === 'RectangleBiaoQian') {
      obj.material = badgeBgMat;
      return;
    }

    if (meshName === 'Rectangle 2' && names.includes('biaoqian')) {
      obj.material = badgeBorderMat;
      return;
    }

    if (meshName === 'UI') {
      obj.material = uiDiscMat;
      return;
    }

    if (meshName.startsWith('Sphere')) {
      const useCobalt = sphereCounter % 9 !== 2 && sphereCounter % 2 === 0;
      sphereCounter += 1;
      obj.material = useCobalt ? cobaltOrbMat : iceOrbMat;
      return;
    }

    if (meshName.startsWith('Ellipse')) {
      const idx = parseRingIndex(names) ?? 1;
      let mat = ringMaterials.get(idx);
      if (!mat) {
        const t = Math.min(1, Math.max(0, (idx - 1) / 17));
        const color = ringInnerColor.clone().lerp(ringOuterColor, t);
        mat = new THREE.MeshStandardMaterial({
          color,
          emissive: 0x94a3ff,
          emissiveIntensity: 0.35 * (1 - t * 0.75),
          roughness: 0.35,
          metalness: 0.25,
          transparent: true,
          opacity: Math.max(0.07, 0.46 * Math.pow(1 - t, 1.35)),
          depthWrite: false,
        });
        ringMaterials.set(idx, mat);
        created.push(mat);
      }
      obj.material = mat;
    }
  });

  return created;
}

export default function HeroScene3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const expressionRef = useRef<{
    active: ExpressionDef | null;
    startMs: number;
    rippleStartMs: number;
  }>({
    active: null,
    startMs: 0,
    rippleStartMs: -10000,
  });
  const expressionIndexRef = useRef(0);
  const pillTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<LoadStatus>('loading');
  const [activePill, setActivePill] = useState<ExpressionDef | null>(null);

  const triggerExpression = useCallback(() => {
    const expr = EXPRESSIONS[expressionIndexRef.current % EXPRESSIONS.length];
    expressionIndexRef.current = (expressionIndexRef.current + 1) % EXPRESSIONS.length;

    const now = performance.now();
    expressionRef.current = {
      active: expr,
      startMs: now,
      rippleStartMs: now,
    };

    setActivePill(expr);
    if (pillTimerRef.current !== null) {
      window.clearTimeout(pillTimerRef.current);
    }
    pillTimerRef.current = window.setTimeout(() => {
      setActivePill(null);
    }, 1800);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let cancelled = false;
    let rafId: number | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setStatus('error');
      return;
    }

    renderer.setClearColor(0x040407, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040407);

    const rect = container.getBoundingClientRect();
    const initW = Math.max(1, rect.width || window.innerWidth);
    const initH = Math.max(1, rect.height || window.innerHeight);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    camera.position.set(0, 0.2, 12);
    camera.lookAt(0, -0.58, 0);
    updateOrthoCamera(camera, initW, initH);

    renderer.setSize(initW, initH, false);

    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.48, 0.65, 0.68);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // Obsidian studio lighting
    const ambientLight = new THREE.AmbientLight(0x8899cc, 0.55);
    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x0b0d1f, 1.05);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2.4, 4.8, 5.2);
    const indigoRim = new THREE.PointLight(0x6366f1, 3.5, 14);
    indigoRim.position.set(-3.2, -1.6, 3.0);
    const cobaltRim = new THREE.PointLight(0x60a5fa, 2.8, 14);
    cobaltRim.position.set(3.4, -1.2, 2.6);
    scene.add(ambientLight, hemiLight, keyLight, indigoRim, cobaltRim);

    const pointer = {x: 0, y: 0, smoothX: 0, smoothY: 0};
    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointer.x = Math.max(-1, Math.min(1, nx));
      pointer.y = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener('pointermove', onPointerMove, {passive: true});

    const handleResize = (w: number, h: number) => {
      if (cancelled || w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
      updateOrthoCamera(camera, w, h);
    };

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          handleResize(entry.contentRect.width, entry.contentRect.height);
        }
      });
      resizeObserver.observe(container);
    }

    let loadedScene: THREE.Object3D | null = null;
    let customMaterials: THREE.Material[] = [];

    const loader = new GLTFLoader();
    loader.load(
      GLB_URL,
      (gltf) => {
        if (cancelled) return;
        loadedScene = gltf.scene;
        customMaterials = createSceneMaterials(loadedScene);
        scene.add(loadedScene);

        const robot = loadedScene.getObjectByName('robot');
        const groupBall = loadedScene.getObjectByName('GroupBall');
        const eyes = loadedScene.getObjectByName('eyes');
        const biaoqian = loadedScene.getObjectByName('biaoqian');
        const circle = loadedScene.getObjectByName('Circle');

        const robotBase = snapshotPose(robot);
        const groupBallBase = snapshotPose(groupBall);
        const eyesBase = snapshotPose(eyes);
        const biaoqianBase = snapshotPose(biaoqian);

        if (circle) {
          circle.scale.set(0.01, 0.01, 0.01);
        }

        const rings: RingEntry[] = [];
        loadedScene.traverse((obj) => {
          const match = /^cc(\d+)$/i.exec(obj.name);
          if (!match) return;
          const idx = Number(match[1]);
          rings.push({
            index: idx,
            group: obj,
            baseY: obj.position.y,
            baseRotY: obj.rotation.y,
            speed: 0.06 + ((idx * 7) % 13) * 0.01,
            dir: idx % 2 === 0 ? 1 : -1,
          });
        });
        rings.sort((a, b) => a.index - b.index);

        setStatus('ready');

        const loadTime = performance.now();
        let lastTime = loadTime;

        const animate = (now: number) => {
          if (cancelled) return;
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          const elapsed = (now - loadTime) / 1000;
          const motionScale = reducedMotion ? 0.35 : 1;

          // Opening intro scale-up for Circle (which starts at scale 0 in the Spline GLB)
          if (circle) {
            const introT = Math.min(1, elapsed / 1.1);
            const s = 0.01 + 0.99 * easeOutCubic(introT);
            circle.scale.set(s, s, s);
          }

          // Smooth cursor damping
          const damp = 1 - Math.exp(-6.5 * dt);
          pointer.smoothX += (pointer.x - pointer.smoothX) * damp;
          pointer.smoothY += (pointer.y - pointer.smoothY) * damp;

          // Base idle breathing + LookAt cursor tracking on GroupBall
          if (groupBall && groupBallBase) {
            groupBall.rotation.y =
              groupBallBase.rot.y - pointer.smoothX * 0.48 * motionScale;
            groupBall.rotation.x =
              groupBallBase.rot.x + pointer.smoothY * 0.28 * motionScale;
          }

          let robotPosYOffset = Math.sin(elapsed * 1.4) * 3.2 * motionScale;
          let robotRotYOffset = 0;
          let robotRotZOffset = 0;
          let robotScaleMult = {x: 1, y: 1, z: 1};
          let eyesScaleMult = {x: 1, y: 1};

          // Click-to-expression tweening
          const exprState = expressionRef.current;
          if (exprState.active) {
            const expr = exprState.active;
            const t = (now - exprState.startMs) / expr.durationMs;
            if (t >= 1) {
              exprState.active = null;
            } else {
              const b = bellCurve(t);
              if (expr.id === 'happy') {
                robotPosYOffset += Math.abs(Math.sin(t * Math.PI * 2)) * 18 * (1 - t * 0.2);
                const squash = Math.sin(t * Math.PI * 2) * 0.08;
                robotScaleMult = {x: 1 - squash * 0.5, y: 1 + squash, z: 1 - squash * 0.5};
                eyesScaleMult = {x: 1 + 0.16 * b, y: 1 + 0.22 * b};
              } else if (expr.id === 'wink') {
                robotRotZOffset += 0.22 * Math.sin(t * Math.PI);
                robotPosYOffset += 6 * b;
                const blinkWave = Math.pow(Math.abs(Math.sin(t * Math.PI * 2)), 4);
                eyesScaleMult = {x: 1 + 0.12 * blinkWave, y: 1 - 0.88 * blinkWave};
              } else if (expr.id === 'excited') {
                const eased = easeInOutCubic(t);
                robotPosYOffset += 24 * b;
                robotRotYOffset += Math.PI * 2 * eased;
                const pop = 1 + 0.1 * b;
                robotScaleMult = {x: pop, y: pop, z: pop};
                eyesScaleMult = {x: 1 + 0.2 * b, y: 1 + 0.2 * b};
              } else if (expr.id === 'surprised') {
                const pop = t < 0.35 ? easeOutBack(t / 0.35) : 1 - (t - 0.35) / 0.65;
                const factor = Math.max(0, pop);
                robotPosYOffset += 20 * factor;
                robotScaleMult = {
                  x: 1 - 0.06 * factor,
                  y: 1 + 0.1 * factor,
                  z: 1 - 0.06 * factor,
                };
                eyesScaleMult = {x: 1 - 0.15 * factor, y: 1 + 0.45 * factor};
              } else if (expr.id === 'chill') {
                robotRotZOffset += 0.14 * Math.sin(t * Math.PI * 2);
                robotPosYOffset += 5 * Math.sin(t * Math.PI * 2);
                eyesScaleMult = {x: 1 + 0.12 * b, y: 1 - 0.58 * b};
              }
            }
          }

          if (robot && robotBase) {
            robot.position.y = robotBase.pos.y + robotPosYOffset;
            robot.rotation.y = robotBase.rot.y + robotRotYOffset;
            robot.rotation.z = robotBase.rot.z + robotRotZOffset;
            robot.scale.set(
              robotBase.scale.x * robotScaleMult.x,
              robotBase.scale.y * robotScaleMult.y,
              robotBase.scale.z * robotScaleMult.z,
            );
          }

          if (eyes && eyesBase) {
            eyes.scale.set(
              eyesBase.scale.x * eyesScaleMult.x,
              eyesBase.scale.y * eyesScaleMult.y,
              eyesBase.scale.z,
            );
          }

          if (biaoqian && biaoqianBase) {
            biaoqian.position.y =
              biaoqianBase.pos.y + Math.sin(elapsed * 1.4 + 0.6) * 2.6 * motionScale;
          }

          // Continuous 3D wave ripple + orbital particle drift + click shockwave across cc1..cc18
          const rippleAge = (now - exprState.rippleStartMs) / 1000;
          for (const ring of rings) {
            const wave =
              Math.sin(elapsed * 1.85 - ring.index * 0.42) *
              (4.5 + ring.index * 0.45) *
              motionScale;

            let shockwave = 0;
            if (rippleAge >= 0 && rippleAge < 1.35) {
              const dist = rippleAge * 18 - ring.index;
              shockwave = Math.exp(-dist * dist * 0.22) * 14 * (1 - rippleAge / 1.35);
            }

            ring.group.position.y = ring.baseY + wave + shockwave;
            ring.group.rotation.y =
              ring.baseRotY + elapsed * ring.speed * ring.dir * motionScale;
          }

          composer.render();
          rafId = window.requestAnimationFrame(animate);
        };

        rafId = window.requestAnimationFrame(animate);
      },
      undefined,
      () => {
        if (!cancelled) {
          setStatus('error');
        }
      },
    );

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (pillTimerRef.current !== null) {
        window.clearTimeout(pillTimerRef.current);
      }
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver?.disconnect();

      if (loadedScene) {
        loadedScene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
          }
        });
      }
      for (const mat of customMaterials) {
        mat.dispose();
      }
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onClick={status === 'ready' ? triggerExpression : undefined}
      className="relative h-full w-full overflow-hidden bg-[#040407]"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full cursor-pointer transition-opacity duration-700 ${
          status === 'ready' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {activePill ? (
        <div className="pointer-events-none absolute top-5 left-1/2 z-20 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-full border border-indigo-400/25 bg-[#0c0c12]/85 px-4 py-1.5 text-xs font-medium text-zinc-100 shadow-lg backdrop-blur-md">
            <span className="font-mono text-indigo-300">{activePill.face}</span>
            <span className="text-zinc-300">{activePill.label}</span>
          </div>
        </div>
      ) : null}

      {status === 'loading' ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-indigo-400" />
            <span className="font-mono text-xs tracking-widest text-zinc-500 uppercase">
              Memuat 3D...
            </span>
          </div>
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-44 w-44 rounded-full bg-indigo-500/20 blur-3xl" />
        </div>
      ) : null}
    </div>
  );
}
