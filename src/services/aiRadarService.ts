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
    cached = { data, expiresAt: Date.now() + CACHE_TTL_MS };
    return data;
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