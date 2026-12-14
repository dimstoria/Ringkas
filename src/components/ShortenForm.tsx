import {
  ArrowRight,
  AtSign,
  Check,
  Clipboard,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Frame,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {fetchLinkStats, shortenUrl} from '../lib/api.js';
import type {HistoryItem} from '../lib/history.js';
import {
  copyDisplayShortUrl,
  copyFullShortUrl,
  formatDisplayShortUrl,
  formatExpiryLabelId,
  formatFullShortUrl,
  getCurrentOrigin,
  isValidClientAlias,
  isValidClientUrl,
  resolveShortUrl,
  validateShortenInput,
} from '../lib/links.js';
import {
  copyQrPngToClipboard,
  downloadQrPng,
  downloadQrSvg,
  generateQrDataUrl,
} from '../lib/qr.js';
import {
  loadQrPreferences,
  QR_DOWNLOAD_SIZES,
  QR_PRESETS,
  saveQrPreferences,
  type QrPreferences,
} from '../lib/qr-prefs.js';
import {appendUtmParams, countActiveUtm, EMPTY_UTM, UTM_PRESETS, type UtmParams} from '../lib/utm.js';
import type {StageActivity} from './AiDataStage3D.js';

export interface PrefillAliasRequest {
  value: string;
  nonce: number;
}

interface ShortenFormProps {
  onLinkCreated: (item: HistoryItem) => void;
  onClicksUpdated?: (code: string, clicks: number) => void;
  prefillAlias?: PrefillAliasRequest | null;
  onReturnToOrbit?: () => void;
  onActivityChange?: (activity: StageActivity) => void;
  isVisible?: boolean;
  onNotify?: (message: string) => void;
}

interface CreatedLink {
  code: string;
  originalUrl: string;
  shortUrl: string;
  clicks: number | null;
  expiresAt?: string | null;
  hasPassword?: boolean;
}

type OptionPanel = 'alias' | 'expiry' | 'password' | 'utm' | null;

const EXPIRY_OPTIONS = [
  {value: '', label: 'Permanen'},
  {value: '1h', label: '1 Jam'},
  {value: '24h', label: '24 Jam'},
  {value: '7d', label: '7 Hari'},
  {value: '30d', label: '30 Hari'},
] as const;

function randomSevenDigits(): string {
  return String(Math.floor(1000000 + Math.random() * 8999999));
}

export function ShortenForm({
  onLinkCreated,
  onClicksUpdated,
  prefillAlias,
  onReturnToOrbit,
  onActivityChange,
  isVisible = true,
  onNotify,
}: ShortenFormProps) {
  const [url, setUrl] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [expiresIn, setExpiresIn] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [utm, setUtm] = useState<UtmParams>(EMPTY_UTM);
  const [activePanel, setActivePanel] = useState<OptionPanel>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatedLink | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [expandedDestination, setExpandedDestination] = useState(false);
  const [tickerDigits, setTickerDigits] = useState('1271881');

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedFull, setCopiedFull] = useState(false);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [qrPrefs, setQrPrefs] = useState<QrPreferences>(() => loadQrPreferences());
  const [customQrColor, setCustomQrColor] = useState<string | null>(null);
  const [qrWithFrame, setQrWithFrame] = useState(false);

  const urlInputRef = useRef<HTMLInputElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const qrTriggerRef = useRef<HTMLButtonElement>(null);
  const qrCloseBtnRef = useRef<HTMLButtonElement>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!isVisible) return;
    const timer = window.setTimeout(() => {
      urlInputRef.current?.focus();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isVisible]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!isVisible || reducedMotion || result || customCode.trim()) return;

    const intervalMs = loading ? 85 : 420;
    const id = window.setInterval(() => {
      setTickerDigits((prev) => {
        if (loading) return randomSevenDigits();
        const next = (Number(prev) + 137) % 8999999;
        return String(1000000 + next);
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isVisible, loading, result, customCode]);

  useEffect(() => {
    if (!prefillAlias) return;
    setActivePanel('alias');
    setCustomCode(prefillAlias.value);
    setError(null);
    window.setTimeout(() => {
      urlInputRef.current?.focus();
    }, 260);
  }, [prefillAlias]);

  useEffect(() => {
    if (!onActivityChange) return;
    if (loading) {
      onActivityChange('loading');
      return;
    }
    if (error) {
      onActivityChange('error');
      const timer = window.setTimeout(() => onActivityChange('idle'), 2600);
      return () => window.clearTimeout(timer);
    }
    if (result) {
      onActivityChange('success');
      const timer = window.setTimeout(() => onActivityChange('idle'), 3200);
      return () => window.clearTimeout(timer);
    }
    if (url.trim() || customCode.trim()) {
      onActivityChange('typing');
      return;
    }
    onActivityChange('idle');
  }, [loading, error, result, url, customCode, onActivityChange]);

  useEffect(() => {
    saveQrPreferences(qrPrefs);
  }, [qrPrefs]);

  useEffect(() => {
    if (!result) {
      setQrDataUrl(null);
      setQrModalOpen(false);
      return;
    }

    let cancelled = false;
    const resolved = resolveShortUrl(result.code, result.shortUrl);
    void generateQrDataUrl(resolved, 288, {
      ...qrPrefs,
      customDark: customQrColor ?? undefined,
      withFrame: qrWithFrame,
      frameLabel: formatDisplayShortUrl(resolved),
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    result?.code,
    result?.shortUrl,
    qrPrefs.preset,
    qrPrefs.transparent,
    qrPrefs.withLogo,
    customQrColor,
    qrWithFrame,
  ]);

  useEffect(() => {
    if (!result) return;
    resultHeadingRef.current?.focus();
  }, [result?.code, result?.shortUrl]);

  useEffect(() => {
    if (!qrModalOpen) return;
    qrCloseBtnRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setQrModalOpen(false);
        qrTriggerRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrModalOpen]);

  const detectedDomain = (() => {
    const trimmed = url.trim();
    if (!isValidClientUrl(trimmed)) return null;
    try {
      return new URL(trimmed).hostname.replace(/^www\./i, '');
    } catch {
      return null;
    }
  })();

  const aliasValue = customCode.trim();
  const aliasIsValid = aliasValue.length > 0 && isValidClientAlias(aliasValue);
  const passwordValid = password.length === 0 || (password.length >= 4 && password.length <= 64);
  const utmCount = countActiveUtm(utm);
  const mergedPreviewUrl = isValidClientUrl(url.trim()) ? appendUtmParams(url.trim(), utm) : '';
  const displayOrigin = formatDisplayShortUrl(getCurrentOrigin());

  function togglePanel(panel: Exclude<OptionPanel, null>) {
    setActivePanel((prev) => (prev === panel ? null : panel));
  }

  async function refreshStats(code: string) {
    setRefreshingStats(true);
    try {
      const stats = await fetchLinkStats(code);
      if (stats) {
        setResult((prev) => (prev && prev.code === code ? {...prev, clicks: stats.clicks} : prev));
        onClicksUpdated?.(code, stats.clicks);
      }
    } finally {
      setRefreshingStats(false);
    }
  }

  async function handlePasteFromClipboard() {
    if (!navigator.clipboard?.readText) {
      urlInputRef.current?.focus();
      onNotify?.('Papan klip tidak tersedia. Tempel manual di kolom tautan.');
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrl(text.trim());
        setError(null);
        urlInputRef.current?.focus();
        onNotify?.('Tautan ditempel dari papan klip.');
      } else {
        urlInputRef.current?.focus();
      }
    } catch {
      urlInputRef.current?.focus();
      onNotify?.('Izin papan klip tidak tersedia. Tempel manual di kolom tautan.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submittingRef.current) return;

    setResult(null);
    setExpandedDestination(false);
    setError(null);
    setCopied(false);
    setCopiedFull(false);

    const finalUrl = appendUtmParams(url.trim(), utm);
    const aliasInput = customCode.trim();
    const validationError = validateShortenInput(finalUrl, aliasInput);
    if (validationError) {
      setError(validationError);
      setStatusMessage('');
      return;
    }

    if (password.length > 0 && (password.length < 4 || password.length > 64)) {
      setError('Kata sandi harus terdiri dari 4-64 karakter.');
      setStatusMessage('');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setStatusMessage('Sedang membuat tautan pendek...');
    try {
      const created = await shortenUrl(finalUrl, {
        customCode: aliasInput || undefined,
        expiresIn: expiresIn || undefined,
        password: password || undefined,
      });
      const nextResult: CreatedLink = {
        code: created.code,
        originalUrl: created.originalUrl,
        shortUrl: created.shortUrl,
        clicks: 0,
        expiresAt: created.expiresAt ?? null,
        hasPassword: Boolean(created.hasPassword),
      };
      const createdDisplay = formatDisplayShortUrl(
        resolveShortUrl(created.code, created.shortUrl),
      );
      setResult(nextResult);
      setStatusMessage(`Link dibuat: ${createdDisplay}`);
      onLinkCreated({
        code: created.code,
        originalUrl: created.originalUrl,
        shortUrl: created.shortUrl,
        createdAt: new Date().toISOString(),
        clicks: 0,
        expiresAt: created.expiresAt ?? null,
        hasPassword: Boolean(created.hasPassword),
      });
      setPassword('');
      void refreshStats(created.code);
    } catch (err) {
      setStatusMessage('');
      setError(
        err instanceof Error
          ? err.message
          : 'Belum berhasil membuat link karena kendala koneksi atau server. Silakan coba lagi.',
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      const textToCopy = await copyDisplayShortUrl(
        resolveShortUrl(result.code, result.shortUrl),
        navigator.clipboard,
      );
      setCopied(true);
      onNotify?.(`Tersalin: ${textToCopy}`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Tidak bisa menyalin otomatis. Pilih teks tautan lalu salin manual.');
    }
  }

  async function handleCopyFull() {
    if (!result) return;
    try {
      const textToCopy = await copyFullShortUrl(
        resolveShortUrl(result.code, result.shortUrl),
        navigator.clipboard,
      );
      setCopiedFull(true);
      onNotify?.(`Tersalin: ${textToCopy}`);
      window.setTimeout(() => setCopiedFull(false), 2000);
    } catch {
      onNotify?.('Tidak bisa menyalin otomatis. Pilih teks tautan lalu salin manual.');
    }
  }

  function currentQrOptions() {
    const resolved = result ? resolveShortUrl(result.code, result.shortUrl) : '';
    return {
      ...qrPrefs,
      customDark: customQrColor ?? undefined,
      withFrame: qrWithFrame,
      frameLabel: resolved ? formatDisplayShortUrl(resolved) : undefined,
    };
  }

  async function handleDownloadQr() {
    if (!result || downloadingQr) return;
    setDownloadingQr(true);
    try {
      const fullUrl = formatFullShortUrl(resolveShortUrl(result.code, result.shortUrl));
      await downloadQrPng(fullUrl, result.code, currentQrOptions());
      onNotify?.(`Mengunduh qr-rks-${result.code}.png`);
    } catch {
      onNotify?.('QR belum berhasil diunduh. Coba lagi.');
    } finally {
      setDownloadingQr(false);
    }
  }

  async function handleDownloadQrSvg() {
    if (!result || downloadingQr) return;
    setDownloadingQr(true);
    try {
      const fullUrl = formatFullShortUrl(resolveShortUrl(result.code, result.shortUrl));
      await downloadQrSvg(fullUrl, result.code, currentQrOptions());
      onNotify?.(`Mengunduh qr-rks-${result.code}.svg`);
    } catch {
      onNotify?.('QR SVG belum berhasil diunduh. Coba lagi.');
    } finally {
      setDownloadingQr(false);
    }
  }

  async function handleCopyQrImage() {
    if (!result) return;
    try {
      const fullUrl = formatFullShortUrl(resolveShortUrl(result.code, result.shortUrl));
      await copyQrPngToClipboard(fullUrl, currentQrOptions());
      onNotify?.('Gambar QR disalin ke papan klip.');
    } catch {
      onNotify?.('Browser tidak mengizinkan salin gambar QR. Gunakan tombol Unduh.');
    }
  }

  const resolvedShortUrl = result ? resolveShortUrl(result.code, result.shortUrl) : '';
  const displayShortUrl = resolvedShortUrl ? formatDisplayShortUrl(resolvedShortUrl) : '';
  const fullShortUrl = resolvedShortUrl ? formatFullShortUrl(resolvedShortUrl) : '';
  const isLongDestination = Boolean(result && result.originalUrl.length > 72);
  const resultExpiry = result ? formatExpiryLabelId(result.expiresAt) : null;
  const activeExpiryLabel =
    EXPIRY_OPTIONS.find((item) => item.value === expiresIn)?.label ?? 'Permanen';

  const tickerText = result
    ? displayShortUrl
    : aliasValue
      ? `${displayOrigin}/${aliasValue}`
      : tickerDigits;

  return (
    <div className="pointer-events-auto mx-auto w-full max-w-2xl text-left">
      <p className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </p>

      {/* Monospace Data Ticker matching the Spline geodesic sphere */}
      <div className="mb-6 text-center select-none">
        <p className="font-mono text-3xl font-light tracking-[0.2em] text-white tabular-nums drop-shadow-[0_0_24px_rgba(99,102,241,0.65)] sm:text-5xl">
          {tickerText}
        </p>
        <p className="mt-2 font-mono text-[11px] font-medium tracking-[0.18em] text-indigo-200/80 uppercase">
          {result
            ? 'Tautan aktif dan siap dibagikan'
            : loading
              ? 'Meringkas tautan panjang...'
              : 'Tempel tautan panjang di bawah'}
        </p>
      </div>

      {/* Signature 2-Pill Bar: "Kembali" + White Input Pill */}
      <form onSubmit={handleSubmit} noValidate aria-busy={loading}>
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          {onReturnToOrbit ? (
            <button
              type="button"
              onClick={onReturnToOrbit}
              className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-zinc-950 shadow-[0_0_26px_rgba(99,102,241,0.3)] transition hover:bg-indigo-600 hover:text-white"
            >
              Kembali
            </button>
          ) : null}

          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-white p-1.5 pl-4 shadow-[0_0_40px_rgba(99,102,241,0.32)]">
            {detectedDomain ? (
              <span
                aria-hidden="true"
                className="hidden max-w-[132px] shrink-0 items-center gap-1.5 truncate rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 sm:inline-flex"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                <span className="truncate">{detectedDomain}</span>
              </span>
            ) : null}

            <label htmlFor="url-input" className="sr-only">
              Alamat URL panjang
            </label>
            <input
              ref={urlInputRef}
              id="url-input"
              type="url"
              inputMode="url"
              autoComplete="off"
              required
              aria-required="true"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'shorten-error' : undefined}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="Tempel tautan panjang di sini..."
              className="min-h-10 min-w-0 flex-1 bg-transparent px-1 text-sm font-medium text-zinc-950 placeholder:text-zinc-500 focus:outline-none sm:text-base"
            />

            {!url.trim() ? (
              <button
                type="button"
                onClick={() => void handlePasteFromClipboard()}
                aria-label="Tempel tautan dari papan klip"
                className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-200 hover:text-zinc-950"
              >
                <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Tempel</span>
              </button>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              aria-label="Ringkas tautan"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-950 text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* 4-Chip Dark Glass Option Toolbar */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            aria-expanded={activePanel === 'alias'}
            aria-controls="shorten-options-drawer"
            onClick={() => togglePanel('alias')}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md transition sm:text-sm ${
              activePanel === 'alias'
                ? 'border-indigo-400 bg-indigo-600 text-white'
                : 'border-white/15 bg-black/55 text-zinc-200 hover:border-indigo-400/60 hover:text-white'
            }`}
          >
            <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Alias</span>
            {aliasValue ? (
              <span
                className={`h-2 w-2 rounded-full ${
                  aliasIsValid ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
            ) : null}
          </button>

          <button
            type="button"
            aria-expanded={activePanel === 'expiry'}
            aria-controls="shorten-options-drawer"
            onClick={() => togglePanel('expiry')}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md transition sm:text-sm ${
              activePanel === 'expiry'
                ? 'border-indigo-400 bg-indigo-600 text-white'
                : 'border-white/15 bg-black/55 text-zinc-200 hover:border-indigo-400/60 hover:text-white'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{expiresIn ? activeExpiryLabel : 'Kedaluwarsa'}</span>
          </button>

          <button
            type="button"
            aria-expanded={activePanel === 'password'}
            aria-controls="shorten-options-drawer"
            onClick={() => togglePanel('password')}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md transition sm:text-sm ${
              activePanel === 'password'
                ? 'border-indigo-400 bg-indigo-600 text-white'
                : 'border-white/15 bg-black/55 text-zinc-200 hover:border-indigo-400/60 hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sandi</span>
            {password ? (
              <span
                className={`h-2 w-2 rounded-full ${
                  passwordValid ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
            ) : null}
          </button>

          <button
            type="button"
            aria-expanded={activePanel === 'utm'}
            aria-controls="shorten-options-drawer"
            onClick={() => togglePanel('utm')}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md transition sm:text-sm ${
              activePanel === 'utm'
                ? 'border-indigo-400 bg-indigo-600 text-white'
                : 'border-white/15 bg-black/55 text-zinc-200 hover:border-indigo-400/60 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{utmCount > 0 ? `UTM · ${utmCount}` : 'UTM'}</span>
          </button>
        </div>

        {/* Unified Collapsible Dark-Glass Drawer */}
        <div
          id="shorten-options-drawer"
          className={`rks-collapse w-full ${activePanel ? 'is-open' : ''}`}
          aria-hidden={!activePanel}
          inert={!activePanel}
        >
          <div className="rks-collapse-inner">
            <div className="mx-auto mt-3 w-full max-w-lg">
              {activePanel === 'alias' ? (
                <div className="rounded-2xl border border-white/15 bg-zinc-950/90 p-3.5 backdrop-blur-xl">
                  <div className="flex items-center overflow-hidden rounded-full border border-white/15 bg-white/5 pr-3 focus-within:border-indigo-400">
                    <span className="flex min-h-11 shrink-0 items-center border-r border-white/10 bg-white/5 px-3.5 font-mono text-sm text-zinc-400 select-none">
                      {displayOrigin}/
                    </span>
                    <label htmlFor="alias-input" className="sr-only">
                      Nama alias custom
                    </label>
                    <input
                      id="alias-input"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={32}
                      value={customCode}
                      onChange={(event) => setCustomCode(event.target.value)}
                      placeholder="promo-kamu"
                      aria-invalid={Boolean(aliasValue && !aliasIsValid)}
                      aria-describedby={error ? 'alias-helper shorten-error' : 'alias-helper'}
                      className="min-h-11 w-full min-w-0 bg-transparent px-3 font-mono text-sm text-white placeholder:text-zinc-500 focus:outline-none sm:text-base"
                    />
                    {aliasValue ? (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          aliasIsValid
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            aliasIsValid ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <span>{aliasIsValid ? 'ok' : 'cek'}</span>
                      </span>
                    ) : null}
                  </div>
                  <p
                    id="alias-helper"
                    className="mt-2 px-1 text-center text-xs leading-relaxed text-zinc-400"
                  >
                    3-32 karakter: huruf, angka, (-), atau (_). Kosongkan untuk kode acak.
                  </p>
                </div>
              ) : null}

              {activePanel === 'expiry' ? (
                <div className="rounded-2xl border border-white/15 bg-zinc-950/90 p-4 backdrop-blur-xl">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {EXPIRY_OPTIONS.map((option) => {
                      const selected = expiresIn === option.value;
                      return (
                        <button
                          key={option.value || 'never'}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setExpiresIn(option.value)}
                          className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition ${
                            selected
                              ? 'border-indigo-400 bg-indigo-600 text-white'
                              : 'border-white/15 bg-white/5 text-zinc-200 hover:border-white/30'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2.5 text-center text-xs text-zinc-400">
                    Setelah masa berlaku habis, tautan otomatis berhenti mengarah ke halaman tujuan.
                  </p>
                </div>
              ) : null}

              {activePanel === 'password' ? (
                <div className="rounded-2xl border border-white/15 bg-zinc-950/90 p-4 backdrop-blur-xl">
                  <div className="flex items-center overflow-hidden rounded-full border border-white/15 bg-white/5 pr-2 focus-within:border-indigo-400">
                    <label htmlFor="link-password-input" className="sr-only">
                      Kata sandi tautan
                    </label>
                    <input
                      id="link-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={64}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Buat kata sandi (4-64 karakter)..."
                      aria-invalid={Boolean(password && !passwordValid)}
                      className="min-h-11 w-full min-w-0 bg-transparent px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none sm:text-base"
                    />
                    {password ? (
                      <span
                        className={`mr-1.5 inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          passwordValid
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {passwordValid ? 'siap' : 'min 4'}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="mt-2.5 text-center text-xs text-zinc-400">
                    Pengunjung harus memasukkan kata sandi ini sebelum diarahkan ke URL tujuan.
                  </p>
                </div>
              ) : null}

              {activePanel === 'utm' ? (
                <div className="rounded-2xl border border-white/15 bg-zinc-950/90 p-4 backdrop-blur-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {UTM_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setUtm(preset.utm)}
                          className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-white/15 bg-white/5 px-3 text-xs font-medium text-zinc-200 transition hover:border-indigo-400/60"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {utmCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setUtm(EMPTY_UTM)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-zinc-400 hover:bg-white/10 hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="utm-source" className="mb-1 block text-xs font-semibold text-zinc-300">
                        utm_source
                      </label>
                      <input
                        id="utm-source"
                        type="text"
                        value={utm.source}
                        onChange={(e) => setUtm((p) => ({...p, source: e.target.value}))}
                        placeholder="instagram, tiktok, wa"
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="utm-medium" className="mb-1 block text-xs font-semibold text-zinc-300">
                        utm_medium
                      </label>
                      <input
                        id="utm-medium"
                        type="text"
                        value={utm.medium}
                        onChange={(e) => setUtm((p) => ({...p, medium: e.target.value}))}
                        placeholder="social, chat, email"
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="utm-campaign" className="mb-1 block text-xs font-semibold text-zinc-300">
                        utm_campaign
                      </label>
                      <input
                        id="utm-campaign"
                        type="text"
                        value={utm.campaign}
                        onChange={(e) => setUtm((p) => ({...p, campaign: e.target.value}))}
                        placeholder="promo-lebaran"
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="utm-content" className="mb-1 block text-xs font-semibold text-zinc-300">
                        utm_content
                      </label>
                      <input
                        id="utm-content"
                        type="text"
                        value={utm.content}
                        onChange={(e) => setUtm((p) => ({...p, content: e.target.value}))}
                        placeholder="tombol-atas (opsional)"
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {mergedPreviewUrl && utmCount > 0 ? (
                    <p className="mt-3 truncate rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-indigo-200">
                      {mergedPreviewUrl}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </form>

      {error ? (
        <p
          id="shorten-error"
          role="alert"
          className="mt-4 rounded-xl border border-rose-500/30 bg-rose-950/70 px-4 py-2.5 text-center text-sm font-medium text-rose-200 backdrop-blur-md"
        >
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="rks-result-card mt-6 rounded-2xl p-5 text-left">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  ref={resultHeadingRef}
                  tabIndex={-1}
                  className="text-xs font-semibold tracking-[0.14em] text-indigo-300 uppercase focus:outline-none"
                >
                  Tautan Siap Bagikan
                </h2>
                <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 pl-3 pr-1 font-mono text-xs tabular-nums text-zinc-300">
                  <span>
                    {result.clicks !== null ? `${result.clicks} klik` : 'Statistik tidak tersedia'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshStats(result.code)}
                    disabled={refreshingStats}
                    aria-label={`Muat ulang jumlah klik untuk ${displayShortUrl}`}
                    className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${refreshingStats ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              <a
                href={fullShortUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 block break-all font-mono text-lg font-semibold text-white underline decoration-white/25 underline-offset-4 transition-colors hover:text-indigo-300 hover:decoration-indigo-400 sm:text-xl"
              >
                {displayShortUrl}
              </a>

              {result.hasPassword || resultExpiry ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {result.hasPassword ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-200">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Dilindungi sandi
                    </span>
                  ) : null}
                  {resultExpiry ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {resultExpiry.label}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-2">
                <p
                  className={`text-sm leading-relaxed text-zinc-400 break-all ${
                    expandedDestination ? '' : 'line-clamp-2'
                  }`}
                >
                  <span className="font-medium text-zinc-200">Tujuan: </span>
                  {result.originalUrl}
                </p>
                {isLongDestination ? (
                  <button
                    type="button"
                    onClick={() => setExpandedDestination((prev) => !prev)}
                    className="mt-1 inline-flex min-h-10 cursor-pointer items-center text-sm font-medium text-indigo-300 underline decoration-indigo-400/40 underline-offset-4 hover:text-white"
                  >
                    {expandedDestination ? 'Ringkas tampilan tujuan' : 'Lihat tujuan lengkap'}
                  </button>
                ) : null}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label={`Salin ${displayShortUrl}`}
                  className="btn-white-pill inline-flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm"
                >
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span aria-live="polite">{copied ? 'Tersalin' : 'Salin Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyFull()}
                  aria-label={`Salin link lengkap ${displayShortUrl}`}
                  title="Salin link lengkap dengan https://"
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:text-white"
                >
                  {copiedFull ? (
                    <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span aria-live="polite">{copiedFull ? 'Tersalin' : 'Salin lengkap'}</span>
                </button>

                <a
                  href={fullShortUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:text-white"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Buka
                </a>

                <button
                  type="button"
                  onClick={() => void handleDownloadQr()}
                  disabled={downloadingQr}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:text-white disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {downloadingQr ? 'Menyiapkan...' : `PNG (${qrPrefs.size}px)`}
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadQrSvg()}
                  disabled={downloadingQr}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:text-white disabled:opacity-60"
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  SVG
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyQrImage()}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:text-white"
                >
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                  Salin QR
                </button>
              </div>
            </div>

            <div className="shrink-0 self-center sm:self-start">
              <button
                ref={qrTriggerRef}
                type="button"
                onClick={() => qrDataUrl && setQrModalOpen(true)}
                aria-label={`Perbesar kode QR untuk ${displayShortUrl}`}
                className="group flex flex-col items-center rounded-2xl border border-white/15 bg-white p-2.5 shadow-lg transition hover:border-indigo-400"
              >
                <div
                  className="flex h-36 w-36 items-center justify-center rounded-xl p-2"
                  style={
                    qrPrefs.transparent && !qrWithFrame
                      ? {
                          backgroundColor: '#FFFFFF',
                          backgroundImage:
                            'conic-gradient(#dbe4ef 25%, #FFFFFF 0 50%, #dbe4ef 0 75%, #FFFFFF 0)',
                          backgroundSize: '16px 16px',
                        }
                      : undefined
                  }
                >
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Kode QR untuk ${displayShortUrl}`}
                      width={132}
                      height={132}
                      className="max-h-[132px] max-w-[132px] object-contain"
                    />
                  ) : (
                    <span className="font-mono text-xs text-zinc-600">Memuat QR...</span>
                  )}
                </div>
                <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-zinc-700 group-hover:text-zinc-950">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Perbesar QR
                </span>
              </button>
              {qrPrefs.transparent && !qrWithFrame ? (
                <p className="mt-1.5 text-center text-xs text-zinc-400">Latar transparan</p>
              ) : null}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-white/10 pt-4">
            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="float-left mr-2 pt-2.5 text-sm font-medium text-zinc-300">
                Warna QR
              </legend>
              {QR_PRESETS.map((preset) => {
                const selected = !customQrColor && qrPrefs.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Warna ${preset.name}`}
                    title={preset.name}
                    onClick={() => {
                      setCustomQrColor(null);
                      setQrPrefs((prev) => ({...prev, preset: preset.id}));
                    }}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition ${
                      selected
                        ? 'border-indigo-400 bg-indigo-600 text-white'
                        : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-4 w-4 rounded-full border border-white/30"
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${preset.dark} 50%, ${preset.light} 50%)`,
                      }}
                    />
                    {preset.name}
                  </button>
                );
              })}

              <label
                className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition ${
                  customQrColor
                    ? 'border-indigo-400 bg-indigo-600 text-white'
                    : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30'
                }`}
              >
                <input
                  type="color"
                  aria-label="Pilih warna QR kustom"
                  value={customQrColor ?? '#181613'}
                  onChange={(e) => setCustomQrColor(e.target.value)}
                  className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span>Kustom</span>
              </label>
            </fieldset>

            <button
              type="button"
              aria-pressed={qrPrefs.transparent}
              aria-label="Latar transparan"
              onClick={() =>
                setQrPrefs((prev) => ({...prev, transparent: !prev.transparent}))
              }
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition ${
                qrPrefs.transparent
                  ? 'border-indigo-400 bg-indigo-600 text-white'
                  : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30'
              }`}
            >
              Latar transparan
            </button>

            <button
              type="button"
              aria-pressed={qrPrefs.withLogo}
              aria-label="Logo tengah"
              onClick={() => setQrPrefs((prev) => ({...prev, withLogo: !prev.withLogo}))}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition ${
                qrPrefs.withLogo
                  ? 'border-indigo-400 bg-indigo-600 text-white'
                  : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30'
              }`}
            >
              Logo tengah
            </button>

            <button
              type="button"
              aria-pressed={qrWithFrame}
              aria-label="Bingkai cetak"
              onClick={() => setQrWithFrame((prev) => !prev)}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition ${
                qrWithFrame
                  ? 'border-indigo-400 bg-indigo-600 text-white'
                  : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30'
              }`}
            >
              <Frame className="h-4 w-4" aria-hidden="true" />
              Bingkai cetak
            </button>

            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="float-left mr-2 pt-2.5 text-sm font-medium text-zinc-300">
                Ukuran unduh
              </legend>
              {QR_DOWNLOAD_SIZES.map((size) => {
                const selected = qrPrefs.size === size;
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Ukuran unduh ${size} piksel`}
                    onClick={() => setQrPrefs((prev) => ({...prev, size}))}
                    className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3.5 font-mono text-sm font-medium transition ${
                      selected
                        ? 'border-indigo-400 bg-indigo-600 text-white'
                        : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30'
                    }`}
                  >
                    {size}px
                  </button>
                );
              })}
            </fieldset>
          </div>
        </div>
      ) : null}

      {qrModalOpen && qrDataUrl && result ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Kode QR besar untuk ${displayShortUrl}`}
          onClick={() => {
            setQrModalOpen(false);
            qrTriggerRef.current?.focus();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0c0c12] p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="truncate font-mono text-sm font-semibold text-white">
                {displayShortUrl}
              </p>
              <button
                ref={qrCloseBtnRef}
                type="button"
                onClick={() => {
                  setQrModalOpen(false);
                  qrTriggerRef.current?.focus();
                }}
                aria-label="Tutup tampilan QR besar"
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 flex justify-center rounded-xl border border-white/10 bg-white p-4">
              <img
                src={qrDataUrl}
                alt={`Kode QR untuk ${displayShortUrl}`}
                width={260}
                height={260}
                className="max-h-64 max-w-64 object-contain"
              />
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadQr()}
                className="btn-white-pill inline-flex min-h-11 cursor-pointer items-center gap-1.5 px-4 text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadQrSvg()}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 hover:border-white/30"
              >
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                SVG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyQrImage()}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-zinc-200 hover:border-white/30"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Salin
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-400">
              Arahkan kamera ponsel ke kode QR di atas untuk membuka tautan.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
