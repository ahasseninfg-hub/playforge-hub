interface PcPulseRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface PcPulseResponse {
  setHeader(name: string, value: string): void;
  status(code: number): PcPulseResponse;
  json(body: unknown): void;
}

type UnknownRecord = Record<string, unknown>;
type SourceMode = 'live' | 'fallback' | 'error';

interface PcDeal {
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

interface SteamUpdate {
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

interface PulseSection<T> {
  sourceMode: SourceMode;
  items: T[];
}

interface PcPulsePayload {
  updatedAt: string;
  deals?: PulseSection<PcDeal>;
  news?: PulseSection<SteamUpdate> & { appId?: string };
}

const CACHE_CONTROL = 'public, s-maxage=900, stale-while-revalidate=3600';
const SOURCE_TIMEOUT_MS = 3500;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 40;
const DEALS_ENDPOINT = 'https://www.cheapshark.com/api/1.0/deals';
const STORES_ENDPOINT = 'https://www.cheapshark.com/api/1.0/stores';
const STEAM_NEWS_ENDPOINT = 'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/';
const STEAM_IMAGE_BASE = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps';
const cache = new Map<string, { expiresAt: number; payload: PcPulsePayload }>();
let cachedStores: { expiresAt: number; names: Map<string, string> } | null = null;

const STORE_NAMES: Record<string, string> = {
  '1': 'Steam',
  '2': 'GamersGate',
  '3': 'Green Man Gaming',
  '7': 'GOG',
  '8': 'EA app',
  '11': 'Humble Store',
  '15': 'Fanatical',
  '21': 'WinGameStore',
  '23': 'GameBillet',
  '25': 'Epic Games Store',
  '27': 'Gamesplanet',
  '28': 'Gamesload',
  '29': '2Game',
  '30': 'IndieGala',
};

const GLOBAL_STEAM_GAMES = [
  { appId: '730', title: 'Counter-Strike 2' },
  { appId: '570', title: 'Dota 2' },
  { appId: '1245620', title: 'Elden Ring' },
  { appId: '1091500', title: 'Cyberpunk 2077' },
  { appId: '1086940', title: "Baldur's Gate 3" },
  { appId: '230410', title: 'Warframe' },
  { appId: '1172470', title: 'Apex Legends' },
  { appId: '553850', title: 'Helldivers 2' },
  { appId: '105600', title: 'Terraria' },
  { appId: '413150', title: 'Stardew Valley' },
  { appId: '2694490', title: 'Path of Exile 2' },
  { appId: '2767030', title: 'Marvel Rivals' },
];

const FALLBACK_DEALS: PcDeal[] = [
  {
    dealId: 'fallback-terraria', title: 'Terraria', storeId: '1', storeName: 'Steam',
    salePrice: null, normalPrice: null, savingsPercent: null, dealRating: null, steamRatingPercent: null,
    steamAppId: '105600', thumb: `${STEAM_IMAGE_BASE}/105600/header.jpg`,
    dealUrl: 'https://store.steampowered.com/app/105600/', isFallback: true,
  },
  {
    dealId: 'fallback-stardew-valley', title: 'Stardew Valley', storeId: '1', storeName: 'Steam',
    salePrice: null, normalPrice: null, savingsPercent: null, dealRating: null, steamRatingPercent: null,
    steamAppId: '413150', thumb: `${STEAM_IMAGE_BASE}/413150/header.jpg`,
    dealUrl: 'https://store.steampowered.com/app/413150/', isFallback: true,
  },
  {
    dealId: 'fallback-hades', title: 'Hades', storeId: '1', storeName: 'Steam',
    salePrice: null, normalPrice: null, savingsPercent: null, dealRating: null, steamRatingPercent: null,
    steamAppId: '1145360', thumb: `${STEAM_IMAGE_BASE}/1145360/header.jpg`,
    dealUrl: 'https://store.steampowered.com/app/1145360/', isFallback: true,
  },
];

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstQuery(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function safeText(value: unknown, maximum: number): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maximum);
}

function safeHttpsUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return '';
    return url.href;
  } catch {
    return '';
  }
}

function boundedNumber(value: unknown, minimum: number, maximum: number): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
}

