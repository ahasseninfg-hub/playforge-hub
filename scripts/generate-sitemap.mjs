import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const sitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
const sitemapBasePath = path.join(rootDir, 'public', 'sitemap-base.xml');
const origin = 'https://www.playforgehub.me';
const buildEnvironment = { ...loadEnv('production', rootDir, ''), ...process.env };
const developerRoutePattern = /^\/(?:game|pc-game|mobile-games)\/[A-Za-z0-9._-]+$/;
const profileUsernamePattern = /^[a-z0-9_]{3,128}$/;
const gameSlugPattern = /^[A-Za-z0-9._-]{1,120}$/;


function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function fetchDeveloperEntries() {
  const supabaseUrl = buildEnvironment.SUPABASE_URL || buildEnvironment.VITE_SUPABASE_URL;
  const anonKey = buildEnvironment.SUPABASE_ANON_KEY
    || buildEnvironment.VITE_SUPABASE_ANON_KEY
    || buildEnvironment.VITE_SUPABASE_PUBLISHABLE_KEY
    || buildEnvironment.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  if (!supabaseUrl || !anonKey) return [];

  const entries = [];
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(`${baseUrl}/rest/v1/developer_published_game_cards?select=published_route,profile_username`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
        Range: `${offset}-${offset + pageSize - 1}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Developer sitemap query returned HTTP ${response.status}.`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Developer sitemap query returned invalid data.');

    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const route = typeof row.published_route === 'string' ? row.published_route : '';
      const username = typeof row.profile_username === 'string' ? row.profile_username.trim().toLowerCase() : '';
      if (!developerRoutePattern.test(route) || !profileUsernamePattern.test(username)) continue;
      entries.push({ route, username });
    }
    if (rows.length < pageSize) break;
  }
  return entries;
}

async function fetchManagedEntries() {
  const supabaseUrl = buildEnvironment.SUPABASE_URL || buildEnvironment.VITE_SUPABASE_URL;
  const anonKey = buildEnvironment.SUPABASE_ANON_KEY
    || buildEnvironment.VITE_SUPABASE_ANON_KEY
    || buildEnvironment.VITE_SUPABASE_PUBLISHABLE_KEY
    || buildEnvironment.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  if (!supabaseUrl || !anonKey) throw new Error('Supabase public read configuration is unavailable.');

  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: 'application/json' };
  const pageSize = 1000;
  const visible = [];
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(`${baseUrl}/rest/v1/managed_games?select=catalog,slug,payload&catalog=in.(web_arcade,pc_official,mobile_official)&hidden=eq.false`, {
      headers: { ...headers, Range: `${offset}-${offset + pageSize - 1}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Managed catalog query returned HTTP ${response.status}.`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Managed catalog query returned invalid data.');
    visible.push(...rows);
    if (rows.length < pageSize) break;
  }

  const hiddenResponse = await fetch(`${baseUrl}/rest/v1/rpc/list_hidden_managed_game_slugs`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(5000),
  });
  if (!hiddenResponse.ok) throw new Error(`Hidden catalog query returned HTTP ${hiddenResponse.status}.`);
  const hidden = await hiddenResponse.json();
  if (!Array.isArray(hidden)) throw new Error('Hidden catalog query returned invalid data.');
  const validEntry = (entry) => entry && typeof entry === 'object'
    && ['web_arcade', 'pc_official', 'mobile_official'].includes(entry.catalog)
    && typeof entry.slug === 'string' && gameSlugPattern.test(entry.slug)
    && entry.slug !== '.' && entry.slug !== '..';
  if (!visible.every(validEntry) || !hidden.every(validEntry)) throw new Error('Supabase returned an invalid catalog slug.');
  const isDeveloper = (entry) => {
    const payload = entry.payload && typeof entry.payload === 'object' && !Array.isArray(entry.payload) ? entry.payload : {};
    const mobileGame = payload.mobileGame && typeof payload.mobileGame === 'object' && !Array.isArray(payload.mobileGame)
      ? payload.mobileGame
      : {};
    return typeof payload.developerSubmissionId === 'string'
      || (typeof mobileGame.id === 'string' && mobileGame.id.startsWith('submission-'));
  };
  return {
    visible: visible.filter((entry) => !isDeveloper(entry)),
    hidden: hidden.map(({ catalog, slug }) => ({ catalog, slug })),
  };
}

