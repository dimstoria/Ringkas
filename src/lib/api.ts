export interface ShortenResponse {
  ok: true;
  code: string;
  originalUrl: string;
  shortUrl: string;
  expiresAt?: string | null;
  hasPassword?: boolean;
}

export interface ShortenOptions {
  customCode?: string;
  expiresIn?: string;
  password?: string;
}

export interface ShortenErrorResponse {
  ok: false;
  error: string;
}

export interface LinkStatsResponse {
  ok: true;
  code: string;
  clicks: number;
  createdAt?: string;
  status?: 'active' | 'expired' | 'disabled';
  expiresAt?: string | null;
  hasPassword?: boolean;
}

const NETWORK_ERROR_MESSAGE =
  'Belum berhasil membuat link karena kendala koneksi atau server. Silakan coba lagi.';

export async function shortenUrl(
  url: string,
  customCodeOrOptions?: string | ShortenOptions,
): Promise<ShortenResponse> {
  const options: ShortenOptions =
    typeof customCodeOrOptions === 'string'
      ? {customCode: customCodeOrOptions}
      : (customCodeOrOptions ?? {});

  let res: Response;
  try {
    res = await fetch('/api/shorten', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        url,
        customCode: options.customCode || undefined,
        expiresIn: options.expiresIn || undefined,
        password: options.password || undefined,
      }),
    });
  } catch {
    throw new Error(NETWORK_ERROR_MESSAGE);
  }

  let data: ShortenResponse | ShortenErrorResponse | null = null;
  try {
    data = (await res.json()) as ShortenResponse | ShortenErrorResponse;
  } catch {
    throw new Error(NETWORK_ERROR_MESSAGE);
  }

  if (!res.ok || !data || !data.ok) {
    if (res.status >= 500) {
      throw new Error(NETWORK_ERROR_MESSAGE);
    }
    throw new Error((data && 'error' in data && data.error) || NETWORK_ERROR_MESSAGE);
  }
  return data;
}

export async function fetchLinkStats(code: string): Promise<LinkStatsResponse | null> {
  try {
    const res = await fetch(`/api/stats?code=${encodeURIComponent(code)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LinkStatsResponse | {ok?: false};
    if (!data || data.ok !== true || typeof data.clicks !== 'number') {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export async function fetchLinkStatsDetail(
  code: string,
): Promise<{ok: true; data: LinkStatsResponse} | {ok: false; error: string; status: number}> {
  try {
    const res = await fetch(`/api/stats?code=${encodeURIComponent(code)}&detail=1`, {
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => null)) as
      | LinkStatsResponse
      | ShortenErrorResponse
      | null;
    if (!res.ok || !data || !data.ok) {
      const errorMsg =
        data && 'error' in data && typeof data.error === 'string'
          ? data.error
          : res.status === 404
            ? 'Tautan tidak ditemukan.'
            : 'Gagal memuat statistik tautan.';
      return {ok: false, error: errorMsg, status: res.status};
    }
    return {ok: true, data};
  } catch {
    return {
      ok: false,
      error: 'Tidak dapat terhubung ke server. Periksa koneksi internetmu.',
      status: 0,
    };
  }
}
