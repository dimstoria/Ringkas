import {
  BarChart3,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Unlock,
  X,
} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {fetchLinkStatsDetail, type LinkStatsResponse} from '../lib/api.js';
import type {HistoryItem} from '../lib/history.js';
import {
  copyDisplayShortUrl,
  extractCodeFromInput,
  formatDisplayShortUrl,
  formatExpiryLabelId,
  formatFullShortUrl,
  getCurrentOrigin,
  isValidClientAlias,
} from '../lib/links.js';

interface StatsCheckerModalProps {
  open: boolean;
  onClose: () => void;
  history: HistoryItem[];
  onNotify?: (message: string) => void;
  onClicksUpdated?: (code: string, clicks: number) => void;
}

export function StatsCheckerModal({
  open,
  onClose,
  history,
  onNotify,
  onClicksUpdated,
}: StatsCheckerModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<LinkStatsResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function lookupCode(rawInput: string) {
    const code = extractCodeFromInput(rawInput);
    if (!code || !isValidClientAlias(code)) {
      setError('Masukkan kode tautan atau alamat rks.biz.id/kode yang valid (3-32 karakter).');
      setStats(null);
      return;
    }

    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetchLinkStatsDetail(code);
      if (res.ok === false) {
        setStats(null);
        setError(res.error);
        return;
      }
      setStats(res.data);
      onClicksUpdated?.(res.data.code, res.data.clicks);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookupCode(query);
  }

  const origin = getCurrentOrigin();
  const fullShortUrl = stats ? formatFullShortUrl(`${origin}/${stats.code}`) : '';
  const displayShortUrl = stats ? formatDisplayShortUrl(fullShortUrl) : '';
  const expiryInfo = stats ? formatExpiryLabelId(stats.expiresAt) : null;

  async function handleCopy() {
    if (!fullShortUrl) return;
    try {
      const text = await copyDisplayShortUrl(fullShortUrl, navigator.clipboard);
      setCopied(true);
      onNotify?.(`Tersalin: ${text}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('Tidak bisa menyalin otomatis.');
    }
  }

  const statusBadge = (() => {
    if (!stats) return null;
    if (stats.status === 'disabled') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Dinonaktifkan
        </span>
      );
    }
    if (stats.status === 'expired') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Kedaluwarsa
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-700" aria-hidden="true" />
        Aktif
      </span>
    );
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-zinc-600 uppercase">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Statistik Tautan</span>
            </div>
            <h2
              id="stats-modal-title"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950"
            >
              Cek jumlah klik tautan
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup cek statistik"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <label htmlFor="stats-code-input" className="sr-only">
            Kode tautan atau URL pendek
          </label>
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              id="stats-code-input"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="rks.biz.id/kode atau kode"
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 w-full rounded-full border border-zinc-300 bg-white pr-4 pl-10 text-sm text-zinc-950 placeholder:text-zinc-500 focus:border-zinc-950 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-white-pill inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 px-5 text-sm disabled:opacity-70"
          >
            {loading ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            <span>{loading ? 'Memeriksa...' : 'Cek Statistik'}</span>
          </button>
        </form>

        {history.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-zinc-600">Terbaru:</span>
            {history.slice(0, 4).map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setQuery(item.code);
                  void lookupCode(item.code);
                }}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs font-medium text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-100"
              >
                /{item.code}
              </button>
            ))}
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
          >
            {error}
          </p>
        ) : null}

        {stats ? (
          <div className="mt-5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-base font-semibold text-zinc-950">
                {displayShortUrl}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {statusBadge}
                <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700">
                  {stats.hasPassword ? (
                    <>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sandi</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Publik</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-baseline justify-between gap-4 border-y border-zinc-200 py-4">
              <div>
                <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums text-zinc-950">
                  {stats.clicks.toLocaleString('id-ID')}
                </p>
                <p className="mt-0.5 text-sm text-zinc-600">Total klik manusia tercatat</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
                  Masa Berlaku
                </p>
                <p className="mt-1 text-sm font-medium text-zinc-800">
                  {expiryInfo ? expiryInfo.label : 'Permanen'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-900 transition hover:border-zinc-500"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{copied ? 'Tersalin' : 'Salin'}</span>
              </button>
              <a
                href={fullShortUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-900 transition hover:border-zinc-500"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Buka</span>
              </a>
              <button
                type="button"
                onClick={() => void lookupCode(stats.code)}
                disabled={loading}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-900 transition hover:border-zinc-500 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Segarkan</span>
              </button>
              <a
                href={`/report-abuse?code=${encodeURIComponent(stats.code)}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                <span>Laporkan</span>
              </a>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
