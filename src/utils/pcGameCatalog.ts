import type { AdminCatalogGame, ManagedGame, OfficialStoreLink, OfficialStorePlatform, PcSystemRequirements } from '../types';
import type { FreeToGamePcDetails, PcGameDetail } from '../types/pcGame';
import type { PcCatalogEntry } from '../types/catalogs';
import { createStorefrontLink, getStorePlatformId, normalizeStorefrontLinks, sanitizeStoreUrl, sortAdminStoreLinks } from './pcStorefronts';
import { readOptionalGameDetails } from './gameDetails';

export const OFFICIAL_STORE_PLATFORMS: OfficialStorePlatform[] = [
  'Steam',
  'Epic Games',
  'Battle.net',
  'Riot Games',
  'EA App',
  'Ubisoft Connect',
  'GOG',
  'Xbox / Microsoft Store',
  'itch.io',
  'Official Site',
];

export function isSupportedManagedGameCatalog(value: unknown): value is ManagedGame['catalog'] {
  return value === 'web_arcade' || value === 'pc_official' || value === 'mobile_official';
}

export function validateOfficialStoreLinks(value: unknown): OfficialStoreLink[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('Add at least one official store link.');
  }
  return value.map((entry) => {
    if (typeof entry !== 'object' || entry === null || !('platform' in entry) || !('url' in entry)) {
      throw new Error('Each official store link needs a platform and HTTPS URL.');
    }
    const platform = entry.platform;
    const rawUrl = typeof entry.url === 'string' ? entry.url.trim() : '';
    if (typeof platform !== 'string' || !(OFFICIAL_STORE_PLATFORMS as string[]).includes(platform) && platform !== 'Microsoft Store') {
      throw new Error('Choose a supported official store platform.');
    }
    const url = sanitizeStoreUrl(rawUrl);
    if (!url) throw new Error('Official store links must use safe HTTPS URLs, not FreeToGame redirects.');
    const platformId = getStorePlatformId(platform);
    if (platformId && !createStorefrontLink(platformId, url.href)) {
      throw new Error('The URL host does not match the selected storefront.');
    }
    return { platform: platform as OfficialStorePlatform, url: url.href };
  });
}

export function normalizeOfficialStoreLinks(value: unknown): OfficialStoreLink[] {
  try {
    const compatibleLinks = validateOfficialStoreLinks(value).map((link) =>
      link.platform === 'Microsoft Store' ? { ...link, platform: 'Xbox / Microsoft Store' as const } : link
    );
    return sortAdminStoreLinks(compatibleLinks);
  } catch {
    return [];
  }
}

function pcRequirements(value: unknown): PcSystemRequirements {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    ['os', 'cpu', 'ram', 'gpu', 'storage'].flatMap((key) =>
      typeof record[key] === 'string' && record[key].trim()
        ? [[key, record[key].trim()]]
        : []
    )
  ) as PcSystemRequirements;
}

export function mapManagedPcGame(game: ManagedGame): PcGameDetail {
  const payload = game.payload ?? {};
  const performanceWeight = payload.performanceWeight;
  const gameDetails = readOptionalGameDetails(payload);
  return {
    id: game.id ?? game.slug,
    slug: game.slug,
    source: 'managed',
    titleEn: game.title_en,
    titleAr: game.title_ar,
    summaryEn: game.summary_en,
    summaryAr: game.summary_ar,
    genre: game.genre,
    tags: game.tags ?? [],
    pricing: game.payload?.pricing === 'free' || game.payload?.pricing === 'freemium' ? game.payload.pricing : 'paid',
    rating: game.rating,
    coverUrl: game.cover_url,
    screenshots: game.screenshots ?? [],
    publisher: typeof payload.publisher === 'string' ? payload.publisher : '',
    developer: typeof payload.developer === 'string' ? payload.developer : '',
    releaseDate: typeof payload.releaseDate === 'string' ? payload.releaseDate : '',
    storeLinks: normalizeStorefrontLinks(payload.officialStoreLinks),
    minimumRequirements: pcRequirements(game.minimum_requirements),
    recommendedRequirements: pcRequirements(payload.recommendedRequirements),
    controls: gameDetails.controls,
    difficulty: gameDetails.difficulty,
    estimated_duration: gameDetails.estimated_duration,
    performanceWeight:
      performanceWeight === 'light' || performanceWeight === 'medium' || performanceWeight === 'heavy' || performanceWeight === 'ultra'
        ? performanceWeight
        : 'medium',
  };
}

