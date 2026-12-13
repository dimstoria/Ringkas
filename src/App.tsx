import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {EyebrowPill} from './components/EyebrowPill.js';
import {FaqSection} from './components/FaqSection.js';
import {Footer} from './components/Footer.js';
import {Header} from './components/Header.js';
import {HowItWorks} from './components/HowItWorks.js';
import {LinkHistory} from './components/LinkHistory.js';
import {ShortenForm, type PrefillAliasRequest} from './components/ShortenForm.js';
import {StatsCheckerModal} from './components/StatsCheckerModal.js';
import {UseCases} from './components/UseCases.js';
import {
  loadHistory,
  removeHistoryItem,
  saveHistory,
  updateHistoryClicks,
  upsertHistoryItem,
  type HistoryItem,
} from './lib/history.js';
import {formatDisplayShortUrl, getCurrentOrigin} from './lib/links.js';

const HIGHLIGHTS = [
  {value: '5 karakter', label: 'kode acak instan'},
  {value: 'PNG & SVG', label: 'unduh QR siap cetak'},
  {value: 'UTM & Sandi', label: 'opsi tautan lanjutan'},
  {value: 'Rp0', label: 'gratis tanpa login'},
] as const;

function motionDelay(delayMs: number): CSSProperties {
  return {'--stagger-delay': `${delayMs}ms`} as CSSProperties;
}

function revealDelay(delayMs: number): CSSProperties {
  return {'--reveal-delay': `${delayMs}ms`} as CSSProperties;
}

