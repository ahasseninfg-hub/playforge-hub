import type { ExternalGame } from '../types';
import type { PcCatalogEntry } from '../types/catalogs';
import { optionalControlsToBindings, readOptionalGameDetails } from '../utils/gameDetails';

const WEB_CATALOG_URL = '/data/web-games.json';
const PC_CATALOG_URL = '/data/pc-games.json';
let webCache: ExternalGame[] | null = null;
let webRequest: Promise<ExternalGame[]> | null = null;
let pcCache: PcCatalogEntry[] | null = null;
let pcRequest: Promise<PcCatalogEntry[]> | null = null;

function safeHttps(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048 || /<\/?iframe|javascript:|data:/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443');
  } catch {
    return false;
  }
}

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'object' || entry === null || Array.isArray(entry))) {
    throw new Error('The game catalog has an invalid format.');
  }
  return value as Record<string, unknown>[];
}

function requireText(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Catalog field ${key} is missing.`);
  return value.trim();
}

async function fetchCatalog(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('The game catalog is temporarily unavailable.');
  return response.json() as Promise<unknown>;
}

function parseWebCatalog(value: unknown): ExternalGame[] {
  const entries = records(value).map((record) => {
    const externalUrl = requireText(record, 'external_url');
    const coverUrl = requireText(record, 'cover_url');
    if (!safeHttps(externalUrl) || !safeHttps(coverUrl)) throw new Error('A Web catalog URL is not safe HTTPS.');
    const titleEn = requireText(record, 'title_en');
    const titleAr = requireText(record, 'title_ar');
    const summaryEn = requireText(record, 'summary_en');
    const summaryAr = requireText(record, 'summary_ar');
    const slug = requireText(record, 'slug');
    const genre = requireText(record, 'genre');
    const tags = Array.isArray(record.tags) ? record.tags.filter((tag): tag is string => typeof tag === 'string') : [];
    const createdAt = typeof record.created_at === 'string' ? record.created_at : new Date(0).toISOString();
    const details = readOptionalGameDetails(record);
    return {
      id: requireText(record, 'id'), slug, title_en: titleEn, title_ar: titleAr,
      summary_en: summaryEn, summary_ar: summaryAr,
      guide_en: typeof record.guide_en === 'string' ? record.guide_en : summaryEn,
      guide_ar: typeof record.guide_ar === 'string' ? record.guide_ar : summaryAr,
      tips_en: Array.isArray(record.tips_en) ? record.tips_en.filter((tip): tip is string => typeof tip === 'string') : [],
      tips_ar: Array.isArray(record.tips_ar) ? record.tips_ar.filter((tip): tip is string => typeof tip === 'string') : [],
      controls_json: Array.isArray(record.controls_json) ? record.controls_json as ExternalGame['controls_json'] : optionalControlsToBindings(details.controls),
      controls: details.controls,
      external_url: externalUrl,
      platform: 'Web', genre,
      genres: Array.isArray(record.genres) ? record.genres.filter((item): item is string => typeof item === 'string') : [genre],
      ...(details.difficulty ? { difficulty: details.difficulty } : {}),
      ...(details.estimated_duration ? { estimated_duration: details.estimated_duration, playtime_label: details.estimated_duration } : {}),
      cover_url: coverUrl,
      screenshots: Array.isArray(record.screenshots) ? record.screenshots.filter((image): image is string => typeof image === 'string' && safeHttps(image)) : [coverUrl],
      tags, created_at: createdAt, playMode: 'external', category: 'browser', allow_iframe: false,
      embeddable: false, rating: typeof record.rating === 'number' ? record.rating : 4.5,
      releaseYear: typeof record.releaseYear === 'string' ? record.releaseYear : '',
      featured: record.featured === true,
      hidden: record.hidden === true,
    } satisfies ExternalGame;
  });
  if (new Set(entries.map(({ id }) => id)).size !== entries.length || new Set(entries.map(({ slug }) => slug)).size !== entries.length) {
    throw new Error('The Web catalog contains duplicate IDs or slugs.');
  }
  return entries;
}

function parsePcCatalog(value: unknown): PcCatalogEntry[] {
  const entries = records(value).map((record) => {
    const officialUrl = requireText(record, 'officialUrl');
    const coverUrl = requireText(record, 'coverUrl');
    if (!safeHttps(officialUrl) || !safeHttps(coverUrl)) throw new Error('A PC catalog URL is not safe HTTPS.');
    const pricing = record.pricing;
    if (pricing !== 'free' && pricing !== 'paid' && pricing !== 'freemium') throw new Error('PC catalog pricing is invalid.');
    const source = record.source;
    if (source !== 'curated' && source !== 'steam' && source !== 'freetogame') throw new Error('PC catalog source is invalid.');
    return {
      id: requireText(record, 'id'), slug: requireText(record, 'slug'),
      title_en: requireText(record, 'title_en'), title_ar: requireText(record, 'title_ar'),
      summary_en: requireText(record, 'summary_en'), summary_ar: requireText(record, 'summary_ar'),
      genre: requireText(record, 'genre'),
      tags: Array.isArray(record.tags) ? record.tags.filter((tag): tag is string => typeof tag === 'string') : [],
      pricing, publisher: typeof record.publisher === 'string' ? record.publisher : '',
      developer: typeof record.developer === 'string' ? record.developer : '',
      releaseYear: typeof record.releaseYear === 'string' ? record.releaseYear : '',
      ...(typeof record.steamAppId === 'string' && /^\d{1,12}$/.test(record.steamAppId) ? { steamAppId: record.steamAppId } : {}),
      officialUrl, coverUrl,
      ...(typeof record.rating === 'number' && Number.isFinite(record.rating) ? { rating: record.rating } : {}),
      source,
    } satisfies PcCatalogEntry;
  });
  if (new Set(entries.map(({ id }) => id)).size !== entries.length || new Set(entries.map(({ slug }) => slug)).size !== entries.length) {
    throw new Error('The PC catalog contains duplicate IDs or slugs.');
  }
  return entries;
}

export function getWebArcadeCatalog(forceRefresh = false): Promise<ExternalGame[]> {
  if (!forceRefresh && webCache) return Promise.resolve(webCache);
  if (!forceRefresh && webRequest) return webRequest;
  const request = fetchCatalog(WEB_CATALOG_URL).then(parseWebCatalog).then((games) => (webCache = games));
  webRequest = request;
  return request.finally(() => { if (webRequest === request) webRequest = null; });
}

export function getPcGameCatalog(forceRefresh = false): Promise<PcCatalogEntry[]> {
  if (!forceRefresh && pcCache) return Promise.resolve(pcCache);
  if (!forceRefresh && pcRequest) return pcRequest;
  const request = fetchCatalog(PC_CATALOG_URL).then(parsePcCatalog).then((games) => (pcCache = games));
  pcRequest = request;
  return request.finally(() => { if (pcRequest === request) pcRequest = null; });
}

export function clearCatalogCaches(): void {
  webCache = null;
  webRequest = null;
  pcCache = null;
  pcRequest = null;
}