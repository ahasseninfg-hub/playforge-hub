import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const sitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
const origin = 'https://www.playforgehub.me';
const buildEnvironment = { ...loadEnv('production', rootDir, ''), ...process.env };
const developerRoutePattern = /^\/(?:game|pc-game|mobile-games)\/[A-Za-z0-9_%.-]+$/;
const profileUsernamePattern = /^[a-z0-9_]{3,128}$/;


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
      signal: AbortSignal.timeout(8000),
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

async function generateSitemap() {
  const [webCatalog, pcCatalog, mobileCatalog] = await Promise.all([
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'web-games.json'), 'utf8').then(JSON.parse),
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'pc-games.json'), 'utf8').then(JSON.parse),
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'mobile-games.json'), 'utf8').then(JSON.parse),
  ]);
  let developerEntries = [];
  try {
    developerEntries = await fetchDeveloperEntries();
  } catch {
    console.warn('Developer game sitemap data was unavailable; generated the bundled-catalog sitemap.');
  }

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
    ...webCatalog.filter((game) => !game.hidden).map((game) => `/game/${encodeURIComponent(game.slug)}`),
    ...pcCatalog.map((game) => `/pc-game/${encodeURIComponent(game.slug)}`),
    ...mobileCatalog.map((game) => `/mobile-games/${encodeURIComponent(game.slug)}`),
    ...developerEntries.flatMap(({ route, username }) => [route, `/u/${encodeURIComponent(username)}`]),
  ]);

  const gamePageCount = webCatalog.filter((game) => !game.hidden).length
    + pcCatalog.length
    + mobileCatalog.length
    + new Set(developerEntries.map(({ route }) => route)).size;
  if (pcCatalog.length < 500 || webCatalog.length < 100 || mobileCatalog.length < 100) {
    throw new Error(`Catalogs must contain at least PC 500, Web 100, and Mobile 100 entries; got ${pcCatalog.length}, ${webCatalog.length}, ${mobileCatalog.length}.`);
  }

  const urls = [...paths]
    .sort()
    .map((pathname) => `  <url><loc>${escapeXml(new URL(pathname, `${origin}/`).href)}</loc></url>`)
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  fs.writeFileSync(sitemapPath, xml, 'utf8');
  console.log(`Generated sitemap with ${paths.size} URLs (${gamePageCount} game pages).`);
}

generateSitemap().catch((error) => {
  console.error('Failed to generate sitemap:', error);
  process.exitCode = 1;
});
