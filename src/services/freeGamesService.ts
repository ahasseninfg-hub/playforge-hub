import { isFreeGameOffer, type FreeGameOffer } from '../utils/freeGameNormalization';

export type { FreeGamePlatform, FreeGameStore } from '../utils/freeGameNormalization';
export type FreeGameGiveaway = FreeGameOffer;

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
export const FREE_GAMES_REQUEST_TIMEOUT_MS = 12 * 1000;
const CACHE_STORAGE_KEY = 'playforge.free-games.cache.v3';
const LEGACY_CACHE_STORAGE_KEYS = ['playforge.free-games.cache.v1', 'playforge.free-games.cache.v2'];
let cachedData: { cachedAt: number; expiresAt: number; data: FreeGamesData } | null = null;
let inFlightRequest: Promise<FreeGamesData> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFreeToPlayPcGame(value: unknown): value is FreeToPlayPcGame {
  return isRecord(value)
    && typeof value.id === 'string'
    && Boolean(value.id.trim())
    && typeof value.title === 'string'
    && typeof value.genre === 'string'
    && typeof value.publisher === 'string'
    && typeof value.releaseDate === 'string'
    && typeof value.image === 'string'
    && typeof value.gameUrl === 'string'
    && typeof value.description === 'string'
    && typeof value.lowEndFriendly === 'boolean';
}

function isFreeGamesData(value: unknown): value is FreeGamesData {
  if (!isRecord(value)) return false;
  const sources = value.sources;
  if (
    typeof value.updatedAt !== 'string' ||
    !Array.isArray(value.liveGiveaways) ||
    !value.liveGiveaways.every(isFreeGameOffer) ||
    !Array.isArray(value.upcomingFreebies) ||
    !value.upcomingFreebies.every(isFreeGameOffer) ||
    !Array.isArray(value.freeToPlayPc) ||
    !value.freeToPlayPc.every(isFreeToPlayPcGame) ||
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
    LEGACY_CACHE_STORAGE_KEYS.forEach((key) => window.localStorage.removeItem(key));
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.cachedAt !== 'number' || !Number.isFinite(parsed.cachedAt) || !isFreeGamesData(parsed.data)) {
      window.localStorage.removeItem(CACHE_STORAGE_KEY);
      return null;
    }
    return {
      cachedAt: parsed.cachedAt,
      expiresAt: parsed.cachedAt + FREE_GAMES_CACHE_TTL_MS,
      data: parsed.data,
    };
  } catch {
    try {
      window.localStorage.removeItem(CACHE_STORAGE_KEY);
      LEGACY_CACHE_STORAGE_KEYS.forEach((key) => window.localStorage.removeItem(key));
    } catch {
      // Storage can be unavailable or read-only in some browser contexts.
    }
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FREE_GAMES_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch('/api/free-games', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type')?.toLocaleLowerCase() ?? '';
      if (!response.ok) throw new Error('Free games data is temporarily unavailable.');
      if (contentType.includes('text/html') || (contentType && !/(?:application|text)\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(contentType) && !contentType.startsWith('text/plain'))) {
        throw new Error('Free games API returned a non-JSON response.');
      }
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error('Free games data is temporarily unavailable.');
      }
      if (!isFreeGamesData(payload)) {
        throw new Error('Free games data is temporarily unavailable.');
      }
      storeCache(payload);
      preloadTopGiveawayImages(payload);
      return payload;
    } finally {
      clearTimeout(timeout);
    }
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