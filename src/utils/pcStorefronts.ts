export type StorePlatformId =
  | 'steam'
  | 'epic'
  | 'battlenet'
  | 'riot'
  | 'ea'
  | 'ubisoft'
  | 'gog'
  | 'xbox'
  | 'itch'
  | 'official';

export interface StorefrontDefinition {
  id: StorePlatformId;
  label: string;
  labelAr: string;
  domains: readonly string[];
}

export interface ResolvedStorefrontLink {
  platform: StorePlatformId;
  label: string;
  url: string;
  domain: string;
}

export const STOREFRONT_DEFINITIONS: readonly StorefrontDefinition[] = [
  { id: 'steam', label: 'Steam', labelAr: 'Steam', domains: ['store.steampowered.com'] },
  { id: 'epic', label: 'Epic Games', labelAr: 'Epic Games', domains: ['store.epicgames.com', 'epicgames.com'] },
  { id: 'battlenet', label: 'Battle.net', labelAr: 'Battle.net', domains: ['shop.battle.net', 'battle.net', 'blizzard.com'] },
  { id: 'riot', label: 'Riot Games', labelAr: 'Riot Games', domains: ['riotgames.com', 'playvalorant.com', 'leagueoflegends.com'] },
  { id: 'ea', label: 'EA App', labelAr: 'EA App', domains: ['ea.com'] },
  { id: 'ubisoft', label: 'Ubisoft Connect', labelAr: 'Ubisoft Connect', domains: ['store.ubisoft.com', 'ubisoft.com'] },
  { id: 'gog', label: 'GOG', labelAr: 'GOG', domains: ['gog.com'] },
  { id: 'xbox', label: 'Xbox / Microsoft Store', labelAr: 'Xbox / Microsoft Store', domains: ['xbox.com', 'microsoft.com'] },
  { id: 'itch', label: 'itch.io', labelAr: 'itch.io', domains: ['itch.io'] },
  { id: 'official', label: 'Official Website', labelAr: 'الموقع الرسمي', domains: [] },
];

const PLATFORM_PRIORITY = new Map(STOREFRONT_DEFINITIONS.map(({ id }, index) => [id, index]));

const LEGACY_PLATFORM_IDS: Record<string, StorePlatformId> = {
  steam: 'steam',
  'epic games': 'epic',
  epic: 'epic',
  'battle.net': 'battlenet',
  battlenet: 'battlenet',
  'riot games': 'riot',
  riot: 'riot',
  'ea app': 'ea',
  ea: 'ea',
  'ubisoft connect': 'ubisoft',
  ubisoft: 'ubisoft',
  gog: 'gog',
  'microsoft store': 'xbox',
  xbox: 'xbox',
  'xbox / microsoft store': 'xbox',
  'itch.io': 'itch',
  itch: 'itch',
  'official site': 'official',
  'official website': 'official',
  official: 'official',
};

const ADMIN_PLATFORM_LABELS: Record<StorePlatformId, string> = {
  steam: 'Steam',
  epic: 'Epic Games',
  battlenet: 'Battle.net',
  riot: 'Riot Games',
  ea: 'EA App',
  ubisoft: 'Ubisoft Connect',
  gog: 'GOG',
  xbox: 'Xbox / Microsoft Store',
  itch: 'itch.io',
  official: 'Official Site',
};

const TRACKING_PARAMETERS = /^(utm_.+|ref|referrer|source|campaign|campaignid|affiliate|affiliateid|partner|partnerid|fbclid|gclid)$/i;

function definitionFor(platform: StorePlatformId): StorefrontDefinition {
  return STOREFRONT_DEFINITIONS.find((item) => item.id === platform) ?? STOREFRONT_DEFINITIONS[STOREFRONT_DEFINITIONS.length - 1];
}

