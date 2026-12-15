import {Check, ExternalLink, FileText, QrCode, Store} from 'lucide-react';
import {useLayoutEffect, useRef, useState} from 'react';
import {EyebrowPill} from './EyebrowPill.js';

interface UseCasesProps {
  onSelectAlias: (alias: string) => void;
}

type FilterKey = 'all' | 'umkm-medsos' | 'acara-cetak';

const FILTER_OPTIONS: readonly {key: FilterKey; label: string}[] = [
  {key: 'all', label: 'Semua'},
  {key: 'umkm-medsos', label: 'UMKM & Medsos'},
  {key: 'acara-cetak', label: 'Acara & Cetak'},
];

const USE_CASES = [
  {
    id: 'umkm',
    group: 'umkm-medsos' as const,
    category: 'UMKM · WHATSAPP',
    title: 'Katalog UMKM & Chat WhatsApp',
    alias: 'menu-kopisusu',
    example: 'rks.biz.id/menu-kopisusu',
    description:
      'Mengganti link katalog PDF, Google Drive, atau format order WhatsApp yang panjang supaya pesan ke pelanggan tampak rapi dan jelas asalnya.',
  },
  {
    id: 'social',
    group: 'umkm-medsos' as const,
    category: 'MEDIA SOSIAL',
    title: 'Bio Instagram, TikTok, dan X',
    alias: 'toko-keramik',
    example: 'rks.biz.id/toko-keramik',
    description:
      'Menghemat ruang profil yang terbatas dengan alamat singkat yang tetap mudah diingat dan diketik ulang oleh pembeli.',
  },
  {
    id: 'event',
    group: 'acara-cetak' as const,
    category: 'ACARA & FORMULIR',
    title: 'Acara Kampus, Komunitas & Formulir',
    alias: 'daftar-seminar26',
    example: 'rks.biz.id/daftar-seminar26',
    description:
      'Memudahkan panitia menyebarkan tautan Google Forms tanpa deretan huruf acak panjang yang sering terpotong di grup pesan.',
  },
  {
    id: 'slide',
    group: 'acara-cetak' as const,
    category: 'PRESENTASI & CETAK',
    title: 'Slide Presentasi & Cetak Poster QR',
    alias: 'materi-rapat',
    example: 'rks.biz.id/materi-rapat',
    description:
      'Peserta rapat atau pengunjung acara cukup memindai kode QR dari layar dan poster, atau mengetik alamat pendeknya tanpa rawan salah ketik.',
  },
] as const;

type ScenarioId = (typeof USE_CASES)[number]['id'];

