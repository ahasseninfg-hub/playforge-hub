import { PC_VAULT_GAMES } from '../src/data/catalog/pcGames';
import { WEB_ARCADE_GAMES } from '../src/data/catalog/webGames';
import { SEED_COMMUNITY_GAMES } from '../src/data/seedCommunityGames';
import {
  collectSitemapPaths,
  renderSitemapXml,
  type ManagedGameSitemapEntry,
} from '../src/utils/sitemap';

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

function getRuntimeEnvironment(): Record<string, string | undefined> {
  return (globalThis as typeof globalThis & RuntimeEnvironment).process?.env ?? {};
}

function parseManagedGameRows(value: unknown, label: string): ManagedGameSitemapEntry[] {
  if (!Array.isArray(value)) throw new Error(`Supabase returned invalid ${label} data.`);
  return value.map((row: unknown) => {
    if (
      typeof row !== 'object' ||
      row === null ||
      !('catalog' in row) ||
      !('slug' in row) ||
      (row.catalog !== 'web_arcade' && row.catalog !== 'pc_vault') ||
      typeof row.slug !== 'string' ||
      row.slug.trim() === ''
    ) {
      throw new Error(`Supabase returned an invalid game in ${label}.`);
    }
    return { catalog: row.catalog, slug: row.slug };
  });
}

function getStaticSitemapXml(): string {
  const paths = collectSitemapPaths({
    webArcade: WEB_ARCADE_GAMES.map((game) => game.slug),
    pcVault: PC_VAULT_GAMES.map((game) => game.slug),
    community: SEED_COMMUNITY_GAMES.map((game) => game.slug),
  });
  return renderSitemapXml(paths, CANONICAL_ORIGIN);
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
    fetch(`${baseUrl}/rest/v1/managed_games?select=catalog,slug&hidden=eq.false`, {
      headers,
      signal: AbortSignal.timeout(8000),
    }),
    fetch(`${baseUrl}/rest/v1/rpc/list_hidden_managed_game_slugs`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000),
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
    respondWithXml(response, getStaticSitemapXml(), 'static-fallback');
    return;
  }

  try {
    const { visible, hidden } = await fetchManagedGames(supabaseUrl, anonKey);
    const paths = collectSitemapPaths({
      webArcade: WEB_ARCADE_GAMES.map((game) => game.slug),
      pcVault: PC_VAULT_GAMES.map((game) => game.slug),
      community: SEED_COMMUNITY_GAMES.map((game) => game.slug),
      visibleManagedGames: visible,
      hiddenManagedGames: hidden,
    });
    respondWithXml(response, renderSitemapXml(paths, CANONICAL_ORIGIN), 'supabase');
  } catch (error) {
    console.error('Dynamic sitemap query failed; serving the static catalog fallback.', error);
    respondWithXml(response, getStaticSitemapXml(), 'static-fallback');
  }
}
