import type { FreeToGamePcDetails } from '../types/pcGame';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPcGameDetails(value: unknown, expectedId: string): value is FreeToGamePcDetails {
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
    isRecord(value.minimumRequirements) &&
    Array.isArray(value.screenshots) && value.screenshots.every((image) => typeof image === 'string');
}

export async function getFreeToGamePcDetails(id: string): Promise<FreeToGamePcDetails> {
  if (!/^\d{1,10}$/.test(id) || Number(id) <= 0 || !Number.isSafeInteger(Number(id))) {
    throw new Error('INVALID_GAME_ID');
  }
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
  return payload;
}