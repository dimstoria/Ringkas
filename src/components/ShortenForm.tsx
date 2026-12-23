import {
  ArrowRight,
  AtSign,
  Clipboard,
  Clock,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Lock,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {shortenUrl} from '../lib/api.js';
import type {HistoryItem} from '../lib/history.js';
import {
  formatDisplayShortUrl,
  getCurrentOrigin,
  isValidClientAlias,
  isValidClientUrl,
  validateShortenInput,
} from '../lib/links.js';
import {appendUtmParams, countActiveUtm, EMPTY_UTM, UTM_PRESETS, type UtmParams} from '../lib/utm.js';
import {HeroExample} from './HeroExample.js';
import {LinkResult} from './LinkResult.js';

export interface PrefillAliasRequest {
  value: string;
  nonce: number;
}

export type FormOption = 'alias' | 'expiry' | 'password' | 'utm';

export interface OptionRequest {
  option: FormOption;
  nonce: number;
}

interface ShortenFormProps {
  onLinkCreated: (item: HistoryItem) => void;
  onClicksUpdated?: (code: string, clicks: number) => void;
  prefillAlias?: PrefillAliasRequest | null;
  /** Opsi yang diminta dari luar form, misalnya dari jalur fitur. */
  optionRequest?: OptionRequest | null;
  /** Bertambah setiap kali "Buat Link" di header diklik. */
  newLinkNonce?: number;
  onNotify?: (message: string) => void;
}

type OptionPanel = FormOption | null;

const EXPIRY_OPTIONS = [
  {value: '', label: 'Permanen'},
  {value: '1h', label: '1 Jam'},
  {value: '24h', label: '24 Jam'},
  {value: '7d', label: '7 Hari'},
  {value: '30d', label: '30 Hari'},
] as const;

const CARD_CLASS =
  'mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_20px_60px_-30px_rgba(9,9,11,0.18)] sm:p-6';

export function ShortenForm({
  onLinkCreated,
  onClicksUpdated,
  prefillAlias,
  optionRequest,
  newLinkNonce = 0,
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
  const [result, setResult] = useState<HistoryItem | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const urlInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  function startNewLink() {
    setResult(null);
    setUrl('');
    setCustomCode('');
    setExpiresIn('');
    setPassword('');
    setUtm(EMPTY_UTM);
    setActivePanel(null);
    setError(null);
    setStatusMessage('');
    window.setTimeout(() => {
      urlInputRef.current?.focus({preventScroll: true});
    }, 50);
  }

  useEffect(() => {
    if (!prefillAlias) return;
    if (result) startNewLink();
    setActivePanel('alias');
    setCustomCode(prefillAlias.value);
    setError(null);
    window.setTimeout(() => {
      urlInputRef.current?.focus();
    }, 260);
  }, [prefillAlias]);

  useEffect(() => {
    if (!optionRequest) return;
    if (result) startNewLink();
    setActivePanel(optionRequest.option);
    window.setTimeout(() => {
      document
        .querySelector<HTMLElement>(
          '#shorten-options-drawer input, #shorten-options-drawer button',
        )
        ?.focus();
    }, 260);
  }, [optionRequest]);

  useEffect(() => {
    // Hanya saat hasil sedang tampil, supaya isian yang belum dikirim tidak hilang.
    if (newLinkNonce > 0 && result) startNewLink();
  }, [newLinkNonce]);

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

    setError(null);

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
      const item: HistoryItem = {
        code: created.code,
        originalUrl: created.originalUrl,
        shortUrl: created.shortUrl,
        createdAt: new Date().toISOString(),
        clicks: 0,
        expiresAt: created.expiresAt ?? null,
        hasPassword: Boolean(created.hasPassword),
      };
      setStatusMessage('');
      setPassword('');
      setResult(item);
      onLinkCreated(item);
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

  const activeExpiryLabel =
    EXPIRY_OPTIONS.find((item) => item.value === expiresIn)?.label ?? 'Permanen';

  if (result) {
    return (
      <div className={CARD_CLASS}>
        <LinkResult
          key={result.code}
          link={result}
          onCreateAnother={startNewLink}
          onClicksUpdated={onClicksUpdated}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <>
      <div className={`${CARD_CLASS} text-left`}>
        <p className="sr-only" role="status" aria-live="polite">
          {statusMessage}
        </p>

        <form onSubmit={handleSubmit} noValidate aria-busy={loading}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <div className="rks-editorial-input-wrap flex min-w-0 flex-1 items-center gap-2.5">
              <Link2
                className={`h-5 w-5 shrink-0 transition-colors ${
                  detectedDomain ? 'text-accent' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />

              {detectedDomain ? (
                <span
                  aria-hidden="true"
                  className="hidden max-w-[140px] shrink-0 truncate rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 sm:block"
                >
                  {detectedDomain}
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
                placeholder="Tempel tautan panjang..."
                className="min-h-12 min-w-0 flex-1 bg-transparent px-1 text-base font-medium text-zinc-950 text-ellipsis placeholder:text-zinc-500 focus:outline-none sm:text-lg lg:text-base xl:text-lg"
              />

              {!url.trim() ? (
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  aria-label="Tempel tautan dari papan klip"
                  title="Tempel dari papan klip"
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950"
                >
                  <Clipboard className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`rks-shimmer-btn inline-flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-6 text-base font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-75 sm:w-auto sm:min-w-[136px] ${
                loading ? 'is-loading' : ''
              }`}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>{loading ? 'Memproses' : 'Ringkas'}</span>
              {!loading ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          </div>

          {/* 4-Chip Editorial Toolbar */}
          <div className="mt-4 flex flex-wrap items-center justify-start gap-2">
            <button
              type="button"
              aria-expanded={activePanel === 'alias'}
              aria-controls="shorten-options-drawer"
              onClick={() => togglePanel('alias')}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${
                activePanel === 'alias'
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
              }`}
            >
              <AtSign className="h-4 w-4" aria-hidden="true" />
              <span>Alias</span>
              {aliasValue ? (
                <span
                  className={`h-2 w-2 rounded-full ${
                    aliasIsValid ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              ) : null}
            </button>

            <button
              type="button"
              aria-expanded={activePanel === 'expiry'}
              aria-controls="shorten-options-drawer"
              onClick={() => togglePanel('expiry')}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${
                activePanel === 'expiry'
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{expiresIn ? activeExpiryLabel : 'Kedaluwarsa'}</span>
            </button>

            <button
              type="button"
              aria-expanded={activePanel === 'password'}
              aria-controls="shorten-options-drawer"
              onClick={() => togglePanel('password')}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${
                activePanel === 'password'
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
              }`}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Sandi</span>
              {password ? (
                <span
                  className={`h-2 w-2 rounded-full ${
                    passwordValid ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              ) : null}
            </button>

            <button
              type="button"
              aria-expanded={activePanel === 'utm'}
              aria-controls="shorten-options-drawer"
              onClick={() => togglePanel('utm')}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${
                activePanel === 'utm'
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>{utmCount > 0 ? `UTM · ${utmCount}` : 'UTM'}</span>
            </button>
          </div>

          {/* Unified Collapsible Drawer */}
          <div
            id="shorten-options-drawer"
            className={`rks-collapse w-full ${activePanel ? 'is-open' : ''}`}
            aria-hidden={!activePanel}
            inert={!activePanel}
          >
            <div className="rks-collapse-inner">
              <div className="mt-3 w-full">
                {activePanel === 'alias' ? (
                  <div className="rks-glass-chip rounded-2xl p-3.5">
                    <div className="rks-alias-shell flex items-center overflow-hidden rounded-full border border-zinc-300 bg-white pr-3">
                      <span className="flex min-h-11 shrink-0 items-center border-r border-zinc-200 bg-zinc-50 px-3.5 text-sm text-zinc-600 select-none">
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
                        className="min-h-11 w-full min-w-0 bg-transparent px-3 text-sm text-zinc-950 placeholder:text-zinc-500 focus:outline-none sm:text-base"
                      />
                      {aliasValue ? (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            aliasIsValid
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-rose-50 text-rose-800'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              aliasIsValid ? 'bg-emerald-700' : 'bg-rose-700'
                            }`}
                          />
                          <span>{aliasIsValid ? 'format ok' : 'cek format'}</span>
                        </span>
                      ) : null}
                    </div>
                    <p
                      id="alias-helper"
                      className="mt-2.5 px-1 text-center text-sm leading-relaxed text-zinc-600"
                    >
                      3-32 karakter: huruf, angka, tanda hubung (-), atau garis bawah (_). Kosongkan
                      untuk kode acak 5 karakter.
                    </p>
                  </div>
                ) : null}

                {activePanel === 'expiry' ? (
                  <div className="rks-glass-chip rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {EXPIRY_OPTIONS.map((option) => {
                        const selected = expiresIn === option.value;
                        return (
                          <button
                            key={option.value || 'never'}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setExpiresIn(option.value)}
                            className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition ${
                              selected
                                ? 'border-zinc-950 bg-zinc-950 text-white'
                                : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2.5 text-center text-sm text-zinc-600">
                      Setelah masa berlaku habis, tautan otomatis berhenti mengarah ke halaman tujuan.
                    </p>
                  </div>
                ) : null}

                {activePanel === 'password' ? (
                  <div className="rks-glass-chip rounded-2xl p-4">
                    <div className="flex items-center overflow-hidden rounded-full border border-zinc-300 bg-white pr-2">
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
                        className="min-h-11 w-full min-w-0 bg-transparent px-4 text-sm text-zinc-950 placeholder:text-zinc-500 focus:outline-none sm:text-base"
                      />
                      {password ? (
                        <span
                          className={`mr-1.5 inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            passwordValid
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-rose-50 text-rose-800'
                          }`}
                        >
                          {passwordValid ? 'siap' : 'min 4'}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <p className="mt-2.5 text-center text-sm text-zinc-600">
                      Pengunjung harus memasukkan kata sandi ini sebelum diarahkan ke URL tujuan.
                    </p>
                  </div>
                ) : null}

                {activePanel === 'utm' ? (
                  <div className="rks-glass-chip rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {UTM_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setUtm(preset.utm)}
                            className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 transition hover:border-zinc-400"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      {utmCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setUtm(EMPTY_UTM)}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reset
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="utm-source"
                          className="mb-1 block text-xs font-semibold text-zinc-700"
                        >
                          utm_source
                        </label>
                        <input
                          id="utm-source"
                          type="text"
                          value={utm.source}
                          onChange={(e) => setUtm((p) => ({...p, source: e.target.value}))}
                          placeholder="instagram, tiktok, wa"
                          className="min-h-10 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="utm-medium"
                          className="mb-1 block text-xs font-semibold text-zinc-700"
                        >
                          utm_medium
                        </label>
                        <input
                          id="utm-medium"
                          type="text"
                          value={utm.medium}
                          onChange={(e) => setUtm((p) => ({...p, medium: e.target.value}))}
                          placeholder="social, chat, email"
                          className="min-h-10 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="utm-campaign"
                          className="mb-1 block text-xs font-semibold text-zinc-700"
                        >
                          utm_campaign
                        </label>
                        <input
                          id="utm-campaign"
                          type="text"
                          value={utm.campaign}
                          onChange={(e) => setUtm((p) => ({...p, campaign: e.target.value}))}
                          placeholder="promo-lebaran"
                          className="min-h-10 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="utm-content"
                          className="mb-1 block text-xs font-semibold text-zinc-700"
                        >
                          utm_content
                        </label>
                        <input
                          id="utm-content"
                          type="text"
                          value={utm.content}
                          onChange={(e) => setUtm((p) => ({...p, content: e.target.value}))}
                          placeholder="tombol-atas (opsional)"
                          className="min-h-10 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                    </div>

                    {mergedPreviewUrl && utmCount > 0 ? (
                      <p className="mt-3 truncate rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-700">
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
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-center text-sm font-medium text-rose-800"
          >
            {error}
          </p>
        ) : null}
      </div>

      <HeroExample />
    </>
  );
}