function steamAppId(value: unknown): string | null {
  const raw = safeText(value, 16);
  return /^\d{1,12}$/.test(raw) && Number(raw) > 0 ? String(Number(raw)) : null;
}

export function normalizeCheapSharkDeal(value: unknown, storeNames: ReadonlyMap<string, string> = new Map(Object.entries(STORE_NAMES))): PcDeal | null {
  if (!isRecord(value)) return null;
  const dealId = safeText(value.dealID, 80);
  const title = safeText(value.title, 180);
  const storeId = safeText(value.storeID, 12);
  if (!/^[\w-]{1,80}$/.test(dealId) || !title || !/^\d{1,6}$/.test(storeId)) return null;

  const steamId = steamAppId(value.steamAppID ?? value.steamAppId);
  const salePrice = boundedNumber(value.salePrice, 0, 100000);
  const normalPrice = boundedNumber(value.normalPrice, 0, 100000);
  const savings = boundedNumber(value.savings, 0, 100);
  const dealRating = boundedNumber(value.dealRating, 0, 10);
  const steamRating = boundedNumber(value.steamRatingPercent, 0, 100);
  const thumb = steamId
    ? `${STEAM_IMAGE_BASE}/${steamId}/header.jpg`
    : safeHttpsUrl(value.thumb);
  const dealUrl = `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(dealId)}`;

  return {
    dealId,
    title,
    storeId,
    storeName: storeNames.get(storeId) ?? STORE_NAMES[storeId] ?? 'PC Store',
    salePrice,
    normalPrice,
    savingsPercent: savings === null ? null : Math.round(savings),
    dealRating,
    steamRatingPercent: steamRating === null ? null : Math.round(steamRating),
    steamAppId: steamId,
    thumb,
    dealUrl,
  };
}

function decodeHtmlEntities(value: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code: string) => {
    if (code[0] !== '#') return named[code.toLowerCase()] ?? entity;
    const hex = code[1]?.toLowerCase() === 'x';
    const numeric = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    return Number.isFinite(numeric) && numeric > 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : ' ';
  });
}

export function cleanSteamExcerpt(value: unknown, maximum = 320): string {
  if (typeof value !== 'string') return '';
  const withoutBbcode = value
    .replace(/\[img\][\s\S]*?\[\/img\]/gi, ' ')
    .replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, '$2')
    .replace(/\[url\]([\s\S]*?)\[\/url\]/gi, '$1')
    .replace(/\[\/?(?:h[1-6]|b|i|u|strike|s|list|olist|quote|code|noparse|spoiler|center|left|right|hr|\*)[^\]]*\]/gi, ' ')
    .replace(/\[[^\]]{1,80}\]/g, ' ')
    .replace(/(?:\r?\n|\t)+/g, ' ');
  return decodeHtmlEntities(withoutBbcode)
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximum)
    .trim();
}

