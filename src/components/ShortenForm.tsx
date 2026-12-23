import {ArrowRight, Clipboard, Eye, EyeOff, Loader2} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {shortenUrl} from '../lib/api.js';
import type {FormActivity} from '../lib/cat-mood.js';
import type {HistoryItem} from '../lib/history.js';
import {
  formatDisplayShortUrl,
  getCurrentOrigin,
  isValidClientAlias,
  isValidClientUrl,
  validateShortenInput,
} from '../lib/links.js';
import {appendUtmParams, countActiveUtm, EMPTY_UTM, UTM_PRESETS, type UtmParams} from '../lib/utm.js';
import {LinkResult} from './LinkResult.js';

export interface PrefillAliasRequest {
  value: string;
  nonce: number;
}

type FormOption = 'alias' | 'expiry' | 'password' | 'utm';

interface ShortenFormProps {
  onLinkCreated: (item: HistoryItem) => void;
  onClicksUpdated?: (code: string, clicks: number) => void;
  prefillAlias?: PrefillAliasRequest | null;
  /** Bertambah setiap kali "Buat link" di menu diklik. */
  newLinkNonce?: number;
  onNotify?: (message: string) => void;
  onActivity?: (activity: FormActivity) => void;
}

const EXPIRY_OPTIONS = [
  {value: '', label: 'Selamanya'},
  {value: '1h', label: '1 jam'},
  {value: '24h', label: '24 jam'},
  {value: '7d', label: '7 hari'},
  {value: '30d', label: '30 hari'},
] as const;

const UTM_FIELDS = [
  {key: 'source', label: 'Sumber', placeholder: 'instagram'},
  {key: 'medium', label: 'Media', placeholder: 'social'},
  {key: 'campaign', label: 'Kampanye', placeholder: 'promo-lebaran'},
  {key: 'content', label: 'Konten', placeholder: 'tombol-atas'},
] as const;

