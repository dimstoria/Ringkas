import {BarChart3, Menu, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

interface HeaderProps {
  onOpenStats?: () => void;
  onActivateShortener?: () => void;
}

export function Header({onOpenStats, onActivateShortener}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        toggleBtnRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#040407]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-8">
        <a
          href="#shorten"
          onClick={() => setMobileOpen(false)}
          aria-label="Ringkas, kembali ke atas"
          className="inline-flex min-h-11 items-center gap-2.5 rounded-lg"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 364 345"
              className="h-4.5 w-4.5"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M150 14H278L192 202L237 289H272L229 202L315 14H360L275 202L339 331H210L146 202L212 56H177L49 331H3L150 14Z" />
            </svg>
          </span>
          <span className="font-display text-xl font-extrabold tracking-[-0.03em] text-white">
            Ringkas
          </span>
        </a>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-2 text-sm font-medium text-zinc-400 md:flex"
        >
          <a
            href="#cara-kerja"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-white"
          >
            Cara Kerja
          </a>
          <a
            href="#contoh-pakai"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-white"
          >
            Contoh Pakai
          </a>
          <a
            href="#faq"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-white"
          >
            FAQ
          </a>
          {onOpenStats ? (
            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 transition hover:text-white"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Cek Statistik</span>
            </button>
          ) : null}
        </nav>

        <div className="flex items-center gap-2.5">
          {onActivateShortener ? (
            <button
              type="button"
              onClick={onActivateShortener}
              className="btn-white-pill inline-flex min-h-11 cursor-pointer items-center justify-center px-5 text-sm"
            >
              Buat Link
            </button>
          ) : (
            <a
              href="#shorten"
              className="btn-white-pill inline-flex min-h-11 items-center justify-center px-5 text-sm"
            >
              Buat Link
            </a>
          )}
          <button
            ref={toggleBtnRef}
            type="button"
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
            aria-controls="mobileMenu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/15 text-zinc-200 transition hover:bg-white/10 md:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div
        id="mobileMenu"
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } border-t border-white/10 bg-[#040407] px-5 py-3 md:hidden`}
      >
        <div className="flex flex-col gap-1 text-base font-medium text-zinc-200">
          <a
            href="#shorten"
            onClick={() => {
              setMobileOpen(false);
              onActivateShortener?.();
            }}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-white/5 hover:text-white"
          >
            Buat Link
          </a>
          <a
            href="#cara-kerja"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-white/5 hover:text-white"
          >
            Cara Kerja
          </a>
          <a
            href="#contoh-pakai"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-white/5 hover:text-white"
          >
            Contoh Pakai
          </a>
          <a
            href="#faq"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-white/5 hover:text-white"
          >
            FAQ
          </a>
          {onOpenStats ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStats();
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left transition hover:bg-white/5 hover:text-white"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Cek Statistik</span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