function hostnameMatches(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function knownPlatformForHostname(hostname: string): StorePlatformId | null {
  for (const storefront of STOREFRONT_DEFINITIONS) {
    if (storefront.domains.some((domain) => hostnameMatches(hostname, domain))) return storefront.id;
  }
  return null;
}

export function normalizeGameTitle(title: string): string {
  return title
    .toLocaleLowerCase('en-US')
    .replace(/[®™©]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function getStorePlatformId(value: unknown): StorePlatformId | null {
  return typeof value === 'string' ? LEGACY_PLATFORM_IDS[value.trim().toLocaleLowerCase('en-US')] ?? null : null;
}

export function detectAdminStorePlatform(value: string): string | null {
  const platform = detectStorePlatform(value);
  if (platform) return ADMIN_PLATFORM_LABELS[platform];
  return sanitizeStoreUrl(value) ? ADMIN_PLATFORM_LABELS.official : null;
}

export function sortAdminStoreLinks<T extends { platform: string; url: string }>(links: readonly T[]): T[] {
  return [...links].sort((a, b) => {
    const aId = (detectAdminStorePlatform(a.url) ? getStorePlatformId(detectAdminStorePlatform(a.url)) : null) ?? getStorePlatformId(a.platform) ?? 'official';
    const bId = (detectAdminStorePlatform(b.url) ? getStorePlatformId(detectAdminStorePlatform(b.url)) : null) ?? getStorePlatformId(b.platform) ?? 'official';
    return (PLATFORM_PRIORITY.get(aId) ?? 99) - (PLATFORM_PRIORITY.get(bId) ?? 99);
  });
}

export function detectStorePlatform(value: string): StorePlatformId | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return knownPlatformForHostname(url.hostname.toLocaleLowerCase('en-US'));
  } catch {
    return null;
  }
}

export function sanitizeStoreUrl(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (hostnameMatches(url.hostname.toLocaleLowerCase('en-US'), 'freetogame.com')) return null;
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMETERS.test(key)) url.searchParams.delete(key);
    }
    return url;
  } catch {
    return null;
  }
}

export function createStorefrontLink(platform: StorePlatformId, value: string): ResolvedStorefrontLink | null {
  const url = sanitizeStoreUrl(value);
  if (!url) return null;
  const hostname = url.hostname.toLocaleLowerCase('en-US');
  const definition = definitionFor(platform);
  if (platform !== 'official' && !definition.domains.some((domain) => hostnameMatches(hostname, domain))) return null;
  return {
    platform,
    label: definition.label,
    url: url.href,
    domain: hostname.replace(/^www\./, ''),
  };
}

function linkQuality(link: ResolvedStorefrontLink): number {
  const url = new URL(link.url);
  const segments = url.pathname.split('/').filter(Boolean).length;
  return (url.search ? 100 : 0) + (url.hostname.startsWith('www.') ? 10 : 0) - Math.min(segments, 20);
}

export function sortStorefrontLinks(links: readonly ResolvedStorefrontLink[]): ResolvedStorefrontLink[] {
  const unique = new Map<StorePlatformId, ResolvedStorefrontLink>();
  for (const link of links) {
    const normalized = createStorefrontLink(link.platform, link.url);
    if (!normalized) continue;
    const previous = unique.get(normalized.platform);
    if (!previous || linkQuality(normalized) < linkQuality(previous)) unique.set(normalized.platform, normalized);
  }
  return [...unique.values()].sort((a, b) => (PLATFORM_PRIORITY.get(a.platform) ?? 99) - (PLATFORM_PRIORITY.get(b.platform) ?? 99));
}

export function normalizeStorefrontLinks(value: unknown): ResolvedStorefrontLink[] {
  if (!Array.isArray(value)) return [];
  const links = value.flatMap((entry): ResolvedStorefrontLink[] => {
    if (typeof entry !== 'object' || entry === null || !('url' in entry) || typeof entry.url !== 'string') return [];
    const record = entry as { platform?: unknown; url: string };
    const declared = getStorePlatformId(record.platform);
    const detected = detectStorePlatform(record.url);
    const platform = declared === 'official' ? declared : detected ?? declared;
    if (!platform) return [];
    const link = createStorefrontLink(platform, record.url);
    return link ? [link] : [];
  });
  return sortStorefrontLinks(links);
}

