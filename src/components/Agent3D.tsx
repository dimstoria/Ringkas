import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AgentExpression = 'idle' | 'typing' | 'loading' | 'success' | 'error';

interface Agent3DProps {
  expression: AgentExpression;
}

const EXPRESSION_META: Record<AgentExpression, {label: string; dotClass: string}> = {
  idle: {label: 'Siap meringkas', dotClass: 'bg-emerald-600'},
  typing: {label: 'Menyimak tautan...', dotClass: 'bg-sky-500'},
  loading: {label: 'Membuat tautan...', dotClass: 'bg-amber-500'},
  success: {label: 'Tautan siap!', dotClass: 'bg-emerald-500'},
  error: {label: 'Periksa inputmu', dotClass: 'bg-rose-500'},
};

export function Agent3D({expression}: Agent3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const expressionRef = useRef<AgentExpression>(expression);
  const stateStartRef = useRef<number>(performance.now());
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    expressionRef.current = expression;
    stateStartRef.current = performance.now();
  }, [expression]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'high-performance'});
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 320;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0, 0.1, 2.25);
    camera.lookAt(0, 0.02, 0);

    // Studio 3-point lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(2.2, 3.0, 3.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe4e4e7, 0.9);
    fillLight.position.set(-2.5, 1.0, 2.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.1);
    rimLight.position.set(0, 2.5, -2.5);
    scene.add(rimLight);

    const botPivot = new THREE.Group();
    scene.add(botPivot);

    let eyeLeft: THREE.Object3D | null = null;
    let eyeRight: THREE.Object3D | null = null;
    let antennaTip: THREE.Object3D | null = null;
    let eyeMaterial: THREE.MeshStandardMaterial | null = null;
    let antennaMaterial: THREE.MeshStandardMaterial | null = null;
    let disposed = false;

    const loader = new GLTFLoader();
    loader.load(
      '/models/r-bot.glb',
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;

        // Center model & guarantee visor faces +Z camera
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);
        model.updateMatrixWorld(true);

        const visorObj = model.getObjectByName('visor');
        if (visorObj) {
          const visorCenter = new THREE.Box3().setFromObject(visorObj).getCenter(new THREE.Vector3());
          if (visorCenter.z < 0) {
            model.rotation.y = Math.PI;
          }
        }

        eyeLeft = model.getObjectByName('eye_left') ?? null;
        eyeRight = model.getObjectByName('eye_right') ?? null;
        antennaTip = model.getObjectByName('antenna_tip') ?? null;

        model.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          if (child.name === 'eye_left' || child.name === 'eye_right') {
            if (child.material instanceof THREE.MeshStandardMaterial) {
              eyeMaterial = child.material.clone();
              child.material = eyeMaterial;
            }
          }
          if (child.name === 'antenna_tip') {
            if (child.material instanceof THREE.MeshStandardMaterial) {
              antennaMaterial = child.material.clone();
              child.material = antennaMaterial;
            }
          }
        });

        botPivot.add(model);
      },
      undefined,
      () => {
        if (!disposed) setWebglFailed(true);
      },
    );

    const pointer = {x: -0.18, y: 0.05};
    function onPointerMove(event: PointerEvent) {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      pointer.x = (event.clientX / vw) * 2 - 1;
      pointer.y = (event.clientY / vh) * 2 - 1;
    }
    window.addEventListener('pointermove', onPointerMove, {passive: true});

    function onResize() {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let nextBlinkAt = performance.now() + 2600;
    let blinkUntil = 0;

    function animate(now: number) {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);

      const t = now * 0.001;
      const state = expressionRef.current;
      const elapsedState = (now - stateStartRef.current) * 0.001;

      let targetRotY = reducedMotion ? 0 : THREE.MathUtils.clamp(pointer.x * 0.42, -0.5, 0.5);
      let targetRotX = reducedMotion ? 0 : THREE.MathUtils.clamp(pointer.y * 0.24, -0.3, 0.3);
      let targetPosY = reducedMotion ? 0 : Math.sin(t * 1.8) * 0.035;
      let targetRotZ = 0;

      let eyeScaleX = 1;
      let eyeScaleY = 1;
      let eyeHex = 0xf8fafc;
      let antennaHex = 0x10b981;

      if (state === 'typing') {
        targetRotY = -0.34 + pointer.x * 0.14;
        targetRotX = 0.06 + pointer.y * 0.1;
        eyeScaleY = 0.82;
        antennaHex = 0x38bdf8;
      } else if (state === 'loading') {
        targetPosY = Math.abs(Math.sin(t * 7)) * 0.06;
        targetRotZ = Math.sin(t * 8) * 0.1;
        targetRotY = Math.sin(t * 4) * 0.25;
        eyeScaleX = 0.85 + Math.sin(t * 12) * 0.2;
        eyeScaleY = 0.85 + Math.cos(t * 12) * 0.2;
        antennaHex = 0xf59e0b;
      } else if (state === 'success') {
        targetPosY = elapsedState < 1.2 ? Math.abs(Math.sin(elapsedState * 8)) * 0.1 : Math.sin(t * 2) * 0.03;
        eyeScaleX = 1.24;
        eyeScaleY = 0.46;
        eyeHex = 0x34d399;
        antennaHex = 0x10b981;
      } else if (state === 'error') {
        targetRotY = elapsedState < 0.8 ? Math.sin(elapsedState * 26) * 0.22 : targetRotY;
        eyeScaleY = 0.36;
        eyeHex = 0xfb7185;
        antennaHex = 0xf43f5e;
      } else {
        // Natural idle blink
        if (now > nextBlinkAt) {
          blinkUntil = now + 130;
          nextBlinkAt = now + 2800 + Math.random() * 2200;
        }
        if (now < blinkUntil) {
          eyeScaleY = 0.12;
        }
      }

      const lerpFactor = reducedMotion ? 1 : 0.1;
      botPivot.rotation.y += (targetRotY - botPivot.rotation.y) * lerpFactor;
      botPivot.rotation.x += (targetRotX - botPivot.rotation.x) * lerpFactor;
      botPivot.rotation.z += (targetRotZ - botPivot.rotation.z) * lerpFactor;
      botPivot.position.y += (targetPosY - botPivot.position.y) * lerpFactor;

      if (eyeLeft && eyeRight) {
        eyeLeft.scale.x += (eyeScaleX - eyeLeft.scale.x) * 0.25;
        eyeLeft.scale.z += (eyeScaleY - eyeLeft.scale.z) * 0.25;
        eyeRight.scale.x += (eyeScaleX - eyeRight.scale.x) * 0.25;
        eyeRight.scale.z += (eyeScaleY - eyeRight.scale.z) * 0.25;
      }

      if (eyeMaterial) {
        eyeMaterial.color.setHex(eyeHex);
        eyeMaterial.emissive.setHex(eyeHex);
      }
      if (antennaMaterial) {
        antennaMaterial.color.setHex(antennaHex);
        antennaMaterial.emissive.setHex(antennaHex);
      }
      if (antennaTip && state === 'loading') {
        const pulse = 1 + Math.sin(t * 10) * 0.15;
        antennaTip.scale.setScalar(pulse);
      } else if (antennaTip) {
        antennaTip.scale.setScalar(1);
      }

      renderer.render(scene, camera);
    }

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, []);

  const meta = EXPRESSION_META[expression];

  return (
    <div className="relative mx-auto flex w-full max-w-[340px] flex-col items-center">
      <div className="relative flex h-[320px] w-full items-center justify-center">
        {webglFailed ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-950 text-white shadow-lg">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 364 345"
                className="h-10 w-10"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M150 14H278L192 202L237 289H272L229 202L315 14H360L275 202L339 331H210L146 202L212 56H177L49 331H3L150 14Z" />
              </svg>
            </div>
            <span className="font-mono text-xs text-zinc-600">Ringkas R-Bot</span>
          </div>
        ) : (
          <div
            ref={containerRef}
            aria-label="Asisten 3D Ringkas"
            className="h-full w-full cursor-grab active:cursor-grabbing"
          />
        )}

        {/* Floating status badge */}
        <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200 bg-white/95 px-3.5 py-1.5 shadow-sm backdrop-blur">
          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <span className="font-mono text-xs font-medium whitespace-nowrap text-zinc-800">
            {meta.label}
          </span>
        </div>
      </div>
    </div>
  );
}
