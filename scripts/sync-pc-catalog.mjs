import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versionBrandFallbackImage } from './brandAssets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'public', 'data', 'pc-games.json');
const MINIMUM_GAMES = 500;
const STEAM_API = 'https://store.steampowered.com/api/storesearch/';
const STEAM_APP_LIST = 'https://api.steampowered.com/ISteamApps/GetAppList/v2/';

function normalize(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[®™©]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function slugify(value) {
  return normalize(value).replace(/\s+/g, '-').replace(/^-|-$/g, '').slice(0, 78);
}

function safeHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !/iframe|embed/i.test(`${url.hostname}${url.pathname}`);
  } catch {
    return false;
  }
}

async function fetchJson(url, timeoutMs = 9000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json', 'User-Agent': 'PlayForgeHub-CatalogSync/1.0' } });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  return response.json();
}

async function freeToGamePc() {
  const games = await fetchJson('https://www.freetogame.com/api/games?platform=pc', 15000);
  return Array.isArray(games) ? games : [];
}

async function cheapsharkPage(page, sortBy) {
  const url = new URL('https://www.cheapshark.com/api/1.0/deals');
  url.search = new URLSearchParams({ storeID: '1', pageSize: '60', pageNumber: String(page), sortBy }).toString();
  return fetchJson(url.href, 12000);
}

async function collectSteamDeals() {
  const pages = [];
  for (const sort of ['Metacritic', 'Reviews']) {
    for (let page = 0; page < 12; page += 1) {
      try {
        const result = await cheapsharkPage(page, sort);
        if (!Array.isArray(result) || result.length === 0) break;
        pages.push(...result);
      } catch (error) {
        console.warn(`CheapShark ${sort} page ${page} skipped: ${error instanceof Error ? error.message : 'unavailable'}`);
        break;
      }
    }
  }
  return pages;
}

async function steamExactMatch(title) {
  const url = new URL(STEAM_API);
  url.search = new URLSearchParams({ term: title, l: 'english', cc: 'US' }).toString();
  const payload = await fetchJson(url.href, 4500);
  const items = Array.isArray(payload.items) ? payload.items : [];
  const exact = items.find((item) => normalize(item.name) === normalize(title) && Number.isSafeInteger(Number(item.id)));
  return exact ? String(exact.id) : null;
}

function sourceSummary(title, genre, pricing) {
  return {
    summary_en: `${title} is listed on Steam. Visit its official store page for product information, platform compatibility, and current availability.`,
    summary_ar: `تتوفر هذه اللعبة عبر صفحة Steam الرسمية؛ راجعها للاطلاع على المعلومات والتوافق والتوفر الحالي.`,
    genre: genre || 'PC Game',
  };
}

function toPcEntry({ id, title, genre, source, publisher = '', developer = '', releaseYear = '', pricing = 'paid', rating, steamAppId }) {
  const slug = slugify(title);
  if (!slug || !/^\d{1,12}$/.test(String(steamAppId || ''))) return null;
  const appId = String(steamAppId);
  const officialUrl = `https://store.steampowered.com/app/${appId}/`;
  const coverUrl = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
  if (!safeHttps(officialUrl) || !safeHttps(coverUrl)) return null;
  const summary = sourceSummary(title, genre, pricing);
  return {
    id: `pc-steam-${appId}`, slug, title_en: title, title_ar: title,
    summary_en: summary.summary_en, summary_ar: summary.summary_ar,
    genre: summary.genre, tags: genre ? [genre] : [], pricing,
    publisher, developer, releaseYear, steamAppId: appId, officialUrl, coverUrl,
    ...(Number.isFinite(rating) && rating >= 1 && rating <= 5 ? { rating } : {}), source,
  };
}

async function boundedMap(items, limit, worker) {
  const output = new Array(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try { output[index] = await worker(items[index]); } catch { output[index] = null; }
    }
  }));
  return output;
}

function cleanSteamDescription(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<br\s*\/?\s*>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, ' ').trim().slice(0, 180);
}

