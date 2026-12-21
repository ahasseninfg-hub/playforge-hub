import type {
  MobileGame,
  MobileGameGenre,
  MobileGameMode,
  MobileGameOfficialLinks,
  MobileOrientation,
  MobilePlatform,
  MobilePricing,
} from '../types/mobileGame';
import type { ManagedGame } from '../types';
import { managedMobileGameToMetadata } from '../utils/mobileGameAdmin';

const CATALOG_URL = '/data/mobile-games.json';
const PLATFORMS = new Set<MobilePlatform>(['android', 'ios', 'mobile_web']);
const GENRES = new Set<MobileGameGenre>(['action', 'battle_royale', 'racing', 'puzzle', 'sports', 'strategy', 'rpg', 'arcade_io']);
const MODES = new Set<MobileGameMode>(['store', 'mobile_web', 'hybrid']);
const ORIENTATIONS = new Set<MobileOrientation>(['portrait', 'landscape', 'both']);
const PRICING = new Set<MobilePricing>(['free', 'freemium', 'paid']);
const MOBILE_WEB_HOSTS = [
  'lichess.org', 'slither.io', 'agar.io', 'skribbl.io', 'garticphone.com', 'codenames.game', 'colonist.io',
  'nytimes.com', 'geoguessr.com', 'boardgamearena.com', 'play2048.co', 'slowroads.io', 'tetr.io',
  'jstris.jezevec10.com', 'chess.com', 'sudoku.com', 'worldle.teuteuf.fr', 'globle-game.com', 'gartic.io',
  'drawasaurus.org', 'adarkroom.doublespeakgames.com', 'orteil.dashnet.org', 'hextris.io', 'territorial.io',
  '1v1.lol', 'krunker.io', 'diep.io', 'deeeep.io', 'haxball.com', 'tetris.com', 'puzzmo.com', 'neal.fun',
];
let cachedGames: MobileGame[] | null = null;
let cachedBuiltInGames: MobileGame[] | null = null;
let catalogRequest: Promise<MobileGame[]> | null = null;
let builtInRequest: Promise<MobileGame[]> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048 || /iframe/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443')
      && !url.pathname.toLowerCase().endsWith('.svg');
  } catch {
    return false;
  }
}

function validateStoreLink(key: keyof MobileGameOfficialLinks, value: unknown): value is string {
  if (!safeHttpsUrl(value)) return false;
  const url = new URL(value);
  if (key === 'googlePlay') return url.hostname === 'play.google.com'
    && url.pathname === '/store/apps/details' && Boolean(url.searchParams.get('id'));
  if (key === 'appStore') return url.hostname === 'apps.apple.com'
    && /\/[a-z]{2}\/app\/[^/]+\/id\d+\/?$/i.test(url.pathname);
  if (key === 'webPlay') return MOBILE_WEB_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  return true;
}

function parseGame(value: unknown): MobileGame | null {
  if (!isRecord(value) || !isRecord(value.officialLinks)) return null;
  const links: MobileGameOfficialLinks = {};
  for (const key of ['googlePlay', 'appStore', 'webPlay', 'officialSite'] as const) {
    const candidate = value.officialLinks[key];
    if (candidate !== undefined) {
      if (!validateStoreLink(key, candidate)) return null;
      links[key] = candidate;
    }
  }
  if (!Object.values(links).some(Boolean)
    || typeof value.id !== 'string' || !value.id.trim()
    || typeof value.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.slug)
    || typeof value.title !== 'string' || !value.title.trim()
    || typeof value.developer !== 'string' || !value.developer.trim()
    || !MODES.has(value.mode as MobileGameMode)
    || !Array.isArray(value.platforms) || value.platforms.length === 0
    || !value.platforms.every((platform) => PLATFORMS.has(platform as MobilePlatform))
    || !GENRES.has(value.genre as MobileGameGenre)
    || !ORIENTATIONS.has(value.orientation as MobileOrientation)
    || !PRICING.has(value.pricing as MobilePricing)
    || typeof value.offlinePlayable !== 'boolean'
    || typeof value.multiplayer !== 'boolean'
    || (value.rating !== undefined && (typeof value.rating !== 'number' || !Number.isFinite(value.rating) || value.rating < 1 || value.rating > 5))
    || typeof value.sizeLabel !== 'string' || !value.sizeLabel.trim()
    || typeof value.summary_ar !== 'string' || !value.summary_ar.trim()
    || typeof value.summary_en !== 'string' || !value.summary_en.trim()
    || (value.coverUrl !== '' && !safeHttpsUrl(value.coverUrl))) return null;
  if (links.googlePlay && !value.platforms.includes('android')) return null;
  if (links.appStore && !value.platforms.includes('ios')) return null;
  if (value.mode === 'mobile_web' && (!value.platforms.includes('mobile_web') || !links.webPlay)) return null;
  if (value.mode === 'store' && !links.googlePlay && !links.appStore) return null;
  return { ...value, platforms: [...new Set(value.platforms as MobilePlatform[])], officialLinks: links } as MobileGame;
}

