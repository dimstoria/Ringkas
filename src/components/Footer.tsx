export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative z-10 border-t border-zinc-200 bg-white">
      <div className="mx-auto flex min-h-12 max-w-[90rem] items-center justify-between gap-4 px-5 text-xs text-zinc-600 sm:px-8 sm:text-sm">
        <p>&copy; {year} Ringkas oleh DmsLabs</p>
        <p className="hidden lg:block">Riwayat tautan hanya disimpan di browser perangkatmu.</p>
        <a
          href="/report-abuse"
          className="inline-flex min-h-11 items-center underline decoration-zinc-300 underline-offset-4 transition hover:text-zinc-950 hover:decoration-zinc-700"
        >
          Laporkan penyalahgunaan
        </a>
      </div>
    </footer>
  );
}