export function mapStaticPcGame(game: PcCatalogEntry): PcGameDetail {
  const steamLink = createStorefrontLink('steam', game.officialUrl);
  return {
    id: game.id,
    slug: game.slug,
    source: 'catalog',
    titleEn: game.title_en,
    titleAr: game.title_ar,
    summaryEn: game.summary_en,
    summaryAr: game.summary_ar,
    genre: game.genre,
    tags: game.tags,
    pricing: game.pricing,
    rating: game.rating,
    coverUrl: game.coverUrl,
    screenshots: [],
    publisher: game.publisher,
    developer: game.developer,
    releaseDate: game.releaseYear,
    storeLinks: steamLink ? [steamLink] : [],
    minimumRequirements: {},
    recommendedRequirements: {},
    performanceWeight: 'medium',
  };
}

export function getPcGameCatalogKey(game: { slug: string }): string {
  return game.slug;
}

export function mapStaticPcGameToManagedGame(game: PcCatalogEntry): ManagedGame {
  return {
    catalog: 'pc_official',
    slug: game.slug,
    title_en: game.title_en,
    title_ar: game.title_ar,
    summary_en: game.summary_en,
    summary_ar: game.summary_ar,
    genre: game.genre,
    tags: [...game.tags],
    screenshots: [],
    rating: game.rating ?? 4.5,
    play_url: '',
    cover_url: game.coverUrl,
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
    payload: {
      officialStoreLinks: [{ platform: 'Steam', url: game.officialUrl }],
      pricing: game.pricing,
      publisher: game.publisher,
      developer: game.developer,
      releaseDate: game.releaseYear,
      ...(game.steamAppId ? { steamAppId: game.steamAppId } : {}),
      catalogSource: game.source,
    },
  };
}

export function mergeOfficialPcGamesForAdmin(
  catalogGames: PcCatalogEntry[],
  managedGames: ManagedGame[]
): AdminCatalogGame[] {
  const managedRows = managedGames.filter((game) => game.catalog === 'pc_official');
  const managedByKey = new Map(managedRows.map((game) => [getPcGameCatalogKey(game), game]));
  const catalogKeys = new Set(catalogGames.map(getPcGameCatalogKey));

  return [
    ...catalogGames.map((catalogGame) => {
      const key = getPcGameCatalogKey(catalogGame);
      const override = managedByKey.get(key);
      return {
        game: override ?? mapStaticPcGameToManagedGame(catalogGame),
        source: override ? 'db' as const : 'built-in' as const,
        isBuiltin: true,
      };
    }),
    ...managedRows
      .filter((game) => !catalogKeys.has(getPcGameCatalogKey(game)))
      .map((game) => ({ game, source: 'db' as const, isBuiltin: false })),
  ];
}

export function mergeVisiblePcGameCatalog(
  catalogGames: PcCatalogEntry[],
  managedGames: ManagedGame[],
  hiddenSlugs: ReadonlySet<string> = new Set()
): PcGameDetail[] {
  const catalogKeys = new Set(catalogGames.map(getPcGameCatalogKey));
  const managedByKey = new Map(managedGames.map((game) => [getPcGameCatalogKey(game), game]));

  return [
    ...catalogGames
      .filter((game) => !hiddenSlugs.has(getPcGameCatalogKey(game)))
      .map((game) => {
        const override = managedByKey.get(getPcGameCatalogKey(game));
        return override ? mapManagedPcGame(override) : mapStaticPcGame(game);
      }),
    ...managedGames
      .filter((game) => !catalogKeys.has(getPcGameCatalogKey(game)))
      .map(mapManagedPcGame),
  ];
}

export function mapFreeToGamePcDetails(game: FreeToGamePcDetails): PcGameDetail {
  return {
    id: game.id,
    slug: getFreeToGameSlug(game.id),
    source: 'freetogame',
    titleEn: game.title,
    titleAr: game.title,
    summaryEn: game.description,
    summaryAr: game.description,
    genre: game.genre,
    tags: game.genre ? [game.genre] : [],
    pricing: 'free',
    coverUrl: game.image,
    screenshots: game.screenshots,
    publisher: game.publisher,
    developer: game.developer,
    releaseDate: game.releaseDate,
    storeLinks: sortAdminMappedStoreLinks(game.storeLinks, game.gameUrl),
    minimumRequirements: game.minimumRequirements,
    recommendedRequirements: {},
    performanceWeight: 'medium',
  };
}

function sortAdminMappedStoreLinks(storeLinks: FreeToGamePcDetails['storeLinks'], gameUrl: string) {
  const direct = normalizeStorefrontLinks([{ url: gameUrl }]);
  return normalizeStorefrontLinks([...storeLinks, ...direct]);
}

export function getFreeToGameSlug(id: string | number): string {
  return `ftg-${String(id)}`;
}