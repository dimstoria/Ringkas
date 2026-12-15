import {lazy, Suspense, useEffect, useRef, useState} from 'react';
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

const LogoBackground3D = lazy(() => import('./components/LogoBackground3D.js'));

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
    <div className="relative flex min-h-dvh flex-col bg-white text-zinc-950">
      <Suspense fallback={null}>
        <LogoBackground3D />
      </Suspense>

      <div className="relative z-10 flex min-h-dvh flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-zinc-950 focus:px-4 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
        >
          Langsung ke isi utama
        </a>

        <Header onOpenStats={() => setStatsOpen(true)} />

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          {/* HERO SECTION — Minimalist White + Floating 3D Ringkas Logo Background */}
          <section
            id="shorten"
            className="relative flex min-h-[calc(100dvh-4rem)] scroll-mt-20 items-center py-10 sm:py-12"
          >
            <div className="mx-auto w-full max-w-2xl px-5 sm:px-8">
              <div className="text-center">
                <p className="font-mono text-xs font-semibold tracking-[0.16em] text-zinc-600 uppercase">
                  rks.biz.id &middot; Pemendek Tautan &amp; QR
                </p>

                <h1 className="mt-3 font-display text-4xl font-extrabold tracking-[-0.04em] text-zinc-950 sm:text-6xl sm:leading-[1.04]">
                  <span className="block">Tautan panjang.</span>
                  <span className="block whitespace-nowrap text-zinc-600">Jadi ringkas.</span>
                </h1>

                <p className="mx-auto mt-3.5 max-w-lg text-sm leading-relaxed text-zinc-600 sm:text-base">
                  Ubah alamat web panjang menjadi tautan pendek rks.biz.id lengkap dengan QR siap
                  cetak, masa berlaku, kata sandi, dan UTM. Gratis tanpa daftar akun.
                </p>
              </div>

              <div className="mt-6 rounded-2xl border border-zinc-200/90 bg-white/85 p-5 shadow-[0_20px_60px_-30px_rgba(9,9,11,0.12)] backdrop-blur-md sm:p-6">
                <ShortenForm
                  onLinkCreated={handleLinkCreated}
                  onClicksUpdated={handleClicksUpdated}
                  prefillAlias={prefillAlias}
                  onNotify={showToast}
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-xs tracking-wider text-zinc-600 uppercase">
                <span>Kode Acak 5 Karakter</span>
                <span aria-hidden="true">&middot;</span>
                <span>QR PNG &amp; SVG</span>
                <span aria-hidden="true">&middot;</span>
                <span>Rp0 Tanpa Login</span>
              </div>
            </div>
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
      </div>

      <StatsCheckerModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        history={history}
        onNotify={showToast}
        onClicksUpdated={handleClicksUpdated}
      />

      {/* TOAST NOTIFICATION */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-xl bg-zinc-950 px-4 py-3 text-sm leading-snug text-white shadow-xl transition duration-200 sm:inset-x-auto sm:right-6 sm:bottom-6 ${
          toastMessage ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        <span className="line-clamp-2">{toastMessage ?? ''}</span>
      </div>
    </div>
  );
}

export default App;