const arabicGenreNames = new Map([
  ['Action', 'أكشن'], ['Adventure', 'مغامرات'], ['Casual', 'ألعاب خفيفة'], ['Indie', 'ألعاب مستقلة'],
  ['Massively Multiplayer', 'لعب جماعي واسع'], ['RPG', 'تقمص أدوار'], ['Racing', 'سباقات'],
  ['Simulation', 'محاكاة'], ['Sports', 'رياضة'], ['Strategy', 'استراتيجية'], ['Free to Play', 'مجانية'],
  ['Puzzle', 'ألغاز'], ['Platformer', 'منصات'], ['Horror', 'رعب'], ['Early Access', 'وصول مبكر'],
]);

function arabicGenreLabel(genre) {
  return String(genre).split(',').map((item) => arabicGenreNames.get(item.trim()) ?? '').filter(Boolean).slice(0, 2).join(' و') || 'متنوعة';
}

async function steamAppDetailsBatch(appIds) {
  const url = new URL('https://store.steampowered.com/api/appdetails/');
  url.search = new URLSearchParams({ appids: appIds.join(','), cc: 'us', l: 'en' }).toString();
  return fetchJson(url.href, 11000);
}

async function collectVerifiedSteamGames(existingGames) {
  const appList = await fetchJson(STEAM_APP_LIST, 20000);
  const apps = Array.isArray(appList.applist?.apps) ? appList.applist.apps : [];
  assert.ok(apps.length > 1000, 'Steam official app list was empty or unexpectedly small.');
  const exclusions = /\b(dlc|soundtrack|dedicated server|sdk|editor|tool|demo|test server)\b/i;
  const candidates = apps.filter((app) => Number.isSafeInteger(app.appid) && app.appid > 0 && typeof app.name === 'string'
    && app.name.trim() && !exclusions.test(app.name));
  const sampleSize = Math.min(2800, candidates.length);
  const stride = Math.max(1, Math.floor(candidates.length / sampleSize));
  const selected = [];
  for (let index = 0; index < candidates.length && selected.length < sampleSize; index += stride) selected.push(candidates[index]);
  const existingApps = new Set(existingGames.map((game) => String(game.steamAppId || '')));
  const existingTitles = new Set(existingGames.map((game) => normalize(game.title_en)));
  const batches = [];
  for (let offset = 0; offset < selected.length; offset += 25) {
    batches.push(selected.slice(offset, offset + 25));
  }
  const verified = await boundedMap(batches, 4, async (batch) => {
    const appIds = batch.map((app) => app.appid);
    const payload = await steamAppDetailsBatch(appIds);
    return batch.flatMap((candidate) => {
      const item = payload[String(candidate.appid)];
      if (!item?.success || item.data?.type !== 'game' || typeof item.data.name !== 'string') return [];
      const data = item.data;
      const title = data.name.trim();
      const appId = String(candidate.appid);
      if (!title || existingApps.has(appId) || existingTitles.has(normalize(title))) return [];
      const genre = Array.isArray(data.genres) && data.genres[0]?.description ? String(data.genres[0].description) : 'Unclassified';
      const release = typeof data.release_date?.date === 'string' ? data.release_date.date.match(/\b(19|20)\d{2}\b/)?.[0] ?? '' : '';
      const entry = toPcEntry({
        id: appId,
        title,
        genre,
        source: 'steam',
        publisher: Array.isArray(data.publishers) ? String(data.publishers[0] ?? '') : '',
        developer: Array.isArray(data.developers) ? String(data.developers[0] ?? '') : '',
        releaseYear: release,
        pricing: data.is_free ? 'free' : 'paid',
        steamAppId: appId,
      });
      if (!entry) return [];
      const description = cleanSteamDescription(data.short_description || data.detailed_description);
      if (description) entry.summary_en = description;
      return [entry];
    });
  });
  return verified.flat();
}

