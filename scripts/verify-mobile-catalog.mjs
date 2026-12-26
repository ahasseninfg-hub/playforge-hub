import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND_FALLBACK_IMAGE } from './brandAssets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(root, 'public', 'data', 'mobile-games.json');
const args = new Set(process.argv.slice(2));
const enrich = args.has('--enrich');
const checkLinks = args.has('--check-links');
const BRAND_COVER = BRAND_FALLBACK_IMAGE;
const bannedHosts = ['apkpure.com', 'apkmirror.com', 'uptodown.com', 'tap.io', 'moddroid.com', 'third-party'];
const officialMobileWebHosts = new Set([
  'lichess.org', 'slither.io', 'agar.io', 'skribbl.io', 'garticphone.com',
  'codenames.game', 'colonist.io', 'nytimes.com', 'geoguessr.com', 'boardgamearena.com',
  'play2048.co', 'slowroads.io', 'tetr.io', 'jstris.jezevec10.com', 'chess.com', 'sudoku.com',
  'worldle.teuteuf.fr', 'globle-game.com', 'gartic.io', 'drawasaurus.org',
  'adarkroom.doublespeakgames.com', 'orteil.dashnet.org', 'hextris.io', 'territorial.io',
  '1v1.lol', 'krunker.io', 'diep.io', 'deeeep.io', 'haxball.com', 'tetris.com', 'puzzmo.com', 'neal.fun',
]);
const gamesAllowedFields = new Set([
  'id', 'slug', 'title', 'developer', 'mode', 'platforms', 'genre', 'orientation', 'pricing',
  'offlinePlayable', 'multiplayer', 'rating', 'sizeLabel', 'summary_ar', 'summary_en', 'coverUrl', 'officialLinks',
]);
const platforms = new Set(['android', 'ios', 'mobile_web']);
const genres = new Set(['action', 'battle_royale', 'racing', 'puzzle', 'sports', 'strategy', 'rpg', 'arcade_io']);
const modes = new Set(['store', 'mobile_web', 'hybrid']);
const orientations = new Set(['portrait', 'landscape', 'both']);
const pricing = new Set(['free', 'freemium', 'paid']);

