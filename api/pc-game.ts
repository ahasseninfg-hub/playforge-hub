interface PcGameRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface PcGameResponse {
  setHeader(name: string, value: string): void;
  status(code: number): PcGameResponse;
  json(body: unknown): void;
}

type UnknownRecord = Record<string, unknown>;
const CACHE_CONTROL = 'public, s-maxage=21600, stale-while-revalidate=86400';

type StorePlatformId = 'steam' | 'epic' | 'battlenet' | 'riot' | 'ea' | 'ubisoft' | 'gog' | 'xbox' | 'itch' | 'official';

interface ResolvedStorefrontLink {
  platform: StorePlatformId;
  label: string;
  url: string;
  domain: string;
}

const STOREFRONTS: Array<{ id: StorePlatformId; label: string; domains: string[] }> = [
  { id: 'steam', label: 'Steam', domains: ['store.steampowered.com'] },
  { id: 'epic', label: 'Epic Games', domains: ['store.epicgames.com', 'epicgames.com'] },
  { id: 'battlenet', label: 'Battle.net', domains: ['shop.battle.net', 'battle.net', 'blizzard.com'] },
  { id: 'riot', label: 'Riot Games', domains: ['riotgames.com', 'playvalorant.com', 'leagueoflegends.com'] },
  { id: 'ea', label: 'EA App', domains: ['ea.com'] },
  { id: 'ubisoft', label: 'Ubisoft Connect', domains: ['store.ubisoft.com', 'ubisoft.com'] },
  { id: 'gog', label: 'GOG', domains: ['gog.com'] },
  { id: 'xbox', label: 'Xbox / Microsoft Store', domains: ['xbox.com', 'microsoft.com'] },
  { id: 'itch', label: 'itch.io', domains: ['itch.io'] },
  { id: 'official', label: 'Official Website', domains: [] },
];
const PLATFORM_PRIORITY = new Map(STOREFRONTS.map(({ id }, index) => [id, index]));
const TRACKING_PARAMETERS = /^(utm_.+|ref|referrer|source|campaign|campaignid|affiliate|affiliateid|partner|partnerid|fbclid|gclid)$/i;

