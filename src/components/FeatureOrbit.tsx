import {
  AtSign,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  History,
  LayoutGrid,
  ListOrdered,
  Lock,
  Pause,
  Play,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import {useEffect, useRef, useState, type CSSProperties} from 'react';
import type {FormOption} from './ShortenForm.js';

interface OrbitItem {
  label: string;
  description: string;
  icon: LucideIcon;
  /** Membuka panel lewat hash URL. */
  href?: string;
  /** Membuka opsi di form. */
  option?: FormOption;
}

const ITEMS: OrbitItem[] = [
  {
    label: 'Alias sendiri',
    description: 'Ganti kode acak dengan nama yang gampang diingat.',
    icon: AtSign,
    option: 'alias',
  },
  {
    label: 'Contoh pakai',
    description: 'Ide untuk jualan, acara, bio, dan cetakan.',
    icon: LayoutGrid,
    href: '#contoh-pakai',
  },
  {
    label: 'Kata sandi',
    description: 'Hanya yang tahu sandinya bisa membuka link.',
    icon: Lock,
    option: 'password',
  },
  {
    label: 'Cek statistik',
    description: 'Lihat berapa kali sebuah link diklik.',
    icon: BarChart3,
    href: '#statistik',
  },
  {
    label: 'Masa berlaku',
    description: 'Link berhenti sendiri setelah 1 jam sampai 30 hari.',
    icon: Clock,
    option: 'expiry',
  },
  {
    label: 'Cara kerja',
    description: 'Tiga langkah dari link panjang sampai QR.',
    icon: ListOrdered,
    href: '#cara-kerja',
  },
  {
    label: 'Label UTM',
    description: 'Tandai dari mana pengunjungmu datang.',
    icon: SlidersHorizontal,
    option: 'utm',
  },
  {
    label: 'Riwayat',
    description: 'Link yang pernah kamu buat di perangkat ini.',
    icon: History,
    href: '#riwayat',
  },
  {
    label: 'Tanya jawab',
    description: 'Soal biaya, aturan alias, dan data yang disimpan.',
    icon: CircleHelp,
    href: '#faq',
  },
];

const STEP = 360 / ITEMS.length;
/** Derajat per detik: cukup pelan untuk dikejar kursor atau jari. */
const CRUISE_SPEED = 10;

/** Sudut searah jarum jam dari atas; bulatan di titik ini dijelaskan di tengah. */
function anchorAngle(): number {
  return window.matchMedia('(min-width: 64rem)').matches ? 290 : 0;
}

function shortestTurn(degrees: number): number {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

interface FeatureOrbitProps {
  /** Tahan putaran, misalnya saat panel terbuka di atasnya. */
  held: boolean;
  onSelectOption: (option: FormOption) => void;
}

export function FeatureOrbit({held, onSelectOption}: FeatureOrbitProps) {
  const [paused, setPaused] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [restIndex, setRestIndex] = useState(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const motion = useRef({
    angle: 290,
    speed: 0,
    target: null as number | null,
    focusedIndex: null as number | null,
    // Posisi kursor relatif terhadap pusat lingkaran, atau null bila di luar.
    pointer: null as {dx: number; dy: number; radius: number} | null,
  });
  const holdRef = useRef(false);
  holdRef.current = held || paused;

  useEffect(() => {
    const state = motion.current;
    let frame = 0;
    let last = performance.now();
    let drawn = Number.NaN;

    function onPointerMove(event: PointerEvent) {
      const stage = stageRef.current?.getBoundingClientRect();
      const ring = ringRef.current?.getBoundingClientRect();
      if (event.pointerType === 'touch' || !stage || !ring) return;
      // Kursor mengambil alih dari fokus keyboard, supaya putaran tidak tertahan.
      state.focusedIndex = null;
      const inside =
        event.clientY >= stage.top &&
        event.clientY <= stage.bottom &&
        event.clientX >= stage.left &&
        event.clientX <= stage.right;
      state.pointer = inside
        ? {
            dx: event.clientX - (ring.left + ring.width / 2),
            dy: event.clientY - (ring.top + ring.height / 2),
            radius: ring.width / 2,
          }
        : null;
    }

    function onPointerLeave() {
      state.pointer = null;
    }

    function readPointer(): {near: boolean; index: number | null} {
      if (!state.pointer) return {near: false, index: null};
      const {dx, dy, radius} = state.pointer;
      // Proporsi yang sama dengan --band dan --orb di index.css.
      const band = radius * 0.3;
      const orb = Math.max(44, radius * 0.205);
      const middle = radius - band / 2;
      const offTrack = Math.abs(Math.hypot(dx, dy) - middle);
      if (offTrack > band / 2 + 28) return {near: false, index: null};

      const pointerAngle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const index = Math.round((pointerAngle - state.angle) / STEP);
      const gap = shortestTurn(pointerAngle - state.angle - index * STEP);
      const alongTrack = (Math.abs(gap) * Math.PI * middle) / 180;
      const onOrb = Math.hypot(alongTrack, offTrack) < orb * 0.72;
      return {
        near: true,
        index: onOrb ? ((index % ITEMS.length) + ITEMS.length) % ITEMS.length : null,
      };
    }

    function tick(now: number) {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      const pointer = readPointer();

      if (state.target !== null) {
        const remaining = state.target - state.angle;
        state.speed = 0;
        if (Math.abs(remaining) < 0.05) {
          state.angle = state.target;
          state.target = null;
        } else {
          state.angle += remaining * (1 - Math.exp(-dt * 9));
        }
      } else {
        const hold = holdRef.current || pointer.near || state.focusedIndex !== null;
        const goal = hold ? 0 : CRUISE_SPEED;
        state.speed += (goal - state.speed) * (1 - Math.exp(-dt * 7));
        if (hold && state.speed < 0.05) state.speed = 0;
        state.angle -= state.speed * dt;
      }

      if (state.angle !== drawn) {
        drawn = state.angle;
        stageRef.current?.style.setProperty('--a', `${state.angle.toFixed(3)}deg`);
        const nearest = Math.round((anchorAngle() - state.angle) / STEP);
        setRestIndex(((nearest % ITEMS.length) + ITEMS.length) % ITEMS.length);
      }
      setActiveIndex(pointer.index ?? state.focusedIndex);
      frame = requestAnimationFrame(tick);
    }

    window.addEventListener('pointermove', onPointerMove, {passive: true});
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  function bringToAnchor(index: number) {
    const state = motion.current;
    state.target = state.angle + shortestTurn(anchorAngle() - index * STEP - state.angle);
  }

  function handleStep(direction: 1 | -1) {
    setPaused(true);
    bringToAnchor(restIndex + direction);
  }

  const shown = ITEMS[activeIndex ?? restIndex];
  const controlClass =
    'pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-200/70 hover:text-zinc-950';

  return (
    <div
      ref={stageRef}
      role="group"
      aria-label="Fitur Ringkas"
      className="rks-orbit"
      style={{'--step': `${STEP}deg`} as CSSProperties}
    >
      <div ref={ringRef} className="rks-orbit-ring">
        <div aria-hidden="true" className="rks-orbit-track" />
        <div className="rks-orbit-spin">
          <div aria-hidden="true" className="rks-orbit-trails" />
          {ITEMS.map((item, index) => {
            const Icon = item.icon;
            const shared = {
              'aria-label': `${item.label}. ${item.description}`,
              className: `rks-orbit-orb ${activeIndex === index ? 'is-active' : ''}`,
              style: {'--t': `${index * STEP}deg`} as CSSProperties,
              onFocus: (event: {currentTarget: HTMLElement}) => {
                // Klik mouse juga memberi fokus; hanya fokus keyboard yang memutar.
                if (!event.currentTarget.matches(':focus-visible')) return;
                motion.current.focusedIndex = index;
                bringToAnchor(index);
              },
              onBlur: () => {
                motion.current.focusedIndex = null;
              },
            };
            const face = (
              <span className="rks-orbit-face">
                <Icon aria-hidden="true" strokeWidth={2.2} />
              </span>
            );
            const {option} = item;
            return option ? (
              <button
                key={item.label}
                type="button"
                {...shared}
                onClick={() => onSelectOption(option)}
              >
                {face}
              </button>
            ) : (
              <a key={item.label} href={item.href} {...shared}>
                {face}
              </a>
            );
          })}
        </div>
      </div>

      <div className="rks-orbit-readout">
        <div aria-hidden="true">
          <p
            className={`font-display text-lg font-bold tracking-[-0.02em] transition-colors lg:text-2xl ${
              activeIndex === null ? 'text-zinc-950' : 'text-accent'
            }`}
          >
            {shown.label}
          </p>
          <p className="mx-auto mt-1 max-w-[15rem] text-xs leading-relaxed text-zinc-600 lg:mt-2 lg:min-h-[3.25rem] lg:text-base">
            {shown.description}
          </p>
        </div>
        <div className="mt-1 flex items-center justify-center lg:mt-3">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            aria-label="Fitur sebelumnya"
            className={controlClass}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            aria-label={paused ? 'Putar lagi' : 'Jeda putaran'}
            className={controlClass}
          >
            {paused ? (
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label="Fitur berikutnya"
            className={controlClass}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