interface CuratedTitleLinks {
  title: string;
  links: Array<[Exclude<StorePlatformId, 'steam'>, string]>;
}

const CURATED_TITLE_LINKS: CuratedTitleLinks[] = [
  { title: 'Overwatch 2', links: [['battlenet', 'https://us.shop.battle.net/en-us/product/overwatch'], ['official', 'https://overwatch.blizzard.com/']] },
  { title: 'Apex Legends', links: [['epic', 'https://store.epicgames.com/en-US/p/apex-legends-006cde'], ['ea', 'https://www.ea.com/games/apex-legends'], ['official', 'https://www.ea.com/games/apex-legends']] },
  { title: 'Fortnite', links: [['epic', 'https://store.epicgames.com/en-US/p/fortnite'], ['official', 'https://www.fortnite.com/']] },
  { title: 'Rocket League', links: [['epic', 'https://store.epicgames.com/en-US/p/rocket-league'], ['official', 'https://www.rocketleague.com/']] },
  { title: 'Fall Guys', links: [['epic', 'https://store.epicgames.com/en-US/p/fall-guys'], ['official', 'https://www.fallguys.com/']] },
  { title: 'VALORANT', links: [['epic', 'https://store.epicgames.com/en-US/p/valorant'], ['riot', 'https://playvalorant.com/']] },
  { title: 'League of Legends', links: [['epic', 'https://store.epicgames.com/en-US/p/league-of-legends'], ['riot', 'https://www.leagueoflegends.com/']] },
  { title: 'Genshin Impact', links: [['epic', 'https://store.epicgames.com/en-US/p/genshin-impact'], ['official', 'https://genshin.hoyoverse.com/']] },
  { title: 'Honkai: Star Rail', links: [['epic', 'https://store.epicgames.com/en-US/p/honkai-star-rail'], ['official', 'https://hsr.hoyoverse.com/']] },
  { title: 'Warframe', links: [['epic', 'https://store.epicgames.com/en-US/p/warframe'], ['official', 'https://www.warframe.com/download']] },
  { title: 'Destiny 2', links: [['epic', 'https://store.epicgames.com/en-US/p/destiny-2'], ['xbox', 'https://www.xbox.com/en-us/games/store/Destiny-2/BPQ955FQFPH6'], ['official', 'https://www.bungie.net/7/en/Destiny']] },
  { title: 'PUBG: BATTLEGROUNDS', links: [['epic', 'https://store.epicgames.com/en-US/p/pubg-59c1d9'], ['official', 'https://pubg.com/']] },
  { title: 'Counter-Strike 2', links: [['official', 'https://www.counter-strike.net/cs2']] },
  { title: 'Dota 2', links: [['official', 'https://www.dota2.com/']] },
  { title: 'Halo Infinite', links: [['xbox', 'https://www.xbox.com/en-us/games/halo-infinite'], ['official', 'https://www.halowaypoint.com/halo-infinite']] },
  { title: 'Call of Duty: Warzone', links: [['battlenet', 'https://us.shop.battle.net/en-us/product/call-of-duty-warzone-2'], ['xbox', 'https://www.xbox.com/en-us/games/store/call-of-duty-warzone/9nnfg8bqrcxl'], ['official', 'https://www.callofduty.com/warzone']] },
  { title: 'Path of Exile', links: [['epic', 'https://store.epicgames.com/en-US/p/path-of-exile'], ['official', 'https://www.pathofexile.com/']] },
  { title: 'Brawlhalla', links: [['epic', 'https://store.epicgames.com/en-US/p/brawlhalla'], ['ubisoft', 'https://store.ubisoft.com/us/brawlhalla/6077f2aa5cdf9a268c10d3dd.html?lang=en_US'], ['official', 'https://www.brawlhalla.com/']] },
  { title: 'Team Fortress 2', links: [['official', 'https://www.teamfortress.com/']] },
  { title: 'World of Tanks', links: [['official', 'https://worldoftanks.com/']] },
  { title: 'World of Warships', links: [['epic', 'https://store.epicgames.com/en-US/p/world-of-warships'], ['official', 'https://worldofwarships.com/']] },
  { title: 'War Thunder', links: [['official', 'https://warthunder.com/']] },
  { title: 'Lost Ark', links: [['official', 'https://www.playlostark.com/']] },
  { title: 'NARAKA: BLADEPOINT', links: [['xbox', 'https://www.xbox.com/en-us/play/games/naraka-bladepoint/9p8sqqj5t94b'], ['official', 'https://www.narakathegame.com/']] },
  { title: 'Marvel Rivals', links: [['epic', 'https://store.epicgames.com/p/marvel-rivals-182004'], ['official', 'https://www.marvelrivals.com/']] },
  { title: 'THE FINALS', links: [['official', 'https://www.reachthefinals.com/']] },
  { title: 'Once Human', links: [['epic', 'https://store.epicgames.com/en-US/p/once-human-b5c576'], ['official', 'https://www.oncehuman.game/']] },
  { title: 'SMITE 2', links: [['epic', 'https://store.epicgames.com/en-US/p/smite-2'], ['official', 'https://www.smite2.com/']] },
  { title: 'Enlisted', links: [['official', 'https://enlisted.net/']] },
  { title: 'RuneScape', links: [['official', 'https://www.runescape.com/']] },
  { title: 'Old School RuneScape', links: [['official', 'https://oldschool.runescape.com/']] },
  { title: 'Guild Wars 2', links: [['epic', 'https://store.epicgames.com/p/guild-wars-2-c4f2b3'], ['official', 'https://www.guildwars2.com/']] },
  { title: 'Star Wars: The Old Republic', links: [['official', 'https://www.swtor.com/']] },
  { title: 'Trackmania', links: [['epic', 'https://store.epicgames.com/en-US/p/trackmania'], ['ubisoft', 'https://store.ubisoft.com/us/trackmania/5e8b58345cdf9a12c868c878.html'], ['official', 'https://www.trackmania.com/']] },
  { title: 'Paladins', links: [['epic', 'https://store.epicgames.com/en-US/p/paladins'], ['official', 'https://www.paladins.com/']] },
  { title: 'Roblox', links: [['xbox', 'https://apps.microsoft.com/detail/9pmf91n3lz3m'], ['official', 'https://www.roblox.com/']] },
  { title: 'Palia', links: [['official', 'https://palia.com/']] },
  { title: 'Yu-Gi-Oh! Master Duel', links: [['official', 'https://www.konami.com/yugioh/masterduel/']] },
  { title: 'EVE Online', links: [['official', 'https://www.eveonline.com/']] },
  { title: 'MapleStory', links: [['official', 'https://www.nexon.com/maplestory/']] },
  { title: 'Crossout', links: [['official', 'https://crossout.net/']] },
];

