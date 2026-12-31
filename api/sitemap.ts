interface SitemapRequest {
  method?: string;
}

interface SitemapResponse {
  setHeader(name: string, value: string): void;
  status(code: number): SitemapResponse;
  send(body: string): void;
}

interface RuntimeEnvironment {
  process?: {
    env?: Record<string, string | undefined>;
  };
}

const CANONICAL_ORIGIN = 'https://www.playforgehub.me';
const SITEMAP_CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400';
const STATIC_PATHS = ['/', '/explore', '/web-arcade', '/pc-games', '/free-games', '/mobile-games', '/developer-games', '/submit-game', '/daily-trivia'];

interface ManagedGameSitemapEntry {
  catalog: 'web_arcade' | 'pc_official' | 'mobile_official';
  slug: string;
}

interface DeveloperSitemapEntry {
  publishedRoute: string;
  profileUsername: string;
}

function getRuntimeEnvironment(): Record<string, string | undefined> {
  return (globalThis as typeof globalThis & RuntimeEnvironment).process?.env ?? {};
}

function parseManagedGameRows(value: unknown, label: string): ManagedGameSitemapEntry[] {
  if (!Array.isArray(value)) throw new Error(`Supabase returned invalid ${label} data.`);
  return value.flatMap((row: unknown) => {
    if (
      typeof row !== 'object' ||
      row === null ||
      !('catalog' in row) ||
      !('slug' in row) ||
      typeof row.catalog !== 'string' ||
      typeof row.slug !== 'string' ||
      !/^[A-Za-z0-9._-]{1,120}$/.test(row.slug) ||
      row.slug === '.' ||
      row.slug === '..'
    ) {
      throw new Error(`Supabase returned an invalid game in ${label}.`);
    }
    if (row.catalog !== 'web_arcade' && row.catalog !== 'pc_official' && row.catalog !== 'mobile_official') return [];
    const payload = 'payload' in row && typeof row.payload === 'object' && row.payload !== null && !Array.isArray(row.payload)
      ? row.payload as Record<string, unknown>
      : {};
    const mobileGame = typeof payload.mobileGame === 'object' && payload.mobileGame !== null && !Array.isArray(payload.mobileGame)
      ? payload.mobileGame as Record<string, unknown>
      : {};
    if (typeof payload.developerSubmissionId === 'string'
      || (typeof mobileGame.id === 'string' && mobileGame.id.startsWith('submission-'))) return [];
    return [{ catalog: row.catalog, slug: row.slug }];
  });
}

