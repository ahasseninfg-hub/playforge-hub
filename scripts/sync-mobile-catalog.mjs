import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versionBrandFallbackImage } from './brandAssets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'public', 'data', 'mobile-games.json');
const newSearchTitles = [
  'Hearthstone', 'Pokémon TCG Pocket', 'Diablo Immortal', 'AFK Journey', 'Zenless Zone Zero',
  'Wuthering Waves', 'Sky: Children of the Light', 'Monument Valley 3', 'Balatro', 'Vampire Survivors',
  'Slay the Spire', 'Mini Metro', 'The Battle of Polytopia', 'Papers, Please', 'Cultist Simulator',
  'Puyo Puyo Puzzle Pop', 'Marvel Snap', 'Legends of Runeterra', 'Plants vs. Zombies 2', 'Crossy Road',
  'Pokémon GO', 'Duolingo Math', 'The Room: Old Sins', 'Into the Breach', 'Grimvalor',
];

const genreMap = new Map([
  ['Action', 'action'], ['Adventure', 'rpg'], ['Arcade', 'arcade_io'], ['Board', 'strategy'],
  ['Card', 'strategy'], ['Casino', 'strategy'], ['Casual', 'puzzle'], ['Dice', 'strategy'],
  ['Educational', 'puzzle'], ['Family', 'puzzle'], ['Music', 'arcade_io'], ['Puzzle', 'puzzle'],
  ['Racing', 'racing'], ['Role Playing', 'rpg'], ['Simulation', 'strategy'], ['Sports', 'sports'],
  ['Strategy', 'strategy'], ['Trivia', 'puzzle'], ['Word', 'puzzle'], ['Games', 'arcade_io'],
]);

function normalize(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[®™©]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function slugify(value) {
  return normalize(value).replace(/\s+/g, '-');
}

async function timedFetch(url, timeoutMs = 8000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Official iTunes API returned HTTP ${response.status}.`);
  return response.json();
}

async function lookupExactTitle(title) {
  const search = new URL('https://itunes.apple.com/search');
  search.search = new URLSearchParams({ term: title, entity: 'software', limit: '25', country: 'us' }).toString();
  const result = await timedFetch(search.href);
  const exact = result.results?.find((item) => normalize(item.trackName) === normalize(title) && item.primaryGenreName === 'Games');
  if (!exact || !Number.isSafeInteger(exact.trackId)) return null;
  const lookup = new URL('https://itunes.apple.com/lookup');
  lookup.searchParams.set('id', String(exact.trackId));
  const verified = await timedFetch(lookup.href);
  return verified.results?.find((item) => item.trackId === exact.trackId && normalize(item.trackName) === normalize(title) && item.primaryGenreName === 'Games') ?? null;
}

function summarize(enTitle, genre, developer, description) {
  const cleanDescription = typeof description === 'string' ? description.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s/)[0].slice(0, 170) : '';
  const en = cleanDescription || `${enTitle} is a mobile game by ${developer}, available through the official App Store listing.`;
  const arGenre = ({ action: 'أكشن', battle_royale: 'باتل رويال', racing: 'سباقات', puzzle: 'ألغاز', sports: 'رياضة', strategy: 'استراتيجية', rpg: 'أدوار', arcade_io: 'أركيد' })[genre];
  const ar = `لعبة هاتف من فئة ${arGenre} من تطوير ${developer}، ومتاحة عبر صفحة App Store الرسمية.`;
  return { summary_en: en, summary_ar: ar };
}

function parseListing(item) {
  const storeUrl = new URL(item.trackViewUrl);
  const artwork = String(item.artworkUrl512 || item.artworkUrl100 || '').replace(/\d+x\d+bb/i, '512x512bb');
  if (storeUrl.protocol !== 'https:' || storeUrl.hostname !== 'apps.apple.com' || !/\/id\d+/.test(storeUrl.pathname) || !artwork.startsWith('https://')) return null;
  const genreNames = Array.isArray(item.genres) ? item.genres : [item.primaryGenreName];
  const genre = genreNames.map((name) => genreMap.get(name)).find(Boolean) ?? 'arcade_io';
  const title = String(item.trackName || '').trim();
  const developer = String(item.sellerName || item.artistName || '').trim();
  if (!title || !developer) return null;
  const slug = slugify(title);
  if (!slug) return null;
  const summary = summarize(title, genre, developer, item.description);
  const free = Number(item.price ?? 0) === 0;
  return {
    id: `m-itunes-${item.trackId}`,
    slug,
    title,
    developer,
    mode: 'store',
    platforms: ['ios'],
    genre,
    orientation: 'both',
    pricing: free ? 'free' : 'paid',
    offlinePlayable: false,
    multiplayer: false,
    ...(Number.isFinite(Number(item.averageUserRating)) && Number(item.averageUserRating) >= 1 && Number(item.averageUserRating) <= 5
      ? { rating: Number(item.averageUserRating) }
      : {}),
    sizeLabel: typeof item.fileSizeBytes === 'string' ? `~${Math.max(1, Math.round(Number(item.fileSizeBytes) / 1024 / 1024))} MB` : 'Varies by device',
    ...summary,
    coverUrl: artwork,
    officialLinks: { appStore: storeUrl.href },
  };
}

async function main() {
  const current = JSON.parse(await fs.readFile(outputPath, 'utf8'));
  assert.ok(Array.isArray(current), 'Mobile catalog must be a JSON array.');
  const bySlug = new Map(current.map((game) => [game.slug, game]));
  const existingTitles = new Set(current.map((game) => normalize(game.title)));
  let additions = 0;
  for (const title of newSearchTitles) {
    if (existingTitles.has(normalize(title))) continue;
    try {
      const listing = await lookupExactTitle(title);
      if (!listing) continue;
      const game = parseListing(listing);
      if (!game || bySlug.has(game.slug)) continue;
      bySlug.set(game.slug, game);
      existingTitles.add(normalize(game.title));
      additions += 1;
    } catch (error) {
      console.warn(`iTunes lookup skipped for ${title}: ${error instanceof Error ? error.message : 'unavailable'}`);
    }
  }
  const games = [...bySlug.values()].map((game) => ({
    ...game,
    coverUrl: versionBrandFallbackImage(game.coverUrl),
  }));
  assert.ok(games.length >= 100, `Verified mobile game sources produced ${games.length}; refusing to pad the catalog with unverified links.`);
  await fs.writeFile(outputPath, `${JSON.stringify(games, null, 2)}\n`, 'utf8');
  console.log(`Preserved ${current.length} existing mobile games; added ${additions} exact-title App Store matches; total ${games.length}.`);
}

main().catch((error) => {
  console.error('Mobile catalog sync failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});