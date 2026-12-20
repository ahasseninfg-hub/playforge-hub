import {
  createStorefrontLink,
  detectStorePlatform,
  findExactSteamStoreLink,
  getCuratedStorefrontLinks,
  sortStorefrontLinks,
  type ResolvedStorefrontLink,
} from '../src/utils/pcStorefronts';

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

async function resolveFreeToGameRedirect(value: unknown): Promise<ResolvedStorefrontLink | null> {
  let current = initialFreeToGameUrl(value);
  if (!current) return null;
  const signal = AbortSignal.timeout(3500);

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
}

async function searchExactSteamStore(title: string): Promise<ResolvedStorefrontLink | null> {
  const endpoint = new URL('https://store.steampowered.com/api/storesearch/');
  endpoint.searchParams.set('term', title);
  endpoint.searchParams.set('l', 'english');
  endpoint.searchParams.set('cc', 'US');
  const response = await fetch(endpoint.href, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) return null;
  const result: unknown = await response.json();
  return isRecord(result) ? findExactSteamStoreLink(title, result.items) : null;
}

async function resolveStorefronts(title: string, gameUrl: unknown): Promise<ResolvedStorefrontLink[]> {
  const [redirectResult, steamResult] = await Promise.allSettled([
    resolveFreeToGameRedirect(gameUrl),
    searchExactSteamStore(title),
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
    const storeLinks = await resolveStorefronts(text(value.title), value.game_url);
    const screenshots = Array.isArray(value.screenshots)
      ? value.screenshots.flatMap((item) => isRecord(item) ? [httpsUrl(item.image)] : []).filter(Boolean)
      : [];
    response.setHeader('Cache-Control', CACHE_CONTROL);
    response.status(200).json({
      id,
      title: text(value.title),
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