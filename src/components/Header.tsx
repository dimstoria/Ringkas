import {BarChart3, Menu, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

interface HeaderProps {
  onOpenStats?: () => void;
}

export function Header({onOpenStats}: HeaderProps) {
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
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3 sm:px-8">
        <a
          href="#shorten"
          onClick={() => setMobileOpen(false)}
          aria-label="Ringkas, kembali ke atas"
          className="inline-flex min-h-11 items-center rounded-lg"
        >
          <img
            src="/logo-ringkas-lockup.svg"
            alt="Ringkas"
            width={156}
            height={36}
            className="h-8 w-auto sm:h-9"
          />
        </a>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-2 text-sm font-medium text-zinc-600 md:flex"
        >
          <a
            href="#cara-kerja"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-zinc-950"
          >
            Cara Kerja
          </a>
          <a
            href="#contoh-pakai"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-zinc-950"
          >
            Contoh Pakai
          </a>
          <a
            href="#faq"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-zinc-950"
          >
            FAQ
          </a>
          {onOpenStats ? (
            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 transition hover:text-zinc-950"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Cek Statistik</span>
            </button>
          ) : null}
        </nav>

        <div className="flex items-center gap-2.5">
          <a
            href="#shorten"
            className="btn-white-pill inline-flex min-h-11 items-center justify-center px-5 text-sm"
          >
            Buat Link
          </a>
          <button
            ref={toggleBtnRef}
            type="button"
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
            aria-controls="mobileMenu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-zinc-200 text-zinc-800 transition hover:bg-zinc-100 md:hidden"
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
        } border-t border-zinc-200 bg-white px-5 py-3 md:hidden`}
      >
        <div className="flex flex-col gap-1 text-base font-medium text-zinc-800">
          <a
            href="#shorten"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-zinc-50 hover:text-zinc-950"
          >
            Buat Link
          </a>
          <a
            href="#cara-kerja"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-zinc-50 hover:text-zinc-950"
          >
            Cara Kerja
          </a>
          <a
            href="#contoh-pakai"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-zinc-50 hover:text-zinc-950"
          >
            Contoh Pakai
          </a>
          <a
            href="#faq"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-zinc-50 hover:text-zinc-950"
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
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left transition hover:bg-zinc-50 hover:text-zinc-950"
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
