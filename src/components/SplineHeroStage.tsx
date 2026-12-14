import {Application, type SPEObject} from '@splinetool/runtime';
import {useCallback, useEffect, useRef, useState} from 'react';

const SPLINE_SCENE_URL = 'https://prod.spline.design/UapCbUHgVx6DBVYk/scene.splinecode';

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

interface BasePoseSnapshot {
  robot: ObjectPose | null;
  eyes: ObjectPose | null;
}

function getResponsiveZoom(width: number): number {
  if (width >= 1280) return 1.65;
  if (width >= 768) return 1.45;
  return 1.15;
}

function snapshotPose(obj: SPEObject | undefined): ObjectPose | null {
  if (!obj) return null;
  return {
    pos: {x: obj.position.x, y: obj.position.y, z: obj.position.z},
    rot: {x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z},
    scale: {x: obj.scale.x, y: obj.scale.y, z: obj.scale.z},
  };
}

function restorePose(obj: SPEObject | undefined, pose: ObjectPose | null): void {
  if (!obj || !pose) return;
  obj.position.x = pose.pos.x;
  obj.position.y = pose.pos.y;
  obj.position.z = pose.pos.z;
  obj.rotation.x = pose.rot.x;
  obj.rotation.y = pose.rot.y;
  obj.rotation.z = pose.rot.z;
  obj.scale.x = pose.scale.x;
  obj.scale.y = pose.scale.y;
  obj.scale.z = pose.scale.z;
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

export default function SplineHeroStage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const animatingRef = useRef(false);
  const basePoseRef = useRef<BasePoseSnapshot | null>(null);
  const expressionIndexRef = useRef(0);
  const pillTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<LoadStatus>('loading');
  const [activePill, setActivePill] = useState<ExpressionDef | null>(null);

  const playExpression = useCallback(() => {
    const app = appRef.current;
    if (!app) return;

    const expr = EXPRESSIONS[expressionIndexRef.current % EXPRESSIONS.length];
    expressionIndexRef.current = (expressionIndexRef.current + 1) % EXPRESSIONS.length;

    setActivePill(expr);
    if (pillTimerRef.current !== null) {
      window.clearTimeout(pillTimerRef.current);
    }
    pillTimerRef.current = window.setTimeout(() => {
      setActivePill(null);
    }, 1800);

    const robot = app.findObjectByName('robot') ?? app.findObjectByName('GroupBall');
    const eyes = app.findObjectByName('eyes');

    if (!animatingRef.current) {
      basePoseRef.current = {
        robot: snapshotPose(robot),
        eyes: snapshotPose(eyes),
      };
    }

    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const base = basePoseRef.current;
    if (!base || (!base.robot && !base.eyes)) return;

    restorePose(robot, base.robot);
    restorePose(eyes, base.eyes);

    animatingRef.current = true;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / expr.durationMs);

      if (t >= 1) {
        restorePose(robot, base.robot);
        restorePose(eyes, base.eyes);
        animatingRef.current = false;
        animFrameRef.current = null;
        app.requestRender();
        return;
      }

      const b = bellCurve(t);

      if (expr.id === 'happy') {
        if (robot && base.robot) {
          const hop = Math.abs(Math.sin(t * Math.PI * 2)) * 18 * (1 - t * 0.2);
          const squash = Math.sin(t * Math.PI * 2) * 0.08;
          robot.position.y = base.robot.pos.y + hop;
          robot.scale.x = base.robot.scale.x * (1 - squash * 0.5);
          robot.scale.y = base.robot.scale.y * (1 + squash);
          robot.scale.z = base.robot.scale.z * (1 - squash * 0.5);
        }
        if (eyes && base.eyes) {
          const pulse = 1 + 0.16 * b;
          eyes.scale.x = base.eyes.scale.x * pulse;
          eyes.scale.y = base.eyes.scale.y * (1 + 0.22 * b);
        }
      } else if (expr.id === 'wink') {
        if (robot && base.robot) {
          robot.rotation.z = base.robot.rot.z + 0.22 * Math.sin(t * Math.PI);
          robot.position.y = base.robot.pos.y + 6 * b;
        }
        if (eyes && base.eyes) {
          const blinkWave = Math.pow(Math.abs(Math.sin(t * Math.PI * 2)), 4);
          eyes.scale.y = base.eyes.scale.y * (1 - 0.88 * blinkWave);
          eyes.scale.x = base.eyes.scale.x * (1 + 0.12 * blinkWave);
        }
      } else if (expr.id === 'excited') {
        const eased = easeInOutCubic(t);
        if (robot && base.robot) {
          robot.position.y = base.robot.pos.y + 24 * b;
          robot.rotation.y = base.robot.rot.y + Math.PI * 2 * eased;
          const pop = 1 + 0.1 * b;
          robot.scale.x = base.robot.scale.x * pop;
          robot.scale.y = base.robot.scale.y * pop;
          robot.scale.z = base.robot.scale.z * pop;
        }
        if (eyes && base.eyes) {
          const eyePop = 1 + 0.2 * b;
          eyes.scale.x = base.eyes.scale.x * eyePop;
          eyes.scale.y = base.eyes.scale.y * eyePop;
        }
      } else if (expr.id === 'surprised') {
        const pop = t < 0.35 ? easeOutBack(t / 0.35) : 1 - (t - 0.35) / 0.65;
        const factor = Math.max(0, pop);
        if (robot && base.robot) {
          robot.position.y = base.robot.pos.y + 20 * factor;
          robot.scale.x = base.robot.scale.x * (1 - 0.06 * factor);
          robot.scale.y = base.robot.scale.y * (1 + 0.1 * factor);
          robot.scale.z = base.robot.scale.z * (1 - 0.06 * factor);
        }
        if (eyes && base.eyes) {
          eyes.scale.y = base.eyes.scale.y * (1 + 0.45 * factor);
          eyes.scale.x = base.eyes.scale.x * (1 - 0.15 * factor);
        }
      } else if (expr.id === 'chill') {
        if (robot && base.robot) {
          robot.rotation.z = base.robot.rot.z + 0.14 * Math.sin(t * Math.PI * 2);
          robot.position.y = base.robot.pos.y + 5 * Math.sin(t * Math.PI * 2);
        }
        if (eyes && base.eyes) {
          eyes.scale.y = base.eyes.scale.y * (1 - 0.58 * b);
          eyes.scale.x = base.eyes.scale.x * (1 + 0.12 * b);
        }
      }

      app.requestRender();
      animFrameRef.current = window.requestAnimationFrame(step);
    };

    animFrameRef.current = window.requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let cancelled = false;
    let loaded = false;
    let resizeObserver: ResizeObserver | null = null;
    let zoomTimer: number | null = null;
    const app = new Application(canvas);
    appRef.current = app;

    const applyZoom = (width: number) => {
      if (cancelled || !loaded || width <= 0) return;
      try {
        app.setZoom(getResponsiveZoom(width));
      } catch {
        // Ignore zoom updates if camera is not ready or disposed.
      }
    };

    const syncSizeAndZoom = () => {
      if (cancelled || !loaded) return;
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        try {
          app.setSize(rect.width, rect.height);
        } catch {
          // Ignore resize attempts if the WebGL context is already disposed.
        }
        applyZoom(rect.width);
      }
    };

    const blockSceneTransition = (event: Event) => {
      if (event.target === canvas) {
        // Prevent Spline's built-in MouseDown -> SceneTransition to Scene 2
        // while keeping pointermove/mousemove intact for LookAt cursor tracking.
        event.stopPropagation();
      }
      if (event.type === 'pointerdown' && loaded) {
        const ptr = event as PointerEvent;
        if (ptr.button === 0 || ptr.pointerType !== 'mouse') {
          playExpression();
        }
      }
    };

    container.addEventListener('pointerdown', blockSceneTransition, {capture: true});
    container.addEventListener('mousedown', blockSceneTransition, {capture: true});

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        if (cancelled || !loaded) return;
        for (const entry of entries) {
          const {width, height} = entry.contentRect;
          if (width > 0 && height > 0) {
            try {
              app.setSize(width, height);
            } catch {
              // Ignore resize attempts if the WebGL context is already disposed.
            }
            applyZoom(width);
          }
        }
      });
      resizeObserver.observe(container);
    }

    app
      .load(SPLINE_SCENE_URL)
      .then(() => {
        if (cancelled) return;
        loaded = true;
        try {
          app.setGlobalEvents(false);
        } catch {
          // Ignore if event manager is unavailable.
        }
        syncSizeAndZoom();
        zoomTimer = window.setTimeout(syncSizeAndZoom, 150);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      appRef.current = null;
      if (zoomTimer !== null) {
        window.clearTimeout(zoomTimer);
      }
      if (pillTimerRef.current !== null) {
        window.clearTimeout(pillTimerRef.current);
      }
      if (animFrameRef.current !== null) {
        window.cancelAnimationFrame(animFrameRef.current);
      }
      container.removeEventListener('pointerdown', blockSceneTransition, {capture: true});
      container.removeEventListener('mousedown', blockSceneTransition, {capture: true});
      resizeObserver?.disconnect();
      try {
        app.dispose();
      } catch {
        // Ignore cleanup errors if disposal happens mid-initialization.
      }
    };
  }, [playExpression]);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#040407]">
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
