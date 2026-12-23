import {useEffect, useRef, useState} from 'react';
import {FaqSection} from './components/FaqSection.js';
import {FeatureOrbit} from './components/FeatureOrbit.js';
import {Footer} from './components/Footer.js';
import {Header} from './components/Header.js';
import {HowItWorks} from './components/HowItWorks.js';
import {InfoPanel} from './components/InfoPanel.js';
import {LinkHistory} from './components/LinkHistory.js';
import {
  ShortenForm,
  type FormOption,
  type OptionRequest,
  type PrefillAliasRequest,
} from './components/ShortenForm.js';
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

const PANELS = ['cara-kerja', 'contoh-pakai', 'faq', 'riwayat', 'statistik'] as const;
type Panel = (typeof PANELS)[number];

function readPanelFromHash(): Panel | null {
  const hash = window.location.hash.slice(1);
  return PANELS.find((panel) => panel === hash) ?? null;
}

function App() {
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [prefillAlias, setPrefillAlias] = useState<PrefillAliasRequest | null>(null);
  const [newLinkNonce, setNewLinkNonce] = useState(0);
  const [optionRequest, setOptionRequest] = useState<OptionRequest | null>(null);
  const [panel, setPanel] = useState<Panel | null>(readPanelFromHash);
  const panelTriggerRef = useRef<HTMLElement | null>(null);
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
    function onHashChange() {
      const next = readPanelFromHash();
      if (next && document.activeElement instanceof HTMLElement) {
        panelTriggerRef.current = document.activeElement;
      }
      setPanel(next);
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function closePanel() {
    // Hash dibuang supaya panel yang sama bisa dibuka lagi lewat tautan yang sama.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setPanel(null);
    const trigger = panelTriggerRef.current;
    panelTriggerRef.current = null;
    window.setTimeout(() => trigger?.focus({preventScroll: true}), 0);
  }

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

  function handleNewLink() {
    setNewLinkNonce((prev) => prev + 1);
  }

  function handleSelectAlias(alias: string) {
    panelTriggerRef.current = null;
    closePanel();
    setPrefillAlias({value: alias, nonce: Date.now()});
    const displayOrigin = formatDisplayShortUrl(getCurrentOrigin());
    showToast(`Alias ${displayOrigin}/${alias} siap dicoba. Tempel URL tujuanmu.`);
  }

  function handleSelectOption(option: FormOption) {
    setOptionRequest({option, nonce: Date.now()});
  }

  return (
    <div className="text-zinc-950">
      <div
        inert={panel !== null}
        className="flex min-h-dvh flex-col bg-linear-to-b from-zinc-100 to-white"
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-zinc-950 focus:px-4 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
        >
          Langsung ke isi utama
        </a>

        <Header onNewLink={handleNewLink} />

        <main
          id="main-content"
          tabIndex={-1}
          className="relative flex flex-1 flex-col overflow-clip focus:outline-none"
        >
          <section
            id="shorten"
            className="relative z-10 mx-auto w-full max-w-[90rem] px-5 pt-5 pb-7 sm:px-8 lg:pointer-events-none lg:my-auto lg:py-8"
          >
            <div className="mx-auto max-w-[600px] lg:pointer-events-auto lg:mx-0 lg:w-[46vw]">
              <p className="hidden font-mono text-xs font-semibold tracking-[0.16em] text-zinc-600 uppercase sm:block">
                rks.biz.id &middot; Pemendek Tautan &amp; QR
              </p>

              <h1 className="font-display text-[2.6rem] leading-[1.06] font-extrabold tracking-[-0.04em] text-zinc-950 sm:mt-3 sm:text-6xl lg:text-[clamp(3rem,4.7vw,4.25rem)]">
                <span className="block whitespace-nowrap">Tautan panjang.</span>
                <span className="block whitespace-nowrap text-zinc-600">Jadi ringkas.</span>
              </h1>

              <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-600 sm:text-base">
                Buat tautan pendek rks.biz.id lengkap dengan QR, masa berlaku, dan kata sandi.
                Gratis, tanpa daftar akun.
              </p>

              <ShortenForm
                onLinkCreated={handleLinkCreated}
                onClicksUpdated={handleClicksUpdated}
                prefillAlias={prefillAlias}
                optionRequest={optionRequest}
                newLinkNonce={newLinkNonce}
                onNotify={showToast}
              />
            </div>
          </section>

          <FeatureOrbit held={panel !== null} onSelectOption={handleSelectOption} />
        </main>

        <Footer />
      </div>

      <InfoPanel open={panel === 'riwayat'} title="Riwayat" onClose={closePanel}>
        {panel === 'riwayat' ? (
          <LinkHistory
            items={history}
            onRemove={handleRemoveHistory}
            onClear={handleClearHistory}
            onClicksUpdated={handleClicksUpdated}
            onNotify={showToast}
          />
        ) : null}
      </InfoPanel>
      <InfoPanel open={panel === 'cara-kerja'} title="Cara kerja" onClose={closePanel}>
        <HowItWorks />
      </InfoPanel>
      <InfoPanel open={panel === 'contoh-pakai'} title="Contoh pakai" onClose={closePanel}>
        <UseCases onSelectAlias={handleSelectAlias} />
      </InfoPanel>
      <InfoPanel open={panel === 'faq'} title="Tanya jawab" onClose={closePanel}>
        <FaqSection />
      </InfoPanel>

      <StatsCheckerModal
        open={panel === 'statistik'}
        onClose={closePanel}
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
