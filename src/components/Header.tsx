import {Menu, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

interface HeaderProps {
  onNewLink?: () => void;
}

export function Header({onNewLink}: HeaderProps) {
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
    <header className="relative z-40">
      <div className="mx-auto flex max-w-[90rem] items-center justify-between px-5 py-3 sm:px-8">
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
          className="hidden items-center gap-2 text-sm font-medium text-zinc-600 lg:flex"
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
          <a
            href="#riwayat"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-zinc-950"
          >
            Riwayat
          </a>
          <a
            href="#statistik"
            className="inline-flex min-h-11 items-center rounded-lg px-3 transition hover:text-zinc-950"
          >
            Cek Statistik
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <a
            href="#shorten"
            onClick={onNewLink}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800"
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
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-zinc-200 text-zinc-800 transition hover:bg-zinc-100 lg:hidden"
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
        } absolute inset-x-0 top-full border-y border-zinc-200 bg-white px-5 py-3 shadow-lg lg:hidden`}
      >
        <div className="flex flex-col gap-1 text-base font-medium text-zinc-800">
          <a
            href="#shorten"
            onClick={() => {
              setMobileOpen(false);
              onNewLink?.();
            }}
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
          <a
            href="#riwayat"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-zinc-50 hover:text-zinc-950"
          >
            Riwayat
          </a>
          <a
            href="#statistik"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-2 transition hover:bg-zinc-50 hover:text-zinc-950"
          >
            Cek Statistik
          </a>
        </div>
      </div>
    </header>
  );
}
