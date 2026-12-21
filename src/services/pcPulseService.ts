export type PcPulseMode = 'deals' | 'news' | 'both';
export type PcPulseSourceMode = 'live' | 'fallback' | 'error';

export interface PcPulseDeal {
  dealId: string;
  title: string;
  storeId: string;
  storeName: string;
  salePrice: number | null;
  normalPrice: number | null;
  savingsPercent: number | null;
  dealRating: number | null;
  steamRatingPercent: number | null;
  steamAppId: string | null;
  thumb: string;
  dealUrl: string;
  isFallback?: boolean;
}

export interface SteamUpdate {
  id: string;
  appId: string;
  gameTitle: string;
  title: string;
  excerpt: string;
  publishedAt: string | null;
  feedType?: number;
  url: string;
  image: string;
}

export interface PcPulseSection<T> {
  sourceMode: PcPulseSourceMode;
  items: T[];
}

export interface PcPulseData {
  updatedAt: string;
  deals?: PcPulseSection<PcPulseDeal>;
  news?: PcPulseSection<SteamUpdate> & { appId?: string };
}

export interface PcPulseRequestOptions {
  mode: PcPulseMode;
  appId?: string;
  gameTitle?: string;
  storeId?: string;
  upperPrice?: number;
  title?: string;
}

export type PcDealSort = 'rating' | 'savings' | 'price';

const CACHE_TTL_MS = 15 * 60 * 1000;
const responseCache = new Map<string, { expiresAt: number; data: PcPulseData }>();
const inFlight = new Map<string, Promise<PcPulseData>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSourceMode(value: unknown): value is PcPulseSourceMode {
  return value === 'live' || value === 'fallback' || value === 'error';
}

function safeHttpsUrl(value: unknown, allowedHosts: readonly string[]): string {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return '';
    const hostAllowed = allowedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
    return hostAllowed ? url.href : '';
  } catch {
    return '';
  }
}

function parseDeal(value: unknown): PcPulseDeal | null {
  if (!isRecord(value) || typeof value.dealId !== 'string' || typeof value.title !== 'string') return null;
  const dealUrl = value.isFallback === true
    ? safeHttpsUrl(value.dealUrl, ['store.steampowered.com'])
    : safeHttpsUrl(value.dealUrl, ['cheapshark.com']);
  const thumb = safeHttpsUrl(value.thumb, ['steamstatic.com', 'steamcommunity.com', 'cheapshark.com']);
  if (!dealUrl || !thumb || !/^\d{1,6}$/.test(String(value.storeId)) || typeof value.storeName !== 'string') return null;
  const numericOrNull = (number: unknown): number | null => typeof number === 'number' && Number.isFinite(number) ? number : null;
  return {
    dealId: value.dealId,
    title: value.title.slice(0, 180),
    storeId: String(value.storeId),
    storeName: value.storeName.slice(0, 80),
    salePrice: numericOrNull(value.salePrice),
    normalPrice: numericOrNull(value.normalPrice),
    savingsPercent: numericOrNull(value.savingsPercent),
    dealRating: numericOrNull(value.dealRating),
    steamRatingPercent: numericOrNull(value.steamRatingPercent),
    steamAppId: typeof value.steamAppId === 'string' && /^\d{1,12}$/.test(value.steamAppId) ? value.steamAppId : null,
    thumb,
    dealUrl,
    ...(value.isFallback === true ? { isFallback: true } : {}),
  };
}

function parseSteamUpdate(value: unknown): SteamUpdate | null {
  if (!isRecord(value)) return null;
  const url = safeHttpsUrl(value.url, ['steamcommunity.com', 'steampowered.com']);
  const image = safeHttpsUrl(value.image, ['steamstatic.com', 'steamcommunity.com']);
  if (!url || !image || typeof value.id !== 'string' || typeof value.appId !== 'string' || !/^\d{1,12}$/.test(value.appId)
    || typeof value.title !== 'string' || typeof value.gameTitle !== 'string') return null;
  return {
    id: value.id.slice(0, 100),
    appId: value.appId,
    gameTitle: value.gameTitle.slice(0, 120),
    title: value.title.slice(0, 180),
    excerpt: typeof value.excerpt === 'string' ? value.excerpt.slice(0, 320) : '',
    publishedAt: typeof value.publishedAt === 'string' && Number.isFinite(Date.parse(value.publishedAt)) ? value.publishedAt : null,
    ...(typeof value.feedType === 'number' ? { feedType: value.feedType } : {}),
    url,
    image,
  };
}

