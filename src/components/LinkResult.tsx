import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Frame,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import {useEffect, useRef, useState, type ReactNode} from 'react';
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

function OptionRow({label, children}: {label: string; children: ReactNode}) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-[88px_1fr]">
      <span aria-hidden="true" className="text-sm text-soft sm:pt-3">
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

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [qrPrefs, setQrPrefs] = useState<QrPreferences>(() => loadQrPreferences());
  const [customQrColor, setCustomQrColor] = useState<string | null>(null);
  const [qrWithFrame, setQrWithFrame] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);

  const fullShortUrl = formatFullShortUrl(resolveShortUrl(link.code, link.shortUrl));
  const displayShortUrl = formatDisplayShortUrl(fullShortUrl);
  const expiry = formatExpiryLabelId(link.expiresAt);
  const isLongDestination = link.originalUrl.length > 48;

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    saveQrPreferences(qrPrefs);
  }, [qrPrefs]);

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(fullShortUrl, 440, {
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
    <div className="rks-enter p-5 sm:p-7">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} tabIndex={-1} className="focus:outline-none">
            <span className="sr-only">Link siap dibagikan: </span>
            <a
              href={fullShortUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-display text-3xl leading-[1.05] font-extrabold tracking-[-0.03em] break-all decoration-2 underline-offset-4 hover:underline sm:text-[2.5rem]"
            >
              {displayShortUrl}
            </a>
          </h2>

          <p className={`mt-3 text-soft ${expandedDestination ? 'break-all' : 'truncate'}`}>
            <span className="sr-only">Tujuan: </span>
            {link.originalUrl}
          </p>
          {isLongDestination ? (
            <button
              type="button"
              aria-expanded={expandedDestination}
              onClick={() => setExpandedDestination((prev) => !prev)}
              className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
            >
              {expandedDestination ? 'Persingkat' : 'Lihat tujuan lengkap'}
            </button>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refreshStats()}
              disabled={refreshingStats}
              aria-label={`${clicks} klik. Perbarui jumlah klik`}
              className="tag cursor-pointer bg-cream tabular-nums hover:bg-sun"
            >
              {clicks} klik
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingStats ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
            {link.hasPassword ? <span className="tag bg-cream">Pakai sandi</span> : null}
            {expiry ? <span className="tag bg-cream">{expiry.label}</span> : null}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={`Salin ${fullShortUrl}`}
            className="btn btn-ink mt-6 min-h-16 w-full text-lg"
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            <span aria-live="polite">{copied ? 'Tersalin' : 'Salin link'}</span>
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadQr('png')}
              disabled={downloadingQr}
              className="btn btn-cream min-h-13"
            >
              <Download aria-hidden="true" />
              Unduh QR
            </button>
            <a
              href={fullShortUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-cream min-h-13"
            >
              <ExternalLink aria-hidden="true" />
              Buka
            </a>
          </div>
        </div>

        <div
          className={`flex h-56 w-56 shrink-0 items-center justify-center self-center rounded-[20px] border border-line p-2 sm:self-start ${
            qrPrefs.transparent && !qrWithFrame ? 'rks-checker' : ''
          }`}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Kode QR untuk ${displayShortUrl}`}
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <button
          type="button"
          aria-expanded={customizing}
          aria-controls="qr-options"
          onClick={() => setCustomizing((prev) => !prev)}
          className="btn -ml-3 px-3 hover:bg-cream"
        >
          Ubah tampilan QR
          <ChevronDown
            className={`transition-transform ${customizing ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        <button type="button" onClick={onCreateAnother} className="btn -mr-3 px-3 hover:bg-cream">
          Buat link lain
        </button>
      </div>

      <div
        id="qr-options"
        className={`rks-collapse ${customizing ? 'is-open' : ''}`}
        aria-hidden={!customizing}
        inert={!customizing}
      >
        <div className="overflow-hidden">
          <div className="mt-3 space-y-4 rounded-[20px] bg-cream p-4">
            <OptionRow label="Warna">
              {QR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={!customQrColor && qrPrefs.preset === preset.id}
                  onClick={() => {
                    setCustomQrColor(null);
                    setQrPrefs((prev) => ({...prev, preset: preset.id}));
                  }}
                  className="btn btn-paper"
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full ring-2 ring-white"
                    style={{backgroundColor: preset.dark}}
                  />
                  {preset.name}
                </button>
              ))}
              <label className={`btn btn-paper ${customQrColor ? 'is-pressed' : ''}`}>
                <input
                  type="color"
                  aria-label="Pilih warna QR sendiri"
                  value={customQrColor ?? '#181613'}
                  onChange={(event) => setCustomQrColor(event.target.value)}
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
                Pilih sendiri
              </label>
            </OptionRow>

            <OptionRow label="Gaya">
              <button
                type="button"
                aria-pressed={qrPrefs.withLogo}
                onClick={() => setQrPrefs((prev) => ({...prev, withLogo: !prev.withLogo}))}
                className="btn btn-paper"
              >
                Logo di tengah
              </button>
              <button
                type="button"
                aria-pressed={qrWithFrame}
                onClick={() => setQrWithFrame((prev) => !prev)}
                className="btn btn-paper"
              >
                <Frame aria-hidden="true" />
                Bingkai cetak
              </button>
              <button
                type="button"
                aria-pressed={qrPrefs.transparent}
                onClick={() => setQrPrefs((prev) => ({...prev, transparent: !prev.transparent}))}
                className="btn btn-paper"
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
                  className="btn btn-paper"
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
                className="btn btn-paper"
              >
                <FileCode2 aria-hidden="true" />
                Unduh SVG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyQrImage()}
                className="btn btn-paper"
              >
                <ImageIcon aria-hidden="true" />
                Salin gambar
              </button>
            </OptionRow>
          </div>
        </div>
      </div>
    </div>
  );
}
