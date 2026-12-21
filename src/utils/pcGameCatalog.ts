import type { ManagedGame, OfficialStoreLink, OfficialStorePlatform, PcSystemRequirements } from '../types';
import type { FreeToGamePcDetails, PcGameDetail } from '../types/pcGame';
import type { PcCatalogEntry } from '../types/catalogs';
import { createStorefrontLink, getStorePlatformId, normalizeStorefrontLinks, sanitizeStoreUrl, sortAdminStoreLinks } from './pcStorefronts';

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