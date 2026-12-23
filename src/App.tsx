import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {CatStage} from './components/CatStage.js';
import {Examples} from './components/Examples.js';
import {Footer} from './components/Footer.js';
import {Header} from './components/Header.js';
import {Help} from './components/Help.js';
import {LinkHistory} from './components/LinkHistory.js';
import {ShortenForm, type PrefillAliasRequest} from './components/ShortenForm.js';
import {StatsChecker} from './components/StatsChecker.js';
import {View, type LeavingBox} from './components/View.js';
import {getCatReaction, type FormActivity, type StatsActivity} from './lib/cat-mood.js';
import {
  loadHistory,
  removeHistoryItem,
  saveHistory,
  updateHistoryClicks,
  upsertHistoryItem,
  type HistoryItem,
} from './lib/history.js';
import {VIEW_HASH, VIEWS, viewFromHash, type View as ViewName} from './lib/views.js';

interface Tab {
  view: ViewName;
  /** 1 bila pindah ke tab di kanannya, -1 ke kiri, 0 saat halaman baru dibuka. */
  direction: 1 | -1 | 0;
  leaving: (LeavingBox & {view: ViewName}) | null;
}

function App() {
  const [{view, direction, leaving}, setTab] = useState<Tab>(() => ({
    view: viewFromHash(window.location.hash) ?? 'buat',
    direction: 0,
    leaving: null,
  }));
  const mainRef = useRef<HTMLElement>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [prefillAlias, setPrefillAlias] = useState<PrefillAliasRequest | null>(null);
  const [newLinkNonce, setNewLinkNonce] = useState(0);
  const [formActivity, setFormActivity] = useState<FormActivity>('idle');
  const [statsActivity, setStatsActivity] = useState<StatsActivity>('idle');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const cat = getCatReaction({
    view,
    form: formActivity,
    stats: statsActivity,
    historyCount: history.length,
  });

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  useEffect(() => {
    function onHashChange() {
      const next = viewFromHash(window.location.hash);
      if (!next) return;
      const old = mainRef.current?.querySelector<HTMLElement>('.rks-view:not([inert])');
      const box = old
        ? {top: old.offsetTop - window.scrollY, left: old.offsetLeft, width: old.offsetWidth}
        : null;
      setTab((prev) =>
        prev.view === next
          ? prev
          : {
              view: next,
              direction: VIEWS.indexOf(next) > VIEWS.indexOf(prev.view) ? 1 : -1,
              leaving: box && {...box, view: prev.view},
            },
      );
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  const handleLeft = useCallback(() => setTab((prev) => ({...prev, leaving: null})), []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const handleClicksUpdated = useCallback((code: string, clicks: number) => {
    setHistory((prev) => updateHistoryClicks(prev, code, clicks));
  }, []);

  function handleSelectAlias(alias: string) {
    setPrefillAlias({value: alias, nonce: Date.now()});
    window.location.hash = VIEW_HASH.buat;
    showToast(`Alias ${alias} sudah diisi. Sekarang tempel link tujuanmu.`);
  }

  const done = formActivity === 'done';

  return (
    <div className="rks-page">
      <a
        href="#main-content"
        className="btn btn-ink sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50"
      >
        Langsung ke isi utama
      </a>
      <div aria-hidden="true" className="rks-floor" />
      <div data-cat-spot aria-hidden="true" className="rks-spot-room" />

      <Header view={view} onNewLink={() => setNewLinkNonce((prev) => prev + 1)} />

      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        data-direction={direction}
        className="rks-main focus:outline-none"
      >
        <View
          active={view === 'buat'}
          leaving={leaving?.view === 'buat' ? leaving : null}
          onLeft={handleLeft}
          main
          title={done ? 'Jadi ringkas.' : 'Tautan panjang, jadi ringkas.'}
          lead={done ? null : 'Gratis, tanpa daftar, lengkap dengan QR.'}
        >
          <ShortenForm
            onLinkCreated={(item) => setHistory((prev) => upsertHistoryItem(prev, item))}
            onClicksUpdated={handleClicksUpdated}
            prefillAlias={prefillAlias}
            newLinkNonce={newLinkNonce}
            onNotify={showToast}
            onActivity={setFormActivity}
          />
        </View>

        <View
          active={view === 'contoh'}
          leaving={leaving?.view === 'contoh' ? leaving : null}
          onLeft={handleLeft}
          title="Buat apa, ya?"
          lead="Pilih satu, aliasnya langsung terisi."
        >
          <Examples onSelectAlias={handleSelectAlias} />
        </View>

        <View
          active={view === 'riwayat'}
          leaving={leaving?.view === 'riwayat' ? leaving : null}
          onLeft={handleLeft}
          title="Riwayat"
          lead="Hanya tersimpan di browser ini."
        >
          {view === 'riwayat' || leaving?.view === 'riwayat' ? (
            <LinkHistory
              items={history}
              onRemove={(code) => setHistory((prev) => removeHistoryItem(prev, code))}
              onClear={() => {
                setHistory([]);
                showToast('Riwayat dikosongkan.');
              }}
              onClicksUpdated={handleClicksUpdated}
              onNotify={showToast}
            />
          ) : null}
        </View>

        <View
          active={view === 'statistik'}
          leaving={leaving?.view === 'statistik' ? leaving : null}
          onLeft={handleLeft}
          title="Berapa yang klik?"
          lead="Bisa untuk semua link rks.biz.id."
        >
          <StatsChecker
            history={history}
            onNotify={showToast}
            onClicksUpdated={handleClicksUpdated}
            onActivity={setStatsActivity}
          />
        </View>

        <View
          active={view === 'bantuan'}
          leaving={leaving?.view === 'bantuan' ? leaving : null}
          onLeft={handleLeft}
          title="Cara pakainya"
        >
          <Help />
        </View>
      </main>

      <Footer key={view} />

      <CatStage mood={cat.mood} say={cat.say} view={view} />

      <div role="status" aria-live="polite" className={`rks-toast ${toastMessage ? 'is-open' : ''}`}>
        {toastMessage ?? ''}
      </div>
    </div>
  );
}

export default App;
