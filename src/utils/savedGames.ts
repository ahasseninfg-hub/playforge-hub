export type SavedGameCatalog = 'web_arcade' | 'pc_official' | 'mobile_official';

export interface SavedGameRecord {
  id: string;
  user_id: string;
  catalog: SavedGameCatalog;
  game_slug: string;
  game_title: string | null;
  game_cover_url: string | null;
  game_route: string | null;
  created_at: string;
}

export interface SavedGameInput {
  catalog: SavedGameCatalog;
  slug: string;
  title: string;
  coverUrl?: string | null;
}

export interface SavedGameLiveEntry {
  catalog: SavedGameCatalog;
  slug: string;
  title: string;
  titleAr?: string;
  titleEn?: string;
  coverUrl: string;
  route: string;
}

export interface SavedGameDisplay extends SavedGameRecord {
  title: string;
  titleAr?: string;
  titleEn?: string;
  coverUrl: string;
  route: string | null;
  available: boolean;
}

export function normalizeSavedGameSlug(value: string): string {
  const slug = value.trim().toLowerCase();
  if (!slug || slug.length > 200 || !/^[a-z0-9._-]+$/.test(slug)) {
    throw new Error('INVALID_SAVED_GAME_SLUG');
  }
  return slug;
}

export function savedGameKey(catalog: SavedGameCatalog, slug: string): string {
  return `${catalog}:${normalizeSavedGameSlug(slug)}`;
}

export function savedGameRoute(catalog: SavedGameCatalog, slug: string): string {
  const segment = encodeURIComponent(normalizeSavedGameSlug(slug));
  if (catalog === 'pc_official') return `/pc-game/${segment}`;
  if (catalog === 'mobile_official') return `/mobile-games/${segment}`;
  return `/game/${segment}`;
}

export function resolveSavedGameRows(
  records: readonly SavedGameRecord[],
  liveEntries: readonly SavedGameLiveEntry[],
): SavedGameDisplay[] {
  const liveByKey = new Map(
    liveEntries.map((entry) => [savedGameKey(entry.catalog, entry.slug), entry]),
  );

  return records.map((record) => {
    const live = liveByKey.get(savedGameKey(record.catalog, record.game_slug));
    if (live) {
      return {
        ...record,
        title: live.title,
        titleAr: live.titleAr,
        titleEn: live.titleEn,
        coverUrl: live.coverUrl || record.game_cover_url || '',
        route: live.route,
        available: true,
      };
    }

    return {
      ...record,
      title: record.game_title || record.game_slug,
      coverUrl: record.game_cover_url || '',
      route: null,
      available: false,
    };
  });
}