export function getCuratedStorefrontLinks(title: string): ResolvedStorefrontLink[] {
  const normalizedTitle = normalizeGameTitle(title);
  const entry = CURATED_TITLE_LINKS.find((item) => normalizeGameTitle(item.title) === normalizedTitle);
  if (!entry) return [];
  return sortStorefrontLinks(entry.links.flatMap(([platform, url]) => {
    const link = createStorefrontLink(platform, url);
    return link ? [link] : [];
  }));
}

export function findExactSteamStoreLink(title: string, searchResults: unknown): ResolvedStorefrontLink | null {
  if (!Array.isArray(searchResults)) return null;
  const normalizedTitle = normalizeGameTitle(title);
  if (!normalizedTitle) return null;
  for (const result of searchResults) {
    if (typeof result !== 'object' || result === null || !('name' in result) || typeof result.name !== 'string' ||
      !('id' in result) || (typeof result.id !== 'number' && (typeof result.id !== 'string' || !/^\d+$/.test(result.id))) ||
      normalizeGameTitle(result.name) !== normalizedTitle) continue;
    const appId = String(result.id);
    if (!/^\d{1,12}$/.test(appId) || Number(appId) <= 0) continue;
    return createStorefrontLink('steam', `https://store.steampowered.com/app/${appId}/`);
  }
  return null;
}