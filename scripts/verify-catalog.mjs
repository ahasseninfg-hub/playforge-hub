import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function loadTsModule(relPath) {
  const result = await build({
    entryPoints: [path.join(rootDir, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return import(dataUrl);
}

function assertUnique(items, label, keyFn) {
  const seen = new Map();
  const dupes = [];
  for (const item of items) {
    const k = String(keyFn(item)).toLowerCase().trim();
    if (seen.has(k)) {
      dupes.push({ key: k, first: seen.get(k), second: item.slug || item.id });
    } else {
      seen.set(k, item.slug || item.id);
    }
  }
  assert.equal(dupes.length, 0, `${label} duplicates found: ${JSON.stringify(dupes)}`);
}

async function main() {
  const { WEB_ARCADE_GAMES } = await loadTsModule('src/data/catalog/webGames.ts');
  const { SEED_COMMUNITY_GAMES } = await loadTsModule('src/data/seedCommunityGames.ts');
  const { searchAllGames } = await loadTsModule('src/utils/searchGames.ts');

  console.log(`Loaded Web Arcade: ${WEB_ARCADE_GAMES.length}`);
  console.log(`Loaded Community Arcade: ${SEED_COMMUNITY_GAMES.length}`);

  assert.ok(WEB_ARCADE_GAMES.length >= 130, `Expected >= 130 Web Arcade games, got ${WEB_ARCADE_GAMES.length}`);
  const ratings = WEB_ARCADE_GAMES.map((game) => game.rating);
  assert.ok(ratings.every((rating) => rating >= 4.3 && rating <= 4.9), 'Web Arcade ratings must be between 4.3 and 4.9');
  assert.ok(new Set(ratings).size > 1, 'Web Arcade ratings should not be uniform');

  // 0 duplicate IDs & slugs across the browser and community catalogs
  const allCombined = [...WEB_ARCADE_GAMES, ...SEED_COMMUNITY_GAMES];
  assertUnique(allCombined, 'Platform Global ID', (x) => x.id);
  assertUnique(WEB_ARCADE_GAMES, 'Web Arcade Slug', (x) => x.slug);
  assertUnique(WEB_ARCADE_GAMES, 'Web Arcade Title', (x) => x.title_en);

  // Validate all Web Arcade entries (and ensure 0 paid/Steam/Epic/GOG links)
  const badWeb = [];
  for (const g of WEB_ARCADE_GAMES) {
    if (!g.title_en?.trim() || !g.title_ar?.trim()) badWeb.push(`${g.slug}: missing title`);
    if (!g.summary_en?.trim() || !g.summary_ar?.trim()) badWeb.push(`${g.slug}: missing summary`);
    if (!g.genre?.trim()) badWeb.push(`${g.slug}: missing genre`);
    if (!g.cover_url?.trim()) badWeb.push(`${g.slug}: missing cover_url`);
    if (typeof (g.allow_iframe ?? g.embeddable) !== 'boolean') {
      badWeb.push(`${g.slug}: missing iframe compatibility flag`);
    }
    if (!g.external_url?.startsWith('https://')) badWeb.push(`${g.slug}: non-https external_url ${g.external_url}`);
    const lowerUrl = g.external_url.toLowerCase();
    if (
      lowerUrl.includes('store.steampowered.com') ||
      lowerUrl.includes('store.epicgames.com') ||
      lowerUrl.includes('gog.com')
    ) {
      badWeb.push(`${g.slug}: paid link leaked (${g.external_url})`);
    }
  }
  assert.equal(badWeb.length, 0, `Invalid Web Arcade items: ${badWeb.join('; ')}`);
  const krunker = WEB_ARCADE_GAMES.find((game) => game.slug === 'krunker-io');
  assert.equal(krunker?.allow_iframe ?? krunker?.embeddable, true, 'Krunker.io must remain iframe-enabled by default');
  const infiniteCraft = WEB_ARCADE_GAMES.find((game) => game.slug === 'infinite-craft');
  assert.ok(infiniteCraft, 'Infinite Craft must remain in the Web Arcade catalog');
  assert.doesNotMatch(infiniteCraft.cover_url, /like-a-dragon/i);

  // Confirm Magic & Fantasy + 3D & RPG filter coverage
  const magicWeb = WEB_ARCADE_GAMES.filter(
    (g) => g.genre === 'Magic & Fantasy' || g.genres?.includes('Magic & Fantasy')
  ).length;
  const rpgWeb = WEB_ARCADE_GAMES.filter(
    (g) => g.genre === '3D & RPG' || g.genres?.includes('3D & RPG')
  ).length;
  console.log(`Magic & Fantasy coverage -> Web: ${magicWeb}`);
  console.log(`3D & RPG coverage -> Web: ${rpgWeb}`);
  assert.ok(magicWeb >= 25, 'Expected >= 25 Magic & Fantasy browser games');
  assert.ok(rpgWeb >= 20, 'Expected >= 20 3D & RPG browser games');

  // Verify smart search across browser and community entries (English + Arabic)
  assert.ok(searchAllGames('Hordes', WEB_ARCADE_GAMES, SEED_COMMUNITY_GAMES).external.some((g) => g.slug === 'hordes-io'));
  assert.ok(searchAllGames('سحر', WEB_ARCADE_GAMES, SEED_COMMUNITY_GAMES).all.length >= 10);

  // Verify SandboxedGamePlayer strict sandbox invariant (must NEVER contain allow-same-origin)
  const sandboxFile = fs.readFileSync(
    path.join(rootDir, 'src/components/SandboxedGamePlayer.tsx'),
    'utf8'
  );
  const sandboxAttr = sandboxFile.match(/<iframe[\s\S]*?\bsandbox=["']([^"']+)["']/);
  assert.ok(sandboxAttr, 'SandboxedGamePlayer must render an <iframe> with sandbox');
  assert.equal(
    sandboxAttr[1],
    'allow-scripts',
    'SandboxedGamePlayer <iframe sandbox> must strictly equal "allow-scripts"'
  );

  console.log('ALL CATALOG INTEGRITY, SEARCH & SECURITY CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