export function parseMobileGameCatalog(value: unknown): MobileGame[] {
  if (!Array.isArray(value)) throw new Error('Mobile games catalog has an invalid format.');
  const games = value.map(parseGame);
  if (games.some((game) => game === null)) throw new Error('Mobile games catalog contains an invalid entry.');
  const parsed = games as MobileGame[];
  if (new Set(parsed.map((game) => game.id)).size !== parsed.length
    || new Set(parsed.map((game) => game.slug)).size !== parsed.length) {
    throw new Error('Mobile games catalog contains duplicate IDs or slugs.');
  }
  return parsed;
}

export function mergeMobileGameCatalog(
  builtIns: readonly MobileGame[],
  managed: readonly MobileGame[],
  hiddenSlugs: readonly string[] = [],
): MobileGame[] {
  const hidden = new Set(hiddenSlugs);
  const managedBySlug = new Map(managed.map((game) => [game.slug, game]));
  const builtInSlugs = new Set(builtIns.map((game) => game.slug));
  const mergedBuiltIns = builtIns.flatMap((game) => {
    if (hidden.has(game.slug)) return [];
    const override = managedBySlug.get(game.slug);
    return [{ ...game, ...(override ?? {}), id: game.id, slug: game.slug, officialLinks: override?.officialLinks ?? game.officialLinks }];
  });
  const custom = managed.filter((game) => !builtInSlugs.has(game.slug) && !hidden.has(game.slug));
  return [...mergedBuiltIns, ...custom];
}

export async function getBuiltInMobileGameCatalog(forceRefresh = false): Promise<MobileGame[]> {
  if (!forceRefresh && cachedBuiltInGames) return cachedBuiltInGames;
  if (!forceRefresh && builtInRequest) return builtInRequest;
  const request = (async () => {
    const response = await fetch(CATALOG_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Mobile games catalog could not be loaded.');
    const games = parseMobileGameCatalog(await response.json() as unknown);
    cachedBuiltInGames = games;
    return games;
  })();
  builtInRequest = request;
  try { return await request; }
  finally { if (builtInRequest === request) builtInRequest = null; }
}

export async function getMobileGameCatalog(forceRefresh = false): Promise<MobileGame[]> {
  if (!forceRefresh && cachedGames) return cachedGames;
  if (!forceRefresh && catalogRequest) return catalogRequest;
  const request = (async () => {
    const builtIns = await getBuiltInMobileGameCatalog(forceRefresh);
    try {
      const { supabase } = await import('./supabaseClient');
      if (!supabase) {
        cachedGames = builtIns.filter((game) => !game.hidden);
        return cachedGames;
      }
      const [managedResult, hiddenResult] = await Promise.allSettled([
        supabase.from('managed_games').select('*').eq('catalog', 'mobile_official').eq('hidden', false),
        supabase.rpc('list_hidden_managed_game_slugs'),
      ]);
      const managedRows = managedResult.status === 'fulfilled' && !managedResult.value.error
        ? (managedResult.value.data ?? []) as ManagedGame[]
        : [];
      const managed = managedRows.flatMap((row) => {
        const game = managedMobileGameToMetadata(row);
        return game ? [game] : [];
      });
      const hiddenRows = hiddenResult.status === 'fulfilled' && !hiddenResult.value.error
        ? (hiddenResult.value.data ?? []) as Array<{ catalog?: unknown; slug?: unknown }>
        : [];
      const hidden = hiddenResult.status === 'fulfilled' && !hiddenResult.value.error
        ? hiddenRows
          .filter((row): row is { catalog: string; slug: string } => typeof row.catalog === 'string' && typeof row.slug === 'string')
          .filter((row) => row.catalog === 'mobile_official')
          .map((row) => row.slug)
        : [];
      const games = mergeMobileGameCatalog(builtIns, managed, hidden);
      cachedGames = games;
      return games;
    } catch {
      cachedGames = builtIns.filter((game) => !game.hidden);
      return cachedGames;
    }
  })();
  catalogRequest = request;
  try {
    return await request;
  } finally {
    if (catalogRequest === request) catalogRequest = null;
  }
}

export function clearMobileGameCatalogCache(): void {
  cachedGames = null;
  cachedBuiltInGames = null;
  catalogRequest = null;
  builtInRequest = null;
}

export function isMobileGameOfficialLink(key: keyof MobileGameOfficialLinks, value: string): boolean {
  return validateStoreLink(key, value);
}