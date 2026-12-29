import { getMobileGameCatalog } from './mobileGameService';
import { dataProvider } from './dataProvider';
import { getPcGameCatalog } from './catalogService';
import { supabase } from './supabaseClient';
import { mergeVisiblePcGameCatalog } from '../utils/pcGameCatalog';
import { clearLiveCatalogCaches } from './catalogInvalidation';
import { listDeveloperPublishedGames } from './gameSubmissionService';
import type { DeveloperPublishedGame } from '../types';
import {
  normalizeSavedGameSlug,
  savedGameRoute,
  type SavedGameCatalog,
  type SavedGameInput,
  type SavedGameLiveEntry,
  type SavedGameRecord,
} from '../utils/savedGames';

const LOCAL_SAVED_GAMES_KEY = 'playforge_saved_games_v1';

function safeErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Z0-9_]{2,24}$/.test(code)) return code;
  }
  return 'UNKNOWN';
}

function readLocalRows(): SavedGameRecord[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LOCAL_SAVED_GAMES_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is SavedGameRecord =>
      typeof row === 'object' && row !== null
      && typeof row.user_id === 'string'
      && (row.catalog === 'web_arcade' || row.catalog === 'pc_official' || row.catalog === 'mobile_official')
      && typeof row.game_slug === 'string'
    );
  } catch {
    return [];
  }
}

function writeLocalRows(rows: SavedGameRecord[]): void {
  try {
    localStorage.setItem(LOCAL_SAVED_GAMES_KEY, JSON.stringify(rows));
  } catch (error) {
    throw new Error(`LOCAL_SAVED_GAMES_FAILED:${safeErrorCode(error)}`);
  }
}

function liveRowsFromCatalogs(
  webGames: Awaited<ReturnType<typeof dataProvider.listExternalGames>>,
  pcGames: ReturnType<typeof mergeVisiblePcGameCatalog>,
  mobileGames: Awaited<ReturnType<typeof getMobileGameCatalog>>,
  developerWebGames: DeveloperPublishedGame[],
): SavedGameLiveEntry[] {
  return [
    ...webGames.map((game) => ({
      catalog: 'web_arcade' as const,
      slug: game.slug,
      title: game.title_en,
      titleAr: game.title_ar,
      titleEn: game.title_en,
      coverUrl: game.cover_url,
      route: savedGameRoute('web_arcade', game.slug),
    })),
    ...pcGames.map((game) => ({
      catalog: 'pc_official' as const,
      slug: game.slug,
      title: game.titleEn,
      titleAr: game.titleAr,
      titleEn: game.titleEn,
      coverUrl: game.coverUrl,
      route: savedGameRoute('pc_official', game.slug),
    })),
    ...mobileGames.map((game) => ({
      catalog: 'mobile_official' as const,
      slug: game.slug,
      title: game.title,
      titleAr: game.title,
      titleEn: game.title,
      coverUrl: game.coverUrl,
      route: savedGameRoute('mobile_official', game.slug),
    })),
    ...developerWebGames.filter((game) => game.platform === 'web' && typeof game.published_route === 'string').map((game) => {
      const route = game.published_route!;
      const routeParts = route.split('/').filter(Boolean);
      const slug = routeParts[routeParts.length - 1] ?? game.id;
      return {
        catalog: 'web_arcade' as const,
        slug,
        title: game.title,
        titleAr: typeof game.platform_meta.title_ar === 'string' ? game.platform_meta.title_ar : game.title,
        titleEn: game.title,
        coverUrl: game.cover_image_url,
        route,
      };
    }),
  ];
}

async function loadLegacyDemoBookmarks(userId: string): Promise<SavedGameRecord[]> {
  const ids = await dataProvider.getBookmarkedExternalIds(userId);
  if (ids.length === 0) return [];
  const games = await dataProvider.listExternalGames();
  const now = new Date().toISOString();
  return games
    .filter((game) => ids.includes(game.id))
    .map((game) => ({
      id: `legacy:${game.id}`,
      user_id: userId,
      catalog: 'web_arcade',
      game_slug: normalizeSavedGameSlug(game.slug),
      game_title: game.title_en,
      game_cover_url: game.cover_url,
      game_route: savedGameRoute('web_arcade', game.slug),
      created_at: now,
    }));
}