function normalizedTitle(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[®™©]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function parsedHttps(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (bannedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return null;
    return url;
  } catch {
    return null;
  }
}

function isAllowedMobileWebHost(hostname) {
  return [...officialMobileWebHosts].some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

function validateCatalog(games) {
  assert.ok(Array.isArray(games), 'Catalog must be a JSON array.');
  const ids = new Set();
  const slugs = new Set();
  for (const [index, game] of games.entries()) {
    assert.ok(game && typeof game === 'object' && !Array.isArray(game), `Entry ${index} must be an object.`);
    assert.deepEqual(Object.keys(game).filter((key) => !gamesAllowedFields.has(key)), [], `${game.slug || index}: unexpected fields.`);
    for (const field of ['id', 'slug', 'title', 'developer', 'sizeLabel', 'summary_ar', 'summary_en']) {
      assert.equal(typeof game[field], 'string', `${game.slug || index}: ${field} must be text.`);
      assert.ok(game[field].trim(), `${game.slug || index}: ${field} cannot be empty.`);
    }
    assert.match(game.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${game.slug}: invalid slug.`);
    assert.ok(!ids.has(game.id), `Duplicate id: ${game.id}`);
    assert.ok(!slugs.has(game.slug), `Duplicate slug: ${game.slug}`);
    ids.add(game.id);
    slugs.add(game.slug);
    assert.ok(modes.has(game.mode), `${game.slug}: invalid mode.`);
    assert.ok(Array.isArray(game.platforms) && game.platforms.length > 0, `${game.slug}: at least one platform is required.`);
    assert.ok(game.platforms.every((platform) => platforms.has(platform)), `${game.slug}: invalid platform.`);
    assert.ok(genres.has(game.genre), `${game.slug}: invalid genre.`);
    assert.ok(orientations.has(game.orientation), `${game.slug}: invalid orientation.`);
    assert.ok(pricing.has(game.pricing), `${game.slug}: invalid pricing.`);
    assert.equal(typeof game.offlinePlayable, 'boolean', `${game.slug}: offlinePlayable must be boolean.`);
    assert.equal(typeof game.multiplayer, 'boolean', `${game.slug}: multiplayer must be boolean.`);
    if (game.rating !== undefined) assert.ok(Number.isFinite(game.rating) && game.rating >= 1 && game.rating <= 5, `${game.slug}: rating must be between 1 and 5.`);
    assert.ok(parsedHttps(game.coverUrl), `${game.slug}: cover must be a safe HTTPS URL.`);
    assert.ok(!/\.svg(?:$|\?)/i.test(game.coverUrl), `${game.slug}: SVG cover images are not accepted.`);
    assert.ok(game.officialLinks && typeof game.officialLinks === 'object' && !Array.isArray(game.officialLinks), `${game.slug}: officialLinks is required.`);
    assert.deepEqual(Object.keys(game.officialLinks).filter((key) => !['googlePlay', 'appStore', 'webPlay', 'officialSite'].includes(key)), [], `${game.slug}: invalid link key.`);
    for (const [key, value] of Object.entries(game.officialLinks)) {
      const url = parsedHttps(value);
      assert.ok(url, `${game.slug}: ${key} must use a safe HTTPS URL.`);
      assert.ok(!/iframe/i.test(value), `${game.slug}: iframe URLs are forbidden.`);
      if (key === 'googlePlay') {
        assert.equal(url.hostname, 'play.google.com', `${game.slug}: Google Play links must use play.google.com.`);
        assert.equal(url.pathname, '/store/apps/details', `${game.slug}: invalid Google Play listing path.`);
        assert.match(url.searchParams.get('id') || '', /^[A-Za-z0-9_.]+$/, `${game.slug}: missing Android package ID.`);
        assert.ok(game.platforms.includes('android'), `${game.slug}: Google Play link requires android platform.`);
      }
      if (key === 'appStore') {
        assert.equal(url.hostname, 'apps.apple.com', `${game.slug}: App Store links must use apps.apple.com.`);
        assert.match(url.pathname, /\/[a-z]{2}\/app\/[^/]+\/id\d+\/?$/i, `${game.slug}: App Store link needs a numeric product ID.`);
        assert.ok(game.platforms.includes('ios'), `${game.slug}: App Store link requires ios platform.`);
      }
      if (key === 'webPlay') {
        assert.ok(isAllowedMobileWebHost(url.hostname), `${game.slug}: mobile web host is not in the verified first-party allowlist.`);
      }
    }
    const hasStore = Boolean(game.officialLinks.googlePlay || game.officialLinks.appStore);
    const hasWeb = Boolean(game.officialLinks.webPlay);
    assert.ok(hasStore || hasWeb, `${game.slug}: at least one direct store or mobile web link is required.`);
    if (game.mode === 'mobile_web') {
      assert.ok(game.platforms.includes('mobile_web') && hasWeb, `${game.slug}: mobile_web entries need a direct webPlay link.`);
    } else {
      assert.ok(hasStore, `${game.slug}: store entries must link directly to Google Play or the App Store.`);
    }
    assert.ok(!/iframe/i.test(JSON.stringify(game.officialLinks)), `${game.slug}: iframe references are forbidden.`);
  }
  const storeCount = games.filter((game) => game.mode !== 'mobile_web').length;
  const webCount = games.filter((game) => game.mode === 'mobile_web').length;
  assert.ok(storeCount >= 70, `Need at least 70 official-store games; found ${storeCount}.`);
  assert.ok(webCount >= 30, `Need at least 30 mobile-browser games; found ${webCount}.`);
  assert.ok(games.length >= 100, `Need at least 100 mobile games; found ${games.length}.`);
  return { storeCount, webCount };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

async function concurrent(items, worker, limit = 6) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      output[index] = await worker(items[index], index);
    }
  }));
  return output;
}

async function itunesMatch(game) {
  const endpoint = new URL('https://itunes.apple.com/search');
  endpoint.search = new URLSearchParams({ term: game.title, entity: 'software', limit: '20', country: 'us' }).toString();
  const response = await fetchWithTimeout(endpoint.href, { headers: { Accept: 'application/json' } }, 8000);
  if (!response.ok) return null;
  const payload = await response.json();
  if (!Array.isArray(payload.results)) return null;
  const searchMatch = payload.results.find((result) => normalizedTitle(result.trackName) === normalizedTitle(game.title));
  if (!searchMatch || !Number.isSafeInteger(searchMatch.trackId)) return null;
  const lookupUrl = new URL('https://itunes.apple.com/lookup');
  lookupUrl.searchParams.set('id', String(searchMatch.trackId));
  const lookup = await fetchWithTimeout(lookupUrl.href, { headers: { Accept: 'application/json' } }, 8000);
  if (!lookup.ok) return null;
  const verified = await lookup.json();
  return Array.isArray(verified.results)
    ? verified.results.find((result) => result.trackId === searchMatch.trackId && normalizedTitle(result.trackName) === normalizedTitle(game.title)) || null
    : null;
}

function highResolutionArtwork(result) {
  const source = result.artworkUrl512 || result.artworkUrl100 || result.artworkUrl60 || '';
  if (!source) return '';
  return source.replace(/\d+x\d+bb/i, '512x512bb');
}

async function readOfficialPage(url) {
  const response = await fetchWithTimeout(url, {
    headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'PlayForgeHub-MobileCatalogVerifier/1.0' },
  }, 9000);
  if (!response.ok) return null;
  const body = await response.text();
  const finalUrl = parsedHttps(response.url);
  if (!finalUrl) return null;
  const getMeta = (property) => {
    const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`, 'i'),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, 'i'),
    ];
    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match) return match[1].replace(/&amp;/g, '&').replace(/&#x2F;/g, '/');
    }
    return '';
  };
  const image = getMeta('og:image') || getMeta('twitter:image');
  let cover = '';
  if (image) {
    try { cover = new URL(image, finalUrl).href; } catch { cover = ''; }
  }
  if (!cover) {
    const iconMatch = body.match(/<link\b(?=[^>]*\brel=["'][^"']*(?:icon|apple-touch-icon)[^"']*["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/i)
      || body.match(/<link\b(?=[^>]*\bhref=["'][^"']+["'])[^>]*\brel=["'][^"']*(?:icon|apple-touch-icon)[^"']*["'][^>]*>/i);
    const iconHref = iconMatch?.[1] || iconMatch?.[0]?.match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
    try { if (iconHref) cover = new URL(iconHref.replace(/&amp;/g, '&'), finalUrl).href; } catch { cover = ''; }
  }
  return { finalUrl: finalUrl.href, title: getMeta('og:title'), cover };
}

async function enrichCatalog(games) {
  const storeGames = games.filter((game) => game.mode !== 'mobile_web');
  const storeResults = await concurrent(storeGames, async (game) => {
    let appStore = null;
    let googlePage = null;
    try { appStore = await itunesMatch(game); } catch { /* Continue with Google Play metadata. */ }
    if (!highResolutionArtwork(appStore ?? {}).trim() && game.officialLinks.googlePlay) {
      try { googlePage = await readOfficialPage(game.officialLinks.googlePlay); } catch { /* Image remains unverified until the link check. */ }
    }
    return { appStore, googlePage };
  }, 5);
  for (let index = 0; index < storeGames.length; index += 1) {
    const game = storeGames[index];
    const { appStore: result, googlePage } = storeResults[index] ?? {};
    const storeUrl = result ? parsedHttps(result.trackViewUrl) : null;
    if (result && storeUrl?.hostname === 'apps.apple.com' && Number.isSafeInteger(result.trackId)) {
      game.officialLinks.appStore = storeUrl.href;
      if (!game.platforms.includes('ios')) game.platforms.push('ios');
    }
    const art = highResolutionArtwork(result ?? {});
    if (parsedHttps(art)) game.coverUrl = art;
    if (typeof result?.averageUserRating === 'number' && result.averageUserRating >= 1 && result.averageUserRating <= 5) {
      game.rating = Math.round(result.averageUserRating * 10) / 10;
    }
    if (game.coverUrl === BRAND_COVER && googlePage?.cover && parsedHttps(googlePage.cover)) game.coverUrl = googlePage.cover;
  }

  const pageGames = games.filter((game) => game.mode === 'mobile_web');
  const pageResults = await concurrent(pageGames, async (game) => {
    try { return await readOfficialPage(game.officialLinks.webPlay); } catch { return null; }
  }, 5);
  for (let index = 0; index < pageGames.length; index += 1) {
    const game = pageGames[index];
    const page = pageResults[index];
    if (!page) continue;
    const targetHost = new URL(game.officialLinks.webPlay).hostname;
    const resultHost = new URL(page.finalUrl).hostname;
    if (resultHost !== targetHost && !resultHost.endsWith(`.${targetHost}`) && !targetHost.endsWith(`.${resultHost}`)) {
      if (isAllowedMobileWebHost(resultHost)) game.officialLinks.webPlay = page.finalUrl;
      else console.warn(`Keeping curated official URL for ${game.slug}; redirect ${targetHost} -> ${resultHost} requires manual review.`);
    }
    if (page.cover && parsedHttps(page.cover) && !/\.svg(?:$|\?)/i.test(page.cover)) game.coverUrl = page.cover;
    if (game.coverUrl === BRAND_COVER) {
      const faviconUrl = new URL('https://www.google.com/s2/favicons');
      faviconUrl.search = new URLSearchParams({ domain_url: game.officialLinks.webPlay, sz: '256' }).toString();
      game.coverUrl = faviconUrl.href;
    }
  }
}

async function verifyAppStoreListing(url, expectedTitle) {
  const listing = parsedHttps(url);
  const id = listing?.pathname.match(/\/id(\d+)\/?$/i)?.[1];
  if (!id || listing?.hostname !== 'apps.apple.com') return false;
  try {
    const lookupUrl = new URL('https://itunes.apple.com/lookup');
    lookupUrl.search = new URLSearchParams({ id, country: 'us' }).toString();
    const response = await fetchWithTimeout(lookupUrl.href, { headers: { Accept: 'application/json' } }, 8000);
    if (!response.ok) return false;
    const payload = await response.json();
    return Array.isArray(payload.results) && payload.results.some((item) => item.trackId === Number(id)
      && normalizedTitle(item.trackName) === normalizedTitle(expectedTitle));
  } catch {
    return false;
  }
}

async function verifyReachable(url, image = false, linkKey = '', expectedTitle = '') {
  const headers = image
    ? { Range: 'bytes=0-2047', Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' }
    : { Accept: 'text/html,application/json,*/*', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' };
  let response;
  try { response = await fetchWithTimeout(url, { method: 'GET', headers }, 9000); }
  catch { return false; }
  if (linkKey === 'appStore') {
    await response.body?.cancel().catch(() => undefined);
    return verifyAppStoreListing(url, expectedTitle);
  }
  const accessLimited = response.status === 403 || response.status === 429;
  if (!response.ok && !(accessLimited && (linkKey === 'webPlay' || linkKey === 'googlePlay'))) { await response.body?.cancel().catch(() => undefined); return false; }
  if (accessLimited) console.warn(`Official URL returned ${response.status} to the verifier; retaining only if its final domain is allowlisted.`);
  if (image && accessLimited) { await response.body?.cancel().catch(() => undefined); return false; }
  if (image && !response.headers.get('content-type')?.toLowerCase().startsWith('image/')) {
    await response.body?.cancel().catch(() => undefined);
    return false;
  }
  const finalUrl = parsedHttps(response.url);
  if (!finalUrl) { await response.body?.cancel().catch(() => undefined); return false; }
  if (!image && linkKey === 'googlePlay') {
    const packageId = new URL(url).searchParams.get('id');
    const body = await response.text();
    if (accessLimited) return finalUrl.hostname === 'play.google.com' && Boolean(packageId);
    return finalUrl.hostname === 'play.google.com' && Boolean(packageId) && body.toLowerCase().includes(packageId.toLowerCase());
  }
  await response.body?.cancel().catch(() => undefined);
  if (!image && linkKey === 'webPlay') {
    return isAllowedMobileWebHost(finalUrl.hostname);
  }
  return true;
}

async function checkCatalogLinks(games) {
  const results = await concurrent(games, async (game) => {
    const links = Object.entries(game.officialLinks);
    const checked = await Promise.all(links.map(async ([key, value]) => [key, await verifyReachable(value, false, key, game.title)]));
    const coverOkay = await verifyReachable(game.coverUrl, true);
    return { game, checked, coverOkay };
  }, 5);
  for (const { game, checked, coverOkay } of results) {
    for (const [key, ok] of checked) {
      if (!ok) {
        console.warn(`Unreachable official link skipped: ${game.slug} (${key}).`);
        delete game.officialLinks[key];
      }
    }
    if (!coverOkay) console.warn(`Unreachable artwork skipped: ${game.slug}.`);
    if (!coverOkay) game.coverUrl = BRAND_COVER;
    if (game.mode === 'mobile_web' && !game.officialLinks.webPlay) game._drop = true;
    if (game.mode !== 'mobile_web' && !game.officialLinks.googlePlay && !game.officialLinks.appStore) game._drop = true;
    if (game.officialLinks.googlePlay && !game.platforms.includes('android')) game.platforms.push('android');
    if (game.officialLinks.appStore && !game.platforms.includes('ios')) game.platforms.push('ios');
    if (!game.officialLinks.appStore) game.platforms = game.platforms.filter((platform) => platform !== 'ios');
    if (!game.officialLinks.googlePlay) game.platforms = game.platforms.filter((platform) => platform !== 'android');
    if (game._drop) console.warn(`Catalog entry skipped because no verified official link/artwork remains: ${game.slug}.`);
  }
  return games.filter((game) => !game._drop).map(({ _drop, ...game }) => game);
}

async function main() {
  let games = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
  if (enrich) await enrichCatalog(games);
  if (checkLinks) games = await checkCatalogLinks(games);
  const counts = validateCatalog(games);
  if (enrich || checkLinks) await fs.writeFile(catalogPath, `${JSON.stringify(games, null, 2)}\n`, 'utf8');
  console.log(`Mobile catalog valid: ${games.length} total (${counts.storeCount} store, ${counts.webCount} mobile web).`);
  console.log(`Live checks: iTunes enrichment ${enrich ? 'ran' : 'not requested'}; link/artwork reachability ${checkLinks ? 'ran' : 'not requested'}.`);
}

main().catch((error) => {
  console.error(`Mobile catalog verification failed: ${error.message}`);
  process.exitCode = 1;
});