export function ShortenForm({
  onLinkCreated,
  onClicksUpdated,
  prefillAlias,
  newLinkNonce = 0,
  onNotify,
  onActivity,
}: ShortenFormProps) {
  const [url, setUrl] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [expiresIn, setExpiresIn] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [utm, setUtm] = useState<UtmParams>(EMPTY_UTM);
  const [activePanel, setActivePanel] = useState<FormOption | null>(null);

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
    // Hanya saat hasil sedang tampil, supaya isian yang belum dikirim tidak hilang.
    if (newLinkNonce > 0 && result) startNewLink();
  }, [newLinkNonce]);

  const activity: FormActivity = result
    ? 'done'
    : error
      ? 'error'
      : activePanel === 'password' && showPassword
        ? 'password-shown'
        : (activePanel ?? (url.trim() ? 'typing' : 'idle'));
  useEffect(() => {
    onActivity?.(activity);
  }, [activity, onActivity]);

  const aliasValue = customCode.trim();
  const aliasIsValid = aliasValue.length > 0 && isValidClientAlias(aliasValue);
  const passwordValid = password.length === 0 || (password.length >= 4 && password.length <= 64);
  const utmCount = countActiveUtm(utm);
  const mergedPreviewUrl = isValidClientUrl(url.trim()) ? appendUtmParams(url.trim(), utm) : '';
  const displayOrigin = formatDisplayShortUrl(getCurrentOrigin());

  function togglePanel(panel: FormOption) {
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

  if (result) {
    return (
      <LinkResult
        key={result.code}
        link={result}
        onCreateAnother={startNewLink}
        onClicksUpdated={onClicksUpdated}
        onNotify={onNotify}
      />
    );
  }

  const options: readonly {id: FormOption; label: string; value: string; bad?: boolean}[] = [
    {
      id: 'alias',
      label: 'Alias',
      value: aliasValue ? `/${aliasValue}` : 'Acak',
      bad: Boolean(aliasValue) && !aliasIsValid,
    },
    {
      id: 'expiry',
      label: 'Berlaku',
      value: EXPIRY_OPTIONS.find((item) => item.value === expiresIn)?.label ?? 'Selamanya',
    },
    {
      id: 'password',
      label: 'Sandi',
      value: password ? (passwordValid ? 'Terpasang' : 'Kurang panjang') : 'Tanpa sandi',
      bad: !passwordValid,
    },
    {id: 'utm', label: 'Label UTM', value: utmCount > 0 ? `${utmCount} label` : 'Kosong'},
  ];

  return (
    <div className="p-2 sm:p-3">
      <p className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </p>

      <form onSubmit={handleSubmit} noValidate aria-busy={loading}>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="field flex min-w-0 flex-1 items-center">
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
              placeholder="Tempel link panjang di sini"
              className="min-h-16 min-w-0 flex-1 bg-transparent pl-5 text-lg text-ellipsis placeholder:text-soft focus:outline-none sm:text-xl"
            />
            {!url.trim() ? (
              <button
                type="button"
                onClick={() => void handlePasteFromClipboard()}
                aria-label="Tempel dari papan klip"
                title="Tempel dari papan klip"
                className="mr-2 inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[14px] hover:bg-white"
              >
                <Clipboard className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}
          </div>
          <button type="submit" disabled={loading} className="btn btn-ink min-h-16 px-8 text-lg">
            {loading ? 'Sebentar' : 'Ringkas'}
            {loading ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight aria-hidden="true" />
            )}
          </button>
        </div>

        {error ? (
          <p id="shorten-error" role="alert" className="notice-error mt-2">
            {error}
          </p>
        ) : null}

        <div className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-expanded={activePanel === option.id}
              aria-controls="shorten-options-drawer"
              onClick={() => togglePanel(option.id)}
              className="min-w-0 cursor-pointer rounded-[18px] px-4 py-2.5 text-left transition-colors hover:bg-cream aria-expanded:bg-ink aria-expanded:text-white"
            >
              <span className="block text-sm opacity-75">{option.label}</span>
              <span
                className={`block truncate font-semibold ${
                  option.bad && activePanel !== option.id ? 'text-rose-800' : ''
                }`}
              >
                {option.value}
              </span>
            </button>
          ))}
        </div>

        <div
          id="shorten-options-drawer"
          className={`rks-collapse ${activePanel ? 'is-open' : ''}`}
          aria-hidden={!activePanel}
          inert={!activePanel}
        >
          <div className="overflow-hidden">
            <div className="mt-2 rounded-[20px] bg-cream p-4">
              {activePanel === 'alias' ? (
                <>
                  <div className="field is-on-cream flex items-center">
                    <span className="shrink-0 pl-4 text-soft select-none">{displayOrigin}/</span>
                    <label htmlFor="alias-input" className="sr-only">
                      Nama alias
                    </label>
                    <input
                      id="alias-input"
                      type="text"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={32}
                      value={customCode}
                      onChange={(event) => setCustomCode(event.target.value)}
                      placeholder="promo-kamu"
                      aria-invalid={Boolean(aliasValue && !aliasIsValid)}
                      aria-describedby="alias-helper"
                      className="min-h-13 w-full min-w-0 bg-transparent pr-4 font-semibold placeholder:font-normal placeholder:text-soft focus:outline-none"
                    />
                  </div>
                  <p
                    id="alias-helper"
                    className={`mt-2.5 text-sm ${
                      aliasValue && !aliasIsValid ? 'font-semibold text-rose-800' : 'text-soft'
                    }`}
                  >
                    3-32 karakter: huruf, angka, tanda - atau _. Kosongkan untuk kode acak.
                  </p>
                </>
              ) : null}

              {activePanel === 'expiry' ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {EXPIRY_OPTIONS.map((option) => (
                      <button
                        key={option.value || 'never'}
                        type="button"
                        aria-pressed={expiresIn === option.value}
                        onClick={() => setExpiresIn(option.value)}
                        className="btn btn-paper"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2.5 text-sm text-soft">
                    Setelah lewat, link berhenti mengarah ke tujuan.
                  </p>
                </>
              ) : null}

              {activePanel === 'password' ? (
                <>
                  <div className="field is-on-cream flex items-center pr-1.5">
                    <label htmlFor="link-password-input" className="sr-only">
                      Kata sandi link
                    </label>
                    <input
                      id="link-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={64}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Minimal 4 karakter"
                      aria-invalid={!passwordValid}
                      aria-describedby="password-helper"
                      className="min-h-13 w-full min-w-0 bg-transparent pl-4 font-semibold placeholder:font-normal placeholder:text-soft focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] hover:bg-cream"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p id="password-helper" className="mt-2.5 text-sm text-soft">
                    Pengunjung harus memasukkannya sebelum sampai ke tujuan.
                  </p>
                </>
              ) : null}

              {activePanel === 'utm' ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {UTM_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={UTM_FIELDS.every(({key}) => utm[key] === preset.utm[key])}
                        onClick={() => setUtm(preset.utm)}
                        className="btn btn-paper"
                      >
                        {preset.label}
                      </button>
                    ))}
                    {utmCount > 0 ? (
                      <button type="button" onClick={() => setUtm(EMPTY_UTM)} className="btn">
                        Kosongkan
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {UTM_FIELDS.map((field) => (
                      <label key={field.key} className="block text-sm text-soft">
                        {field.label}
                        <input
                          type="text"
                          autoCapitalize="none"
                          value={utm[field.key]}
                          onChange={(event) =>
                            setUtm((prev) => ({...prev, [field.key]: event.target.value}))
                          }
                          placeholder={field.placeholder}
                          className="field is-on-cream mt-1 min-h-11 w-full px-3.5 text-base font-semibold text-ink placeholder:font-normal"
                        />
                      </label>
                    ))}
                  </div>
                  {mergedPreviewUrl && utmCount > 0 ? (
                    <p className="mt-3 text-sm break-all text-soft">{mergedPreviewUrl}</p>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
