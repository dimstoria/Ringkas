import {BarChart3, CircleHelp, History, Lightbulb, Link2, type LucideIcon} from 'lucide-react';
import {VIEW_HASH, type View} from '../lib/views.js';

interface HeaderProps {
  view: View;
  onNewLink: () => void;
}

const ITEMS: readonly {view: View; label: string; icon: LucideIcon}[] = [
  {view: 'buat', label: 'Buat link', icon: Link2},
  {view: 'contoh', label: 'Contoh', icon: Lightbulb},
  {view: 'riwayat', label: 'Riwayat', icon: History},
  {view: 'statistik', label: 'Statistik', icon: BarChart3},
  {view: 'bantuan', label: 'Bantuan', icon: CircleHelp},
];

/** Di layar lebar menunya di atas, di ponsel menempel di bawah dekat ibu jari. */
export function Header({view, onNewLink}: HeaderProps) {
  return (
    <header className="relative z-40 mx-auto flex w-full max-w-[44rem] items-center justify-between px-5 pt-4 lg:max-w-none lg:px-[5vw] lg:pt-6">
      <a
        href={VIEW_HASH.buat}
        aria-label="Ringkas, ke halaman awal"
        className="inline-flex min-h-11 items-center gap-2.5 rounded-xl"
      >
        <svg viewBox="0 0 64 64" className="h-9 w-9" aria-hidden="true">
          <rect width="64" height="64" rx="18" fill="#1a1714" />
          <path
            transform="translate(13 14) scale(0.104)"
            d="M150 14H278L192 202L237 289H272L229 202L315 14H360L275 202L339 331H210L146 202L212 56H177L49 331H3L150 14Z"
            fill="#fff"
          />
        </svg>
        <span className="font-display text-2xl font-extrabold tracking-[-0.03em]">Ringkas</span>
      </a>

      <nav aria-label="Navigasi utama" className="rks-nav">
        {ITEMS.map(({view: target, label, icon: Icon}) => (
          <a
            key={target}
            href={VIEW_HASH[target]}
            onClick={target === 'buat' ? onNewLink : undefined}
            aria-current={view === target ? 'page' : undefined}
          >
            <Icon aria-hidden="true" />
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}
