import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const sitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
const origin = 'https://www.playforgehub.me';

async function loadTsModule(relativePath) {
  const result = await build({
    entryPoints: [path.join(rootDir, relativePath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function generateSitemap() {
  const [webCatalog, pcCatalog, mobileCatalog, communityCatalog] = await Promise.all([
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'web-games.json'), 'utf8').then(JSON.parse),
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'pc-games.json'), 'utf8').then(JSON.parse),
    fs.promises.readFile(path.join(rootDir, 'public', 'data', 'mobile-games.json'), 'utf8').then(JSON.parse),
    loadTsModule('src/data/seedCommunityGames.ts'),
  ]);
  const paths = new Set([
    '/',
    '/explore',
    '/web-arcade',
    '/pc-games',
    '/free-games',
    '/mobile-games',
    '/ai-radar',
    '/studio',
    '/daily-trivia',
    '/community',
    ...webCatalog.filter((game) => !game.hidden).map((game) => `/game/${encodeURIComponent(game.slug)}`),
    ...pcCatalog.map((game) => `/pc-game/${encodeURIComponent(game.slug)}`),
    ...mobileCatalog.map((game) => `/mobile-games/${encodeURIComponent(game.slug)}`),
    ...communityCatalog.SEED_COMMUNITY_GAMES.map((game) => `/play/${encodeURIComponent(game.slug)}`),
    ...['forge-prism', 'hexa-forge', 'neon-cipher', 'orbit-stack', 'circuit-pulse'].map((slug) => `/play/${slug}`),
  ]);

  const gamePageCount = webCatalog.filter((game) => !game.hidden).length + pcCatalog.length + mobileCatalog.length + communityCatalog.SEED_COMMUNITY_GAMES.length + 5;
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
