import type { DeveloperPublishedGame } from '../types';
import type { HeroCatalogGame } from './gameHeroPlacements';

export type DeveloperGameDestination =
  | { kind: 'internal'; href: string }
  | { kind: 'external'; href: string }
  | null;

const ROUTES = {
  web: { catalog: 'web_arcade', prefix: 'game' },
  pc: { catalog: 'pc_official', prefix: 'pc-game' },
  mobile: { catalog: 'mobile_official', prefix: 'mobile-games' },
} as const;

type DestinationGame = Pick<DeveloperPublishedGame, 'platform' | 'published_game_id' | 'published_route' | 'game_url' | 'title' | 'platform_meta'>;

function parseGameRoute(value: unknown): { prefix: string; slug: string } | null {
  if (typeof value !== 'string' || value.length > 512 || value.startsWith('//') || value.includes('\\')) return null;
  const match = /^\/(game|pc-game|mobile-games)\/((?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})+)$/.exec(value);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[2]);
    if (!/^[A-Za-z0-9._-]{1,200}$/.test(slug) || slug === '.' || slug === '..') return null;
    return { prefix: match[1], slug };
  } catch {
    return null;
  }
}

function parseLegacyGameSlug(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 512 || value.startsWith('//') || value.includes('\\')) return null;
  const match = /^\/play\/((?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})+)$/.exec(value);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    return /^[A-Za-z0-9._-]{1,200}$/.test(slug) && slug !== '.' && slug !== '..' ? slug : null;
  } catch {
    return null;
  }
}

export function isSafeDeveloperGameRoute(route: unknown, platform: string): route is string {
  const routeInfo = parseGameRoute(route);
  const expected = ROUTES[platform as keyof typeof ROUTES];
  return Boolean(routeInfo && expected && routeInfo.prefix === expected.prefix);
}

function safeExternalGameUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password
      || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
      || host === '[::1]' || /^127\./.test(host) || /^10\./.test(host)
      || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function normalizedText(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleLowerCase() : '';
}

function routeForLiveGame(game: HeroCatalogGame, platform: string): string | null {
  const route = parseGameRoute(game.route);
  const expected = ROUTES[platform as keyof typeof ROUTES];
  return expected && game.catalog === expected.catalog && route?.prefix === expected.prefix
    ? `/${expected.prefix}/${encodeURIComponent(route.slug)}`
    : null;
}

function findLiveGame(game: DestinationGame, liveGames: readonly HeroCatalogGame[]): HeroCatalogGame | undefined {
  const route = parseGameRoute(game.published_route);
  const legacySlug = parseLegacyGameSlug(game.published_route);
  const expected = ROUTES[game.platform as keyof typeof ROUTES];
  if (!expected) return undefined;
  const candidates = liveGames.filter((entry) => entry.catalog === expected.catalog);
  if (game.published_game_id) {
    const idMatch = candidates.find((entry) => entry.id === game.published_game_id);
    if (idMatch) return idMatch;
  }
  const slugCandidates = [route?.slug, legacySlug, game.published_game_id]
    .filter((slug): slug is string => Boolean(slug))
    .map(normalizedText);
  for (const slug of slugCandidates) {
    const match = candidates.find((entry) => normalizedText(entry.slug) === slug);
    if (match) return match;
  }

  const possibleTitles = [game.title, game.platform_meta.title_ar, game.platform_meta.title_en]
    .map(normalizedText)
    .filter(Boolean);
  const titleMatches = candidates.filter((entry) =>
    possibleTitles.includes(normalizedText(entry.titleEn)) || possibleTitles.includes(normalizedText(entry.titleAr))
  );
  return titleMatches.length === 1 ? titleMatches[0] : undefined;
}

export function resolveDeveloperGameDestination(
  game: DestinationGame,
  liveGames: readonly HeroCatalogGame[] | null,
): DeveloperGameDestination {
  if (isSafeDeveloperGameRoute(game.published_route, game.platform)) {
    const route = parseGameRoute(game.published_route);
    const expected = ROUTES[game.platform as keyof typeof ROUTES];
    if (route && expected) return { kind: 'internal', href: `/${expected.prefix}/${encodeURIComponent(route.slug)}` };
  }

  if (liveGames === null) return null;
  const liveGame = findLiveGame(game, liveGames);
  if (liveGame) {
    const href = routeForLiveGame(liveGame, game.platform);
    if (href) return { kind: 'internal', href };
  }

  const externalUrl = safeExternalGameUrl(game.game_url);
  return externalUrl ? { kind: 'external', href: externalUrl } : null;
}