export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-zinc-200/80 bg-zinc-50/80 py-12 backdrop-blur-sm">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-lg space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <span className="h-2 w-2 rounded-full bg-zinc-900" aria-hidden="true" />
              <span>Ringkas &middot; rks.biz.id</span>
              <span className="font-normal text-zinc-500">oleh DmsLabs</span>
            </div>
            <p className="text-sm leading-relaxed text-zinc-600">
              Ringkas (rks.biz.id) adalah pemendek tautan dan pembuat kode QR gratis untuk
              pemakaian sehari-hari. Tanpa pendaftaran akun dan tanpa pelacakan profil pribadi.
            </p>
          </div>

          <nav
            aria-label="Navigasi footer"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-600"
          >
            <a
              href="#shorten"
              className="inline-flex min-h-11 items-center rounded-lg px-2 transition hover:text-zinc-950"
            >
              Buat Link
            </a>
            <a
              href="#cara-kerja"
              className="inline-flex min-h-11 items-center rounded-lg px-2 transition hover:text-zinc-950"
            >
              Cara Kerja
            </a>
            <a
              href="#contoh-pakai"
              className="inline-flex min-h-11 items-center rounded-lg px-2 transition hover:text-zinc-950"
            >
              Contoh Pakai
            </a>
            <a
              href="#faq"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 transition hover:text-zinc-950"
            >
              FAQ
            </a>
            <a
              href="/report-abuse"
              className="inline-flex min-h-11 items-center rounded-lg px-2 text-zinc-700 underline decoration-zinc-300 underline-offset-4 transition hover:text-zinc-950 hover:decoration-zinc-700"
            >
              Laporkan Penyalahgunaan
            </a>
          </nav>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-zinc-200 pt-6 text-sm text-zinc-600 sm:flex-row sm:items-center">
          <p className="font-mono text-xs sm:text-sm">&copy; {year} Ringkas &middot; rks.biz.id</p>
          <p>Riwayat pembuatan tautan hanya disimpan secara lokal di browser perangkat Anda.</p>
        </div>
      </div>
    </footer>
  );
}