function normalizeGameTitle(title: string): string {
  return title
    .toLocaleLowerCase('en-US')
    .replace(/[®™©]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function hostnameMatches(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function detectStorePlatform(value: string): StorePlatformId | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    const hostname = url.hostname.toLocaleLowerCase('en-US');
    return STOREFRONTS.find(({ domains }) => domains.some((domain) => hostnameMatches(hostname, domain)))?.id ?? null;
  } catch {
    return null;
  }
}

function sanitizeStoreUrl(value: string): URL | null {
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

function createStorefrontLink(platform: StorePlatformId, value: string): ResolvedStorefrontLink | null {
  const url = sanitizeStoreUrl(value);
  if (!url) return null;
  const storefront = STOREFRONTS.find((item) => item.id === platform);
  if (!storefront || (platform !== 'official' && !storefront.domains.some((domain) => hostnameMatches(url.hostname, domain)))) return null;
  return {
    platform,
    label: storefront.label,
    url: url.href,
    domain: url.hostname.toLocaleLowerCase('en-US').replace(/^www\./, ''),
  };
}

function linkQuality(link: ResolvedStorefrontLink): number {
  const url = new URL(link.url);
  const segments = url.pathname.split('/').filter(Boolean).length;
  return (url.search ? 100 : 0) + (url.hostname.startsWith('www.') ? 10 : 0) - Math.min(segments, 20);
}

function sortStorefrontLinks(links: readonly ResolvedStorefrontLink[]): ResolvedStorefrontLink[] {
  const unique = new Map<StorePlatformId, ResolvedStorefrontLink>();
  for (const link of links) {
    const normalized = createStorefrontLink(link.platform, link.url);
    if (!normalized) continue;
    const previous = unique.get(normalized.platform);
    if (!previous || linkQuality(normalized) < linkQuality(previous)) unique.set(normalized.platform, normalized);
  }
  return [...unique.values()].sort((a, b) => (PLATFORM_PRIORITY.get(a.platform) ?? 99) - (PLATFORM_PRIORITY.get(b.platform) ?? 99));
}

const CURATED_TITLE_LINKS: Array<{ title: string; links: Array<[Exclude<StorePlatformId, 'steam'>, string]> }> = [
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

function getCuratedStorefrontLinks(title: string): ResolvedStorefrontLink[] {
  const normalizedTitle = normalizeGameTitle(title);
  const entry = CURATED_TITLE_LINKS.find((item) => normalizeGameTitle(item.title) === normalizedTitle);
  if (!entry) return [];
  return sortStorefrontLinks(entry.links.flatMap(([platform, url]) => {
    const link = createStorefrontLink(platform, url);
    return link ? [link] : [];
  }));
}

function findExactSteamStoreLink(title: string, searchResults: unknown): ResolvedStorefrontLink | null {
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

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function httpsUrl(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function isFreeToGameHost(hostname: string): boolean {
  return hostname === 'freetogame.com' || hostname === 'www.freetogame.com';
}

function initialFreeToGameUrl(value: unknown): URL | null {
  try {
    const url = new URL(text(value));
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    return isFreeToGameHost(url.hostname.toLowerCase()) ? url : null;
  } catch {
    return null;
  }
}

async function withAbortTimeout<T>(timeoutMs: number, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await operation(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}

async function resolveFreeToGameRedirect(value: unknown): Promise<ResolvedStorefrontLink | null> {
  return withAbortTimeout(3000, async (signal) => {
    let current = initialFreeToGameUrl(value);
    if (!current) return null;

    for (let hop = 0; hop < 5; hop += 1) {
      const currentPlatform = detectStorePlatform(current.href);
      if (!isFreeToGameHost(current.hostname.toLowerCase()) && !currentPlatform) return null;
      const response = await fetch(current.href, {
        headers: { Accept: 'text/html,*/*' },
        redirect: 'manual',
        signal,
      });
      if (response.status >= 400) return null;
      const location = response.headers.get('location');
      if (!location || ![301, 302, 303, 307, 308].includes(response.status)) {
        const finalUrl = response.url && response.url !== current.href ? response.url : current.href;
        const finalPlatform = detectStorePlatform(finalUrl);
        return finalPlatform ? createStorefrontLink(finalPlatform, finalUrl) : null;
      }

      let destination: URL;
      try {
        destination = new URL(location, current);
      } catch {
        return null;
      }
      if (destination.protocol !== 'https:' || destination.username || destination.password || (destination.port && destination.port !== '443')) return null;
      const hostname = destination.hostname.toLowerCase();
      if (!isFreeToGameHost(hostname) && !detectStorePlatform(destination.href)) return null;
      current = destination;
    }
    return null;
  });
}

async function searchExactSteamStore(title: string): Promise<ResolvedStorefrontLink | null> {
  return withAbortTimeout(3000, async (signal) => {
    const endpoint = new URL('https://store.steampowered.com/api/storesearch/');
    endpoint.searchParams.set('term', title);
    endpoint.searchParams.set('l', 'english');
    endpoint.searchParams.set('cc', 'US');
    const response = await fetch(endpoint.href, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal,
    });
    if (!response.ok) return null;
    const result: unknown = await response.json();
    return isRecord(result) ? findExactSteamStoreLink(title, result.items) : null;
  });
}

async function resolveStorefronts(title: string, gameUrl: unknown): Promise<ResolvedStorefrontLink[]> {
  const [redirectResult, steamResult] = await Promise.allSettled([
    (async () => {
      try {
        return await resolveFreeToGameRedirect(gameUrl);
      } catch {
        return null;
      }
    })(),
    (async () => {
      try {
        return await searchExactSteamStore(title);
      } catch {
        return null;
      }
    })(),
  ]);
  const links = [
    ...getCuratedStorefrontLinks(title),
    ...(redirectResult.status === 'fulfilled' && redirectResult.value ? [redirectResult.value] : []),
    ...(steamResult.status === 'fulfilled' && steamResult.value ? [steamResult.value] : []),
  ];
  return sortStorefrontLinks(links);
}

function mapRequirements(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const fields = ['os', 'processor', 'memory', 'graphics', 'storage'] as const;
  const mapped: Record<string, string> = {};
  for (const field of fields) {
    const content = text(value[field]);
    if (content) mapped[field === 'processor' ? 'cpu' : field === 'memory' ? 'ram' : field === 'graphics' ? 'gpu' : field] = content;
  }
  return mapped;
}

function getNumericId(request: PcGameRequest): string | null {
  const raw = request.query?.id;
  if (typeof raw !== 'string' || !/^\d{1,10}$/.test(raw)) return null;
  const numeric = Number(raw);
  return Number.isSafeInteger(numeric) && numeric > 0 ? String(numeric) : null;
}

export default async function handler(request: PcGameRequest, response: PcGameResponse): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.setHeader('Cache-Control', 'no-store');
    response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const id = getNumericId(request);
  if (!id) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(400).json({ error: 'INVALID_GAME_ID' });
    return;
  }

  try {
    const upstream = await fetch(`https://www.freetogame.com/api/game?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (upstream.status === 404) {
      response.setHeader('Cache-Control', 'no-store');
      response.status(404).json({ error: 'GAME_NOT_FOUND' });
      return;
    }
    if (!upstream.ok) throw new Error('FreeToGame returned an unsuccessful response.');

    let value: unknown;
    try {
      value = await upstream.json();
    } catch {
      throw new Error('FreeToGame returned invalid JSON.');
    }
    if (!isRecord(value) || String(value.id) !== id || !text(value.title)) {
      response.setHeader('Cache-Control', 'no-store');
      response.status(502).json({ error: 'INVALID_UPSTREAM_DATA' });
      return;
    }

    const gameUrl = httpsUrl(value.game_url);
    const title = text(value.title);
    let storeLinks = getCuratedStorefrontLinks(title);
    try {
      storeLinks = await resolveStorefronts(title, value.game_url);
    } catch {
      // Link lookups are optional: keep the detail response usable with curated links.
    }
    const screenshots = Array.isArray(value.screenshots)
      ? value.screenshots.flatMap((item) => isRecord(item) ? [httpsUrl(item.image)] : []).filter(Boolean)
      : [];
    response.setHeader('Cache-Control', CACHE_CONTROL);
    response.status(200).json({
      id,
      title,
      description: text(value.description),
      genre: text(value.genre),
      publisher: text(value.publisher),
      developer: text(value.developer),
      releaseDate: text(value.release_date),
      image: httpsUrl(value.thumbnail),
      gameUrl,
      store_links: storeLinks,
      minimumRequirements: mapRequirements(value.minimum_system_requirements),
      screenshots,
    });
  } catch {
    response.setHeader('Cache-Control', 'no-store');
    response.status(502).json({ error: 'PC_GAME_UNAVAILABLE' });
  }
}