function ScenarioMockup({id, example}: {id: ScenarioId; example: string}) {
  if (id === 'umkm') {
    return (
      <div className="glass-widget w-full max-w-[280px] rounded-xl p-4">
        <div className="flex items-center justify-between text-xs text-zinc-700">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-zinc-100 text-zinc-700">
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="font-semibold text-zinc-950">Kopi Susu Harian</span>
          </div>
          <span className="font-mono text-xs text-zinc-500">10:14</span>
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-zinc-600">
          Daftar menu &amp; harga terbaru bisa dibuka lewat link ini:
        </p>
        <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2">
          <span className="truncate font-mono text-xs font-medium text-zinc-900">{example}</span>
          <Check className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (id === 'social') {
    return (
      <div className="glass-widget w-full max-w-[280px] rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-zinc-100 font-mono text-xs font-semibold text-zinc-900">
            TK
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-950">Toko Keramik Studio</p>
            <p className="truncate font-mono text-xs text-zinc-600">@tokokeramik.id</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-zinc-600">Keramik buatan tangan &middot; Kirim se-Indonesia</p>
        <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2">
          <span className="truncate font-mono text-xs text-zinc-800">{example}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-600" aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (id === 'event') {
    return (
      <div className="glass-widget w-full max-w-[280px] rounded-xl p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-950">
            <FileText className="h-3.5 w-3.5 text-zinc-700" aria-hidden="true" />
            Formulir Pendaftaran
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
            Aktif
          </span>
        </div>
        <p className="mt-2.5 truncate font-mono text-xs text-zinc-500 line-through">
          docs.google.com/forms/d/e/1FAIpQLSc9x...
        </p>
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-zinc-300 bg-white px-3 py-2">
          <span className="truncate font-mono text-xs font-medium text-zinc-950">{example}</span>
          <span className="font-mono text-xs text-zinc-600">302</span>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-widget flex w-full max-w-[280px] items-center gap-3.5 rounded-xl p-4">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-950">
        <QrCode className="h-10 w-10" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-xs uppercase tracking-wider text-zinc-600">
          Slide &middot; Poster PNG
        </p>
        <p className="mt-1 truncate font-mono text-xs font-semibold text-zinc-950">{example}</p>
        <p className="mt-1 text-xs text-zinc-600">Siap pindai &amp; cetak</p>
      </div>
    </div>
  );
}

export function UseCases({onSelectAlias}: UseCasesProps) {
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [indicator, setIndicator] = useState<{x: number; y: number; width: number; height: number} | null>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Partial<Record<FilterKey, HTMLButtonElement | null>>>({});

  const visibleCases =
    activeFilter === 'all'
      ? USE_CASES
      : USE_CASES.filter((item) => item.group === activeFilter);

  // useLayoutEffect (bukan effect pasif) supaya indikator pill langsung
  // menempel ke chip aktif pada paint yang sama sesudah klik/resize,
  // tanpa tertinggal ~1-2 detik di layar sempit. Proyek ini client-only.
  useLayoutEffect(() => {
    let cancelled = false;

    function update() {
      const button = buttonRefs.current[activeFilter];
      if (!button || cancelled) return;
      setIndicator({
        x: button.offsetLeft,
        y: button.offsetTop,
        width: button.offsetWidth,
        height: button.offsetHeight,
      });
    }

    function updateScrollHint() {
      const track = trackRef.current;
      if (!track || cancelled) return;
      setCanScrollRight(track.scrollLeft + track.clientWidth < track.scrollWidth - 1);
    }

    function updateAll() {
      update();
      updateScrollHint();
    }

    updateAll();
    window.addEventListener('resize', updateAll);

    const track = trackRef.current;
    let resizeObserver: ResizeObserver | null = null;
    if (track && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateAll);
      resizeObserver.observe(track);
      track.addEventListener('scroll', updateScrollHint, {passive: true});
    }

    void document.fonts?.ready.then(updateAll);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', updateAll);
      track?.removeEventListener('scroll', updateScrollHint);
      resizeObserver?.disconnect();
    };
  }, [activeFilter]);

  return (
    <section id="contoh-pakai" className="scroll-mt-20 border-t border-zinc-200/80 bg-zinc-50/80 py-16 backdrop-blur-sm sm:py-24">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div
          className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
          data-rks-reveal
        >
          <div className="max-w-lg text-left">
            <EyebrowPill label="Contoh Pemakaian" className="mb-4 justify-start" />
            <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-zinc-950 sm:text-4xl sm:leading-[1.15]">
              Rapi dipakai di chat, bio, sampai poster
            </h2>
            <p className="mt-3 text-base leading-relaxed text-zinc-600">
              Tautan pendek lebih meyakinkan untuk dibuka dan tidak memenuhi layar percakapan.
            </p>
          </div>

          <div
            id="filterBar"
            role="group"
            aria-label="Filter contoh pemakaian"
            className="flex min-w-0 justify-start lg:justify-end"
          >
            <div className="relative inline-flex min-w-0 max-w-full">
            <div
              ref={trackRef}
              className="rks-filter-track max-w-full flex-nowrap justify-start gap-1.5 overflow-x-auto rounded-full border border-zinc-200 bg-zinc-50 p-1"
            >
              <span
                aria-hidden="true"
                className="rks-filter-indicator"
                style={
                  indicator
                    ? {
                        transform: `translate(${indicator.x}px, ${indicator.y}px)`,
                        width: `${indicator.width}px`,
                        height: `${indicator.height}px`,
                      }
                    : {opacity: 0}
                }
              />
              {FILTER_OPTIONS.map((option) => {
                const isActive = activeFilter === option.key;
                return (
                  <button
                    key={option.key}
                    ref={(node) => {
                      buttonRefs.current[option.key] = node;
                    }}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setActiveFilter(option.key);
                      buttonRefs.current[option.key]?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                        inline: 'nearest',
                      });
                    }}
                    className={
                      isActive
                        ? 'inline-flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3.5 text-sm font-semibold text-zinc-950 transition-colors sm:px-4'
                        : 'inline-flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3.5 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 sm:px-4'
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-px right-px bottom-px z-10 w-10 rounded-r-full transition-opacity duration-200 ${
                canScrollRight ? 'opacity-100' : 'opacity-0'
              }`}
              style={{background: 'linear-gradient(to right, rgba(250, 250, 250, 0), #fafafa)'}}
            />
            </div>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">
          Menampilkan {visibleCases.length} contoh pemakaian.
        </p>

        <div id="cardsContainer" key={activeFilter} className="mt-10 space-y-5">
          {visibleCases.map((item, index) => (
            <article
              key={item.id}
              style={{animationDelay: `${index * 45}ms`}}
              className="feature-card rks-hover-card rks-card-fade grid grid-cols-1 gap-6 p-4 sm:p-5 md:grid-cols-12 md:items-center"
            >
              <div
                aria-hidden="true"
                className="mockup-pane flex min-h-[210px] items-center justify-center p-6 md:col-span-5"
              >
                <ScenarioMockup id={item.id} example={item.example} />
              </div>

              <div className="flex flex-col justify-between px-2 py-2 md:col-span-7 md:px-4">
                <div>
                  <span className="text-xs font-semibold tracking-[0.14em] text-zinc-600 uppercase">
                    {item.category}
                  </span>
                  <h3 className="font-display mt-2 text-xl font-semibold leading-snug text-zinc-950 sm:text-2xl">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 sm:text-base">
                    {item.description}
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectAlias(item.alias)}
                    className="btn-white-pill inline-flex min-h-11 cursor-pointer items-center gap-2 px-5 text-sm"
                  >
                    <span>Coba Alias Ini</span>
                    <span aria-hidden="true">&rarr;</span>
                  </button>
                  <span className="font-mono text-sm text-zinc-600">{item.example}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
