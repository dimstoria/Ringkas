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

const LED_YELLOW = '#FFE047';
const LED_GLOW = 'rgba(250, 204, 21, 0.72)';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawRobotFace(
  ctx: CanvasRenderingContext2D,
  state: AgentExpression,
  eyeOffsetX: number,
  eyeOffsetY: number,
  blinkFactor: number,
  t: number,
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.fillStyle = LED_YELLOW;
  ctx.strokeStyle = LED_YELLOW;
  ctx.shadowColor = LED_GLOW;
  ctx.shadowBlur = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = w / 2 + eyeOffsetX;
  const cy = h / 2 + eyeOffsetY;

  if (state === 'loading') {
    // Animated glowing battery charging icon matching reference
    const bw = 186;
    const bh = 96;
    const bx = w / 2 - bw / 2;
    const by = h / 2 - bh / 2;
    ctx.lineWidth = 10;
    drawRoundedRect(ctx, bx, by, bw, bh, 18);
    ctx.stroke();

    // Battery positive terminal nub
    drawRoundedRect(ctx, bx + bw + 6, h / 2 - 20, 14, 40, 6);
    ctx.fill();

    // 5 charging bars cycling smoothly
    const activeBars = (Math.floor(t * 5) % 5) + 1;
    const barW = 24;
    const barGap = 8;
    const startX = bx + 16;
    const barH = bh - 28;
    const barY = by + 14;
    for (let i = 0; i < activeBars; i++) {
      drawRoundedRect(ctx, startX + i * (barW + barGap), barY, barW, barH, 5);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const eyeSep = 86;
  const eyeY = cy - 18;

  if (state === 'error') {
    // Sad droopy eyes & flat small sad mouth
    const drawSadEye = (ex: number, slantDir: number) => {
      ctx.save();
      ctx.translate(ex, eyeY + 6);
      ctx.rotate(slantDir * 0.18);
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawSadEye(cx - eyeSep, -1);
    drawSadEye(cx + eyeSep, 1);

    // Small sad mouth
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 56);
    ctx.quadraticCurveTo(cx, cy + 44, cx + 20, cy + 56);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (state === 'typing') {
    // Doubt / attentive narrowed eyes with flat top lid + tiny smile
    const eyeW = 54;
    const eyeH = 28;
    for (const ex of [cx - eyeSep, cx + eyeSep]) {
      ctx.beginPath();
      ctx.roundRect(ex - eyeW / 2, eyeY - eyeH / 2 + 4, eyeW, eyeH, [6, 6, 16, 16]);
      ctx.fill();
    }

    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 50);
    ctx.quadraticCurveTo(cx, cy + 58, cx + 18, cy + 50);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Idle & Success: warm round/pill eyes + happy filled D-smile
  const eyeRx = state === 'success' ? 28 : 26;
  const eyeRy = Math.max(4, (state === 'success' ? 28 : 30) * blinkFactor);

  for (const ex of [cx - eyeSep, cx + eyeSep]) {
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (state === 'success') {
    // Big joyful filled D-smile
    ctx.beginPath();
    ctx.arc(cx, cy + 38, 34, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();

    // Subtle twinkling corner sparkles
    const pulse = 0.65 + 0.35 * Math.sin(t * 8);
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 5;
    for (const [sx, sy] of [
      [cx - 165, cy - 75],
      [cx + 165, cy - 75],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy);
      ctx.lineTo(sx + 10, sy);
      ctx.moveTo(sx, sy - 10);
      ctx.lineTo(sx, sy + 10);
      ctx.stroke();
    }
  } else {
    // Cute filled smile matching sit/walk/play
    ctx.beginPath();
    ctx.arc(cx, cy + 40, 26, 0.08 * Math.PI, 0.92 * Math.PI, false);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(9, 9, 11, 0.24)');
    grad.addColorStop(0.55, 'rgba(9, 9, 11, 0.09)');
    grad.addColorStop(1, 'rgba(9, 9, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function Agent3D({expression}: Agent3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const expressionRef = useRef<AgentExpression>(expression);
  const stateStartRef = useRef<number>(performance.now());
  const waveUntilRef = useRef<number>(0);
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
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 420;
    const height = container.clientHeight || 480;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 20);
    camera.position.set(0, 0.02, 2.35);
    camera.lookAt(0, 0.0, 0);

    // Studio lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.95));
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd4d4d8, 0.65));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2.4, 3.4, 3.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe4e4e7, 1.0);
    fillLight.position.set(-2.6, 1.2, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.3);
    rimLight.position.set(0, 2.6, -2.8);
    scene.add(rimLight);

    // Dynamic LED face texture
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 512;
    faceCanvas.height = 340;
    const faceCtx = faceCanvas.getContext('2d');
    const faceTexture = new THREE.CanvasTexture(faceCanvas);
    faceTexture.colorSpace = THREE.SRGBColorSpace;
    const faceMaterial = new THREE.MeshBasicMaterial({
      map: faceTexture,
      transparent: true,
      toneMapped: false,
    });

    // Ground contact shadow
    const shadowTexture = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.15, 0.65);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, -0.62, 0);
    scene.add(shadowMesh);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const headPivot = new THREE.Group();
    const armLeftPivot = new THREE.Group();
    const armRightPivot = new THREE.Group();
    const legLeftPivot = new THREE.Group();
    const legRightPivot = new THREE.Group();

    let ready = false;
    let disposed = false;

    function attachWithPivot(
      part: THREE.Object3D,
      pivot: THREE.Group,
      pivotPos: THREE.Vector3,
      alreadyPositioned = false,
    ) {
      if (!alreadyPositioned) {
        pivot.position.copy(pivotPos);
        rootGroup.add(pivot);
      }
      part.position.sub(pivotPos);
      pivot.add(part);
    }

    const loader = new GLTFLoader();
    loader.load(
      '/models/r-bot.glb',
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;

        model.updateMatrixWorld(true);
        const fullBox = new THREE.Box3().setFromObject(model);
        const center = fullBox.getCenter(new THREE.Vector3());
        model.position.sub(center);
        model.updateMatrixWorld(true);

        const screenObj = model.getObjectByName('screen_back');
        if (screenObj) {
          const screenCenter = new THREE.Box3()
            .setFromObject(screenObj)
            .getCenter(new THREE.Vector3());
          if (screenCenter.z < 0) {
            model.rotation.y = Math.PI;
            model.updateMatrixWorld(true);
          }
        }

        const centeredBox = new THREE.Box3().setFromObject(model);
        shadowMesh.position.y = centeredBox.min.y - 0.03;

        const headNames = new Set([
          'head_shell',
          'head_bezel',
          'screen_back',
          'ear_left',
          'ear_right',
          'ant_stem_left',
          'ant_tip_left',
          'ant_stem_right',
          'ant_tip_right',
        ]);

        const headShell = model.getObjectByName('head_shell');
        const headBox = headShell
          ? new THREE.Box3().setFromObject(headShell)
          : new THREE.Box3(new THREE.Vector3(-0.4, -0.05, -0.2), new THREE.Vector3(0.4, 0.5, 0.2));
        const headPivotPos = new THREE.Vector3(0, headBox.min.y + 0.02, 0);
        headPivot.position.copy(headPivotPos);
        rootGroup.add(headPivot);

        const parts: THREE.Object3D[] = [];
        model.traverse((child) => {
          if (child instanceof THREE.Mesh) parts.push(child);
        });

        for (const part of parts) {
          part.updateMatrixWorld(true);
          const partBox = new THREE.Box3().setFromObject(part);
          const partCenter = partBox.getCenter(new THREE.Vector3());

          if (headNames.has(part.name)) {
            attachWithPivot(part, headPivot, headPivotPos, true);
          } else if (part.name === 'arm_left') {
            const pivotPos = new THREE.Vector3(partBox.max.x - 0.02, partBox.max.y - 0.03, partCenter.z);
            attachWithPivot(part, armLeftPivot, pivotPos);
          } else if (part.name === 'arm_right') {
            const pivotPos = new THREE.Vector3(partBox.min.x + 0.02, partBox.max.y - 0.03, partCenter.z);
            attachWithPivot(part, armRightPivot, pivotPos);
          } else if (part.name === 'leg_left') {
            const pivotPos = new THREE.Vector3(partCenter.x, partBox.max.y - 0.02, partCenter.z);
            attachWithPivot(part, legLeftPivot, pivotPos);
          } else if (part.name === 'leg_right') {
            const pivotPos = new THREE.Vector3(partCenter.x, partBox.max.y - 0.02, partCenter.z);
            attachWithPivot(part, legRightPivot, pivotPos);
          } else {
            rootGroup.add(part);
          }
        }

        // Mount glowing LED face plane in front of screen_back
        if (screenObj) {
          headPivot.updateMatrixWorld(true);
          const screenWorldBox = new THREE.Box3().setFromObject(screenObj);
          const screenSize = screenWorldBox.getSize(new THREE.Vector3());
          const screenWorldCenter = screenWorldBox.getCenter(new THREE.Vector3());
          const faceGeo = new THREE.PlaneGeometry(screenSize.x * 0.86, screenSize.y * 0.82);
          const faceMesh = new THREE.Mesh(faceGeo, faceMaterial);
          faceMesh.position.set(
            screenWorldCenter.x - headPivotPos.x,
            screenWorldCenter.y - headPivotPos.y,
            screenWorldBox.max.z - headPivotPos.z + 0.008,
          );
          headPivot.add(faceMesh);
        }

        ready = true;
      },
      undefined,
      () => {
        if (!disposed) setWebglFailed(true);
      },
    );

    const pointer = {x: -0.15, y: 0.04};
    function onPointerMove(event: PointerEvent) {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      pointer.x = (event.clientX / vw) * 2 - 1;
      pointer.y = (event.clientY / vh) * 2 - 1;
    }
    window.addEventListener('pointermove', onPointerMove, {passive: true});

    function onResize() {
      if (!container) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let nextBlinkAt = performance.now() + 2600;
    let blinkUntil = 0;
    let smoothEyeX = 0;
    let smoothEyeY = 0;

    function animate(now: number) {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);

      const t = now * 0.001;
      const isWaving = now < waveUntilRef.current;
      const state: AgentExpression = isWaving ? 'success' : expressionRef.current;
      const elapsedState = (now - stateStartRef.current) * 0.001;

      let targetHeadY = reducedMotion ? 0 : THREE.MathUtils.clamp(pointer.x * 0.38, -0.45, 0.45);
      let targetHeadX = reducedMotion ? 0 : THREE.MathUtils.clamp(pointer.y * 0.22, -0.26, 0.26);
      let targetHeadZ = 0;
      let targetBodyY = reducedMotion ? 0 : THREE.MathUtils.clamp(pointer.x * 0.14, -0.18, 0.18);
      let targetPosY = reducedMotion ? 0 : Math.sin(t * 1.8) * 0.025;

      let targetArmL = Math.sin(t * 1.8) * 0.05;
      let targetArmR = -Math.sin(t * 1.8) * 0.05;
      let targetLegL = 0;
      let targetLegR = 0;

      let targetEyeX = THREE.MathUtils.clamp(pointer.x * 26, -28, 28);
      let targetEyeY = THREE.MathUtils.clamp(pointer.y * 14, -14, 14);
      let blinkFactor = 1;

      if (state === 'typing') {
        targetHeadY = -0.28 + pointer.x * 0.12;
        targetHeadX = 0.06 + pointer.y * 0.1;
        targetHeadZ = 0.06;
        targetBodyY = -0.12;
        targetArmR = 0.45;
        targetEyeX = -22;
      } else if (state === 'loading') {
        targetPosY = Math.abs(Math.sin(t * 7)) * 0.055;
        targetHeadZ = Math.sin(t * 6) * 0.06;
        targetArmL = Math.sin(t * 7) * 0.45;
        targetArmR = -Math.sin(t * 7) * 0.45;
        targetLegL = -Math.sin(t * 7) * 0.35;
        targetLegR = Math.sin(t * 7) * 0.35;
      } else if (state === 'success') {
        targetPosY =
          isWaving || elapsedState < 1.4
            ? Math.abs(Math.sin(t * 7)) * 0.085
            : Math.sin(t * 2) * 0.025;
        targetHeadZ = Math.sin(t * 5) * 0.06;
        targetArmR = 2.0 + Math.sin(t * 14) * 0.38;
        targetArmL = -0.25;
        targetLegL = Math.sin(t * 7) * 0.22;
        targetLegR = -Math.sin(t * 7) * 0.22;
      } else if (state === 'error') {
        targetHeadX = 0.24;
        targetHeadZ = -0.08;
        targetHeadY = elapsedState < 0.8 ? Math.sin(elapsedState * 24) * 0.2 : 0;
        targetArmL = 0.15;
        targetArmR = -0.15;
        targetEyeY = 12;
      } else {
        if (now > nextBlinkAt) {
          blinkUntil = now + 130;
          nextBlinkAt = now + 2800 + Math.random() * 2400;
        }
        if (now < blinkUntil) {
          blinkFactor = 0.12;
        }
      }

      const k = reducedMotion ? 1 : 0.12;
      rootGroup.position.y += (targetPosY - rootGroup.position.y) * k;
      rootGroup.rotation.y += (targetBodyY - rootGroup.rotation.y) * k;

      headPivot.rotation.y += (targetHeadY - headPivot.rotation.y) * k;
      headPivot.rotation.x += (targetHeadX - headPivot.rotation.x) * k;
      headPivot.rotation.z += (targetHeadZ - headPivot.rotation.z) * k;

      armLeftPivot.rotation.z += (targetArmL - armLeftPivot.rotation.z) * 0.16;
      armRightPivot.rotation.z += (targetArmR - armRightPivot.rotation.z) * 0.16;
      legLeftPivot.rotation.x += (targetLegL - legLeftPivot.rotation.x) * 0.18;
      legRightPivot.rotation.x += (targetLegR - legRightPivot.rotation.x) * 0.18;

      const shadowScale = THREE.MathUtils.clamp(1 - rootGroup.position.y * 1.8, 0.72, 1.05);
      shadowMesh.scale.set(shadowScale, shadowScale, 1);

      if (ready && faceCtx) {
        smoothEyeX += (targetEyeX - smoothEyeX) * 0.2;
        smoothEyeY += (targetEyeY - smoothEyeY) * 0.2;
        drawRobotFace(faceCtx, state, smoothEyeX, smoothEyeY, blinkFactor, t);
        faceTexture.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      faceTexture.dispose();
      faceMaterial.dispose();
      shadowTexture.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      renderer.dispose();
    };
  }, []);

  const meta = EXPRESSION_META[expression];

  return (
    <div className="relative mx-auto flex w-full max-w-[480px] flex-col items-center">
      <div
        onClick={() => {
          waveUntilRef.current = performance.now() + 1600;
        }}
        title="Klik R-Bot!"
        className="relative flex h-[400px] w-full cursor-pointer items-center justify-center lg:h-[500px]"
      >
        {webglFailed ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-zinc-950 text-white shadow-lg">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 364 345"
                className="h-12 w-12"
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
            className="h-full w-full"
          />
        )}

        {/* Floating status badge */}
        <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200 bg-white/95 px-4 py-1.5 shadow-sm backdrop-blur">
          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <span className="font-mono text-xs font-medium whitespace-nowrap text-zinc-800">
            {meta.label}
          </span>
        </div>
      </div>
    </div>
  );
}