function App() {
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [prefillAlias, setPrefillAlias] = useState<PrefillAliasRequest | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      document
        .querySelectorAll('[data-rks-reveal]')
        .forEach((element) => element.classList.add('is-visible'));
      return;
    }

    const observed = new WeakSet<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      },
      {threshold: 0.12, rootMargin: '0px 0px -8% 0px'},
    );

    function scan() {
      document.querySelectorAll<HTMLElement>('[data-rks-reveal]:not(.is-visible)').forEach((element) => {
        if (observed.has(element)) return;
        observed.add(element);
        observer.observe(element);
      });
    }

    scan();
    const mutation = new MutationObserver(scan);
    mutation.observe(document.body, {childList: true, subtree: true});

    return () => {
      observer.disconnect();
      mutation.disconnect();
    };
  }, []);

  function showToast(message: string) {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }

  function handleLinkCreated(item: HistoryItem) {
    setHistory((prev) => upsertHistoryItem(prev, item));
  }

  function handleRemoveHistory(code: string) {
    setHistory((prev) => removeHistoryItem(prev, code));
  }

  function handleClearHistory() {
    setHistory([]);
    showToast('Riwayat lokal dibersihkan.');
  }

  function handleClicksUpdated(code: string, clicks: number) {
    setHistory((prev) => updateHistoryClicks(prev, code, clicks));
  }

  function handleSelectAlias(alias: string) {
    setPrefillAlias({value: alias, nonce: Date.now()});
    const displayOrigin = formatDisplayShortUrl(getCurrentOrigin());
    showToast(`Alias ${displayOrigin}/${alias} siap dicoba. Tempel URL tujuanmu.`);
    const heroEl = document.getElementById('shorten');
    heroEl?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  return (
    <div className="flex min-h-dvh flex-col bg-white text-zinc-950">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-zinc-950 focus:px-4 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Langsung ke isi utama
      </a>

      <Header onOpenStats={() => setStatsOpen(true)} />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* HERO SECTION */}
        <section id="shorten" className="rks-hero-surface relative scroll-mt-20 pt-14 pb-8 sm:pt-20">
          <div className="mx-auto max-w-5xl px-5 text-center sm:px-8">
            <div className="mx-auto max-w-2xl">
              <div className="rks-hero-stagger" style={motionDelay(0)}>
                <EyebrowPill label="rks.biz.id · Pemendek Tautan & QR" className="mb-6" />
              </div>

              <h1
                className="rks-hero-stagger font-display text-4xl font-extrabold tracking-[-0.035em] text-zinc-950 sm:text-5xl sm:leading-[1.08] lg:text-6xl"
                style={motionDelay(70)}
              >
                Tautan panjang.
                <br />
                <span className="text-zinc-950">Jadi </span>
                <span className="text-zinc-600">ringkas.</span>
              </h1>

              <p
                className="rks-hero-stagger mx-auto mt-5 max-w-xl text-base leading-relaxed text-zinc-600"
                style={motionDelay(140)}
              >
                Tempel alamat web apa saja untuk membuat link rks.biz.id beserta kode QR siap unduh,
                gratis dan tanpa perlu daftar akun.
              </p>
            </div>

            <div className="rks-hero-stagger" style={motionDelay(210)}>
              <ShortenForm
                onLinkCreated={handleLinkCreated}
                onClicksUpdated={handleClicksUpdated}
                prefillAlias={prefillAlias}
                onNotify={showToast}
              />
            </div>

            {/* Micro Metadata Strip */}
            <div
              className="rks-hero-stagger mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium tracking-[0.16em] text-zinc-600 uppercase"
              style={motionDelay(280)}
            >
              <span>Link Pendek</span>
              <span aria-hidden="true" className="text-zinc-400">
                &bull;
              </span>
              <span>Kode QR</span>
              <span aria-hidden="true" className="text-zinc-400">
                &bull;
              </span>
              <span>Tanpa Login</span>
            </div>

            {/* Bottom Hero Sub-bar aligned to the exact same max-w-5xl grid */}
            <div
              className="rks-hero-stagger mt-10 border-t border-zinc-200 pt-3"
              style={motionDelay(340)}
            >
              <div className="flex flex-col items-center justify-between gap-2 text-sm text-zinc-600 sm:flex-row">
                <span>Dari tautan panjang jadi alamat singkat yang siap dibagikan.</span>
                <div className="flex items-center gap-1">
                  <a
                    href="#cara-kerja"
                    className="inline-flex min-h-11 items-center rounded-lg px-2.5 transition hover:text-zinc-950"
                  >
                    Cara Kerja
                  </a>
                  <a
                    href="#contoh-pakai"
                    className="inline-flex min-h-11 items-center rounded-lg px-2.5 transition hover:text-zinc-950"
                  >
                    Contoh Pakai
                  </a>
                  <a
                    href="#faq"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2.5 transition hover:text-zinc-950"
                  >
                    FAQ
                  </a>
                  <button
                    type="button"
                    onClick={() => setStatsOpen(true)}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2.5 font-medium text-zinc-800 transition hover:text-zinc-950"
                  >
                    Cek Statistik
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* METRICS BAR — 2x2 through tablet portrait, 4-col on lg+ */}
        <section
          aria-label="Ringkasan fitur"
          data-rks-reveal
          style={revealDelay(60)}
          className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-16"
        >
          <dl className="grid grid-cols-2 gap-6 border-y border-zinc-200 py-8 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-zinc-200">
            {HIGHLIGHTS.map((item) => (
              <div key={item.value} className="px-2 text-left lg:px-6 lg:first:pl-0">
                <dt className="font-display whitespace-nowrap text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                  {item.value}
                </dt>
                <dd className="mt-1.5 text-sm leading-snug text-zinc-600">{item.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        <LinkHistory
          items={history}
          onRemove={handleRemoveHistory}
          onClear={handleClearHistory}
          onClicksUpdated={handleClicksUpdated}
          onNotify={showToast}
        />

        <HowItWorks />
        <UseCases onSelectAlias={handleSelectAlias} />
        <FaqSection />
      </main>

      <Footer />

      <StatsCheckerModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        history={history}
        onNotify={showToast}
        onClicksUpdated={handleClicksUpdated}
      />

      {/* TOAST NOTIFICATION — anchored at bottom so it never overlaps sticky header */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-xl border border-zinc-800 bg-zinc-950/95 px-4 py-3 text-sm leading-snug text-white shadow-xl backdrop-blur-md transition duration-200 sm:inset-x-auto sm:right-6 sm:bottom-6 ${
          toastMessage ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        <span className="line-clamp-2">{toastMessage ?? ''}</span>
      </div>
    </div>
  );
}

export default App;
