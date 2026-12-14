import {Application} from '@splinetool/runtime';
import {useEffect, useRef, useState} from 'react';

const SPLINE_SCENE_URL = 'https://prod.spline.design/UapCbUHgVx6DBVYk/scene.splinecode';

type LoadStatus = 'loading' | 'ready' | 'error';

export default function SplineHeroStage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let cancelled = false;
    let loaded = false;
    let resizeObserver: ResizeObserver | null = null;
    const app = new Application(canvas);

    const syncSize = () => {
      if (cancelled || !loaded) return;
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        try {
          app.setSize(rect.width, rect.height);
        } catch {
          // Ignore resize attempts if the WebGL context is already disposed.
        }
      }
    };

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
        syncSize();
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      try {
        app.dispose();
      } catch {
        // Ignore cleanup errors if disposal happens mid-initialization.
      }
    };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#040407]">
      <canvas
        ref={canvasRef}
        className={`block h-full w-full transition-opacity duration-700 ${
          status === 'ready' ? 'opacity-100' : 'opacity-0'
        }`}
      />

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
