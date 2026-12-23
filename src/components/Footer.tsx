export function Footer() {
  return (
    <footer className="rks-footer mx-auto flex w-full max-w-[44rem] flex-wrap items-center gap-x-6 px-5 text-sm text-ink/80 lg:max-w-none lg:px-[5vw]">
      <p>&copy; {new Date().getFullYear()} DmsLabs</p>
      <a
        href="/report-abuse"
        className="inline-flex min-h-11 items-center underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
      >
        Laporkan penyalahgunaan
      </a>
    </footer>
  );
}
