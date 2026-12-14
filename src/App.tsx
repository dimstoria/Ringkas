import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {Agent3D, type AgentExpression} from './components/Agent3D.js';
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

function motionDelay(delayMs: number): CSSProperties {
  return {'--stagger-delay': `${delayMs}ms`} as CSSProperties;
}

function App() {
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [prefillAlias, setPrefillAlias] = useState<PrefillAliasRequest | null>(null);
  const [agentExpression, setAgentExpression] = useState<AgentExpression>('idle');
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
        {/* HERO SECTION — Typographic Poster + Large Chibi 3D R-Bot */}
        <section id="shorten" className="relative scroll-mt-20 pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
              {/* Left Column: Oversized Typographic Poster + Editorial Underline Form */}
              <div className="min-w-0 text-left">
                <p
                  className="rks-hero-stagger font-mono text-xs font-semibold tracking-[0.16em] text-zinc-500 uppercase"
                  style={motionDelay(0)}
                >
                  rks.biz.id &mdash; Pemendek Tautan &amp; QR
                </p>

                <h1
                  className="rks-hero-stagger mt-4 font-display text-5xl font-extrabold tracking-[-0.04em] text-zinc-950 sm:text-6xl sm:leading-[1.02] lg:text-[4.25rem]"
                  style={motionDelay(70)}
                >
                  Tautan panjang.
                  <br />
                  <span className="text-zinc-500">Jadi ringkas.</span>
                </h1>

                <p
                  className="rks-hero-stagger mt-5 max-w-lg text-base leading-relaxed text-zinc-600"
                  style={motionDelay(140)}
                >
                  Ubah alamat web panjang menjadi tautan pendek rks.biz.id lengkap dengan QR siap
                  cetak, masa berlaku, kata sandi, dan UTM. Gratis tanpa daftar akun.
                </p>

                <div className="rks-hero-stagger" style={motionDelay(210)}>
                  <ShortenForm
                    onLinkCreated={handleLinkCreated}
                    onClicksUpdated={handleClicksUpdated}
                    prefillAlias={prefillAlias}
                    onExpressionChange={setAgentExpression}
                    onNotify={showToast}
                  />
                </div>
              </div>

              {/* Right Column: Interactive Chibi 3D R-Bot Agent */}
              <div
                className="rks-hero-stagger hidden lg:sticky lg:top-20 lg:flex lg:items-center lg:justify-center"
                style={motionDelay(180)}
              >
                <Agent3D expression={agentExpression} />
              </div>
            </div>

            {/* Clean Editorial Hairline Sub-bar */}
            <div
              className="rks-hero-stagger mt-14 border-t border-zinc-200 pt-4"
              style={motionDelay(280)}
            >
              <div className="flex flex-col items-start justify-between gap-3 text-sm text-zinc-600 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tracking-wider text-zinc-500 uppercase">
                  <span>Kode Acak 5 Karakter</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>QR PNG &amp; SVG</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>Rp0 Tanpa Login</span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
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
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2.5 font-medium text-zinc-900 transition hover:text-zinc-600"
                  >
                    Cek Statistik
                  </button>
                </div>
              </div>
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
