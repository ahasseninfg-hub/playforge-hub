import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { shouldRetryHeadWithGet } from './reachability.mjs';
import { BRAND_FALLBACK_IMAGE, versionBrandFallbackImage } from './brandAssets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checkLinks = process.argv.includes('--check-links');
const repairArtwork = process.argv.includes('--repair-artwork');
const refreshBrandFallbacks = process.argv.includes('--refresh-brand-fallbacks');
const BRAND_COVER = BRAND_FALLBACK_IMAGE;
const paths = {
  pc: path.join(root, 'public', 'data', 'pc-games.json'),
  web: path.join(root, 'public', 'data', 'web-games.json'),
  mobile: path.join(root, 'public', 'data', 'mobile-games.json'),
};
const disallowedHosts = ['freetogame.com', 'broevo.com', 'cheapshark.com', 'apkpure.com', 'apkmirror.com', 'uptodown.com'];
const mobileWebHosts = [
  'lichess.org', 'slither.io', 'agar.io', 'skribbl.io', 'garticphone.com', 'codenames.game', 'colonist.io',
  'nytimes.com', 'geoguessr.com', 'boardgamearena.com', 'play2048.co', 'slowroads.io', 'tetr.io',
  'jstris.jezevec10.com', 'chess.com', 'sudoku.com', 'worldle.teuteuf.fr', 'globle-game.com', 'gartic.io',
  'drawasaurus.org', 'adarkroom.doublespeakgames.com', 'orteil.dashnet.org', 'hextris.io', 'territorial.io',
  '1v1.lol', 'krunker.io', 'diep.io', 'deeeep.io', 'haxball.com', 'tetris.com', 'puzzmo.com', 'neal.fun',
];

function httpsUrl(value, label) {
  assert.equal(typeof value, 'string', `${label}: URL must be a string.`);
  assert.ok(value.length <= 2048 && !/javascript:|data:|<\/?iframe/i.test(value), `${label}: unsafe URL.`);
  const url = new URL(value);
  assert.equal(url.protocol, 'https:', `${label}: HTTPS is required.`);
  assert.ok(!url.username && !url.password, `${label}: credentials in URLs are forbidden.`);
  assert.ok(!/(?:^|\/)(?:iframe|embed)(?:\/|$)/i.test(url.pathname), `${label}: embedded game URLs are forbidden.`);
  assert.ok(!disallowedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)), `${label}: mirror/deal host is not an official destination.`);
  return url;
}

function validateArtwork(value, label) {
  const generatedSvgPrefix = 'data:image/svg+xml;utf8,';
  if (typeof value === 'string' && value.startsWith(generatedSvgPrefix)) {
    let svg;
    try { svg = decodeURIComponent(value.slice(generatedSvgPrefix.length)); }
    catch { assert.fail(`${label}: malformed generated SVG artwork.`); }
    assert.match(svg, /^<svg\b/i, `${label}: generated artwork must be an SVG image.`);
    assert.doesNotMatch(svg, /<script\b|<foreignObject\b|javascript:|<iframe\b|\bon\w+\s*=/i, `${label}: unsafe generated SVG artwork.`);
    return false;
  }
  httpsUrl(value, label);
  return true;
}

function assertUnique(items, label) {
  const ids = items.map((item) => item.id);
  const slugs = items.map((item) => item.slug);
  assert.equal(new Set(ids).size, items.length, `${label}: duplicate IDs.`);
  assert.equal(new Set(slugs).size, items.length, `${label}: duplicate slugs.`);
}

