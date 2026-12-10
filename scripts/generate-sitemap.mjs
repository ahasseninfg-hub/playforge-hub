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
  const [webCatalog, pcCatalog, communityCatalog] = await Promise.all([
    loadTsModule('src/data/catalog/webGames.ts'),
    loadTsModule('src/data/catalog/pcGames.ts'),
    loadTsModule('src/data/seedCommunityGames.ts'),
  ]);
  const paths = new Set([
    '/',
    '/explore',
    '/web-arcade',
    '/pc-vault',
    '/community',
    ...webCatalog.WEB_ARCADE_GAMES.map((game) => `/game/${encodeURIComponent(game.slug)}`),
    ...pcCatalog.PC_VAULT_GAMES.map((game) => `/game/${encodeURIComponent(game.slug)}`),
    ...communityCatalog.SEED_COMMUNITY_GAMES.map((game) => `/play/${encodeURIComponent(game.slug)}`),
  ]);

  const gamePageCount =
    webCatalog.WEB_ARCADE_GAMES.length +
    pcCatalog.PC_VAULT_GAMES.length +
    communityCatalog.SEED_COMMUNITY_GAMES.length;
  if (gamePageCount < 250) {
    throw new Error(`Expected at least 250 catalog game pages, found ${gamePageCount}.`);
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
