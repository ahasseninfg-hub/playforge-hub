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
}

const CACHE_TTL_MS = 10 * 60 * 1000;
let cachedData: { expiresAt: number; data: FreeGamesData } | null = null;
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
  return ['gamerpower', 'epic', 'freetogame'].every((source) => {
    const status = sources[source];
    return isRecord(status) && (status.status === 'ok' || status.status === 'error');
  });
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
  if (!forceRefresh && cachedData && cachedData.expiresAt > Date.now()) return cachedData.data;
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
    cachedData = { data: payload, expiresAt: Date.now() + CACHE_TTL_MS };
    preloadTopGiveawayImages(payload);
    return payload;
  })();
  inFlightRequest = request;
  try {
    return await request;
  } finally {
    if (inFlightRequest === request) inFlightRequest = null;
  }
}

export function clearFreeGamesCache(): void {
  cachedData = null;
}