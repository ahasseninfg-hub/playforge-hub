import { useCallback, useEffect, useState } from 'react';

const FAVORITES_STORAGE_KEY = 'playforge_favorites_v1';
const FAVORITES_EVENT = 'playforge:favorites-updated';

export function readFavoriteIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeFavoriteIds(ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids));
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(unique));
    window.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: unique }));
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

export function toggleFavoriteId(gameId: string): boolean {
  const current = readFavoriteIds();
  const exists = current.includes(gameId);
  const next = exists ? current.filter((id) => id !== gameId) : [...current, gameId];
  writeFavoriteIds(next);
  return !exists;
}

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readFavoriteIds());

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<string[]>).detail;
      setFavoriteIds(Array.isArray(detail) ? detail : readFavoriteIds());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === FAVORITES_STORAGE_KEY) {
        setFavoriteIds(readFavoriteIds());
      }
    };
    window.addEventListener(FAVORITES_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleFavorite = useCallback((gameId: string): boolean => {
    const favorited = toggleFavoriteId(gameId);
    setFavoriteIds(readFavoriteIds());
    return favorited;
  }, []);

  const isFavorite = useCallback(
    (gameId: string): boolean => favoriteIds.includes(gameId),
    [favoriteIds]
  );

  return { favoriteIds, toggleFavorite, isFavorite };
}