async function enrichExistingSteamGames(games) {
  const batches = [];
  for (let offset = 0; offset < games.length; offset += 25) {
    batches.push(games.slice(offset, offset + 25));
  }
  let enrichedCount = 0;
  const results = await boundedMap(batches, 3, async (batch) => {
    const appIds = batch.map((game) => String(game.steamAppId || /^pc-steam-(\d+)$/.exec(game.id)?.[1] || '')).filter((id) => /^\d{1,12}$/.test(id));
    if (!appIds.length) return batch;
    let payload;
    try {
      payload = await steamAppDetailsBatch(appIds);
    } catch {
      return batch;
    }
    return batch.map((game) => {
      const appId = String(game.steamAppId || /^pc-steam-(\d+)$/.exec(game.id)?.[1] || '');
      const item = payload[appId];
      if (!item?.success || item.data?.type !== 'game') return game;
      const detail = item.data;
      const verifiedGenres = Array.isArray(detail.genres)
        ? detail.genres.map((genre) => String(genre.description || '')).filter(Boolean).slice(0, 4)
        : [];
      const genre = verifiedGenres.join(', ') || (game.genre === 'Unclassified' ? 'Game' : game.genre);
      const originalGenre = String(game.genre || '');
      const needsSummary = !game.summary_en || /unclassified|verified official steam page/i.test(game.summary_en);
      const needsArabicSummary = !game.summary_ar || /unclassified|راجع صفحة steam الرسمية/i.test(game.summary_ar);
      const description = cleanSteamDescription(detail.short_description || detail.detailed_description);
      const year = typeof detail.release_date?.date === 'string'
        ? detail.release_date.date.match(/\b(19|20)\d{2}\b/)?.[0] || ''
        : '';
      const entry = {
        ...game,
        genre: originalGenre === 'Unclassified' ? genre : originalGenre,
        tags: originalGenre === 'Unclassified' ? (verifiedGenres.length ? verifiedGenres : [genre]) : game.tags,
        pricing: detail.is_free ? 'free' : game.pricing === 'freemium' ? 'freemium' : 'paid',
        publisher: game.publisher || String(detail.publishers?.[0] || ''),
        developer: game.developer || String(detail.developers?.[0] || ''),
        releaseYear: game.releaseYear || year,
        ...(safeHttps(detail.header_image) ? { coverUrl: detail.header_image } : {}),
        ...(needsSummary ? {
          summary_en: description || `${game.title_en} is a ${genre.toLocaleLowerCase()} PC game available on Steam.`,
        } : {}),
        ...(needsArabicSummary ? {
          summary_ar: `لعبة حاسوب من فئة ${arabicGenreLabel(genre)}. تتوفر عبر صفحة Steam الرسمية ويمكنك الاطلاع هناك على تفاصيل اللعبة ومتطلبات التشغيل.`,
        } : {}),
      };
      enrichedCount += 1;
      return entry;
    });
  });
  return { games: results.flat(), enrichedCount };
}

function cleanExistingMetadata(game) {
  const current = { ...game, coverUrl: versionBrandFallbackImage(game.coverUrl) };
  if (game.source !== 'steam') return current;
  const hasUnknownGenre = !game.genre || /^unclassified$/i.test(game.genre);
  const hasGenericSummary = /unclassified|verified official steam page/i.test(`${game.summary_en} ${game.summary_ar}`);
  if (!hasUnknownGenre && !hasGenericSummary) return current;
  const fallback = sourceSummary(game.title_en, 'PC Game', game.pricing);
  return {
    ...current,
    genre: hasUnknownGenre ? 'PC Game' : game.genre,
    tags: hasUnknownGenre ? ['PC'] : (game.tags ?? []).filter((tag) => !/^unclassified$/i.test(tag)),
    ...(hasGenericSummary ? { summary_en: fallback.summary_en, summary_ar: fallback.summary_ar } : {}),
  };
}