async function loadTsModule(relativePath) {
  const result = await build({
    entryPoints: [path.join(root, relativePath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

function validatePc(games) {
  assert.ok(games.length >= 500, `PC games: expected >= 500, found ${games.length}.`);
  assertUnique(games, 'PC games');
  for (const game of games) {
    for (const key of ['title_en', 'title_ar', 'summary_en', 'summary_ar', 'genre']) assert.ok(typeof game[key] === 'string' && game[key].trim(), `PC ${game.slug}: missing ${key}.`);
    const url = httpsUrl(game.officialUrl, `PC ${game.slug} storefront`);
    assert.equal(url.hostname, 'store.steampowered.com', `PC ${game.slug}: expected direct Steam store URL.`);
    assert.match(url.pathname, /^\/app\/\d{1,12}\/?$/, `PC ${game.slug}: Steam app URL is not a direct app listing.`);
    httpsUrl(game.coverUrl, `PC ${game.slug} artwork`);
    assert.ok(['free', 'freemium', 'paid'].includes(game.pricing), `PC ${game.slug}: invalid pricing.`);
  }
}

function validateWeb(games) {
  assert.ok(games.length >= 100, `Web games: expected >= 100, found ${games.length}.`);
  assertUnique(games, 'Web games');
  for (const game of games) {
    for (const key of ['title_en', 'title_ar', 'summary_en', 'summary_ar', 'genre']) assert.ok(typeof game[key] === 'string' && game[key].trim(), `Web ${game.slug}: missing ${key}.`);
    httpsUrl(game.external_url, `Web ${game.slug} play URL`);
    httpsUrl(game.cover_url, `Web ${game.slug} artwork`);
    assert.equal(game.allow_iframe, false, `Web ${game.slug}: iframe playback is forbidden.`);
  }
}

function validateMobile(games) {
  assert.ok(games.length >= 100, `Mobile games: expected >= 100, found ${games.length}.`);
  assertUnique(games, 'Mobile games');
  for (const game of games) {
    for (const key of ['title', 'developer', 'summary_ar', 'summary_en', 'sizeLabel']) assert.ok(typeof game[key] === 'string' && game[key].trim(), `Mobile ${game.slug}: missing ${key}.`);
    httpsUrl(game.coverUrl, `Mobile ${game.slug} artwork`);
    assert.ok(Array.isArray(game.platforms) && game.platforms.length > 0, `Mobile ${game.slug}: platform missing.`);
    const links = game.officialLinks;
    assert.ok(links && typeof links === 'object', `Mobile ${game.slug}: official links are missing.`);
    let officialLinkCount = 0;
    for (const [key, value] of Object.entries(links)) {
      if (!value) continue;
      officialLinkCount += 1;
      const url = httpsUrl(value, `Mobile ${game.slug} ${key}`);
      if (key === 'googlePlay') assert.ok(url.hostname === 'play.google.com' && url.pathname === '/store/apps/details' && game.platforms.includes('android'), `${game.slug}: invalid Google Play link.`);
      if (key === 'appStore') assert.ok(url.hostname === 'apps.apple.com' && /\/[a-z]{2}\/app\/[^/]+\/id\d+\/?$/i.test(url.pathname) && game.platforms.includes('ios'), `${game.slug}: invalid App Store link.`);
      if (key === 'webPlay') assert.ok(game.platforms.includes('mobile_web') && mobileWebHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)), `${game.slug}: mobile web domain is not allowlisted.`);
    }
    assert.ok(officialLinkCount > 0, `${game.slug}: at least one official link is required.`);
  }
}

function validateStaticWeb(games) {
  assertUnique(games, 'Built-in Web Arcade');
  let generatedCovers = 0;
  for (const game of games) {
    for (const key of ['title_en', 'title_ar', 'summary_en', 'summary_ar', 'genre']) {
      assert.ok(typeof game[key] === 'string' && game[key].trim(), `Built-in Web ${game.slug}: missing ${key}.`);
    }
    httpsUrl(game.external_url, `Built-in Web ${game.slug} play URL`);
    if (!validateArtwork(game.cover_url, `Built-in Web ${game.slug} cover`)) generatedCovers += 1;
    for (const screenshot of game.screenshots ?? []) {
      if (!validateArtwork(screenshot, `Built-in Web ${game.slug} screenshot`)) generatedCovers += 1;
    }
  }
  return generatedCovers;
}

async function checkReachability(urls) {
  let cursor = 0;
  let passed = 0;
  let warned = 0;
  const warningSamples = [];
  const results = new Map();
  const statusCounts = { reachable: 0, forbidden: 0, unreachable: 0, unverified: 0 };
  const queue = [...new Set(urls)];
  await Promise.all(Array.from({ length: Math.min(10, queue.length) }, async () => {
    while (cursor < queue.length) {
      const url = queue[cursor++];
      try {
        let response = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(7000), headers: { 'User-Agent': 'PlayForgeHub-CatalogVerifier/1.0' } });
        if (shouldRetryHeadWithGet(response.status)) response = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(7000), headers: { Range: 'bytes=0-0', 'User-Agent': 'PlayForgeHub-CatalogVerifier/1.0' } });
        const reachable = response.ok || response.status === 206;
        const confirmedMissing = response.status === 404 || response.status === 410;
        const forbidden = response.status === 403;
        const classification = reachable ? 'reachable' : forbidden ? 'forbidden' : confirmedMissing ? 'unreachable' : 'unverified';
        results.set(url, reachable ? true : confirmedMissing ? false : null);
        statusCounts[classification] += 1;
        if (reachable) passed += 1;
        else { warned += 1; if (warningSamples.length < 30) warningSamples.push(`${response.status}${forbidden ? ' (forbidden; availability unverified)' : confirmedMissing ? ' (confirmed missing)' : ' (unverified)'}: ${url}`); }
      } catch (error) {
        warned += 1;
        results.set(url, null);
        statusCounts.unverified += 1;
        if (warningSamples.length < 30) warningSamples.push(`${error instanceof Error ? error.message : 'network error'} (unverified): ${url}`);
      }
    }
  }));
  return { checked: queue.length, passed, warned, warningSamples, results, statusCounts };
}

