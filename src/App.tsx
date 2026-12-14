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

const SplineHeroStage = lazy(() => import('./components/SplineHeroStage.js'));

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

  function handleActivateShortener() {
    const formEl = document.getElementById('shorten-form-anchor');
    formEl?.scrollIntoView({behavior: 'smooth', block: 'center'});
    window.setTimeout(() => {
      document.getElementById('url-input')?.focus();
    }, 300);
  }

  function handleSelectAlias(alias: string) {
    setPrefillAlias({value: alias, nonce: Date.now()});
    const displayOrigin = formatDisplayShortUrl(getCurrentOrigin());
    showToast(`Alias ${displayOrigin}/${alias} siap dicoba. Tempel URL tujuanmu.`);
    const formEl = document.getElementById('shorten-form-anchor');
    formEl?.scrollIntoView({behavior: 'smooth', block: 'center'});
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#040407] text-zinc-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-white focus:px-4 focus:text-sm focus:font-semibold focus:text-zinc-950 focus:shadow-lg"
      >
        Langsung ke isi utama
      </a>

      <Header
        onOpenStats={() => setStatsOpen(true)}
        onActivateShortener={handleActivateShortener}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* HERO SECTION — Full-Viewport Interactive Spline 3D + Docked Shortener */}
        <section
          id="shorten"
          className="relative flex min-h-[calc(100dvh-4rem)] scroll-mt-20 flex-col justify-end overflow-hidden bg-[#040407]"
        >
          <div className="absolute inset-x-0 top-0 z-0 h-[calc(100dvh-4rem)] min-h-[640px] w-full bg-[#040407]">
            <Suspense fallback={null}>
              <SplineHeroStage />
            </Suspense>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#040407] via-[#040407]/75 to-transparent"
            />
          </div>

          <div
            id="shorten-form-anchor"
            className="pointer-events-none relative z-10 mx-auto w-full max-w-3xl px-5 pt-[56vh] pb-12 sm:px-8 sm:pt-[60vh]"
          >
            <div className="mb-5 text-center">
              <p className="font-mono text-xs font-semibold tracking-[0.18em] text-indigo-300 uppercase">
                rks.biz.id &middot; Pemendek Tautan &amp; QR
              </p>
              <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
                Tautan panjang.{' '}
                <span className="text-indigo-300">Jadi ringkas.</span>
              </h1>
              <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-zinc-400 sm:text-base">
                Tempel alamat web apa saja untuk membuat link pendek, kode QR siap cetak, masa
                berlaku, kata sandi, dan UTM gratis tanpa login.
              </p>
            </div>

            <div className="pointer-events-auto">
              <ShortenForm
                onLinkCreated={handleLinkCreated}
                onClicksUpdated={handleClicksUpdated}
                prefillAlias={prefillAlias}
                onNotify={showToast}
              />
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
        className={`pointer-events-none fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-xl border border-white/15 bg-zinc-950/95 px-4 py-3 text-sm leading-snug text-white shadow-xl backdrop-blur-md transition duration-200 sm:inset-x-auto sm:right-6 sm:bottom-6 ${
          toastMessage ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        <span className="line-clamp-2">{toastMessage ?? ''}</span>
      </div>
    </div>
  );
}

export default App;
