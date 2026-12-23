import {CornerDownRight} from 'lucide-react';

// QR statis menuju https://rks.biz.id, bukan ke alias contoh: alias itu bisa
// didaftarkan siapa saja, jadi tidak aman dijadikan tujuan pindai.
const QR_PATH =
  'M0 0.5h7m1 0h1m1 0h2m1 0h2m3 0h7M0 1.5h1m5 0h1m1 0h1m4 0h1m2 0h1m1 0h1m5 0h1M0 2.5h1m1 0h3m1 0h1m1 0h2m1 0h3m1 0h2m1 0h1m1 0h3m1 0h1M0 3.5h1m1 0h3m1 0h1m7 0h3m1 0h1m1 0h3m1 0h1M0 4.5h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h3m1 0h1m1 0h1m1 0h3m1 0h1M0 5.5h1m5 0h1m2 0h6m1 0h1m1 0h1m5 0h1M0 6.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M9 7.5h2m1 0h1m1 0h3M0 8.5h1m2 0h7m1 0h4m1 0h2m2 0h1m1 0h3M0 9.5h1m1 0h4m1 0h1m3 0h1m2 0h3m2 0h5M4 10.5h1m1 0h1m1 0h1m1 0h2m2 0h2m1 0h1m3 0h1m2 0h1M0 11.5h2m1 0h2m2 0h5m2 0h3m4 0h4M0 12.5h1m2 0h4m1 0h2m3 0h2m3 0h1m5 0h1M0 13.5h1m3 0h2m1 0h3m2 0h1m2 0h3m2 0h1m2 0h1M0 14.5h2m3 0h6m3 0h2m2 0h1m1 0h5M0 15.5h1m2 0h3m1 0h1m4 0h3m1 0h2m1 0h1m1 0h2m1 0h1M0 16.5h1m1 0h1m1 0h3m4 0h2m3 0h5m1 0h2M8 17.5h2m1 0h1m4 0h1m3 0h1m1 0h2M0 18.5h7m1 0h2m2 0h3m1 0h1m1 0h1m1 0h1m3 0h1M0 19.5h1m5 0h1m1 0h2m1 0h1m1 0h1m1 0h2m3 0h1M0 20.5h1m1 0h3m1 0h1m1 0h1m1 0h2m1 0h1m1 0h6m3 0h1M0 21.5h1m1 0h3m1 0h1m1 0h3m1 0h2m4 0h1m4 0h2M0 22.5h1m1 0h3m1 0h1m3 0h2m1 0h1m1 0h1m1 0h1m2 0h5M0 23.5h1m5 0h1m3 0h4m5 0h2m1 0h3M0 24.5h7m1 0h1m2 0h3m2 0h2m3 0h1m2 0h1';

export function HeroExample() {
  return (
    <div
      role="img"
      aria-label="Contoh: alamat Google Forms yang panjang menjadi rks.biz.id/seminar26, lengkap dengan kode QR."
      className="mt-7 hidden items-center justify-between gap-5 px-6 text-left lg:[@media(min-height:760px)]:flex"
    >
      <div className="min-w-0">
        <p className="truncate font-mono text-xs text-zinc-500 line-through decoration-zinc-400 sm:text-sm">
          docs.google.com/forms/d/e/1FAIpQLSc9x7KqWm2RtZ4/viewform?usp=sf_link
        </p>
        <p className="mt-2 flex items-center gap-2 font-mono text-sm font-semibold text-zinc-950 sm:text-lg">
          <CornerDownRight className="h-4 w-4 shrink-0 text-accent sm:h-5 sm:w-5" />
          <span className="truncate">rks.biz.id/seminar26</span>
        </p>
      </div>
      <svg
        viewBox="0 0 25 25"
        shapeRendering="crispEdges"
        className="h-16 w-16 shrink-0 text-zinc-950 sm:h-20 sm:w-20"
      >
        <path stroke="currentColor" d={QR_PATH} />
      </svg>
    </div>
  );
}