function officialSteamUrl(value: unknown): string {
  const safe = safeHttpsUrl(value);
  if (!safe) return '';
  try {
    const url = new URL(safe);
    const host = url.hostname.toLowerCase();
    return host === 'steamcommunity.com' || host.endsWith('.steamcommunity.com') || host === 'store.steampowered.com'
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function publishedAt(value: unknown): string | null {
  const seconds = boundedNumber(value, 1, 10_000_000_000);
  if (seconds === null) return null;
  const date = new Date(seconds * 1000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function mapSteamUpdate(value: unknown, appId: string, gameTitle: string): SteamUpdate | null {
  if (!isRecord(value)) return null;
  const url = officialSteamUrl(value.url);
  const title = cleanSteamExcerpt(value.title, 180);
  if (!url || !title) return null;
  return {
    id: safeText(value.gid, 80) || `${appId}-${title.toLowerCase().replace(/\W+/g, '-')}`,
    appId,
    gameTitle,
    title,
    excerpt: cleanSteamExcerpt(value.contents, 320),
    publishedAt: publishedAt(value.date),
    ...(boundedNumber(value.feed_type, 0, 100) !== null ? { feedType: boundedNumber(value.feed_type, 0, 100)! } : {}),
    url,
    image: `${STEAM_IMAGE_BASE}/${appId}/header.jpg`,
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Upstream returned an unsuccessful status.');
    return await response.json() as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function getStoreNames(): Promise<Map<string, string>> {
  if (cachedStores && cachedStores.expiresAt > Date.now()) return cachedStores.names;
  try {
    const value = await fetchJson(STORES_ENDPOINT);
    if (!Array.isArray(value)) throw new Error('Invalid store list.');
    const names = new Map<string, string>(Object.entries(STORE_NAMES));
    for (const entry of value) {
      if (!isRecord(entry)) continue;
      const id = safeText(entry.storeID, 12);
      const name = safeText(entry.storeName, 80);
      if (/^\d{1,6}$/.test(id) && name && entry.isActive !== 0) names.set(id, name);
    }
    cachedStores = { names, expiresAt: Date.now() + CACHE_TTL_MS };
    return names;
  } catch {
    return new Map(Object.entries(STORE_NAMES));
  }
}

function applyDealFilters(deals: PcDeal[], options: { storeId: string; upperPrice: number | null; title: string }): PcDeal[] {
  const title = options.title.toLocaleLowerCase('en-US');
  return deals.filter((deal) => {
    if (options.storeId && deal.storeId !== options.storeId) return false;
    if (title && !deal.title.toLocaleLowerCase('en-US').includes(title)) return false;
    if (options.upperPrice !== null && (deal.salePrice === null || deal.salePrice > options.upperPrice)) return false;
    return true;
  });
}

async function loadDeals(options: { storeId: string; upperPrice: number | null; title: string }): Promise<PulseSection<PcDeal>> {
  const url = new URL(DEALS_ENDPOINT);
  url.searchParams.set('onSale', '1');
  url.searchParams.set('pageSize', '36');
  url.searchParams.set('sortBy', 'Deal Rating');
  url.searchParams.set('AAA', '0');
  if (options.storeId) url.searchParams.set('storeID', options.storeId);
  if (options.upperPrice !== null) url.searchParams.set('upperPrice', String(options.upperPrice));
  if (options.title) url.searchParams.set('title', options.title);

  const [dealsResult, storesResult] = await Promise.allSettled([fetchJson(url.href), getStoreNames()]);
  if (dealsResult.status === 'fulfilled' && Array.isArray(dealsResult.value)) {
    const storeNames = storesResult.status === 'fulfilled' ? storesResult.value : new Map(Object.entries(STORE_NAMES));
    const deals = dealsResult.value.flatMap((entry) => {
      const deal = normalizeCheapSharkDeal(entry, storeNames);
      return deal ? [deal] : [];
    });
    return { sourceMode: 'live', items: deals };
  }

  const fallback = applyDealFilters(FALLBACK_DEALS, options);
  return { sourceMode: 'fallback', items: fallback };
}

async function fetchSteamAppNews(appId: string, gameTitle: string, limit: number): Promise<SteamUpdate[]> {
  const url = new URL(STEAM_NEWS_ENDPOINT);
  url.searchParams.set('appid', appId);
  url.searchParams.set('count', '5');
  url.searchParams.set('maxlength', '320');
  url.searchParams.set('format', 'json');
  const payload = await fetchJson(url.href);
  if (!isRecord(payload) || !isRecord(payload.appnews) || !Array.isArray(payload.appnews.newsitems)) {
    throw new Error('Invalid Steam announcements response.');
  }
  const allItems = payload.appnews.newsitems.map((item) => mapSteamUpdate(item, appId, gameTitle)).filter((item): item is SteamUpdate => item !== null);
  const official = allItems.filter((item) => officialSteamUrl(item.url));
  const newestFirst = official.sort((a, b) => (Date.parse(b.publishedAt ?? '') || 0) - (Date.parse(a.publishedAt ?? '') || 0));
  const feedTypeOne = newestFirst.filter((item) => item.feedType === 1);
  const otherOfficialItems = newestFirst.filter((item) => item.feedType !== 1);
  return [...feedTypeOne, ...otherOfficialItems].slice(0, limit);
}

async function loadSteamAppNews(appId: string, gameTitle: string): Promise<PulseSection<SteamUpdate> & { appId: string }> {
  try {
    const items = await fetchSteamAppNews(appId, gameTitle || `Steam App ${appId}`, 5);
    return { appId, sourceMode: 'live', items };
  } catch {
    return { appId, sourceMode: 'error', items: [] };
  }
}

async function loadAllSteamNews(): Promise<PulseSection<SteamUpdate>> {
  const settled = await Promise.allSettled(GLOBAL_STEAM_GAMES.map(async ({ appId, title }) => {
    return fetchSteamAppNews(appId, title, 2);
  }));
  const combined = settled.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
  const unique = [...new Map(combined.map((item) => [item.id, item])).values()]
    .sort((a, b) => (Date.parse(b.publishedAt ?? '') || 0) - (Date.parse(a.publishedAt ?? '') || 0))
    .slice(0, 24);
  return { sourceMode: settled.some((result) => result.status === 'fulfilled') ? 'live' : 'error', items: unique };
}

function readCache(key: string): PcPulsePayload | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, hit);
  return hit.payload;
}

function writeCache(key: string, payload: PcPulsePayload): void {
  cache.delete(key);
  cache.set(key, { payload, expiresAt: Date.now() + CACHE_TTL_MS });
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function clearPcPulseCache(): void {
  cache.clear();
  cachedStores = null;
}

export function getPcPulseCacheSize(): number {
  return cache.size;
}

export default async function handler(request: PcPulseRequest, response: PcPulseResponse): Promise<void> {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', CACHE_CONTROL);
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const rawMode = firstQuery(request.query?.mode) || 'both';
  const mode = rawMode === 'both' || rawMode === 'deals' || rawMode === 'news' ? rawMode : null;
  if (!mode) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(400).json({ error: 'INVALID_MODE' });
    return;
  }

  const rawAppId = firstQuery(request.query?.appid);
  const appId = rawAppId && /^\d{1,12}$/.test(rawAppId) && Number(rawAppId) > 0 ? String(Number(rawAppId)) : '';
  if (rawAppId && !appId) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(400).json({ error: 'INVALID_APP_ID' });
    return;
  }

  const rawStoreId = firstQuery(request.query?.storeID);
  const storeId = rawStoreId && /^\d{1,6}$/.test(rawStoreId) ? rawStoreId : '';
  if (rawStoreId && !storeId) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(400).json({ error: 'INVALID_STORE_ID' });
    return;
  }

  const rawUpperPrice = firstQuery(request.query?.upperPrice);
  const upperPrice = rawUpperPrice ? boundedNumber(rawUpperPrice, 0, 1000) : null;
  if (rawUpperPrice && upperPrice === null) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(400).json({ error: 'INVALID_UPPER_PRICE' });
    return;
  }

  const title = safeText(firstQuery(request.query?.title), 100);
  const gameTitle = safeText(firstQuery(request.query?.gameTitle), 120);
  const cacheKey = `${mode}|${appId}|${storeId}|${upperPrice ?? ''}|${title.toLocaleLowerCase('en-US')}|${gameTitle.toLocaleLowerCase('en-US')}`;
  const cached = readCache(cacheKey);
  if (cached) {
    response.status(200).json(cached);
    return;
  }

  const [dealsResult, newsResult] = await Promise.allSettled([
    mode === 'deals' || mode === 'both'
      ? loadDeals({ storeId, upperPrice, title })
      : Promise.resolve(undefined),
    mode === 'news' || mode === 'both'
      ? appId ? loadSteamAppNews(appId, gameTitle || `Steam App ${appId}`) : loadAllSteamNews()
      : Promise.resolve(undefined),
  ]);

  const payload: PcPulsePayload = { updatedAt: new Date().toISOString() };
  if (mode === 'deals' || mode === 'both') {
    payload.deals = dealsResult.status === 'fulfilled' && dealsResult.value
      ? dealsResult.value
      : { sourceMode: 'fallback', items: applyDealFilters(FALLBACK_DEALS, { storeId, upperPrice, title }) };
  }
  if (mode === 'news' || mode === 'both') {
    payload.news = newsResult.status === 'fulfilled' && newsResult.value
      ? newsResult.value
      : { sourceMode: 'error', items: [], ...(appId ? { appId } : {}) };
  }
  writeCache(cacheKey, payload);
  response.status(200).json(payload);
}