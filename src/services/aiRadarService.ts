export type AiRadarTab = 'news' | 'offers' | 'student-pack';
export type AiNewsCategory = 'models' | 'gamedev_ai' | 'dev_tools' | 'open_source';
export type AiOfferCategory = 'coding' | 'models_api' | 'art_audio' | 'hosting';
export type StudentPerkCategory = 'ai_coding' | 'domains_cloud' | 'gamedev_design';

export interface AiRadarNewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  category: AiNewsCategory;
  publishedAt: string | null;
  title_ar?: string;
  summary_ar?: string;
  isPinned?: boolean;
  isEditorial?: boolean;
  coverUrl?: string;
}

export interface AiRadarOffer {
  id: string;
  title_en: string;
  title_ar: string;
  provider: string;
  category: AiOfferCategory;
  perk_badge_en: string;
  perk_badge_ar: string;
  summary_en: string;
  summary_ar: string;
  url: string;
  free_forever: boolean;
  promo_code?: string | null;
  expires_at?: string | null;
  is_featured?: boolean;
  source?: 'managed';
}

export interface StudentPackPerk {
  id: string;
  title_en: string;
  title_ar: string;
  provider: string;
  category: StudentPerkCategory;
  summary_en: string;
  summary_ar: string;
  url: string;
  promo_code?: string | null;
  expires_at?: string | null;
  is_featured?: boolean;
}

export interface StudentPackStep {
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
}

export interface AiRadarData {
  fetchedAt: string;
  sourceMode: 'live' | 'fallback';
  news: AiRadarNewsItem[];
  offers: AiRadarOffer[];
  studentPack: {
    url: string;
    perks: StudentPackPerk[];
    activationGuide: StudentPackStep[];
  };
  sources: Record<string, 'ok' | 'error'>;
}

export interface ManualAiRadarContent {
  news: AiRadarNewsItem[];
  offers: AiRadarOffer[];
  studentPerks: StudentPackPerk[];
}

function normalizedNewsUrl(item: AiRadarNewsItem): string {
  try {
    const url = new URL(item.url);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|ref$|source$)/i.test(key)) url.searchParams.delete(key);
    return url.href.replace(/\/$/, '').toLowerCase();
  } catch {
    return item.url.trim().replace(/\/$/, '').toLowerCase();
  }
}

export function mergeManualAiRadarContent(data: AiRadarData, manual: ManualAiRadarContent): AiRadarData {
  const candidates = [...manual.news.filter((item) => item.isPinned), ...data.news, ...manual.news.filter((item) => !item.isPinned)]
    .sort((left, right) => Number(Boolean(right.isPinned)) - Number(Boolean(left.isPinned))
      || (Date.parse(right.publishedAt ?? '') || 0) - (Date.parse(left.publishedAt ?? '') || 0));
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const news = candidates.filter((item) => {
    const urlKey = normalizedNewsUrl(item);
    const titleKey = (item.title_ar || item.title).trim().toLocaleLowerCase();
    if ((urlKey && seenUrls.has(urlKey)) || (titleKey && seenTitles.has(titleKey))) return false;
    if (urlKey) seenUrls.add(urlKey);
    if (titleKey) seenTitles.add(titleKey);
    return true;
  }).slice(0, 40);
  return {
    ...data,
    news,
    offers: [...[...manual.offers].sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))), ...data.offers],
    studentPack: {
      ...data.studentPack,
      perks: [...[...manual.studentPerks].sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))), ...data.studentPack.perks],
    },
  };
}

const CACHE_TTL_MS = 15 * 60 * 1000;
let cached: { expiresAt: number; data: AiRadarData } | null = null;
let pending: Promise<AiRadarData> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRadarData(value: unknown): AiRadarData {
  if (!isRecord(value) || !Array.isArray(value.news) || !Array.isArray(value.offers)
    || !isRecord(value.studentPack) || !Array.isArray(value.studentPack.perks)
    || !Array.isArray(value.studentPack.activationGuide)) {
    throw new Error('AI_RADAR_INVALID_RESPONSE');
  }
  return value as unknown as AiRadarData;
}

export async function getAiRadarData(forceRefresh = false): Promise<AiRadarData> {
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.data;
  if (!forceRefresh && pending) return pending;

  pending = (async () => {
    const response = await fetch('/api/ai-radar', { headers: { Accept: 'application/json' } });
    let payload: unknown;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'AI_RADAR_REQUEST_FAILED';
      throw new Error(message);
    }
    const data = parseRadarData(payload);
    const { fetchPublishedAiContent } = await import('./aiContentService');
    let manual: Awaited<ReturnType<typeof fetchPublishedAiContent>> = { news: [], offers: [], studentPerks: [], migrationMissing: false };
    try { manual = await fetchPublishedAiContent(); } catch { /* Public Radar remains useful when the optional database source is unavailable. */ }
    const withManual = mergeManualAiRadarContent(data, manual);
    cached = { data: withManual, expiresAt: Date.now() + CACHE_TTL_MS };
    return withManual;
  })();

  try {
    return await pending;
  } finally {
    pending = null;
  }
}

export function clearAiRadarDataCache(): void {
  cached = null;
  pending = null;
}