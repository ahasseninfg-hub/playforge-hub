import type { AiNewsCategory, AiRadarNewsItem, AiRadarOffer, StudentPackPerk, StudentPerkCategory } from './aiRadarService';
import { supabase } from './supabaseClient';

export type ManagedAiOfferCategory = 'free_tier' | 'credits' | 'discount' | 'trial' | 'open_source' | 'student';
export type ManagedAiOfferSection = 'offers' | 'student_pack';
export type ManagedAiNewsTag = 'model_release' | 'tools' | 'gaming_ai' | 'industry' | 'tutorial' | 'update';

export interface ManagedAiOffer {
  id: string;
  slug: string;
  target_section: ManagedAiOfferSection;
  provider: string;
  title_ar: string;
  title_en: string;
  summary_ar: string;
  summary_en: string;
  category: ManagedAiOfferCategory;
  badge_ar: string;
  badge_en: string;
  promo_code: string | null;
  official_url: string;
  expires_at: string | null;
  is_featured: boolean;
  is_hidden: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ManagedAiNews {
  id: string;
  slug: string;
  source_name: string;
  title_ar: string;
  title_en: string;
  summary_ar: string;
  summary_en: string;
  body_ar: string | null;
  body_en: string | null;
  tag: ManagedAiNewsTag;
  official_url: string;
  cover_url: string | null;
  published_at: string;
  is_pinned: boolean;
  is_hidden: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type ManagedAiOfferDraft = Omit<ManagedAiOffer, 'id' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at'>;
export type ManagedAiNewsDraft = Omit<ManagedAiNews, 'id' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at'>;

export interface PublishedAiContent {
  news: AiRadarNewsItem[];
  offers: AiRadarOffer[];
  studentPerks: StudentPackPerk[];
  migrationMissing: boolean;
}

const OFFER_CATEGORY_MAP: Record<ManagedAiOfferCategory, AiRadarOffer['category']> = {
  free_tier: 'models_api', credits: 'models_api', discount: 'coding', trial: 'hosting',
  open_source: 'coding', student: 'coding',
};
const PERK_CATEGORY_MAP: Record<ManagedAiOfferCategory, StudentPerkCategory> = {
  free_tier: 'ai_coding', credits: 'ai_coding', discount: 'domains_cloud', trial: 'domains_cloud',
  open_source: 'gamedev_design', student: 'ai_coding',
};
const NEWS_CATEGORY_MAP: Record<ManagedAiNewsTag, AiNewsCategory> = {
  model_release: 'models', tools: 'dev_tools', gaming_ai: 'gamedev_ai', industry: 'models', tutorial: 'dev_tools', update: 'models',
};

export function isSafeAiContentUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443')
      && !/iframe|embed/i.test(`${url.hostname}${url.pathname}`);
  } catch {
    return false;
  }
}

function migrationMissing(error: { code?: string; message?: string }): boolean {
  return error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST204';
}

export function filterPublicManagedAiOffers(rows: ManagedAiOffer[], now = Date.now()): ManagedAiOffer[] {
  return rows.filter((row) => !row.is_hidden && (!row.expires_at || Date.parse(row.expires_at) > now) && isSafeAiContentUrl(row.official_url));
}

export function filterPublicManagedAiNews(rows: ManagedAiNews[]): ManagedAiNews[] {
  return rows.filter((row) => !row.is_hidden && isSafeAiContentUrl(row.official_url));
}

export function mapManagedAiOffer(row: ManagedAiOffer): AiRadarOffer {
  return {
    id: `manual:${row.id}`,
    title_en: row.title_en,
    title_ar: row.title_ar,
    provider: row.provider,
    category: OFFER_CATEGORY_MAP[row.category] as AiRadarOffer['category'],
    perk_badge_en: row.badge_en || (row.expires_at ? 'Limited time' : 'Community pick'),
    perk_badge_ar: row.badge_ar || (row.expires_at ? 'لفترة محدودة' : 'اختيار المجتمع'),
    summary_en: row.summary_en,
    summary_ar: row.summary_ar,
    url: row.official_url,
    free_forever: row.category === 'open_source' || row.category === 'free_tier',
    promo_code: row.promo_code,
    expires_at: row.expires_at,
    is_featured: row.is_featured,
    source: 'managed',
  };
}

export function mapManagedStudentPerk(row: ManagedAiOffer): StudentPackPerk {
  return {
    id: `manual:${row.id}`,
    title_en: row.title_en,
    title_ar: row.title_ar,
    provider: row.provider,
    category: PERK_CATEGORY_MAP[row.category],
    summary_en: row.summary_en,
    summary_ar: row.summary_ar,
    url: row.official_url,
    promo_code: row.promo_code,
    expires_at: row.expires_at,
    is_featured: row.is_featured,
  };
}