export async function listSavedGames(userId: string): Promise<SavedGameRecord[]> {
  if (!supabase) {
    const stored = readLocalRows().filter((row) => row.user_id === userId);
    const legacy = await loadLegacyDemoBookmarks(userId).catch(() => []);
    const combined = new Map<string, SavedGameRecord>();
    for (const row of [...legacy, ...stored]) combined.set(`${row.catalog}:${row.game_slug}`, row);
    return [...combined.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  const { data, error } = await supabase
    .from('saved_games')
    .select('id,user_id,catalog,game_slug,game_title,game_cover_url,game_route,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw Object.assign(new Error('SAVED_GAMES_LOAD_FAILED'), { code: safeErrorCode(error) });
  return (data ?? []) as SavedGameRecord[];
}

export async function setSavedGame(userId: string, input: SavedGameInput, saved: boolean): Promise<void> {
  const slug = normalizeSavedGameSlug(input.slug);
  const key = `${input.catalog}:${slug}`;
  const title = input.title.trim().slice(0, 200) || slug;
  const coverUrl = typeof input.coverUrl === 'string' ? input.coverUrl.trim().slice(0, 2048) : null;
  const route = savedGameRoute(input.catalog, slug);

  if (!supabase) {
    const rows = readLocalRows();
    const filtered = rows.filter((row) => !(row.user_id === userId && `${row.catalog}:${row.game_slug}` === key));
    if (saved) {
      filtered.push({
        id: `local:${userId}:${key}`,
        user_id: userId,
        catalog: input.catalog,
        game_slug: slug,
        game_title: title,
        game_cover_url: coverUrl,
        game_route: route,
        created_at: new Date().toISOString(),
      });
    }
    writeLocalRows(filtered);

    if (!saved && input.catalog === 'web_arcade') {
      const [legacyIds, games] = await Promise.all([
        dataProvider.getBookmarkedExternalIds(userId),
        dataProvider.listExternalGames(),
      ]);
      const legacyGame = games.find((game) => game.slug.toLowerCase() === slug && legacyIds.includes(game.id));
      if (legacyGame) await dataProvider.toggleBookmark(userId, legacyGame.id);
    }
    return;
  }

  if (saved) {
    const { error } = await supabase.from('saved_games').insert({
      user_id: userId,
      catalog: input.catalog,
      game_slug: slug,
      game_title: title,
      game_cover_url: coverUrl,
      game_route: route,
    });
    if (error && error.code !== '23505') {
      throw Object.assign(new Error('SAVED_GAMES_SAVE_FAILED'), { code: safeErrorCode(error) });
    }
    return;
  }

  const { error } = await supabase
    .from('saved_games')
    .delete()
    .eq('user_id', userId)
    .eq('catalog', input.catalog)
    .eq('game_slug', slug);
  if (error) throw Object.assign(new Error('SAVED_GAMES_REMOVE_FAILED'), { code: safeErrorCode(error) });
}

export async function resolveSavedGameCatalog(): Promise<SavedGameLiveEntry[]> {
  clearLiveCatalogCaches();
  const [webGames, pcCatalog, managedPcRows, hiddenRows, mobileGames, developerGames] = await Promise.all([
    dataProvider.listExternalGames(),
    getPcGameCatalog(true),
    dataProvider.listVisibleOfficialPcGames(),
    dataProvider.listHiddenManagedGameSlugs(),
    getMobileGameCatalog(true),
    listDeveloperPublishedGames(),
  ]);
  const hiddenPcSlugs = new Set(hiddenRows.filter((row) => row.catalog === 'pc_official').map((row) => row.slug));
  const pcGames = mergeVisiblePcGameCatalog(pcCatalog, managedPcRows, hiddenPcSlugs);
  return liveRowsFromCatalogs(webGames, pcGames, mobileGames, developerGames);
}

export function isSavedGameCatalog(value: unknown): value is SavedGameCatalog {
  return value === 'web_arcade' || value === 'pc_official' || value === 'mobile_official';
}