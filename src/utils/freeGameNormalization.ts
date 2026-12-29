export type FreeGameStore = 'Epic Games' | 'Steam' | 'GOG' | 'itch.io' | 'IndieGala' | 'Ubisoft' | 'Humble' | 'Fanatical';
export type FreeGamePlatform = 'PC' | 'Mobile' | 'Android' | 'iOS';

export interface FreeGameOffer {
  id: string;
  title: string;
  rawTitle: string;
  image: string;
  heroImage: string;
  store: FreeGameStore | null;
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

export interface FreeGameStorePlatformInput {
  store?: unknown;
  store_name?: unknown;
  storeName?: unknown;
  distribution?: unknown;
  platform?: unknown;
  platforms?: unknown;
  operating_systems?: unknown;
  title?: unknown;
  url?: unknown;
}

const STORE_LABELS: Array<{ store: FreeGameStore; aliases: string[] }> = [
  { store: 'Epic Games', aliases: ['epic games store', 'epicgamesstore', 'epic games', 'epic'] },
  { store: 'Steam', aliases: ['steam'] },
  { store: 'GOG', aliases: ['gog.com', 'gog'] },
  { store: 'itch.io', aliases: ['itch.io', 'itchio', 'itch io'] },
  { store: 'IndieGala', aliases: ['indiegala', 'indie gala'] },
  { store: 'Ubisoft', aliases: ['ubisoft'] },
  { store: 'Humble', aliases: ['humble bundle', 'humblebundle', 'humble'] },
  { store: 'Fanatical', aliases: ['fanatical'] },
];

const PLATFORM_STORE_HOSTS: Array<{ store: FreeGameStore; host: RegExp }> = [
  { store: 'Epic Games', host: /(?:^|\.)epicgames\.com$/i },
  { store: 'Steam', host: /(?:^|\.)steampowered\.com$/i },
  { store: 'GOG', host: /(?:^|\.)gog\.com$/i },
  { store: 'itch.io', host: /(?:^|\.)itch\.io$/i },
  { store: 'IndieGala', host: /(?:^|\.)indiegala\.com$/i },
  { store: 'Ubisoft', host: /(?:^|\.)ubisoft\.com$/i },
  { store: 'Humble', host: /(?:^|\.)humblebundle\.com$/i },
  { store: 'Fanatical', host: /(?:^|\.)fanatical\.com$/i },
];

function valueText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join(', ');
  return '';
}

export function isFreeGameOffer(value: unknown): value is FreeGameOffer {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const game = value as Record<string, unknown>;
  const validOptionalString = (item: unknown) => item === undefined || item === null || typeof item === 'string';
  return typeof game.id === 'string'
    && Boolean(game.id.trim())
    && typeof game.title === 'string'
    && Boolean(game.title.trim())
    && typeof game.rawTitle === 'string'
    && typeof game.image === 'string'
    && typeof game.heroImage === 'string'
    && (game.store === null || STORE_LABELS.some(({ store }) => store === game.store))
    && Array.isArray(game.platforms)
    && game.platforms.every((platform) => platform === 'PC' || platform === 'Mobile' || platform === 'Android' || platform === 'iOS')
    && (game.worth === null || typeof game.worth === 'string')
    && (game.originalPrice === null || typeof game.originalPrice === 'string')
    && (game.endDate === null || typeof game.endDate === 'string')
    && typeof game.claimUrl === 'string'
    && typeof game.description === 'string'
    && (game.source === 'gamerpower' || game.source === 'epic')
    && validOptionalString(game.startDate)
    && validOptionalString(game.publishedAt);
}

function matchStore(value: string): FreeGameStore | null {
  const normalized = value.toLocaleLowerCase('en-US');
  for (const { store, aliases } of STORE_LABELS) {
    if (aliases.some((alias) => normalized.includes(alias))) return store;
  }
  return null;
}

function storeFromUrl(value: string): FreeGameStore | null {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return PLATFORM_STORE_HOSTS.find(({ host: pattern }) => pattern.test(host))?.store ?? null;
  } catch {
    return null;
  }
}

function titleSuffixStore(value: string): FreeGameStore | null {
  const suffix = value.match(/\(([^()]*)\)\s*(?:giveaway|free\s*game)?\s*$/i)?.[1];
  return suffix ? matchStore(suffix) : null;
}

export function cleanFreeGameTitle(value: unknown): string {
  let title = valueText(value).replace(/\s+/g, ' ');
  const storeOrPlatform = '(?:Epic\\s+Games(?:\\s+Store)?|Steam|GOG(?:\\.com)?|itch(?:\\.io|io)?|Indie\\s*Gala|Ubisoft|Humble(?:\\s+Bundle)?|Fanatical|Mobile|Android|iOS|PC)';
  for (let pass = 0; pass < 3; pass += 1) {
    const previous = title;
    title = title.replace(/\s*\((?:free)\)\s*$/i, '');
    title = title.replace(new RegExp(`\\s*\\(${storeOrPlatform}\\)\\s*(?:Giveaway|Free\\s*Game)?\\s*$`, 'i'), '');
    title = title.replace(/\s*(?:giveaway|free\s*game)\s*$/i, '');
    if (title === previous) break;
  }
  return title.replace(/\s+/g, ' ').trim();
}

