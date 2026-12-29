import type { MobileGame, MobileGameGenre, MobilePlatform } from '../types/mobileGame';
import { getUnifiedCategoryLabel, legacyGenreMatchesCategory, type UnifiedCategoryKey } from './unifiedCategories';

export type MobileGameModeFilter = 'all' | 'store' | 'web';
export type MobilePlatformFilter = 'all' | MobilePlatform;
export type MobileGameSort = 'featured' | 'rating' | 'alphabetical';

export interface MobileGameFilters {
  mode?: MobileGameModeFilter;
  platform?: MobilePlatformFilter;
  genre?: UnifiedCategoryKey | MobileGameGenre | '';
  query?: string;
  freeOnly?: boolean;
  offlineOnly?: boolean;
  multiplayerOnly?: boolean;
  sort?: MobileGameSort;
}

export function filterMobileGames(games: readonly MobileGame[], filters: MobileGameFilters = {}): MobileGame[] {
  const query = filters.query?.trim().toLocaleLowerCase() ?? '';
  const matching = games.filter((game) => {
    if (filters.mode === 'store' && !game.platforms.some((platform) => platform === 'android' || platform === 'ios')) return false;
    if (filters.mode === 'web' && !game.platforms.includes('mobile_web')) return false;
    if (filters.platform && filters.platform !== 'all' && !game.platforms.includes(filters.platform)) return false;
    if (filters.genre && !legacyGenreMatchesCategory(game.genre, filters.genre)) return false;
    if (filters.freeOnly && game.pricing !== 'free') return false;
    if (filters.offlineOnly && !game.offlinePlayable) return false;
    if (filters.multiplayerOnly && !game.multiplayer) return false;
    if (query) {
      const searchable = `${game.title} ${game.developer} ${game.genre} ${getUnifiedCategoryLabel(game.genre, 'ar')} ${getUnifiedCategoryLabel(game.genre, 'en')} ${(game.genreAliases ?? []).join(' ')} ${game.summary_ar} ${game.summary_en}`.toLocaleLowerCase();
      if (!searchable.includes(query)) return false;
    }
    return true;
  });

  if (filters.sort === 'rating') {
    return matching.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title));
  }
  if (filters.sort === 'alphabetical') return matching.sort((a, b) => a.title.localeCompare(b.title));
  return matching;
}

export function paginateMobileGames<T>(items: readonly T[], page: number, pageSize = 24): {
  items: T[];
  page: number;
  pageCount: number;
  total: number;
} {
  const safePageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 24;
  const pageCount = Math.ceil(items.length / safePageSize);
  const safePage = pageCount === 0 ? 1 : Math.max(1, Math.min(Math.floor(page) || 1, pageCount));
  const start = (safePage - 1) * safePageSize;
  return { items: items.slice(start, start + safePageSize), page: safePage, pageCount, total: items.length };
}