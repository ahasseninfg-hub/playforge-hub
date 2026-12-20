import type { FreeToGamePcDetails } from '../types/pcGame';
import { getFreeGamesData, type FreeToPlayPcGame } from './freeGamesService';
import { getCuratedStorefrontLinks, normalizeStorefrontLinks } from '../utils/pcStorefronts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type PcGameApiResponse = Omit<FreeToGamePcDetails, 'storeLinks'> & { store_links?: unknown };

async function getCatalogFallback(id: string): Promise<FreeToGamePcDetails> {
  const { freeToPlayPc } = await getFreeGamesData();
  const game = freeToPlayPc.find((entry: FreeToPlayPcGame) => entry.id === id);
  if (!game) throw new Error('GAME_NOT_FOUND');
  return {
    id: game.id,
    title: game.title,
    description: game.description,
    genre: game.genre,
    publisher: game.publisher,
    developer: '',
    releaseDate: game.releaseDate,
    image: game.image,
    gameUrl: game.gameUrl,
    storeLinks: getCuratedStorefrontLinks(game.title),
    minimumRequirements: {},
    screenshots: [],
  };
}

function isPcGameDetails(value: unknown, expectedId: string): value is PcGameApiResponse {
  return isRecord(value) &&
    value.id === expectedId &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    typeof value.genre === 'string' &&
    typeof value.publisher === 'string' &&
    typeof value.developer === 'string' &&
    typeof value.releaseDate === 'string' &&
    typeof value.image === 'string' &&
    typeof value.gameUrl === 'string' &&
    (value.store_links === undefined || (Array.isArray(value.store_links) && value.store_links.every((link) =>
      isRecord(link) && typeof link.platform === 'string' && typeof link.label === 'string' &&
      typeof link.url === 'string' && typeof link.domain === 'string'
    ))) &&
    isRecord(value.minimumRequirements) &&
    Array.isArray(value.screenshots) && value.screenshots.every((image) => typeof image === 'string');
}

export async function getFreeToGamePcDetails(id: string): Promise<FreeToGamePcDetails> {
  if (!/^\d{1,10}$/.test(id) || Number(id) <= 0 || !Number.isSafeInteger(Number(id))) {
    throw new Error('INVALID_GAME_ID');
  }
  try {
    const response = await fetch(`/api/pc-game?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
    });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('PC_GAME_UNAVAILABLE');
    }
    if (!response.ok || !isPcGameDetails(payload, id)) {
      const errorCode = isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : 'PC_GAME_UNAVAILABLE';
      throw new Error(errorCode);
    }
    return {
      ...payload,
      storeLinks: normalizeStorefrontLinks(payload.store_links),
    } as FreeToGamePcDetails;
  } catch (error) {
    try {
      return await getCatalogFallback(id);
    } catch {
      throw error instanceof Error ? error : new Error('PC_GAME_UNAVAILABLE');
    }
  }
}