export function normalizedFreeGameTitle(value: unknown): string {
  return cleanFreeGameTitle(value)
    .normalize('NFKD')
    .toLocaleLowerCase('en-US')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function extractFreeGameStoreAndPlatforms(input: FreeGameStorePlatformInput): {
  store: FreeGameStore | null;
  platforms: FreeGamePlatform[];
} {
  const safeInput = typeof input === 'object' && input !== null ? input : {};
  const title = valueText(safeInput.title);
  const url = valueText(safeInput.url);
  const structuredStore = [safeInput.store, safeInput.store_name, safeInput.storeName, safeInput.distribution]
    .map(valueText)
    .map(matchStore)
    .find((store): store is FreeGameStore => store !== null);
  const platformField = [safeInput.platforms, safeInput.platform, safeInput.operating_systems].map(valueText).filter(Boolean).join(', ');
  const store = structuredStore
    ?? matchStore(platformField)
    ?? titleSuffixStore(title)
    ?? storeFromUrl(url);

  const platformText = `${platformField} ${title}`.toLocaleLowerCase('en-US');
  const platforms: FreeGamePlatform[] = [];
  const add = (platform: FreeGamePlatform) => {
    if (!platforms.includes(platform)) platforms.push(platform);
  };
  if (/\bpc\b|windows|macos|linux/.test(platformText)) add('PC');
  if (/\bmobile\b/.test(platformText)) add('Mobile');
  if (/android/.test(platformText)) {
    add('Mobile');
    add('Android');
  }
  if (/\bios\b|iphone|ipad/.test(platformText)) {
    add('Mobile');
    add('iOS');
  }
  if (platforms.length === 0 && store && ['Epic Games', 'Steam', 'GOG', 'itch.io', 'IndieGala', 'Ubisoft', 'Humble', 'Fanatical'].includes(store)) {
    add('PC');
  }
  return { store, platforms };
}

export function canonicalFreeGameDedupKey(game: Pick<FreeGameOffer, 'title' | 'rawTitle' | 'store'>): string {
  const rawTitle = typeof game?.rawTitle === 'string' && game.rawTitle ? game.rawTitle : game?.title;
  const title = normalizedFreeGameTitle(rawTitle);
  const store = typeof game?.store === 'string' ? game.store.toLocaleLowerCase('en-US') : '';
  return `${title}::${store}`;
}

function dateTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function datePrecision(value: string | null): number {
  const timestamp = dateTimestamp(value);
  if (timestamp === null) return 0;
  return /T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(value ?? '') ? 2 : 1;
}

function preferEndDate(first: FreeGameOffer, second: FreeGameOffer): string | null {
  const firstPrecision = datePrecision(first.endDate);
  const secondPrecision = datePrecision(second.endDate);
  if (firstPrecision !== secondPrecision) return firstPrecision > secondPrecision ? first.endDate : second.endDate;
  if (first.source !== second.source) return first.source === 'epic' ? first.endDate : second.endDate;
  return first.endDate ?? second.endDate;
}

function isOfficialStoreUrl(value: string, store: FreeGameStore | null): boolean {
  if (!store) return false;
  return storeFromUrl(value) === store;
}

function chooseImage(first: FreeGameOffer, second: FreeGameOffer): { image: string; heroImage: string } {
  const preferred = first.source === 'epic' ? first : second.source === 'epic' ? second : null;
  const image = preferred?.heroImage || preferred?.image || first.image || second.image;
  const heroImage = preferred?.heroImage || first.heroImage || second.heroImage || image;
  return { image, heroImage };
}

function isRichDescription(game: FreeGameOffer): boolean {
  const description = game.description.trim();
  if (!description) return false;
  const normalizedDescription = normalizedFreeGameTitle(description);
  return normalizedDescription !== normalizedFreeGameTitle(game.title)
    && normalizedDescription !== normalizedFreeGameTitle(game.rawTitle);
}

function mergeFreeGameOffers(first: FreeGameOffer, second: FreeGameOffer): FreeGameOffer {
  const firstOfficial = isOfficialStoreUrl(first.claimUrl, first.store);
  const secondOfficial = isOfficialStoreUrl(second.claimUrl, second.store);
  const claimUrl = secondOfficial && !firstOfficial ? second.claimUrl : first.claimUrl || second.claimUrl;
  const firstRich = isRichDescription(first);
  const secondRich = isRichDescription(second);
  const description = secondRich && (!firstRich || second.description.length > first.description.length)
    ? second.description
    : first.description;
  const images = chooseImage(first, second);
  const platformUnion = [...first.platforms, ...second.platforms].filter((platform, index, list) => list.indexOf(platform) === index);
  const firstTitle = cleanFreeGameTitle(first.title);
  const secondTitle = cleanFreeGameTitle(second.title);
  const title = firstTitle.length <= secondTitle.length ? firstTitle : secondTitle;

  return {
    ...first,
    id: first.id,
    title,
    rawTitle: first.rawTitle || second.rawTitle,
    ...images,
    store: first.store ?? second.store,
    platforms: platformUnion,
    worth: first.worth ?? second.worth,
    originalPrice: first.originalPrice ?? second.originalPrice,
    endDate: preferEndDate(first, second),
    claimUrl,
    description,
    source: second.source === 'epic' && secondOfficial ? second.source : first.source,
    startDate: first.startDate ?? second.startDate,
    publishedAt: first.publishedAt ?? second.publishedAt,
  };
}

export function deduplicateFreeGameOffers(games: FreeGameOffer[]): FreeGameOffer[] {
  const unique: FreeGameOffer[] = [];
  for (const game of (Array.isArray(games) ? games.filter(isFreeGameOffer) : [])) {
    const normalizedTitle = normalizedFreeGameTitle(game.rawTitle || game.title);
    if (!normalizedTitle) continue;
    const duplicateIndex = unique.findIndex((existing) => {
      if (normalizedFreeGameTitle(existing.rawTitle || existing.title) !== normalizedTitle) return false;
      return !existing.store || !game.store || existing.store === game.store;
    });
    if (duplicateIndex < 0) unique.push({ ...game, title: cleanFreeGameTitle(game.title) });
    else unique[duplicateIndex] = mergeFreeGameOffers(unique[duplicateIndex], game);
  }
  return unique;
}