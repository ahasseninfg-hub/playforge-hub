interface FreeGamesRequest {
  method?: string;
}

interface FreeGamesResponseWriter {
  setHeader(name: string, value: string): void;
  status(code: number): FreeGamesResponseWriter;
  json(body: unknown): void;
}

type UnknownRecord = Record<string, unknown>;
type FreeGamePlatform = 'Steam' | 'Epic Games' | 'GOG' | 'itch.io' | 'PC';

interface Giveaway {
  id: string;
  title: string;
  image: string;
  heroImage: string;
  platforms: FreeGamePlatform[];
  worth: string | null;
  originalPrice: string | null;
  endDate: string | null;
  claimUrl: string;
  description: string;
  source: 'gamerpower' | 'epic';
  startDate?: string | null;
  publishedAt?: string | null;
}

interface FreeToPlayGame {
  id: string;
  title: string;
  genre: string;
  publisher: string;
  releaseDate: string;
  image: string;
  gameUrl: string;
  description: string;
  lowEndFriendly: boolean;
}

interface EpicCatalogGame extends UnknownRecord {
  id?: unknown;
  title?: unknown;
  description?: unknown;
}

const API_CACHE_CONTROL = 'public, s-maxage=600, stale-while-revalidate=300';
const SOURCE_TIMEOUT_MS = 7000;
const GAMERPOWER_URL = 'https://www.gamerpower.com/api/giveaways?type=game&sort-by=date';
const EPIC_URL = 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US';
const FREETOGAME_URL = 'https://www.freetogame.com/api/games?platform=pc&sort-by=popularity';
const EPIC_FREE_GAMES_URL = 'https://store.epicgames.com/free-games';

let lastKnownGood: {
  gamerPower: Giveaway[];
  epicLive: Giveaway[];
  epicUpcoming: Giveaway[];
  freeToPlayPc: FreeToPlayGame[];
  updatedAt: string;
} | null = null;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function httpsUrl(value: unknown): string {
  const raw = asString(value);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:') url.protocol = 'https:';
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Upstream returned HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

function parsePlatforms(value: unknown): FreeGamePlatform[] {
  const platforms: FreeGamePlatform[] = [];
  const add = (platform: FreeGamePlatform) => {
    if (!platforms.includes(platform)) platforms.push(platform);
  };
  for (const token of asString(value).split(/[,/|]+/).map((part) => part.trim().toLowerCase())) {
    if (token.includes('steam')) add('Steam');
    else if (token.includes('epic')) add('Epic Games');
    else if (token === 'gog' || token.includes('gog.com')) add('GOG');
    else if (token.includes('itch')) add('itch.io');
    else if (token === 'pc' || token.includes('windows')) add('PC');
  }
  return platforms;
}

function mapGamerPower(value: unknown): Giveaway[] {
  if (!Array.isArray(value)) throw new Error('Invalid GamerPower response.');
  return value.flatMap((entry: unknown) => {
    if (!isRecord(entry)) return [];
    const title = asString(entry.title);
    const claimUrl = httpsUrl(entry.open_giveaway_url) || httpsUrl(entry.gamerpower_url);
    const platforms = parsePlatforms(entry.platforms);
    if (!title || !claimUrl || platforms.length === 0) return [];
    const worth = asString(entry.worth) || null;
    const image = httpsUrl(entry.thumbnail) || httpsUrl(entry.image);
    return [{
      id: asString(entry.id) || title,
      title,
      image,
      heroImage: httpsUrl(entry.image) || image,
      platforms,
      worth,
      originalPrice: worth,
      endDate: asString(entry.end_date) || null,
      claimUrl,
      description: asString(entry.description),
      source: 'gamerpower' as const,
      publishedAt: asString(entry.published_date) || null,
    }];
  });
}

function epicCatalogGames(value: unknown): EpicCatalogGame[] {
  if (!isRecord(value)) throw new Error('Invalid Epic Games Store response.');
  const data = isRecord(value.data) ? value.data : null;
  const catalog = data && isRecord(data.Catalog) ? data.Catalog : null;
  const searchStore = catalog && isRecord(catalog.searchStore) ? catalog.searchStore : null;
  const elements = searchStore?.elements;
  if (!Array.isArray(elements)) throw new Error('Invalid Epic Games Store catalog.');
  return elements.filter((element): element is EpicCatalogGame => isRecord(element));
}

function promotionalOffers(value: unknown): UnknownRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((group: unknown) => {
    if (!isRecord(group) || !Array.isArray(group.promotionalOffers)) return [];
    return group.promotionalOffers.filter((offer: unknown): offer is UnknownRecord => isRecord(offer));
  });
}

