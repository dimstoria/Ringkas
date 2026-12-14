import {lazy, Suspense, useEffect, useRef, useState} from 'react';
import type {StageActivity, StageMode} from './components/AiDataStage3D.js';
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

const AiDataStage3D = lazy(() => import('./components/AiDataStage3D.js'));

function App() {
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [prefillAlias, setPrefillAlias] = useState<PrefillAliasRequest | null>(null);
  const [heroMode, setHeroMode] = useState<StageMode>('orbit');
  const [stageActivity, setStageActivity] = useState<StageActivity>('idle');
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
    setHeroMode('sphere');
    const heroEl = document.getElementById('shorten');
    heroEl?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  function handleSelectAlias(alias: string) {
    setHeroMode('sphere');
    setPrefillAlias({value: alias, nonce: Date.now()});
    const displayOrigin = formatDisplayShortUrl(getCurrentOrigin());
    showToast(`Alias ${displayOrigin}/${alias} siap dicoba. Tempel URL tujuanmu.`);
    const heroEl = document.getElementById('shorten');
    heroEl?.scrollIntoView({behavior: 'smooth', block: 'start'});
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
        {/* HERO SECTION — 2-State Spline "AiData Model Interaction" Experience */}
        <section
          id="shorten"
          className="relative flex min-h-[78vh] scroll-mt-20 flex-col items-center justify-center overflow-hidden bg-[#040407] py-12 sm:min-h-[82vh]"
        >
          {/* Electric Indigo Horizon Glow (active in Sphere mode) */}
          <div
            aria-hidden="true"
            className={`rks-horizon-glow pointer-events-none absolute inset-0 ${
              heroMode === 'sphere' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Interactive Three.js + GLSL 3D Stage */}
          <div className="absolute inset-0">
            <Suspense fallback={null}>
              <AiDataStage3D
                mode={heroMode}
                activity={stageActivity}
                onSpiritClick={() => setHeroMode('sphere')}
              />
            </Suspense>
          </div>

          {/* Foreground Interactive UI Overlay — Smooth Page-Glide Layers */}
          <div className="pointer-events-none relative z-10 mx-auto grid w-full max-w-5xl grid-cols-1 items-center px-5 sm:px-8">
            {/* Orbit Layer */}
            <div
              aria-hidden={heroMode !== 'orbit'}
              inert={heroMode !== 'orbit'}
              className={`col-start-1 row-start-1 flex flex-col items-center text-center transition-all duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                heroMode === 'orbit'
                  ? 'translate-y-0 opacity-100 pointer-events-auto'
                  : '-translate-y-12 opacity-0 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={() => setHeroMode('sphere')}
                className="mb-28 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 text-xs font-medium text-white shadow-[0_0_24px_rgba(99,102,241,0.3)] backdrop-blur-md transition hover:border-indigo-400 hover:bg-indigo-600"
              >
                <span>Klik Saya</span>
                <span aria-hidden="true">&rarr;</span>
              </button>

              <div className="mt-24 flex flex-col items-center gap-3">
                <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
                  Tautan panjang.{' '}
                  <span className="text-indigo-300">Jadi ringkas.</span>
                </h1>
                <p className="max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
                  Pemendek tautan rks.biz.id &amp; pembuat QR siap cetak tanpa daftar akun.
                </p>
                <button
                  type="button"
                  onClick={() => setHeroMode('sphere')}
                  className="btn-white-pill mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 px-6 text-sm"
                >
                  <span>Mulai Ringkas</span>
                  <span aria-hidden="true">&rarr;</span>
                </button>
              </div>
            </div>

            {/* Sphere (ShortenForm) Layer */}
            <div
              aria-hidden={heroMode !== 'sphere'}
              inert={heroMode !== 'sphere'}
              className={`col-start-1 row-start-1 transition-all duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                heroMode === 'sphere'
                  ? 'translate-y-0 opacity-100 delay-150 pointer-events-auto'
                  : 'translate-y-16 opacity-0 pointer-events-none'
              }`}
            >
              <ShortenForm
                onLinkCreated={handleLinkCreated}
                onClicksUpdated={handleClicksUpdated}
                prefillAlias={prefillAlias}
                onReturnToOrbit={() => setHeroMode('orbit')}
                onActivityChange={setStageActivity}
                isVisible={heroMode === 'sphere'}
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
