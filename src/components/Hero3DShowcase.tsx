import {useEffect, useRef, useState, type PointerEvent} from 'react';
import {generateQrDataUrl} from '../lib/qr.js';

interface Hero3DShowcaseProps {
  aliasPreview?: string;
}

export function Hero3DShowcase({aliasPreview}: Hero3DShowcaseProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<{rx: number; ry: number; active: boolean}>({
    rx: 5,
    ry: -7,
    active: false,
  });
  const [qrSrc, setQrSrc] = useState<string | null>(null);

  const cleanAlias = aliasPreview?.trim().replace(/[^a-zA-Z0-9_-]/g, '') || '';
  const displayCode = cleanAlias || 'menu-kopi';
  const targetUrl = `https://rks.biz.id/${displayCode}`;

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(targetUrl, 224, {preset: 'klasik', withLogo: false})
      .then((url) => {
        if (!cancelled) setQrSrc(url);
      })
      .catch(() => {
        if (!cancelled) setQrSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [targetUrl]);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-y * 14).toFixed(2)),
      ry: Number((x * 16).toFixed(2)),
      active: true,
    });
  }

  function handlePointerLeave() {
    setTilt({rx: 5, ry: -7, active: false});
  }

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-hidden="true"
      className="rks-3d-stage relative mx-auto flex w-full max-w-[360px] items-center justify-center py-4 select-none"
    >
      {/* Ambient architectural shadow */}
      <div className="pointer-events-none absolute inset-x-10 bottom-2 h-8 rounded-full bg-zinc-950/15 blur-2xl" />

      {/* Main 3D Card */}
      <div
        className={`rks-3d-card relative w-full rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_30px_70px_-28px_rgba(9,9,11,0.28)] ${
          tilt.active ? '' : 'rks-3d-idle'
        }`}
        style={
          tilt.active
            ? {transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`}
            : undefined
        }
      >
        {/* Top bar + Floating 3D Ribbon-R Badge */}
        <div className="flex items-center justify-between">
          <div className="rks-3d-layer-sm flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">
              Siap Pindai
            </span>
          </div>

          <div
            className="rks-3d-layer-lg flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-[0_14px_26px_-10px_rgba(9,9,11,0.55)]"
            title="Ringkas"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 364 345"
              className="h-6 w-6"
              fill="currentColor"
            >
              <path d="M150 14H278L192 202L237 289H272L229 202L315 14H360L275 202L339 331H210L146 202L212 56H177L49 331H3L150 14Z" />
            </svg>
          </div>
        </div>

        {/* Floating 3D QR Block */}
        <div className="rks-3d-layer-md mt-5 flex items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-5 shadow-[0_18px_36px_-22px_rgba(9,9,11,0.3)]">
          {qrSrc ? (
            <img
              src={qrSrc}
              alt=""
              width={184}
              height={184}
              className="h-44 w-44 rounded-lg bg-white p-2 shadow-sm"
            />
          ) : (
            <div className="h-44 w-44 animate-pulse rounded-lg bg-zinc-200" />
          )}
        </div>

        {/* Monospace Poster Caption */}
        <div className="rks-3d-layer-sm mt-5 flex items-center justify-between border-t border-zinc-200 pt-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] tracking-[0.12em] text-zinc-500 uppercase">
              Tautan Pendek
            </p>
            <p className="mt-0.5 truncate font-mono text-sm font-semibold text-zinc-950">
              rks.biz.id/{displayCode}
            </p>
          </div>
          <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-semibold text-zinc-700">
            PNG · SVG
          </span>
        </div>
      </div>
    </div>
  );
}
