import {useLayoutEffect, useRef} from 'react';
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
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  // Kotak penanda meluncur ke tab yang aktif.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const pill = pillRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current]');
    if (!nav || !pill || !link) return;

    function place() {
      if (!pill || !link) return;
      pill.style.width = `${link.offsetWidth}px`;
      pill.style.height = `${link.offsetHeight}px`;
      pill.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
    }
    place();
    // Baca ulang tata letak supaya letak pertamanya tidak ikut dianimasikan.
    void pill.offsetWidth;
    pill.classList.add('is-ready');

    // Ukurannya berubah saat font selesai dimuat atau jendela diubah.
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    observer.observe(link);
    return () => observer.disconnect();
  }, [view]);

  return (
    <header className="relative z-40 mx-auto flex w-full max-w-[44rem] items-center justify-between px-5 pt-4 lg:w-screen lg:max-w-none lg:px-[5vw] lg:pt-6">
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

      <nav ref={navRef} aria-label="Navigasi utama" className="rks-nav">
        <span ref={pillRef} aria-hidden="true" className="rks-nav-pill" />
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