async function main() {
  const [pc, web, mobile] = await Promise.all(Object.entries(paths).map(async ([name, file]) => [name, JSON.parse(await fs.readFile(file, 'utf8'))]));
  const { WEB_ARCADE_GAMES: staticWeb } = await loadTsModule('src/data/catalog/webGames.ts');
  const catalogs = Object.fromEntries([pc, web, mobile]);
  if (refreshBrandFallbacks) {
    let updatedReferences = 0;
    const updateReference = (value) => {
      const updated = versionBrandFallbackImage(value);
      if (updated !== value) updatedReferences += 1;
      return updated;
    };
    catalogs.pc = catalogs.pc.map((game) => ({ ...game, coverUrl: updateReference(game.coverUrl) }));
    catalogs.web = catalogs.web.map((game) => ({
      ...game,
      cover_url: updateReference(game.cover_url),
      screenshots: Array.isArray(game.screenshots) ? game.screenshots.map(updateReference) : [],
    }));
    catalogs.mobile = catalogs.mobile.map((game) => ({ ...game, coverUrl: updateReference(game.coverUrl) }));
    await Promise.all([
      fs.writeFile(paths.pc, `${JSON.stringify(catalogs.pc, null, 2)}\n`, 'utf8'),
      fs.writeFile(paths.web, `${JSON.stringify(catalogs.web, null, 2)}\n`, 'utf8'),
      fs.writeFile(paths.mobile, `${JSON.stringify(catalogs.mobile, null, 2)}\n`, 'utf8'),
    ]);
    console.log(`Updated ${updatedReferences} legacy brand fallback image references to the cache-busted URL.`);
  }
  validatePc(catalogs.pc);
  validateWeb(catalogs.web);
  validateMobile(catalogs.mobile);
  const generatedStaticCovers = validateStaticWeb(staticWeb);
  const publicWebSlugs = new Set(catalogs.web.map((game) => game.slug));
  const builtInWebOverlap = staticWeb.filter((game) => publicWebSlugs.has(game.slug)).length;
  console.log(`Catalog schemas pass: PC ${catalogs.pc.length}, Web JSON ${catalogs.web.length}, Web built-in source ${staticWeb.length} (${builtInWebOverlap} overlap; ${generatedStaticCovers} safe generated SVG artworks), Mobile ${catalogs.mobile.length}.`);
  if (checkLinks) {
    const artworkUrls = [
      ...catalogs.pc.map((game) => game.coverUrl),
      ...catalogs.web.filter((game) => !game.hidden).flatMap((game) => [game.cover_url, ...(Array.isArray(game.screenshots) ? game.screenshots : [])]),
      ...catalogs.mobile.map((game) => game.coverUrl),
      ...staticWeb.flatMap((game) => [game.cover_url, ...(Array.isArray(game.screenshots) ? game.screenshots : [])]).filter((url) => !url.startsWith('data:')),
    ];
    const officialUrls = [
      ...catalogs.pc.map((game) => game.officialUrl),
      ...catalogs.web.filter((game) => !game.hidden).map((game) => game.external_url),
      ...catalogs.mobile.filter((game) => !game.hidden).flatMap((game) => Object.values(game.officialLinks).filter(Boolean)),
      ...staticWeb.map((game) => game.external_url),
    ];
    const live = await checkReachability([...artworkUrls, ...officialUrls]);
    const brokenArtwork = [...new Set(artworkUrls)].filter((url) => live.results.get(url) === false);
    const brokenOfficial = [...new Set(officialUrls)].filter((url) => live.results.get(url) === false);
    const unverifiedOfficial = [...new Set(officialUrls)].filter((url) => live.results.get(url) === null);
    if (repairArtwork && brokenArtwork.length) {
      const broken = new Set(brokenArtwork);
      catalogs.pc = catalogs.pc.map((game) => ({ ...game, coverUrl: broken.has(game.coverUrl) ? BRAND_COVER : game.coverUrl }));
      catalogs.web = catalogs.web.map((game) => ({
        ...game,
        cover_url: broken.has(game.cover_url) ? BRAND_COVER : game.cover_url,
        screenshots: Array.isArray(game.screenshots) ? game.screenshots.map((url) => broken.has(url) ? BRAND_COVER : url) : [],
      }));
      catalogs.mobile = catalogs.mobile.map((game) => ({ ...game, coverUrl: broken.has(game.coverUrl) ? BRAND_COVER : game.coverUrl }));
      await Promise.all([
        fs.writeFile(paths.pc, `${JSON.stringify(catalogs.pc, null, 2)}\n`, 'utf8'),
        fs.writeFile(paths.web, `${JSON.stringify(catalogs.web, null, 2)}\n`, 'utf8'),
        fs.writeFile(paths.mobile, `${JSON.stringify(catalogs.mobile, null, 2)}\n`, 'utf8'),
      ]);
      console.log(`Replaced ${brokenArtwork.length} unreachable artwork URLs with the branded fallback; no game/store URLs were changed.`);
    }
    console.log('Live link check:', JSON.stringify({
      checked: live.checked,
      passed: live.passed,
      warned: live.warned,
      statusCounts: live.statusCounts,
      brokenArtwork: brokenArtwork.length,
      brokenOfficialLinks: brokenOfficial.length,
      unverifiedOfficialLinks: unverifiedOfficial.length,
      brokenOfficialSamples: brokenOfficial.slice(0, 40),
      warningSamples: live.warningSamples,
    }));
  }
}

main().catch((error) => {
  console.error('Catalog verification failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});