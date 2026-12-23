import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Image as ImageIcon,
  Lock,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {fetchLinkStats} from '../lib/api.js';
import type {HistoryItem} from '../lib/history.js';
import {
  copyDisplayShortUrl,
  copyFullShortUrl,
  formatDisplayShortUrl,
  formatExpiryLabelId,
  formatFullShortUrl,
  formatRelativeTimeId,
  resolveShortUrl,
} from '../lib/links.js';
import {
  copyQrPngToClipboard,
  downloadQrPng,
  downloadQrSvg,
  generateQrDataUrl,
} from '../lib/qr.js';
import {loadQrPreferences} from '../lib/qr-prefs.js';

interface LinkHistoryProps {
  items: HistoryItem[];
  onRemove: (code: string) => void;
  onClear: () => void;
  onClicksUpdated: (code: string, clicks: number) => void;
  onNotify?: (message: string) => void;
}

export function LinkHistory({
  items,
  onRemove,
  onClear,
  onClicksUpdated,
  onNotify,
}: LinkHistoryProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedFullCode, setCopiedFullCode] = useState<string | null>(null);
  const [refreshingCode, setRefreshingCode] = useState<string | null>(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [expandedCodes, setExpandedCodes] = useState<Record<string, boolean>>({});
  const [qrItem, setQrItem] = useState<HistoryItem | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);

  const initialAutoSyncedRef = useRef(false);

  useEffect(() => {
    if (initialAutoSyncedRef.current || items.length === 0) return;
    initialAutoSyncedRef.current = true;

    // Tanpa pembatalan saat cleanup: setiap hasil mengubah `items`, sehingga
    // effect ini dibersihkan dan hasil lain yang masih berjalan ikut terbuang.
    const topItems = items.slice(0, 5);
    void Promise.all(
      topItems.map(async (item) => {
        const stats = await fetchLinkStats(item.code);
        if (stats) {
          onClicksUpdated(item.code, stats.clicks);
        }
      }),
    );
  }, [items, onClicksUpdated]);

  useEffect(() => {
    if (!qrItem) {
      setQrPreviewUrl(null);
      return;
    }
    let cancelled = false;
    const fullUrl = formatFullShortUrl(resolveShortUrl(qrItem.code, qrItem.shortUrl));
    void generateQrDataUrl(fullUrl, 260, loadQrPreferences())
      .then((dataUrl) => {
        if (!cancelled) setQrPreviewUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrPreviewUrl(null);
      });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setQrItem(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [qrItem]);

  if (items.length === 0) return null;

  async function handleCopy(item: HistoryItem) {
    try {
      const textToCopy = await copyDisplayShortUrl(
        resolveShortUrl(item.code, item.shortUrl),
        navigator.clipboard,
      );
      setCopiedCode(item.code);
      onNotify?.(`Tersalin: ${textToCopy}`);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === item.code ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  async function handleCopyFull(item: HistoryItem) {
    try {
      const textToCopy = await copyFullShortUrl(
        resolveShortUrl(item.code, item.shortUrl),
        navigator.clipboard,
      );
      setCopiedFullCode(item.code);
      onNotify?.(`Tersalin: ${textToCopy}`);
      window.setTimeout(() => {
        setCopiedFullCode((prev) => (prev === item.code ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  async function handleDownloadQr(item: HistoryItem) {
    const fullUrl = formatFullShortUrl(resolveShortUrl(item.code, item.shortUrl));
    try {
      await downloadQrPng(fullUrl, item.code, loadQrPreferences());
      onNotify?.(`Mengunduh qr-rks-${item.code}.png`);
    } catch {
      onNotify?.('QR belum berhasil diunduh. Coba lagi.');
    }
  }

  async function handleDownloadQrSvg(item: HistoryItem) {
    const fullUrl = formatFullShortUrl(resolveShortUrl(item.code, item.shortUrl));
    try {
      await downloadQrSvg(fullUrl, item.code, loadQrPreferences());
      onNotify?.(`Mengunduh qr-rks-${item.code}.svg`);
    } catch {
      onNotify?.('QR SVG belum berhasil diunduh. Coba lagi.');
    }
  }

  async function handleCopyQrImage(item: HistoryItem) {
    const fullUrl = formatFullShortUrl(resolveShortUrl(item.code, item.shortUrl));
    try {
      await copyQrPngToClipboard(fullUrl, loadQrPreferences());
      onNotify?.('Gambar QR disalin ke papan klip.');
    } catch {
      onNotify?.('Browser tidak mengizinkan salin gambar QR.');
    }
  }

  async function handleRefreshStats(code: string) {
    setRefreshingCode(code);
    try {
      const stats = await fetchLinkStats(code);
      if (stats) {
        onClicksUpdated(code, stats.clicks);
      }
    } finally {
      setRefreshingCode((prev) => (prev === code ? null : prev));
    }
  }

  async function handleRefreshAll() {
    if (refreshingAll) return;
    setRefreshingAll(true);
    try {
      await Promise.all(
        items.map(async (item) => {
          const stats = await fetchLinkStats(item.code);
          if (stats) {
            onClicksUpdated(item.code, stats.clicks);
          }
        }),
      );
      onNotify?.('Statistik riwayat diperbarui.');
    } finally {
      setRefreshingAll(false);
    }
  }

  function toggleExpanded(code: string) {
    setExpandedCodes((prev) => ({...prev, [code]: !prev[code]}));
  }

  return (
    <section
      aria-labelledby="riwayat-heading"
      className="border-t border-zinc-200/80 bg-white/75 py-14 backdrop-blur-[2px] sm:py-16"
    >
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="riwayat-heading"
              className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl"
            >
              Riwayat di Perangkat Ini
            </h2>
            <span className="font-mono text-sm text-zinc-600">({items.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshAll()}
              disabled={refreshingAll}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50 hover:text-zinc-950 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshingAll ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Segarkan Semua</span>
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
              >
                Bersihkan Riwayat
              </button>
            ) : (
              <div
                role="region"
                aria-label="Konfirmasi bersihkan riwayat"
                className="flex flex-wrap items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2"
              >
                <span className="text-sm font-medium text-rose-900">
                  Hapus semua {items.length} riwayat di perangkat ini?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onClear();
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800"
                >
                  Ya, bersihkan
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>

        <ul className="mt-5 divide-y divide-zinc-200 overflow-hidden rounded-[18px] border border-zinc-200 bg-white">
          {items.map((item) => {
            const fullUrl = formatFullShortUrl(resolveShortUrl(item.code, item.shortUrl));
            const displayUrl = formatDisplayShortUrl(fullUrl);
            const isCopied = copiedCode === item.code;
            const isCopiedFull = copiedFullCode === item.code;
            const isRefreshing = refreshingCode === item.code;
            const isExpanded = Boolean(expandedCodes[item.code]);
            const isLongUrl = item.originalUrl.length > 72;
            const timeLabel = formatRelativeTimeId(item.createdAt);
            const expiryInfo = formatExpiryLabelId(item.expiresAt);

            return (
              <li
                key={item.code}
                className="flex flex-col gap-4 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a
                      href={fullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-base font-semibold text-zinc-950 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-600 hover:decoration-zinc-600"
                    >
                      {displayUrl}
                    </a>
                    <span className="inline-flex items-center gap-1.5 font-mono text-sm tabular-nums text-zinc-600">
                      {timeLabel ? <span>{timeLabel}</span> : null}
                      {timeLabel ? <span aria-hidden="true">&middot;</span> : null}
                      <span>
                        {typeof item.clicks === 'number' ? `${item.clicks} klik` : '— klik'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRefreshStats(item.code)}
                        disabled={isRefreshing}
                        aria-label={`Muat ulang jumlah klik ${displayUrl}`}
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    </span>

                    {item.hasPassword ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Sandi
                      </span>
                    ) : null}

                    {expiryInfo ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          expiryInfo.expired
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                        }`}
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {expiryInfo.label}
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={`mt-1 text-sm leading-relaxed text-zinc-600 break-all ${
                      isExpanded ? '' : 'line-clamp-2'
                    }`}
                  >
                    {item.originalUrl}
                  </p>
                  {isLongUrl ? (
                    <button
                      type="button"
                      onClick={() => toggleExpanded(item.code)}
                      className="mt-1 inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950"
                    >
                      {isExpanded ? 'Ringkas tujuan' : 'Lihat tujuan lengkap'}
                    </button>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    aria-label={`Salin ${displayUrl}`}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3.5 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    {isCopied ? (
                      <Check className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span aria-live="polite">{isCopied ? 'Tersalin' : 'Salin'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyFull(item)}
                    aria-label={`Salin link lengkap ${displayUrl}`}
                    title="Salin link lengkap dengan https://"
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    {isCopiedFull ? (
                      <Check className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span aria-live="polite">{isCopiedFull ? 'Tersalin' : 'Lengkap'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQrItem(item)}
                    aria-label={`Lihat kode QR ${displayUrl}`}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3.5 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    QR
                  </button>

                  <a
                    href={fullUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3.5 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Buka
                  </a>

                  <button
                    type="button"
                    onClick={() => onRemove(item.code)}
                    aria-label={`Hapus ${displayUrl} dari riwayat perangkat ini`}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3.5 text-sm font-medium text-zinc-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Hapus
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        <p className="mt-4 text-sm leading-relaxed text-zinc-600">
          Riwayat ini hanya tersimpan di browser perangkatmu dan tidak terhubung ke akun mana
          pun. Menghapus daftar di sini hanya membersihkan tampilan layarmu, sedangkan link
          pendeknya tetap aktif.
        </p>
      </div>

      {/* Portal ke body: backdrop-filter pada section membuat `fixed` mengacu
          ke section itu, bukan ke layar. */}
      {qrItem ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Kode QR untuk ${formatDisplayShortUrl(resolveShortUrl(qrItem.code, qrItem.shortUrl))}`}
          onClick={() => setQrItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="truncate font-mono text-sm font-semibold text-zinc-950">
                {formatDisplayShortUrl(resolveShortUrl(qrItem.code, qrItem.shortUrl))}
              </p>
              <button
                type="button"
                onClick={() => setQrItem(null)}
                aria-label="Tutup pratinjau QR"
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 flex justify-center rounded-xl border border-zinc-200 bg-white p-4">
              {qrPreviewUrl ? (
                <img
                  src={qrPreviewUrl}
                  alt={`Kode QR untuk ${qrItem.code}`}
                  width={240}
                  height={240}
                  className="h-60 w-60 object-contain"
                />
              ) : (
                <span className="py-24 font-mono text-xs text-zinc-600">Memuat QR...</span>
              )}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadQr(qrItem)}
                className="btn-white-pill inline-flex min-h-11 cursor-pointer items-center gap-1.5 px-4 text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadQrSvg(qrItem)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 text-sm font-medium text-zinc-800 hover:border-zinc-400"
              >
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                SVG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyQrImage(qrItem)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 text-sm font-medium text-zinc-800 hover:border-zinc-400"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Salin
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </section>
  );
}
