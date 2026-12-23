import {useEffect, useRef, useState} from 'react';
import {CAT_ASPECT, CAT_FRAME} from '../cat/frame.js';
import type {CatRenderer} from '../cat/stage.js';
import type {CatMood} from '../lib/cat-mood.js';

interface CatStageProps {
  mood: CatMood;
  say: string;
  /** Kucing melompat kecil setiap kali nilai ini berganti. */
  view: string;
}

const JUMP_MS = 480;
const NAP_AFTER_MS = 60_000;
const PET_MS = 1800;
/** Lama senyum setelah link jadi; sesudahnya mata terbuka lagi. */
const SMILE_MS = 4000;

/** Tiap tampilan punya tempat duduk sendiri; yang tersembunyi tidak punya lebar. */
function findSpot(): HTMLElement | null {
  for (const spot of document.querySelectorAll<HTMLElement>('[data-cat-spot]:not([inert] *)')) {
    if (spot.offsetWidth > 0) return spot;
  }
  return null;
}

/**
 * Satu kucing untuk seluruh halaman. Ia rebahan di atas elemen [data-cat-spot]:
 * lebar elemen = lebar kucing, tepi bawahnya = lantai. Gambar diam tampil lebih
 * dulu, lalu digantikan versi 3D bila perangkatnya sanggup.
 */
export function CatStage({mood, say, view}: CatStageProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mood);
  const moodSinceRef = useRef(0);
  const viewRef = useRef(view);
  const petUntilRef = useRef(0);
  const wakeRef = useRef<() => void>(() => {});
  const [alive, setAlive] = useState(false);
  viewRef.current = view;

  useEffect(() => {
    moodRef.current = mood;
    moodSinceRef.current = performance.now();
    wakeRef.current();
  }, [mood]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cat: CatRenderer | null = null;
    let cancelled = false;
    let last = performance.now();
    let time = 0;
    let lastInput = last;
    let renderUntil = 0;
    let spot: HTMLElement | null = null;
    let pinned = false;
    let shownView = viewRef.current;
    let jump: {at: number; x: number; y: number; width: number; height: number} | null = null;
    let current = {x: 0, y: 0, width: 0};
    let slowFrames = 0;
    let lowered = false;

    wakeRef.current = () => {
      lastInput = performance.now();
      renderUntil = lastInput + SMILE_MS + 1200;
    };

    function onPointer(event: PointerEvent) {
      lastInput = performance.now();
      if (!cat || reduced.matches) return;
      const headX = current.x + current.width * CAT_FRAME.head.x;
      const headY = current.y + (current.width / CAT_ASPECT) * CAT_FRAME.head.y;
      cat.lookAt(
        (event.clientX - headX) / (window.innerWidth * 0.35),
        (headY - event.clientY) / (window.innerHeight * 0.4),
      );
    }

    function onKeyDown() {
      lastInput = performance.now();
    }

    function place(now: number): number {
      const nextSpot = findSpot();
      if (nextSpot !== spot || viewRef.current !== shownView) {
        if (current.width > 0 && !reduced.matches) {
          const far = nextSpot !== spot;
          jump = {at: now, ...current, height: far ? 70 : current.width * 0.07};
        }
        spot = nextSpot;
        shownView = viewRef.current;
        renderUntil = now + 1200;
      }
      if (!spot || !box) return 0;

      // Kucing yang menempel di isi halaman ikut bergulir bersama halamannya.
      const nextPinned = getComputedStyle(spot).position === 'fixed';
      if (nextPinned !== pinned || !box.style.position) {
        pinned = nextPinned;
        box.style.position = pinned ? 'fixed' : 'absolute';
      }

      const rect = spot.getBoundingClientRect();
      const width = Math.round(rect.width);
      const target = {
        x: rect.left,
        y: rect.bottom - (width / CAT_ASPECT) * CAT_FRAME.floor,
        width,
      };
      if (jump) {
        const t = Math.min(1, (now - jump.at) / JUMP_MS);
        const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
        current = {
          x: jump.x + (target.x - jump.x) * ease,
          y: jump.y + (target.y - jump.y) * ease - Math.sin(Math.PI * t) * jump.height,
          width: jump.width + (target.width - jump.width) * ease,
        };
        if (t === 1) jump = null;
      } else {
        current = target;
      }
      const x = current.x + (pinned ? 0 : window.scrollX);
      const y = current.y + (pinned ? 0 : window.scrollY);
      box.style.width = `${width}px`;
      box.style.transform = `translate(${x}px, ${y}px) scale(${current.width / width})`;
      box.style.visibility = 'visible';
      return width;
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      const elapsed = now - last;
      last = now;
      const width = place(now);
      if (!cat || width === 0) return;

      cat.resize(width);
      if (current.y > window.innerHeight || current.y + width / CAT_ASPECT < 0) return;
      if (reduced.matches && now > renderUntil) return;

      let shown = moodRef.current;
      if (shown === 'senang' && now - moodSinceRef.current > SMILE_MS) shown = 'biasa';
      if (shown === 'biasa' && now - lastInput > NAP_AFTER_MS) shown = 'tidur';
      cat.setMood(now < petUntilRef.current ? 'senang' : shown);
      const dt = Math.min(elapsed, 50) / 1000;
      if (!reduced.matches) time += dt;
      cat.render(time, dt);

      // Tab yang baru dibuka lagi punya satu jeda panjang; itu bukan tanda lambat.
      if (!lowered && elapsed < 500) {
        slowFrames = elapsed > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (slowFrames > 45) {
          lowered = true;
          cat.lowerDetail();
        }
      }
    }
    let frame = requestAnimationFrame(tick);

    async function start() {
      try {
        const {createCatRenderer} = await import('../cat/stage.js');
        if (cancelled || !canvas) return;
        const created = await createCatRenderer(canvas, findSpot()?.offsetWidth ?? 300);
        if (cancelled) {
          created.dispose();
          return;
        }
        cat = created;
        wakeRef.current();
        setAlive(true);
      } catch {
        // Tanpa WebGL, gambar diamnya tetap tampil.
      }
    }

    function onContextLost() {
      cat = null;
      setAlive(false);
    }

    // Kucing 3D dimuat setelah form siap dipakai, dan tidak sama sekali di mode hemat data.
    const saveData = (navigator as {connection?: {saveData?: boolean}}).connection?.saveData;
    let cancelStart = () => {};
    if (!saveData && window.requestIdleCallback) {
      const id = window.requestIdleCallback(() => void start(), {timeout: 2500});
      cancelStart = () => window.cancelIdleCallback(id);
    } else if (!saveData) {
      const id = window.setTimeout(() => void start(), 600);
      cancelStart = () => window.clearTimeout(id);
    }

    canvas.addEventListener('webglcontextlost', onContextLost);
    window.addEventListener('pointermove', onPointer, {passive: true});
    window.addEventListener('pointerdown', onPointer, {passive: true});
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      cancelStart();
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKeyDown);
      cat?.dispose();
    };
  }, []);

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      style={{visibility: 'hidden'}}
      className={`rks-cat ${alive ? 'is-alive' : ''}`}
    >
      <img src="/kucing.webp" alt="" />
      <canvas ref={canvasRef} />
      <div
        className="rks-cat-hit"
        onClick={() => {
          petUntilRef.current = performance.now() + PET_MS;
          wakeRef.current();
        }}
      />
      <p key={say} className="rks-cat-say">
        {say}
      </p>
    </div>
  );
}