export function mapManagedAiNews(row: ManagedAiNews): AiRadarNewsItem {
  return {
    id: `manual:${row.id}`,
    title: row.title_en,
    title_ar: row.title_ar,
    summary: row.summary_en,
    summary_ar: row.summary_ar,
    url: row.official_url,
    source: row.source_name,
    category: NEWS_CATEGORY_MAP[row.tag],
    publishedAt: row.published_at,
    isPinned: row.is_pinned,
    isEditorial: true,
    coverUrl: isSafeAiContentUrl(row.cover_url) ? row.cover_url : undefined,
  };
}

async function getActorId(): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('A signed-in admin session is required.');
  return data.user.id;
}

export async function fetchPublishedAiContent(): Promise<PublishedAiContent> {
  if (!supabase) return { news: [], offers: [], studentPerks: [], migrationMissing: false };
  const [newsResult, offersResult] = await Promise.all([
    supabase.from('managed_ai_news').select('*').eq('is_hidden', false).order('published_at', { ascending: false }),
    supabase.from('managed_ai_offers').select('*').eq('is_hidden', false).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('is_featured', { ascending: false }),
  ]);
  const missing = (newsResult.error && migrationMissing(newsResult.error)) || (offersResult.error && migrationMissing(offersResult.error));
  if (newsResult.error && !migrationMissing(newsResult.error)) throw newsResult.error;
  if (offersResult.error && !migrationMissing(offersResult.error)) throw offersResult.error;
  const newsRows = newsResult.error ? [] : (newsResult.data ?? []) as ManagedAiNews[];
  const offerRows = offersResult.error ? [] : (offersResult.data ?? []) as ManagedAiOffer[];
  return {
    news: filterPublicManagedAiNews(newsRows).map(mapManagedAiNews),
    offers: filterPublicManagedAiOffers(offerRows).filter((row) => row.target_section === 'offers').map(mapManagedAiOffer),
    studentPerks: filterPublicManagedAiOffers(offerRows).filter((row) => row.target_section === 'student_pack').map(mapManagedStudentPerk),
    migrationMissing: Boolean(missing),
  };
}

export async function listManagedAiOffers(): Promise<{ rows: ManagedAiOffer[]; migrationMissing: boolean }> {
  if (!supabase) return { rows: [], migrationMissing: false };
  const { data, error } = await supabase.from('managed_ai_offers').select('*').order('created_at', { ascending: false });
  if (error) return migrationMissing(error) ? { rows: [], migrationMissing: true } : Promise.reject(error);
  return { rows: (data ?? []) as ManagedAiOffer[], migrationMissing: false };
}

export async function listManagedAiNews(): Promise<{ rows: ManagedAiNews[]; migrationMissing: boolean }> {
  if (!supabase) return { rows: [], migrationMissing: false };
  const { data, error } = await supabase.from('managed_ai_news').select('*').order('published_at', { ascending: false });
  if (error) return migrationMissing(error) ? { rows: [], migrationMissing: true } : Promise.reject(error);
  return { rows: (data ?? []) as ManagedAiNews[], migrationMissing: false };
}

function validateDraftUrl(value: string): void {
  if (!isSafeAiContentUrl(value)) throw new Error('Official links must be valid HTTPS URLs.');
}

export async function saveManagedAiOffer(input: ManagedAiOfferDraft, id?: string): Promise<ManagedAiOffer> {
  if (!supabase) throw new Error('Supabase is not configured.');
  validateDraftUrl(input.official_url);
  const actorId = await getActorId();
  const record = { ...input, updated_by: actorId, ...(!id ? { created_by: actorId } : {}) };
  const query = id
    ? supabase.from('managed_ai_offers').update(record).eq('id', id).select('*').single()
    : supabase.from('managed_ai_offers').insert(record).select('*').single();
  const { data, error } = await query;
  if (error) throw error;
  return data as ManagedAiOffer;
}

export async function saveManagedAiNews(input: ManagedAiNewsDraft, id?: string): Promise<ManagedAiNews> {
  if (!supabase) throw new Error('Supabase is not configured.');
  validateDraftUrl(input.official_url);
  if (input.cover_url && !isSafeAiContentUrl(input.cover_url)) throw new Error('Cover image URLs must use HTTPS.');
  const actorId = await getActorId();
  const record = { ...input, updated_by: actorId, ...(!id ? { created_by: actorId } : {}) };
  const query = id
    ? supabase.from('managed_ai_news').update(record).eq('id', id).select('*').single()
    : supabase.from('managed_ai_news').insert(record).select('*').single();
  const { data, error } = await query;
  if (error) throw error;
  return data as ManagedAiNews;
}

export async function deleteManagedAiOffer(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('managed_ai_offers').delete().eq('id', id);
  if (error) throw error;
}

export async function deleteManagedAiNews(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('managed_ai_news').delete().eq('id', id);
  if (error) throw error;
}

export function isAiContentMigrationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return migrationMissing(error as { code?: string; message?: string });
}