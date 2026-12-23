import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {fetchLinkStats} from '../lib/api.js';
import type {HistoryItem} from '../lib/history.js';
import {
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
import {VIEW_HASH} from '../lib/views.js';

interface LinkHistoryProps {
  items: HistoryItem[];
  onRemove: (code: string) => void;
  onClear: () => void;
  onClicksUpdated: (code: string, clicks: number) => void;
  onNotify: (message: string) => void;
}

function HistoryQr({
  code,
  url,
  onNotify,
}: {
  code: string;
  url: string;
  onNotify: (message: string) => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(url, 400, loadQrPreferences())
      .then((next) => {
        if (!cancelled) setDataUrl(next);
      })
      .catch(() => {
        if (!cancelled) onNotify('QR belum berhasil dibuat. Coba lagi.');
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  async function run(action: () => Promise<unknown>, done: string, failed: string) {
    try {
      await action();
      onNotify(done);
    } catch {
      onNotify(failed);
    }
  }

  const failed = 'QR belum berhasil diunduh. Coba lagi.';
  return (
    <div className="rks-enter mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="h-52 w-52 shrink-0 rounded-2xl border border-line p-2">
        {dataUrl ? (
          <img src={dataUrl} alt={`Kode QR untuk ${formatDisplayShortUrl(url)}`} className="h-full w-full object-contain" />
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            void run(
              () => downloadQrPng(url, code, loadQrPreferences()),
              `Mengunduh qr-rks-${code}.png`,
              failed,
            )
          }
          className="btn btn-ink"
        >
          <Download aria-hidden="true" />
          PNG
        </button>
        <button
          type="button"
          onClick={() =>
            void run(
              () => downloadQrSvg(url, code, loadQrPreferences()),
              `Mengunduh qr-rks-${code}.svg`,
              failed,
            )
          }
          className="btn btn-cream"
        >
          <FileCode2 aria-hidden="true" />
          SVG
        </button>
        <button
          type="button"
          onClick={() =>
            void run(
              () => copyQrPngToClipboard(url, loadQrPreferences()),
              'Gambar QR disalin ke papan klip.',
              'Browser tidak mengizinkan salin gambar QR.',
            )
          }
          className="btn btn-cream"
        >
          <ImageIcon aria-hidden="true" />
          Salin gambar
        </button>
      </div>
    </div>
  );
}

export function LinkHistory({
  items,
  onRemove,
  onClear,
  onClicksUpdated,
  onNotify,
}: LinkHistoryProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const autoSyncedRef = useRef(false);

  async function syncClicks(targets: HistoryItem[]) {
    await Promise.all(
      targets.map(async (item) => {
        const stats = await fetchLinkStats(item.code);
        if (stats) onClicksUpdated(item.code, stats.clicks);
      }),
    );
  }

  useEffect(() => {
    if (autoSyncedRef.current || items.length === 0) return;
    autoSyncedRef.current = true;
    void syncClicks(items.slice(0, 5));
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="p-7 sm:p-9">
        <p className="font-display text-2xl font-bold tracking-[-0.02em]">Belum ada link di sini.</p>
        <p className="mt-2 max-w-[44ch] leading-relaxed text-soft">
          Setiap link yang kamu buat akan tercatat otomatis di browser ini.
        </p>
        <a href={VIEW_HASH.buat} className="btn btn-ink mt-6">
          Buat link pertama
        </a>
      </div>
    );
  }

  async function handleCopy(item: HistoryItem) {
    try {
      const text = await copyFullShortUrl(
        resolveShortUrl(item.code, item.shortUrl),
        navigator.clipboard,
      );
      setCopiedCode(item.code);
      onNotify(`Tersalin: ${text}`);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === item.code ? null : prev));
      }, 2000);
    } catch {
      onNotify('Tidak bisa menyalin otomatis. Pilih teks tautan lalu salin manual.');
    }
  }

  async function handleRefreshAll() {
    setRefreshing(true);
    try {
      await syncClicks(items);
      onNotify('Jumlah klik diperbarui.');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="p-2 sm:p-3">
      <ul className="divide-y divide-line">
        {items.map((item) => {
          const fullUrl = formatFullShortUrl(resolveShortUrl(item.code, item.shortUrl));
          const displayUrl = formatDisplayShortUrl(fullUrl);
          const expiry = formatExpiryLabelId(item.expiresAt);
          const meta = [
            formatRelativeTimeId(item.createdAt),
            item.hasPassword ? 'pakai sandi' : '',
            expiry && !expiry.expired ? expiry.label.toLowerCase() : '',
          ].filter(Boolean);

          return (
            <li key={item.code} className="px-3 py-5 sm:px-4">
              <div className="flex items-start gap-5">
                <div className="min-w-0 flex-1">
                  <a
                    href={fullUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-display text-xl leading-tight font-bold tracking-[-0.015em] break-all underline decoration-transparent decoration-2 underline-offset-4 hover:decoration-ink sm:text-2xl"
                  >
                    {displayUrl}
                  </a>
                  <p title={item.originalUrl} className="mt-1 truncate text-soft">
                    {item.originalUrl}
                  </p>
                  <p className="mt-1 text-sm text-soft">
                    {meta.join(', ')}
                    {expiry?.expired ? (
                      <strong className="font-semibold text-rose-800"> (sudah kedaluwarsa)</strong>
                    ) : null}
                  </p>
                </div>
                <p className="shrink-0 text-right">
                  <span className="block font-display text-3xl leading-none font-extrabold tracking-[-0.03em] tabular-nums">
                    {typeof item.clicks === 'number' ? item.clicks.toLocaleString('id-ID') : '?'}
                  </span>
                  <span className="text-sm text-soft">klik</span>
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(item)}
                  aria-label={`Salin ${displayUrl}`}
                  className="btn btn-cream"
                >
                  {copiedCode === item.code ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copiedCode === item.code ? 'Tersalin' : 'Salin'}
                </button>
                <button
                  type="button"
                  aria-expanded={qrCode === item.code}
                  aria-label={`Kode QR ${displayUrl}`}
                  onClick={() => setQrCode((prev) => (prev === item.code ? null : item.code))}
                  className="btn btn-cream aria-expanded:bg-ink aria-expanded:text-white"
                >
                  <QrCode aria-hidden="true" />
                  QR
                </button>
                <a
                  href={fullUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Buka ${displayUrl}`}
                  className="btn btn-cream max-sm:hidden"
                >
                  <ExternalLink aria-hidden="true" />
                  Buka
                </a>
                <button
                  type="button"
                  onClick={() => onRemove(item.code)}
                  aria-label={`Hapus ${displayUrl} dari riwayat`}
                  title="Hapus dari riwayat"
                  className="btn ml-auto px-3 text-soft hover:bg-rose-100 hover:text-rose-900"
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </div>

              {qrCode === item.code ? (
                <HistoryQr code={item.code} url={fullUrl} onNotify={onNotify} />
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-1 pt-3 sm:px-2">
        {confirmClear ? (
          <>
            <p className="mr-auto px-2 font-semibold">
              Kosongkan {items.length} link dari riwayat? Link pendeknya tetap aktif.
            </p>
            <button
              type="button"
              onClick={() => {
                setConfirmClear(false);
                onClear();
              }}
              className="btn bg-rose-800 text-white hover:bg-rose-900"
            >
              Ya, kosongkan
            </button>
            <button type="button" onClick={() => setConfirmClear(false)} className="btn btn-cream">
              Batal
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void handleRefreshAll()}
              disabled={refreshing}
              className="btn hover:bg-cream"
            >
              <RefreshCw className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
              Perbarui klik
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="btn text-soft hover:bg-rose-100 hover:text-rose-900"
            >
              Kosongkan riwayat
            </button>
          </>
        )}
      </div>
    </div>
  );
}
