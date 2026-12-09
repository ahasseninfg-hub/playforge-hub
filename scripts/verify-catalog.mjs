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
  const { PC_VAULT_GAMES } = await loadTsModule('src/data/catalog/pcGames.ts');
  const { WEB_ARCADE_GAMES } = await loadTsModule('src/data/catalog/webGames.ts');
  const { SEED_COMMUNITY_GAMES } = await loadTsModule('src/data/seedCommunityGames.ts');
  const { searchAllGames, searchPcVaultGames } = await loadTsModule('src/utils/searchGames.ts');

  console.log(`Loaded PC Vault: ${PC_VAULT_GAMES.length}`);
  console.log(`Loaded Web Arcade: ${WEB_ARCADE_GAMES.length}`);
  console.log(`Loaded Community Arcade: ${SEED_COMMUNITY_GAMES.length}`);

  assert.ok(PC_VAULT_GAMES.length >= 124, `Expected >= 124 PC Vault games, got ${PC_VAULT_GAMES.length}`);
  assert.ok(WEB_ARCADE_GAMES.length >= 130, `Expected >= 130 Web Arcade games, got ${WEB_ARCADE_GAMES.length}`);

  // 0 duplicate IDs & slugs across entire platform
  const allCombined = [...PC_VAULT_GAMES, ...WEB_ARCADE_GAMES, ...SEED_COMMUNITY_GAMES];
  assertUnique(allCombined, 'Platform Global ID', (x) => x.id);
  assertUnique(PC_VAULT_GAMES, 'PC Vault Slug', (x) => x.slug);
  assertUnique(PC_VAULT_GAMES, 'PC Vault Title', (x) => x.title_en);
  assertUnique(WEB_ARCADE_GAMES, 'Web Arcade Slug', (x) => x.slug);
  assertUnique(WEB_ARCADE_GAMES, 'Web Arcade Title', (x) => x.title_en);

  // Validate all PC Vault entries
  const badPc = [];
  for (const g of PC_VAULT_GAMES) {
    if (!g.title_en?.trim() || !g.title_ar?.trim()) badPc.push(`${g.slug}: missing title`);
    if (!g.summary_en?.trim() || !g.summary_ar?.trim()) badPc.push(`${g.slug}: missing summary`);
    if (!g.genre?.trim()) badPc.push(`${g.slug}: missing genre`);
    if (!g.posterUrl?.trim() || !g.fallbackPosterUrl?.trim()) badPc.push(`${g.slug}: missing poster`);
    if (!g.ankerUrl?.startsWith('https://ankergames.net/')) badPc.push(`${g.slug}: invalid ankerUrl ${g.ankerUrl}`);
    if (!g.fitgirlUrl?.startsWith('https://fitgirl-repacks.site/')) badPc.push(`${g.slug}: invalid fitgirlUrl ${g.fitgirlUrl}`);
    if (!g.ankerSearchFallback?.startsWith('https://')) badPc.push(`${g.slug}: bad anker fallback`);
    if (!g.fitgirlSearchFallback?.startsWith('https://')) badPc.push(`${g.slug}: bad fitgirl fallback`);
  }
  assert.equal(badPc.length, 0, `Invalid PC Vault items: ${badPc.join('; ')}`);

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

  // Confirm Magic & Fantasy + 3D & RPG filter coverage
  const magicWeb = WEB_ARCADE_GAMES.filter(
    (g) => g.genre === 'Magic & Fantasy' || g.genres?.includes('Magic & Fantasy')
  ).length;
  const rpgWeb = WEB_ARCADE_GAMES.filter(
    (g) => g.genre === '3D & RPG' || g.genres?.includes('3D & RPG')
  ).length;
  const magicPc = PC_VAULT_GAMES.filter(
    (g) => g.genre === 'Magic & Fantasy' || g.genres?.includes('Magic & Fantasy')
  ).length;
  const rpgPc = PC_VAULT_GAMES.filter(
    (g) => g.genre === '3D & RPG' || g.genres?.includes('3D & RPG')
  ).length;

  console.log(`Magic & Fantasy coverage -> Web: ${magicWeb}, PC Vault: ${magicPc}`);
  console.log(`3D & RPG coverage -> Web: ${rpgWeb}, PC Vault: ${rpgPc}`);
  assert.ok(magicWeb >= 25, 'Expected >= 25 Magic & Fantasy browser games');
  assert.ok(rpgWeb >= 20, 'Expected >= 20 3D & RPG browser games');

  // Verify smart search across new entries (English + Arabic)
  assert.ok(searchPcVaultGames('Avatar', PC_VAULT_GAMES).some((g) => g.slug === 'avatar-frontiers-of-pandora'));
  assert.ok(searchPcVaultGames('هوغوورتس', PC_VAULT_GAMES).some((g) => g.slug === 'hogwarts-legacy'));
  assert.ok(searchPcVaultGames('Silksong', PC_VAULT_GAMES).some((g) => g.slug === 'hollow-knight-silksong'));
  assert.ok(searchAllGames('Hordes', WEB_ARCADE_GAMES, SEED_COMMUNITY_GAMES, PC_VAULT_GAMES).external.some((g) => g.slug === 'hordes-io'));
  assert.ok(searchAllGames('سحر', WEB_ARCADE_GAMES, SEED_COMMUNITY_GAMES, PC_VAULT_GAMES).all.length >= 10);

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
