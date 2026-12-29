import type { ExternalGame } from '../types';
import type { MobileGame } from '../types/mobileGame';
import type { PcGameDetail } from '../types/pcGame';
import { dataProvider } from './dataProvider';
import { getPcGameCatalog, clearCatalogCaches } from './catalogService';
import { getMobileGameCatalog, clearMobileGameCatalogCache } from './mobileGameService';
import { mergeVisiblePcGameCatalog } from '../utils/pcGameCatalog';
import type { HeroCatalogGame } from '../utils/gameHeroPlacements';
import { isDeveloperSubmittedManagedGame } from '../utils/catalogSeparation';
import { listDeveloperPublishedGames } from './gameSubmissionService';
import type { DeveloperPublishedGame } from '../types';
import { isSafeDeveloperGameRoute } from '../utils/developerGameDestination';

const webHeroGame = (game: ExternalGame): HeroCatalogGame => ({
  id: game.id,
  catalog: 'web_arcade',
  slug: game.slug,
  titleEn: game.title_en,
  titleAr: game.title_ar,
  summaryEn: game.summary_en,
  summaryAr: game.summary_ar,
  coverUrl: game.cover_url,
  genre: game.genre,
  tags: game.tags,
  rating: game.rating,
  duration: game.estimated_duration || game.playtime_label,
  playUrl: game.external_url,
  route: `/game/${encodeURIComponent(game.slug)}`,
  hidden: game.hidden,
});

const pcHeroGame = (game: PcGameDetail): HeroCatalogGame => ({
  id: game.id,
  catalog: 'pc_official',
  slug: game.slug,
  titleEn: game.titleEn,
  titleAr: game.titleAr,
  summaryEn: game.summaryEn,
  summaryAr: game.summaryAr,
  coverUrl: game.coverUrl,
  genre: game.genre,
  tags: game.tags,
  rating: game.rating,
  duration: game.estimated_duration,
  playUrl: game.storeLinks[0]?.url,
  route: `/pc-game/${encodeURIComponent(game.slug)}`,
});

const mobileHeroGame = (game: MobileGame): HeroCatalogGame => ({
  id: game.id,
  catalog: 'mobile_official',
  slug: game.slug,
  titleEn: game.title,
  titleAr: game.title,
  summaryEn: game.summary_en,
  summaryAr: game.summary_ar,
  coverUrl: game.coverUrl,
  genre: game.genre,
  tags: game.platforms,
  rating: game.rating,
  duration: game.estimated_duration ?? undefined,
  playUrl: game.officialLinks.webPlay || game.officialLinks.googlePlay || game.officialLinks.appStore,
  route: `/mobile-games/${encodeURIComponent(game.slug)}`,
  hidden: game.hidden,
  developerSubmitted: game.developerSubmitted,
});

const developerHeroGame = (game: DeveloperPublishedGame, hiddenSlugs: ReadonlyMap<string, ReadonlySet<string>>): HeroCatalogGame | null => {
  const route = game.published_route;
  if (typeof route !== 'string' || !isSafeDeveloperGameRoute(route, game.platform)) return null;
  const catalog = game.platform === 'web' ? 'web_arcade' : game.platform === 'pc' ? 'pc_official' : 'mobile_official';
  const routeParts = route.split('/').filter(Boolean);
  const slug = routeParts[routeParts.length - 1] ?? game.id;
  return {
    id: game.published_game_id ?? game.id,
    catalog,
    slug,
    titleEn: game.title,
    titleAr: typeof game.platform_meta.title_ar === 'string' ? game.platform_meta.title_ar : game.title,
    summaryEn: game.description,
    summaryAr: typeof game.platform_meta.summary_ar === 'string' ? game.platform_meta.summary_ar : game.description,
    coverUrl: game.cover_image_url,
    genre: game.genre,
    tags: game.tags,
    route,
    hidden: hiddenSlugs.get(catalog)?.has(slug) ?? false,
    developerSubmitted: true,
  };
};

export async function listLiveHeroCatalogGames(forceRefresh = false): Promise<HeroCatalogGame[]> {
  if (forceRefresh) {
    clearCatalogCaches();
    clearMobileGameCatalogCache();
  }

  const [webResult, pcCatalogResult, pcManagedResult, hiddenResult, mobileResult, developerResult] = await Promise.allSettled([
    Promise.resolve().then(() => dataProvider.listExternalGames()),
    Promise.resolve().then(() => getPcGameCatalog(forceRefresh)),
    Promise.resolve().then(() => dataProvider.listVisibleOfficialPcGames()),
    Promise.resolve().then(() => dataProvider.listHiddenManagedGameSlugs()),
    Promise.resolve().then(() => getMobileGameCatalog(forceRefresh)),
    Promise.resolve().then(() => listDeveloperPublishedGames()),
  ]);

  const webGames = webResult.status === 'fulfilled' ? webResult.value : [];
  const pcCatalog = pcCatalogResult.status === 'fulfilled' ? pcCatalogResult.value : [];
  const pcManaged = pcManagedResult.status === 'fulfilled' ? pcManagedResult.value.filter((game) => !isDeveloperSubmittedManagedGame(game)) : [];
  if (hiddenResult.status === 'rejected') return [];
  const hiddenRows = hiddenResult.value;
  const hiddenSlugs = new Map<string, Set<string>>();
  for (const catalog of ['web_arcade', 'pc_official', 'mobile_official'] as const) {
    hiddenSlugs.set(catalog, new Set(hiddenRows.filter((item) => item.catalog === catalog).map((item) => item.slug)));
  }
  const hiddenPcSlugs = new Set(hiddenRows.filter((item) => item.catalog === 'pc_official').map((item) => item.slug));
  const pcGames = mergeVisiblePcGameCatalog(pcCatalog, pcManaged, hiddenPcSlugs);
  const mobileGames = mobileResult.status === 'fulfilled' ? mobileResult.value.filter((game) => !game.developerSubmitted) : [];
  const developerGames = developerResult.status === 'fulfilled' ? developerResult.value : [];

  return [
    ...webGames.filter((game) => !hiddenSlugs.get('web_arcade')?.has(game.slug)).map(webHeroGame),
    ...pcGames.map(pcHeroGame),
    ...mobileGames.filter((game) => !hiddenSlugs.get('mobile_official')?.has(game.slug)).map(mobileHeroGame),
    ...developerGames.map((game) => developerHeroGame(game, hiddenSlugs)).filter((game): game is HeroCatalogGame => game !== null),
  ];
}