import {Check, Copy, ExternalLink, Flag, Loader2, RefreshCw} from 'lucide-react';
import {useEffect, useState, type FormEvent} from 'react';
import {fetchLinkStatsDetail, type LinkStatsResponse} from '../lib/api.js';
import type {StatsActivity} from '../lib/cat-mood.js';
import type {HistoryItem} from '../lib/history.js';
import {
  copyFullShortUrl,
  extractCodeFromInput,
  formatDisplayShortUrl,
  formatExpiryLabelId,
  formatFullShortUrl,
  getCurrentOrigin,
  isValidClientAlias,
} from '../lib/links.js';

interface StatsCheckerProps {
  history: HistoryItem[];
  onNotify: (message: string) => void;
  onClicksUpdated: (code: string, clicks: number) => void;
  onActivity: (activity: StatsActivity) => void;
}

export function StatsChecker({
  history,
  onNotify,
  onClicksUpdated,
  onActivity,
}: StatsCheckerProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<LinkStatsResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const activity: StatsActivity = loading ? 'loading' : error ? 'error' : stats ? 'found' : 'idle';
  useEffect(() => {
    onActivity(activity);
  }, [activity, onActivity]);

  async function lookupCode(rawInput: string) {
    const code = extractCodeFromInput(rawInput);
    if (!code || !isValidClientAlias(code)) {
      setError('Masukkan kode atau alamat rks.biz.id yang valid (3-32 karakter).');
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
      onClicksUpdated(res.data.code, res.data.clicks);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookupCode(query);
  }

  const fullShortUrl = stats ? formatFullShortUrl(`${getCurrentOrigin()}/${stats.code}`) : '';

  async function handleCopy() {
    try {
      const text = await copyFullShortUrl(fullShortUrl, navigator.clipboard);
      setCopied(true);
      onNotify(`Tersalin: ${text}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Tidak bisa menyalin otomatis.');
    }
  }

  const status =
    stats?.status === 'disabled'
      ? {label: 'Dinonaktifkan', className: 'bg-rose-100 text-rose-900'}
      : stats?.status === 'expired'
        ? {label: 'Kedaluwarsa', className: 'bg-rose-100 text-rose-900'}
        : {label: 'Aktif', className: 'bg-cream'};
  const expiry = stats ? formatExpiryLabelId(stats.expiresAt) : null;

  return (
    <div className="p-2 sm:p-3">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="stats-code-input" className="sr-only">
          Kode atau alamat link pendek
        </label>
        <input
          id="stats-code-input"
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="rks.biz.id/kode"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'stats-error' : undefined}
          className="field min-h-16 min-w-0 flex-1 px-5 text-xl"
        />
        <button type="submit" disabled={loading} className="btn btn-ink min-h-16 px-8 text-lg">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
          {loading ? 'Memeriksa' : 'Cek klik'}
        </button>
      </form>

      {history.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Link terakhirmu">
          {history.slice(0, 4).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => {
                setQuery(item.code);
                void lookupCode(item.code);
              }}
              className="btn btn-cream"
            >
              /{item.code}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <p id="stats-error" role="alert" className="notice-error mt-2">
          {error}
        </p>
      ) : null}

      {stats ? (
        <div className="rks-enter px-3 pt-7 pb-3">
          <p className="font-display text-[clamp(5rem,15vw,9rem)] leading-[0.85] font-extrabold tracking-[-0.045em] tabular-nums">
            {stats.clicks.toLocaleString('id-ID')}
          </p>
          <p className="mt-4 text-lg">
            klik ke <strong className="font-bold break-all">{formatDisplayShortUrl(fullShortUrl)}</strong>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className={`tag ${status.className}`}>{status.label}</span>
            {stats.status !== 'expired' ? (
              <span className="tag bg-cream">{expiry ? expiry.label : 'Tanpa batas waktu'}</span>
            ) : null}
            {stats.hasPassword ? <span className="tag bg-cream">Pakai sandi</span> : null}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" onClick={() => void handleCopy()} className="btn btn-cream">
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? 'Tersalin' : 'Salin'}
            </button>
            <a href={fullShortUrl} target="_blank" rel="noopener noreferrer" className="btn btn-cream">
              <ExternalLink aria-hidden="true" />
              Buka
            </a>
            <button
              type="button"
              onClick={() => void lookupCode(stats.code)}
              disabled={loading}
              className="btn btn-cream"
            >
              <RefreshCw className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              Perbarui
            </button>
            <a
              href={`/report-abuse?code=${encodeURIComponent(stats.code)}`}
              className="btn text-soft hover:bg-rose-100 hover:text-rose-900"
            >
              <Flag aria-hidden="true" />
              Laporkan
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