async function main() {
  const previous = await fs.readFile(outputPath, 'utf8').then((text) => JSON.parse(text)).catch(() => []);
  assert.ok(Array.isArray(previous), 'Existing PC catalog must be a JSON array.');
  let preservedGames = previous;
  try {
    const enriched = await enrichExistingSteamGames(previous);
    preservedGames = enriched.games;
    console.log(`Official Steam details refreshed ${enriched.enrichedCount}/${previous.length} existing entries.`);
  } catch (error) {
    console.warn(`Existing Steam metadata was retained: ${error instanceof Error ? error.message : 'unavailable'}`);
  }
  const existingBySlug = new Map(preservedGames.map((game) => [game.slug, game]));
  const knownTitles = new Set(preservedGames.map((game) => normalize(game.title_en)));
  const knownAppIds = new Set(preservedGames.map((game) => String(game.steamAppId || '')));
  const additions = [];
  if (existingBySlug.size < MINIMUM_GAMES) {
    const [steamDeals, f2p] = await Promise.allSettled([collectSteamDeals(), freeToGamePc()]);
    if (steamDeals.status === 'fulfilled') {
      for (const deal of steamDeals.value) {
        const appId = String(deal.steamAppID || '');
        const title = String(deal.title || '').trim();
        if (!/^\d{1,12}$/.test(appId) || !title || knownAppIds.has(appId) || knownTitles.has(normalize(title))) continue;
        const game = toPcEntry({ id: appId, title, genre: 'Unclassified', source: 'steam', pricing: Number(deal.salePrice) === 0 ? 'free' : 'paid', steamAppId: appId });
        if (!game || existingBySlug.has(game.slug)) continue;
        additions.push(game);
        knownAppIds.add(appId);
        knownTitles.add(normalize(title));
        existingBySlug.set(game.slug, game);
      }
    }
    if (f2p.status === 'fulfilled') {
      const candidates = f2p.value.filter((game) => typeof game.title === 'string' && !knownTitles.has(normalize(game.title))).slice(0, 360);
      const resolved = await boundedMap(candidates, 4, async (game) => {
        const steamAppId = await steamExactMatch(game.title);
        return steamAppId ? toPcEntry({
          id: steamAppId,
          title: game.title,
          genre: String(game.genre || 'Unclassified'),
          source: 'freetogame',
          publisher: String(game.publisher || ''),
          developer: String(game.developer || ''),
          releaseYear: String(game.release_date || '').slice(0, 4),
          pricing: 'free',
          steamAppId,
        }) : null;
      });
      for (const game of resolved) {
        if (!game || knownAppIds.has(game.steamAppId) || knownTitles.has(normalize(game.title_en)) || existingBySlug.has(game.slug)) continue;
        additions.push(game);
        knownAppIds.add(game.steamAppId);
        knownTitles.add(normalize(game.title_en));
        existingBySlug.set(game.slug, game);
      }
    }
  } else {
    console.log(`The PC catalog already meets the ${MINIMUM_GAMES}-title target; preserving the full ${existingBySlug.size}-title collection without unnecessary source requests.`);
  }
  let finalCatalog = [...existingBySlug.values()].map(cleanExistingMetadata);
  if (finalCatalog.length < MINIMUM_GAMES) {
    try {
      const steamGames = await collectVerifiedSteamGames(finalCatalog);
      for (const game of steamGames) {
        if (knownTitles.has(normalize(game.title_en)) || knownAppIds.has(game.steamAppId) || existingBySlug.has(game.slug)) continue;
        additions.push(game);
        knownTitles.add(normalize(game.title_en));
        knownAppIds.add(game.steamAppId);
        existingBySlug.set(game.slug, game);
      }
      finalCatalog = [...existingBySlug.values()].map(cleanExistingMetadata);
    } catch (error) {
      console.warn(`Steam catalog verification skipped: ${error instanceof Error ? error.message : 'unavailable'}`);
    }
  }
  assert.ok(finalCatalog.length >= MINIMUM_GAMES, `Only ${finalCatalog.length} real, direct Steam catalog records were resolved. Refusing to fabricate games or URLs; preserve the existing file and retry when source APIs are available.`);
  assert.equal(new Set(finalCatalog.map((game) => game.slug)).size, finalCatalog.length, 'Duplicate slugs remain after normalization.');
  assert.equal(new Set(finalCatalog.map((game) => game.id)).size, finalCatalog.length, 'Duplicate IDs remain after normalization.');
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(finalCatalog, null, 2)}\n`, 'utf8');
  console.log(`PC catalog: preserved ${previous.length}, added ${additions.length}, total ${finalCatalog.length}.`);
}

main().catch((error) => {
  console.error('PC catalog sync failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});