function isMysteryGame(title: string): boolean {
  return /mystery\s+game/i.test(title) || /^tbd\s*$/i.test(title);
}

function epicSlug(game: EpicCatalogGame, title: string): string {
  const candidates: unknown[] = [game.productSlug, game.urlSlug];
  const catalogNs = isRecord(game.catalogNs) ? game.catalogNs : null;
  const mappings = catalogNs && Array.isArray(catalogNs.mappings) ? catalogNs.mappings : [];
  for (const mapping of mappings) {
    if (isRecord(mapping)) candidates.push(mapping.pageSlug);
  }
  for (const candidate of candidates) {
    const raw = asString(candidate);
    if (!raw) continue;
    const slug = raw.replace(/^.*\/p\//, '').split(/[/?#]/)[0].toLowerCase();
    if (/^[a-z0-9][a-z0-9-]*$/.test(slug)) return slug;
  }
  return title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function epicPrice(game: EpicCatalogGame): string | null {
  const price = isRecord(game.price) ? game.price : null;
  const total = price && isRecord(price.totalPrice) ? price.totalPrice : null;
  if (!total) return null;
  const display = asString(total.originalPriceDisplay);
  if (display && display !== '$0.00') return display;
  const cents = typeof total.originalPrice === 'number' ? total.originalPrice : null;
  const currency = asString(total.currencyCode) || 'USD';
  if (cents !== null && cents > 0) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
  }
  return null;
}

function epicImages(game: EpicCatalogGame): { image: string; heroImage: string } {
  if (!Array.isArray(game.keyImages)) return { image: '', heroImage: '' };
  const images = game.keyImages.filter((image: unknown): image is UnknownRecord => isRecord(image));
  const thumbnail = images.find((image) => /thumbnail/i.test(asString(image.type)));
  const wide = images.find((image) => /offerimagewide|dieselstorefrontwide/i.test(asString(image.type)));
  const fallback = images.find((image) => /offerimagetall/i.test(asString(image.type))) || images[0];
  const heroImage = httpsUrl(wide?.url) || httpsUrl(thumbnail?.url) || httpsUrl(fallback?.url);
  return {
    image: httpsUrl(thumbnail?.url) || heroImage,
    heroImage,
  };
}

function mapEpicPromotion(game: EpicCatalogGame, offer: UnknownRecord, upcoming: boolean): Giveaway | null {
  const rawTitle = asString(game.title);
  if (!rawTitle) return null;
  const mystery = isMysteryGame(rawTitle);
  const title = mystery ? 'Mystery Game' : rawTitle;
  const discount = isRecord(offer.discountSetting) ? offer.discountSetting : null;
  const price = isRecord(game.price) ? game.price : null;
  const totalPrice = price && isRecord(price.totalPrice) ? price.totalPrice : null;
  const isFree = discount?.discountPercentage === 100 || totalPrice?.discountPrice === 0 || mystery;
  if (!isFree) return null;

  const slug = epicSlug(game, title);
  const claimUrl = mystery || !slug ? EPIC_FREE_GAMES_URL : `https://store.epicgames.com/p/${encodeURIComponent(slug)}`;
  const startDate = asString(offer.startDate) || null;
  const originalPrice = epicPrice(game);
  const images = epicImages(game);
  return {
    id: `${asString(game.id) || slug || title}-${startDate || 'offer'}`,
    title,
    ...images,
    platforms: ['Epic Games'],
    worth: originalPrice,
    originalPrice,
    endDate: asString(offer.endDate) || null,
    ...(upcoming ? { startDate } : {}),
    claimUrl,
    description: asString(game.description) || 'Limited-time free game on the Epic Games Store.',
    source: 'epic',
    publishedAt: startDate,
  };
}

function normalizedTitle(title: string): string {
  return title.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

function normalizedClaimUrl(value: string): string {
  try {
    const url = new URL(value);
    url.search = '';
    url.hash = '';
    url.pathname = url.pathname.replace(/\/+$/, '');
    return url.href.toLowerCase();
  } catch {
    return value.trim().toLowerCase();
  }
}

function deduplicateGiveaways(games: Giveaway[]): Giveaway[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  return games.filter((game) => {
    const id = `${game.source}:${game.id.trim().toLowerCase()}`;
    const url = normalizedClaimUrl(game.claimUrl);
    const title = normalizedTitle(game.title);
    if (!title || seenIds.has(id) || seenUrls.has(url) || seenTitles.has(title)) return false;
    seenIds.add(id);
    seenUrls.add(url);
    seenTitles.add(title);
    return true;
  });
}

function mapEpic(value: unknown): { live: Giveaway[]; upcoming: Giveaway[] } {
  const live: Giveaway[] = [];
  const upcoming: Giveaway[] = [];
  for (const game of epicCatalogGames(value)) {
    const promotions = isRecord(game.promotions) ? game.promotions : null;
    if (!promotions) continue;
    for (const offer of promotionalOffers(promotions.promotionalOffers)) {
      const mapped = mapEpicPromotion(game, offer, false);
      if (mapped) live.push(mapped);
    }
    for (const offer of promotionalOffers(promotions.upcomingPromotionalOffers)) {
      const mapped = mapEpicPromotion(game, offer, true);
      if (mapped) upcoming.push(mapped);
    }
  }
  return { live: deduplicateGiveaways(live), upcoming: deduplicateGiveaways(upcoming) };
}

function lowEndHeuristic(title: string, genre: string, description: string): boolean {
  const text = `${title} ${genre} ${description}`.toLowerCase();
  if (/battle\s?royale|mmorpg|moba|high[- ]end|realistic\s+3d|ray\s+trac|simulation/i.test(text)) return false;
  return /2d|pixel|card|strategy|turn[- ]based|casual|puzzle|browser|retro|indie/i.test(text);
}

function mapFreeToGame(value: unknown): FreeToPlayGame[] {
  if (!Array.isArray(value)) throw new Error('Invalid FreeToGame response.');
  return value.slice(0, 60).flatMap((entry: unknown) => {
    if (!isRecord(entry)) return [];
    const title = asString(entry.title);
    const gameUrl = httpsUrl(entry.game_url);
    if (!title || !gameUrl) return [];
    const genre = asString(entry.genre);
    const description = asString(entry.short_description);
    return [{
      id: asString(entry.id) || title,
      title,
      genre,
      publisher: asString(entry.publisher) || asString(entry.developer),
      releaseDate: asString(entry.release_date),
      image: httpsUrl(entry.thumbnail),
      gameUrl,
      description,
      lowEndFriendly: lowEndHeuristic(title, genre, description),
    }];
  });
}

function parsedDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function isExpired(game: Giveaway, now: number): boolean {
  const endDate = parsedDate(game.endDate);
  return endDate !== null && endDate <= now;
}

function filterLiveGiveaways(games: Giveaway[], now: number): Giveaway[] {
  return games.filter((game) => {
    if (isExpired(game, now)) return false;
    const startDate = parsedDate(game.startDate);
    return startDate === null || startDate <= now;
  });
}

function filterUpcomingGiveaways(games: Giveaway[], now: number): Giveaway[] {
  return games.filter((game) => {
    if (isExpired(game, now)) return false;
    const startDate = parsedDate(game.startDate);
    return startDate === null || startDate > now;
  });
}

function sortNewestGiveaways(games: Giveaway[]): Giveaway[] {
  return games
    .map((game, index) => ({ game, index }))
    .sort((a, b) => {
      const aDate = parsedDate(a.game.publishedAt ?? a.game.startDate) ?? Number.NEGATIVE_INFINITY;
      const bDate = parsedDate(b.game.publishedAt ?? b.game.startDate) ?? Number.NEGATIVE_INFINITY;
      return bDate - aDate || a.index - b.index;
    })
    .map(({ game }) => game);
}

function mapSource<T>(
  result: PromiseSettledResult<unknown>,
  mapper: (value: unknown) => T,
  fallback: T
): { value: T; status: 'ok' | 'error' } {
  if (result.status === 'rejected') return { value: fallback, status: 'error' };
  try {
    return { value: mapper(result.value), status: 'ok' };
  } catch {
    return { value: fallback, status: 'error' };
  }
}

export default async function handler(
  request: FreeGamesRequest,
  response: FreeGamesResponseWriter
): Promise<void> {
  response.setHeader('Cache-Control', API_CACHE_CONTROL);
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const [gamerPowerResult, epicResult, freeToGameResult] = await Promise.allSettled([
    fetchJson(GAMERPOWER_URL),
    fetchJson(EPIC_URL),
    fetchJson(FREETOGAME_URL),
  ]);
  const gamerPowerMapped = mapSource(gamerPowerResult, mapGamerPower, []);
  const epicMapped = mapSource(epicResult, mapEpic, { live: [], upcoming: [] });
  const freeToGameMapped = mapSource(freeToGameResult, mapFreeToGame, []);
  const gamerPower = gamerPowerMapped.value;
  const epic = epicMapped.value;
  const freeToPlayPc = freeToGameMapped.value;
  const hasSuccess = [gamerPowerMapped.status, epicMapped.status, freeToGameMapped.status].some((status) => status === 'ok');
  const effectiveGamerPower = gamerPowerMapped.status === 'ok' ? gamerPower : lastKnownGood?.gamerPower ?? [];
  const effectiveEpicLive = epicMapped.status === 'ok' ? epic.live : lastKnownGood?.epicLive ?? [];
  const effectiveEpicUpcoming = epicMapped.status === 'ok' ? epic.upcoming : lastKnownGood?.epicUpcoming ?? [];
  const effectiveFreeToPlayPc = freeToGameMapped.status === 'ok' ? freeToPlayPc : lastKnownGood?.freeToPlayPc ?? [];
  const updatedAt = hasSuccess ? new Date().toISOString() : lastKnownGood?.updatedAt ?? new Date().toISOString();
  const gamerPowerTitles = new Set(effectiveGamerPower.map((game) => normalizedTitle(game.title)));
  const liveGiveaways = sortNewestGiveaways(filterLiveGiveaways(deduplicateGiveaways([
    ...effectiveGamerPower,
    ...effectiveEpicLive.filter((game) => !gamerPowerTitles.has(normalizedTitle(game.title))),
  ]), Date.now()));
  const upcomingFreebies = sortNewestGiveaways(filterUpcomingGiveaways(effectiveEpicUpcoming, Date.now()));
  const sources = {
    gamerpower: { status: gamerPowerMapped.status },
    epic: { status: epicMapped.status },
    freetogame: { status: freeToGameMapped.status },
  };
  if (hasSuccess) {
    lastKnownGood = {
      gamerPower: effectiveGamerPower,
      epicLive: effectiveEpicLive,
      epicUpcoming: effectiveEpicUpcoming,
      freeToPlayPc: effectiveFreeToPlayPc,
      updatedAt,
    };
    response.status(200).json({
      updatedAt,
      liveGiveaways,
      upcomingFreebies,
      freeToPlayPc: effectiveFreeToPlayPc,
      sources,
      ...(Object.values(sources).some((source) => source.status === 'error') ? { stale: true } : {}),
    });
    return;
  }

  if (lastKnownGood) {
    response.status(200).json({
      updatedAt: lastKnownGood.updatedAt,
      liveGiveaways: sortNewestGiveaways(filterLiveGiveaways(deduplicateGiveaways([
        ...lastKnownGood.gamerPower,
        ...lastKnownGood.epicLive.filter((game) => !lastKnownGood!.gamerPower.some((known) => normalizedTitle(known.title) === normalizedTitle(game.title))),
      ]), Date.now())),
      upcomingFreebies: sortNewestGiveaways(filterUpcomingGiveaways(lastKnownGood.epicUpcoming, Date.now())),
      freeToPlayPc: lastKnownGood.freeToPlayPc,
      sources,
      stale: true,
    });
    return;
  }

  response.setHeader('Cache-Control', 'no-store');
  response.status(503).json({
    updatedAt: new Date().toISOString(),
    liveGiveaways,
    upcomingFreebies,
    freeToPlayPc,
    sources,
    error: 'Free games data is temporarily unavailable.',
  });
}