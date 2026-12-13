export interface UtmParams {
  source: string;
  medium: string;
  campaign: string;
  content: string;
}

export const EMPTY_UTM: UtmParams = {
  source: '',
  medium: '',
  campaign: '',
  content: '',
};

export interface UtmPreset {
  id: string;
  label: string;
  utm: UtmParams;
}

export const UTM_PRESETS: readonly UtmPreset[] = [
  {
    id: 'instagram',
    label: 'Instagram Bio',
    utm: {source: 'instagram', medium: 'social', campaign: 'bio', content: ''},
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    utm: {source: 'tiktok', medium: 'social', campaign: 'profil', content: ''},
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    utm: {source: 'whatsapp', medium: 'chat', campaign: 'broadcast', content: ''},
  },
  {
    id: 'newsletter',
    label: 'Newsletter',
    utm: {source: 'newsletter', medium: 'email', campaign: 'edisi', content: ''},
  },
];

export function countActiveUtm(utm: UtmParams): number {
  let count = 0;
  if (utm.source.trim()) count += 1;
  if (utm.medium.trim()) count += 1;
  if (utm.campaign.trim()) count += 1;
  if (utm.content.trim()) count += 1;
  return count;
}

export function appendUtmParams(rawUrl: string, utm: UtmParams): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || countActiveUtm(utm) === 0) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return trimmed;
    if (utm.source.trim()) parsed.searchParams.set('utm_source', utm.source.trim());
    if (utm.medium.trim()) parsed.searchParams.set('utm_medium', utm.medium.trim());
    if (utm.campaign.trim()) parsed.searchParams.set('utm_campaign', utm.campaign.trim());
    if (utm.content.trim()) parsed.searchParams.set('utm_content', utm.content.trim());
    return parsed.toString();
  } catch {
    return trimmed;
  }
}