async function generateSitemap() {
  const [webCatalog, pcCatalog, mobileCatalog] = await Promise.all([
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'web-games.json'), 'utf8').then(JSON.parse),
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'pc-games.json'), 'utf8').then(JSON.parse),
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'mobile-games.json'), 'utf8').then(JSON.parse),
  ]);
  const hasSupabaseConfig = Boolean(
    (buildEnvironment.SUPABASE_URL || buildEnvironment.VITE_SUPABASE_URL)
    && (buildEnvironment.SUPABASE_ANON_KEY || buildEnvironment.VITE_SUPABASE_ANON_KEY
      || buildEnvironment.VITE_SUPABASE_PUBLISHABLE_KEY || buildEnvironment.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY),
  );
  if (!hasSupabaseConfig) {
    console.warn('Sitemap database configuration is unavailable; preserving the last complete sitemap file.');
    if (fs.existsSync(sitemapPath)) fs.copyFileSync(sitemapPath, sitemapBasePath);
    return;
  }

  let developerEntries;
  let managedEntries;
  try {
    [developerEntries, managedEntries] = await Promise.all([fetchDeveloperEntries(), fetchManagedEntries()]);
  } catch {
    console.warn('Live sitemap data was unavailable; preserving the last complete sitemap file.');
    if (fs.existsSync(sitemapPath)) fs.copyFileSync(sitemapPath, sitemapBasePath);
    return;
  }

  const hiddenKeys = new Set(managedEntries.hidden.map(({ catalog, slug }) => `${catalog}:${slug}`));
  const visibleEntries = new Map(managedEntries.visible.map((entry) => [`${entry.catalog}:${entry.slug}`, entry]));
  const staticEntries = [
    ...webCatalog.filter((game) => !game.hidden && gameSlugPattern.test(game.slug) && !hiddenKeys.has(`web_arcade:${game.slug}`))
      .map((game) => ({ catalog: 'web_arcade', slug: game.slug })),
    ...pcCatalog.filter((game) => !game.hidden && gameSlugPattern.test(game.slug) && !hiddenKeys.has(`pc_official:${game.slug}`))
      .map((game) => ({ catalog: 'pc_official', slug: game.slug })),
    ...mobileCatalog.filter((game) => !game.hidden && gameSlugPattern.test(game.slug) && !hiddenKeys.has(`mobile_official:${game.slug}`))
      .map((game) => ({ catalog: 'mobile_official', slug: game.slug })),
  ];
  const catalogEntries = new Map(staticEntries.map((entry) => [`${entry.catalog}:${entry.slug}`, entry]));
  for (const [key, entry] of visibleEntries) catalogEntries.set(key, entry);
  for (const key of hiddenKeys) catalogEntries.delete(key);
  const routeFor = ({ catalog, slug }) => catalog === 'web_arcade'
    ? `/game/${encodeURIComponent(slug)}`
    : catalog === 'pc_official'
      ? `/pc-game/${encodeURIComponent(slug)}`
      : `/mobile-games/${encodeURIComponent(slug)}`;

  const paths = new Set([
    '/',
    '/explore',
    '/web-arcade',
    '/pc-games',
    '/free-games',
    '/mobile-games',
    '/developer-games',
    '/submit-game',
    '/daily-trivia',
    ...[...catalogEntries.values()].map(routeFor),
    ...developerEntries.flatMap(({ route, username }) => [route, `/u/${encodeURIComponent(username)}`]),
  ]);

  const gamePageCount = [...paths].filter((pathname) => /^\/(?:game|pc-game|mobile-games)\//.test(pathname)).length;
  if (pcCatalog.length < 500 || webCatalog.length < 100 || mobileCatalog.length < 100) {
    throw new Error(`Catalogs must contain at least PC 500, Web 100, and Mobile 100 entries; got ${pcCatalog.length}, ${webCatalog.length}, ${mobileCatalog.length}.`);
  }

  const urls = [...paths]
    .sort()
    .map((pathname) => `  <url><loc>${escapeXml(new URL(pathname, `${origin}/`).href)}</loc></url>`)
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  fs.writeFileSync(sitemapPath, xml, 'utf8');
  fs.writeFileSync(sitemapBasePath, xml, 'utf8');
  console.log(`Generated sitemap with ${paths.size} URLs (${gamePageCount} game pages).`);
}

generateSitemap().catch((error) => {
  console.error('Failed to generate sitemap:', error);
  process.exitCode = 1;
});