function renderSitemapXml(paths: readonly string[]): string {
  const urls = paths.map((pathname) => `  <url><loc>${escapeXml(new URL(pathname, `${CANONICAL_ORIGIN}/`).href)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function catalogSlugs(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error('Public catalog file has an invalid format.');
  return value.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null || !('slug' in entry) || typeof entry.slug !== 'string'
      || !/^[A-Za-z0-9._-]{1,120}$/.test(entry.slug) || entry.slug === '.' || entry.slug === '..') return [];
    return 'hidden' in entry && entry.hidden === true ? [] : [entry.slug];
  });
}

async function fetchStaticCatalogPaths(): Promise<{ web: string[]; pc: string[]; mobile: string[] }> {
  const [webResponse, pcResponse, mobileResponse] = await Promise.all([
    fetch(`${CANONICAL_ORIGIN}/data/web-games.json`, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } }),
    fetch(`${CANONICAL_ORIGIN}/data/pc-games.json`, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } }),
    fetch(`${CANONICAL_ORIGIN}/data/mobile-games.json`, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } }),
  ]);
  if (!webResponse.ok || !pcResponse.ok || !mobileResponse.ok) throw new Error('A public catalog could not be loaded for the sitemap.');
  const [web, pc, mobile] = await Promise.all([webResponse.json(), pcResponse.json(), mobileResponse.json()]);
  return { web: catalogSlugs(web), pc: catalogSlugs(pc), mobile: catalogSlugs(mobile) };
}

function buildSitemapPaths(
  catalogs: { web: string[]; pc: string[]; mobile: string[] },
  visible: ManagedGameSitemapEntry[],
  hidden: ManagedGameSitemapEntry[],
  developerEntries: DeveloperSitemapEntry[] = [],
): string[] {
  const result = new Set(STATIC_PATHS);
  const routeFor = (catalog: ManagedGameSitemapEntry['catalog'], slug: string) => {
    if (catalog === 'pc_official') return `/pc-game/${encodeURIComponent(slug)}`;
    if (catalog === 'mobile_official') return `/mobile-games/${encodeURIComponent(slug)}`;
    return `/game/${encodeURIComponent(slug)}`;
  };
  const catalogEntries: ManagedGameSitemapEntry[] = [
    ...catalogs.web.map((slug) => ({ catalog: 'web_arcade' as const, slug })),
    ...catalogs.pc.map((slug) => ({ catalog: 'pc_official' as const, slug })),
    ...catalogs.mobile.map((slug) => ({ catalog: 'mobile_official' as const, slug })),
  ];
  const hiddenKeys = new Set(hidden.map((game) => `${game.catalog}:${game.slug}`));
  for (const game of catalogEntries) if (!hiddenKeys.has(`${game.catalog}:${game.slug}`)) result.add(routeFor(game.catalog, game.slug));
  for (const game of visible) result.add(routeFor(game.catalog, game.slug));
  for (const entry of developerEntries) {
    result.add(entry.publishedRoute);
    result.add(`/u/${encodeURIComponent(entry.profileUsername)}`);
  }
  return [...result].sort();
}

async function fetchDeveloperSitemapEntries(
  supabaseUrl: string,
  anonKey: string,
): Promise<DeveloperSitemapEntry[]> {
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    Accept: 'application/json',
  };
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const entries: DeveloperSitemapEntry[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(`${baseUrl}/rest/v1/developer_published_game_cards?select=published_route,profile_username`, {
      headers: { ...headers, Range: `${offset}-${offset + pageSize - 1}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Developer sitemap query failed with status ${response.status}.`);
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new Error('Supabase returned invalid developer sitemap data.');

    for (const row of rows) {
      if (typeof row !== 'object' || row === null) continue;
      const record = row as { published_route?: unknown; profile_username?: unknown };
      const publishedRoute = typeof record.published_route === 'string' ? record.published_route : '';
      const profileUsername = typeof record.profile_username === 'string' ? record.profile_username.trim().toLowerCase() : '';
      if (!/^\/(?:game|pc-game|mobile-games)\/[A-Za-z0-9._-]+$/.test(publishedRoute)) continue;
      if (!/^[a-z0-9_]{3,128}$/.test(profileUsername)) continue;
      entries.push({ publishedRoute, profileUsername });
    }

    if (rows.length < pageSize) break;
  }

  return entries;
}

async function getStaticSitemapXml(): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(`${CANONICAL_ORIGIN}/sitemap-base.xml`, {
      headers: { Accept: 'application/xml, text/xml;q=0.9' },
      signal: controller.signal,
    });
    if (!response.ok) return renderSitemapXml(STATIC_PATHS);
    const xml = await response.text();
    const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    if (xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')
      && xml.includes('<urlset ')
      && xml.trimEnd().endsWith('</urlset>')
      && locations.length > 0
      && locations.every((url) => url.startsWith(`${CANONICAL_ORIGIN}/`) && !/[?#]/.test(url))) return xml;
  } catch {
    // Keep an embedded minimal fallback when the packaged static snapshot is unavailable.
  } finally {
    clearTimeout(timeout);
  }
  return renderSitemapXml(STATIC_PATHS);
}

function respondWithXml(response: SitemapResponse, xml: string, source: string): void {
  response.setHeader('Content-Type', 'application/xml; charset=utf-8');
  response.setHeader('Cache-Control', SITEMAP_CACHE_CONTROL);
  response.setHeader('X-Sitemap-Source', source);
  response.status(200).send(xml);
}

async function fetchManagedGames(
  supabaseUrl: string,
  anonKey: string
): Promise<{ visible: ManagedGameSitemapEntry[]; hidden: ManagedGameSitemapEntry[] }> {
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    Accept: 'application/json',
  };
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const [visibleResponse, hiddenResponse] = await Promise.all([
    fetch(`${baseUrl}/rest/v1/managed_games?select=catalog,slug,payload&catalog=in.(web_arcade,pc_official,mobile_official)&hidden=eq.false`, {
      headers,
      signal: AbortSignal.timeout(5000),
    }),
    fetch(`${baseUrl}/rest/v1/rpc/list_hidden_managed_game_slugs`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    }),
  ]);

  if (!visibleResponse.ok) {
    throw new Error(`Visible managed-game query failed with status ${visibleResponse.status}.`);
  }
  if (!hiddenResponse.ok) {
    throw new Error(`Hidden managed-game query failed with status ${hiddenResponse.status}.`);
  }

  const [visibleRows, hiddenRows] = await Promise.all([
    visibleResponse.json() as Promise<unknown>,
    hiddenResponse.json() as Promise<unknown>,
  ]);
  return {
    visible: parseManagedGameRows(visibleRows, 'visible managed games'),
    hidden: parseManagedGameRows(hiddenRows, 'hidden managed games'),
  };
}

export default async function handler(
  request: SitemapRequest,
  response: SitemapResponse
): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.status(405).send('Method Not Allowed');
    return;
  }

  const environment = getRuntimeEnvironment();
  const supabaseUrl = environment.SUPABASE_URL || environment.VITE_SUPABASE_URL;
  const anonKey =
    environment.SUPABASE_ANON_KEY ||
    environment.VITE_SUPABASE_ANON_KEY ||
    environment.VITE_SUPABASE_PUBLISHABLE_KEY ||
    environment.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY;

  if (!supabaseUrl || !anonKey) {
    const snapshot = await getStaticSitemapXml();
    if (snapshot !== renderSitemapXml(STATIC_PATHS)) {
      respondWithXml(response, snapshot, 'static-snapshot');
      return;
    }
    try {
      const catalogs = await fetchStaticCatalogPaths();
      respondWithXml(response, renderSitemapXml(buildSitemapPaths(catalogs, [], [])), 'static-catalog');
    } catch {
      respondWithXml(response, snapshot, 'static-fallback');
    }
    return;
  }

  let catalogs: { web: string[]; pc: string[]; mobile: string[] } = { web: [], pc: [], mobile: [] };
  let hasCatalogs = false;
  try {
    catalogs = await fetchStaticCatalogPaths();
    hasCatalogs = true;
  } catch (error) {
    console.error('Bundled catalog sitemap data could not be loaded.', error);
  }

  try {
    const { visible, hidden } = await fetchManagedGames(supabaseUrl, anonKey);
    const developerEntries = await fetchDeveloperSitemapEntries(supabaseUrl, anonKey).catch(() => []);
    const paths = buildSitemapPaths(catalogs, visible, hidden, developerEntries);
    respondWithXml(response, renderSitemapXml(paths), 'supabase');
  } catch (error) {
    console.error('Dynamic sitemap query failed; serving the full static sitemap snapshot fallback.', error);
    const fallbackXml = await getStaticSitemapXml();
    if (fallbackXml !== renderSitemapXml(STATIC_PATHS)) {
      respondWithXml(response, fallbackXml, 'static-snapshot-fallback');
    } else {
      const source = hasCatalogs ? 'static-catalog-fallback' : 'static-fallback';
      const paths = hasCatalogs ? buildSitemapPaths(catalogs, [], []) : STATIC_PATHS;
      respondWithXml(response, renderSitemapXml(paths), source);
    }
  }
}
