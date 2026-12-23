import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Frame,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {fetchLinkStats} from '../lib/api.js';
import type {HistoryItem} from '../lib/history.js';
import {
  copyFullShortUrl,
  formatDisplayShortUrl,
  formatExpiryLabelId,
  formatFullShortUrl,
  resolveShortUrl,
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

interface LinkResultProps {
  link: HistoryItem;
  onCreateAnother: () => void;
  onClicksUpdated?: (code: string, clicks: number) => void;
  onNotify?: (message: string) => void;
}

const SECONDARY_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 transition hover:border-zinc-400 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-60';

function optionClass(selected: boolean): string {
  return `inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition ${
    selected
      ? 'border-zinc-900 bg-zinc-100 text-zinc-950'
      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
  }`;
}

function OptionRow({label, children}: {label: string; children: ReactNode}) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 @lg:grid-cols-[92px_1fr]">
      <span aria-hidden="true" className="text-sm font-medium text-zinc-600 @lg:pt-3">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function LinkResult({link, onCreateAnother, onClicksUpdated, onNotify}: LinkResultProps) {
  const [clicks, setClicks] = useState(link.clicks ?? 0);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [expandedDestination, setExpandedDestination] = useState(false);
  const [copied, setCopied] = useState(false);
  const [customizing, setCustomizing] = useState(false);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [qrPrefs, setQrPrefs] = useState<QrPreferences>(() => loadQrPreferences());
  const [customQrColor, setCustomQrColor] = useState<string | null>(null);
  const [qrWithFrame, setQrWithFrame] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const qrTriggerRef = useRef<HTMLButtonElement>(null);
  const qrCloseBtnRef = useRef<HTMLButtonElement>(null);

  const fullShortUrl = formatFullShortUrl(resolveShortUrl(link.code, link.shortUrl));
  const displayShortUrl = formatDisplayShortUrl(fullShortUrl);
  const expiry = formatExpiryLabelId(link.expiresAt);
  const isLongDestination = link.originalUrl.length > 48;
  const showCheckerboard = qrPrefs.transparent && !qrWithFrame;

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    saveQrPreferences(qrPrefs);
  }, [qrPrefs]);

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(fullShortUrl, 288, {
      preset: qrPrefs.preset,
      transparent: qrPrefs.transparent,
      withLogo: qrPrefs.withLogo,
      customDark: customQrColor ?? undefined,
      withFrame: qrWithFrame,
      frameLabel: displayShortUrl,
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
    fullShortUrl,
    displayShortUrl,
    qrPrefs.preset,
    qrPrefs.transparent,
    qrPrefs.withLogo,
    customQrColor,
    qrWithFrame,
  ]);

  function closeQrModal() {
    setQrModalOpen(false);
    qrTriggerRef.current?.focus();
  }

  useEffect(() => {
    if (!qrModalOpen) return;
    qrCloseBtnRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeQrModal();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrModalOpen]);

  async function refreshStats() {
    setRefreshingStats(true);
    try {
      const stats = await fetchLinkStats(link.code);
      if (stats) {
        setClicks(stats.clicks);
        onClicksUpdated?.(link.code, stats.clicks);
      }
    } finally {
      setRefreshingStats(false);
    }
  }

  async function handleCopy() {
    try {
      const text = await copyFullShortUrl(fullShortUrl, navigator.clipboard);
      setCopied(true);
      onNotify?.(`Tersalin: ${text}`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Tidak bisa menyalin otomatis. Pilih teks tautan lalu salin manual.');
    }
  }

  function currentQrOptions() {
    return {
      ...qrPrefs,
      customDark: customQrColor ?? undefined,
      withFrame: qrWithFrame,
      frameLabel: displayShortUrl,
    };
  }

  async function handleDownloadQr(format: 'png' | 'svg') {
    if (downloadingQr) return;
    setDownloadingQr(true);
    try {
      const download = format === 'png' ? downloadQrPng : downloadQrSvg;
      await download(fullShortUrl, link.code, currentQrOptions());
      onNotify?.(`Mengunduh qr-rks-${link.code}.${format}`);
    } catch {
      onNotify?.('QR belum berhasil diunduh. Coba lagi.');
    } finally {
      setDownloadingQr(false);
    }
  }

  async function handleCopyQrImage() {
    try {
      await copyQrPngToClipboard(fullShortUrl, currentQrOptions());
      onNotify?.('Gambar QR disalin ke papan klip.');
    } catch {
      onNotify?.('Browser tidak mengizinkan salin gambar QR. Gunakan tombol Unduh.');
    }
  }

  return (
    <div className="rks-result-enter @container text-left">
      <div className="flex items-center justify-between gap-3">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="flex scroll-mt-24 items-center gap-2 text-sm font-semibold text-accent focus:outline-none"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
          </span>
          Link siap dibagikan
        </h2>
        <div className="flex items-center text-sm tabular-nums text-zinc-600">
          <span>{clicks} klik</span>
          <button
            type="button"
            onClick={() => void refreshStats()}
            disabled={refreshingStats}
            aria-label={`Muat ulang jumlah klik untuk ${displayShortUrl}`}
            className="-mr-3 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors hover:text-zinc-950 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshingStats ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-5 @lg:flex-row @lg:items-start @lg:gap-6">
        <div className="min-w-0 flex-1">
          <a
            href={fullShortUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block break-all font-mono text-xl font-semibold text-zinc-950 underline decoration-zinc-300 underline-offset-4 transition-colors hover:decoration-zinc-950 @lg:text-2xl"
          >
            {displayShortUrl}
          </a>

          <p
            className={`mt-2 text-sm leading-relaxed break-all text-zinc-600 ${
              expandedDestination ? '' : 'line-clamp-1'
            }`}
          >
            <span className="sr-only">Tujuan: </span>
            {link.originalUrl}
          </p>
          {isLongDestination ? (
            <button
              type="button"
              aria-expanded={expandedDestination}
              onClick={() => setExpandedDestination((prev) => !prev)}
              className="inline-flex min-h-9 cursor-pointer items-center text-sm font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950"
            >
              {expandedDestination ? 'Ringkas tujuan' : 'Lihat tujuan lengkap'}
            </button>
          ) : null}

          {link.hasPassword || expiry ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {link.hasPassword ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-800">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Dilindungi sandi
                </span>
              ) : null}
              {expiry ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-800">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {expiry.label}
                </span>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={`Salin ${fullShortUrl}`}
            className="btn-accent mt-4 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 px-5 text-base"
          >
            {copied ? (
              <Check className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Copy className="h-5 w-5" aria-hidden="true" />
            )}
            <span aria-live="polite">{copied ? 'Tersalin' : 'Salin link'}</span>
          </button>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <a
              href={fullShortUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={SECONDARY_BUTTON}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Buka
            </a>
            <button
              type="button"
              onClick={() => void handleDownloadQr('png')}
              disabled={downloadingQr}
              className={SECONDARY_BUTTON}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh QR
            </button>
          </div>
        </div>

        <button
          ref={qrTriggerRef}
          type="button"
          onClick={() => qrDataUrl && setQrModalOpen(true)}
          aria-label={`Perbesar kode QR untuk ${displayShortUrl}`}
          className="group flex shrink-0 cursor-pointer flex-col items-center self-center rounded-2xl border border-zinc-200 bg-white p-2.5 transition hover:border-zinc-400 @lg:self-start"
        >
          <span
            className="flex h-40 w-40 items-center justify-center rounded-xl"
            style={
              showCheckerboard
                ? {
                    backgroundImage:
                      'conic-gradient(#e4e4e7 25%, #FFFFFF 0 50%, #e4e4e7 0 75%, #FFFFFF 0)',
                    backgroundSize: '16px 16px',
                  }
                : undefined
            }
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QR untuk ${displayShortUrl}`}
                width={152}
                height={152}
                className="max-h-[152px] max-w-[152px] object-contain"
              />
            ) : (
              <span className="text-xs text-zinc-600">Memuat QR...</span>
            )}
          </span>
          <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-zinc-600 group-hover:text-zinc-950">
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Perbesar
          </span>
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 border-t border-zinc-200 pt-2 @lg:-mb-2">
        <button
          type="button"
          aria-expanded={customizing}
          aria-controls="qr-options"
          onClick={() => setCustomizing((prev) => !prev)}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium text-zinc-700 transition hover:text-zinc-950"
        >
          Sesuaikan QR
          <ChevronDown
            className={`h-4 w-4 transition-transform ${customizing ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          onClick={onCreateAnother}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-zinc-950 transition hover:text-zinc-600"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Buat link lain
        </button>
      </div>

      <div
        id="qr-options"
        className={`rks-collapse ${customizing ? 'is-open' : ''}`}
        aria-hidden={!customizing}
        inert={!customizing}
      >
        <div className="rks-collapse-inner -mx-1 px-1">
          <div className="space-y-4 pt-3 pb-1 @lg:pb-3">
            <OptionRow label="Warna">
              {QR_PRESETS.map((preset) => {
                const selected = !customQrColor && qrPrefs.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setCustomQrColor(null);
                      setQrPrefs((prev) => ({...prev, preset: preset.id}));
                    }}
                    className={optionClass(selected)}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-4 w-4 rounded-full"
                      style={{backgroundColor: preset.dark}}
                    />
                    {preset.name}
                  </button>
                );
              })}
              <label className={optionClass(Boolean(customQrColor))}>
                <input
                  type="color"
                  aria-label="Pilih warna QR kustom"
                  value={customQrColor ?? '#181613'}
                  onChange={(event) => setCustomQrColor(event.target.value)}
                  className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span>Kustom</span>
              </label>
            </OptionRow>

            <OptionRow label="Gaya">
              <button
                type="button"
                aria-pressed={qrPrefs.withLogo}
                onClick={() => setQrPrefs((prev) => ({...prev, withLogo: !prev.withLogo}))}
                className={optionClass(qrPrefs.withLogo)}
              >
                Logo tengah
              </button>
              <button
                type="button"
                aria-pressed={qrWithFrame}
                onClick={() => setQrWithFrame((prev) => !prev)}
                className={optionClass(qrWithFrame)}
              >
                <Frame className="h-4 w-4" aria-hidden="true" />
                Bingkai cetak
              </button>
              <button
                type="button"
                aria-pressed={qrPrefs.transparent}
                onClick={() => setQrPrefs((prev) => ({...prev, transparent: !prev.transparent}))}
                className={optionClass(qrPrefs.transparent)}
              >
                Latar transparan
              </button>
            </OptionRow>

            <OptionRow label="Ukuran PNG">
              {QR_DOWNLOAD_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={qrPrefs.size === size}
                  onClick={() => setQrPrefs((prev) => ({...prev, size}))}
                  className={optionClass(qrPrefs.size === size)}
                >
                  {size}px
                </button>
              ))}
            </OptionRow>

            <OptionRow label="Format lain">
              <button
                type="button"
                onClick={() => void handleDownloadQr('svg')}
                disabled={downloadingQr}
                className={SECONDARY_BUTTON}
              >
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                Unduh SVG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyQrImage()}
                className={SECONDARY_BUTTON}
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Salin gambar
              </button>
            </OptionRow>
          </div>
        </div>
      </div>

      {/* Portal ke body supaya `fixed` selalu mengacu ke layar, apa pun gaya induknya. */}
      {qrModalOpen && qrDataUrl
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Kode QR besar untuk ${displayShortUrl}`}
              onClick={closeQrModal}
              className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(event) => event.stopPropagation()}
                className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate font-mono text-sm font-semibold text-zinc-950">
                    {displayShortUrl}
                  </p>
                  <button
                    ref={qrCloseBtnRef}
                    type="button"
                    onClick={closeQrModal}
                    aria-label="Tutup tampilan QR besar"
                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-4 flex justify-center rounded-xl border border-zinc-200 bg-white p-4">
                  <img
                    src={qrDataUrl}
                    alt={`Kode QR untuk ${displayShortUrl}`}
                    width={260}
                    height={260}
                    className="max-h-64 max-w-64 object-contain"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadQr('png')}
                  disabled={downloadingQr}
                  className="btn-accent mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 px-4 text-sm"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Unduh QR
                </button>
                <p className="mt-3 text-sm text-zinc-600">
                  Arahkan kamera ponsel ke kode QR di atas untuk membuka tautan.
                </p>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
