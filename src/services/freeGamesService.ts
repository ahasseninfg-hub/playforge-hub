export type FreeGamePlatform = 'Steam' | 'Epic Games' | 'GOG' | 'itch.io' | 'PC';

export interface FreeGameGiveaway {
  id: string;
  title: string;
  image: string;
  heroImage?: string;
  platforms: FreeGamePlatform[];
  worth: string | null;
  originalPrice: string | null;
  endDate: string | null;
  claimUrl: string;
  description: string;
  source: 'gamerpower' | 'epic';
  startDate?: string | null;
  publishedAt?: string | null;
}

export interface FreeToPlayPcGame {
  id: string;
  title: string;
  genre: string;
  publisher: string;
  releaseDate: string;
  image: string;
  gameUrl: string;
  description: string;
  lowEndFriendly: boolean;
}

export interface FreeGamesData {
  updatedAt: string;
  liveGiveaways: FreeGameGiveaway[];
  upcomingFreebies: FreeGameGiveaway[];
  freeToPlayPc: FreeToPlayPcGame[];
  sources: {
    gamerpower: { status: 'ok' | 'error' };
    epic: { status: 'ok' | 'error' };
    freetogame: { status: 'ok' | 'error' };
  };
  stale?: boolean;
}

export const FREE_GAMES_CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_STORAGE_KEY = 'playforge.free-games.cache.v1';
let cachedData: { cachedAt: number; expiresAt: number; data: FreeGamesData } | null = null;
let inFlightRequest: Promise<FreeGamesData> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFreeGamesData(value: unknown): value is FreeGamesData {
  if (!isRecord(value)) return false;
  const sources = value.sources;
  if (
    typeof value.updatedAt !== 'string' ||
    !Array.isArray(value.liveGiveaways) ||
    !Array.isArray(value.upcomingFreebies) ||
    !Array.isArray(value.freeToPlayPc) ||
    !isRecord(sources)
  ) {
    return false;
  }
  if ('stale' in value && typeof value.stale !== 'boolean') return false;
  return ['gamerpower', 'epic', 'freetogame'].every((source) => {
    const status = sources[source];
    return isRecord(status) && (status.status === 'ok' || status.status === 'error');
  });
}

function readPersistedCache(): { cachedAt: number; expiresAt: number; data: FreeGamesData } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.cachedAt !== 'number' || !isFreeGamesData(parsed.data)) return null;
    return {
      cachedAt: parsed.cachedAt,
      expiresAt: parsed.cachedAt + FREE_GAMES_CACHE_TTL_MS,
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

function getCacheEntry() {
  if (!cachedData) cachedData = readPersistedCache();
  return cachedData;
}

export function getCachedFreeGamesData(): FreeGamesData | null {
  const entry = getCacheEntry();
  return entry ? { ...entry.data, ...(entry.expiresAt <= Date.now() ? { stale: true } : {}) } : null;
}

function storeCache(data: FreeGamesData): void {
  const cachedAt = Date.now();
  cachedData = { data, cachedAt, expiresAt: cachedAt + FREE_GAMES_CACHE_TTL_MS };
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({ cachedAt, data }));
  } catch {
    // Keep the in-memory cache when browser storage is unavailable or full.
  }
}

function preloadTopGiveawayImages(data: FreeGamesData): void {
  if (typeof Image === 'undefined') return;
  data.liveGiveaways.slice(0, 3).forEach(({ image }) => {
    if (!image) return;
    const preload = new Image();
    preload.decoding = 'async';
    preload.fetchPriority = 'low';
    preload.referrerPolicy = 'no-referrer';
    preload.src = image;
  });
}

export async function getFreeGamesData(forceRefresh = false): Promise<FreeGamesData> {
  const previousCache = getCacheEntry();
  if (!forceRefresh && previousCache && previousCache.expiresAt > Date.now()) return previousCache.data;
  if (inFlightRequest) return inFlightRequest;

  const request = (async () => {
    const response = await fetch('/api/free-games', { headers: { Accept: 'application/json' } });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('Free games data is temporarily unavailable.');
    }
    if (!response.ok || !isFreeGamesData(payload)) {
      throw new Error('Free games data is temporarily unavailable.');
    }
    storeCache(payload);
    preloadTopGiveawayImages(payload);
    return payload;
  })();
  inFlightRequest = request;
  try {
    return await request;
  } catch (error) {
    const staleData = getCacheEntry()?.data;
    if (staleData) return { ...staleData, stale: true };
    throw error;
  } finally {
    if (inFlightRequest === request) inFlightRequest = null;
  }
}

export function clearFreeGamesCache(): void {
  cachedData = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage access failures while clearing the in-memory cache.
    }
  }
}