function parseSection<T>(value: unknown, parser: (item: unknown) => T | null): PcPulseSection<T> | null {
  if (!isRecord(value) || !isSourceMode(value.sourceMode) || !Array.isArray(value.items)) return null;
  return { sourceMode: value.sourceMode, items: value.items.flatMap((item) => {
    const parsed = parser(item);
    return parsed ? [parsed] : [];
  }) };
}

function makeRequestUrl(options: PcPulseRequestOptions): string {
  const params = new URLSearchParams({ mode: options.mode });
  if (options.appId) params.set('appid', options.appId);
  if (options.gameTitle) params.set('gameTitle', options.gameTitle);
  if (options.storeId) params.set('storeID', options.storeId);
  if (options.upperPrice !== undefined) params.set('upperPrice', String(options.upperPrice));
  if (options.title) params.set('title', options.title);
  return `/api/pc-pulse?${params.toString()}`;
}

function parsePayload(value: unknown, mode: PcPulseMode): PcPulseData {
  if (!isRecord(value) || typeof value.updatedAt !== 'string') throw new Error('PC Pulse data is unavailable.');
  const payload: PcPulseData = { updatedAt: value.updatedAt };
  if (mode === 'deals' || mode === 'both') {
    const deals = parseSection(value.deals, parseDeal);
    if (!deals) throw new Error('PC deal data is unavailable.');
    payload.deals = deals;
  }
  if (mode === 'news' || mode === 'both') {
    const news = parseSection(value.news, parseSteamUpdate);
    if (!news) throw new Error('Steam news data is unavailable.');
    payload.news = { ...news, ...(typeof value.news === 'object' && value.news !== null && 'appId' in value.news && typeof value.news.appId === 'string' ? { appId: value.news.appId } : {}) };
  }
  return payload;
}

export function filterPcDeals(
  deals: readonly PcPulseDeal[],
  filters: { query?: string; storeId?: string; maxPrice?: number | null; sort?: PcDealSort } = {},
): PcPulseDeal[] {
  const query = filters.query?.trim().toLocaleLowerCase('en-US') ?? '';
  const filtered = deals.filter((deal) => {
    if (filters.storeId && deal.storeId !== filters.storeId) return false;
    if (query && !deal.title.toLocaleLowerCase('en-US').includes(query)) return false;
    if (filters.maxPrice !== undefined && filters.maxPrice !== null
      && (deal.salePrice === null || deal.salePrice >= filters.maxPrice)) return false;
    return true;
  });
  return filtered.sort((a, b) => {
    if (filters.sort === 'price') return (a.salePrice ?? Number.POSITIVE_INFINITY) - (b.salePrice ?? Number.POSITIVE_INFINITY);
    if (filters.sort === 'savings') return (b.savingsPercent ?? -1) - (a.savingsPercent ?? -1);
    return (b.dealRating ?? -1) - (a.dealRating ?? -1) || (b.savingsPercent ?? -1) - (a.savingsPercent ?? -1);
  });
}

export async function getPcPulseData(options: PcPulseRequestOptions, forceRefresh = false): Promise<PcPulseData> {
  const requestUrl = makeRequestUrl(options);
  const cacheKey = requestUrl;
  const cached = responseCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.data;
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey)!;

  const request = (async () => {
    const response = await fetch(requestUrl, { headers: { Accept: 'application/json' } });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('PC Pulse data is temporarily unavailable.');
    }
    if (!response.ok) throw new Error('PC Pulse data is temporarily unavailable.');
    const data = parsePayload(payload, options.mode);
    responseCache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  })();
  inFlight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    if (inFlight.get(cacheKey) === request) inFlight.delete(cacheKey);
  }
}

export function clearPcPulseDataCache(): void {
  responseCache.clear();
  inFlight.clear();
}