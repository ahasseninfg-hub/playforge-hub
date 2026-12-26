import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { BRAND_FALLBACK_IMAGE, versionBrandFallbackImage } from './brandAssets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'public', 'data', 'web-games.json');
const BRAND_COVER = BRAND_FALLBACK_IMAGE;
const NON_OFFICIAL_HOSTS = ['freetogame.com', 'broevo.com'];
const TRACKING_PARAMETERS = /^(?:utm_.+|ref|referrer|aff_click|pid|sub\d+|custom\d+|offer_id|nx_source|cid)$/i;

async function loadCuratedWebGames() {
  const result = await build({
    entryPoints: [path.join(root, 'src/data/catalog/webGames.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const source = result.outputFiles[0].text;
  const module = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  return module.WEB_ARCADE_GAMES;
}

function safeHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !/iframe|embed/i.test(`${url.hostname}${url.pathname}`);
  } catch {
    return false;
  }
}

function isAggregator(hostname) {
  return NON_OFFICIAL_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

function verifiedDirectUrl(value) {
  if (!safeHttps(value)) return null;
  const url = new URL(value);
  if (isAggregator(url.hostname) || /\/cmp(?:\/|$)|\/redirect(?:\/|$)/i.test(url.pathname)) return null;
  for (const key of [...url.searchParams.keys()]) if (TRACKING_PARAMETERS.test(key)) url.searchParams.delete(key);
  return url.href;
}

function verifiedCoverUrl(value) {
  const url = verifiedDirectUrl(value);
  return url ? versionBrandFallbackImage(url) : BRAND_COVER;
}

function slugify(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

async function loadVerifiedFreeToGameBrowserGames(existingSlugs) {
  const response = await fetch('https://www.freetogame.com/api/games?platform=browser', {
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json', 'User-Agent': 'PlayForgeHub-CatalogSync/1.0' },
  });
  if (!response.ok) throw new Error(`FreeToGame Browser API returned HTTP ${response.status}.`);
  const catalog = await response.json();
  if (!Array.isArray(catalog)) throw new Error('FreeToGame Browser API returned an invalid catalog.');
  const candidates = catalog.filter((game) => Number.isSafeInteger(Number(game.id)) && typeof game.title === 'string').slice(0, 60);
  let cursor = 0;
  const results = new Array(candidates.length);
  await Promise.all(Array.from({ length: Math.min(5, candidates.length) }, async () => {
    while (cursor < candidates.length) {
      const index = cursor++;
      const game = candidates[index];
      try {
        const source = new URL(game.game_url);
        if (source.protocol !== 'https:' || !['freetogame.com', 'www.freetogame.com'].includes(source.hostname)) continue;
        const page = await fetch(source.href, { redirect: 'follow', signal: AbortSignal.timeout(7500), headers: { 'User-Agent': 'PlayForgeHub-CatalogSync/1.0' } });
        const officialUrl = page.ok ? verifiedDirectUrl(page.url) : null;
        if (!officialUrl) continue;
        const slug = slugify(game.title);
        if (!slug || existingSlugs.has(slug)) continue;
        const coverUrl = verifiedCoverUrl(game.thumbnail);
        const genre = typeof game.genre === 'string' && game.genre.trim() ? game.genre.trim() : 'Arcade';
        const developer = typeof game.developer === 'string' && game.developer.trim() ? game.developer.trim() : 'Official publisher';
        results[index] = {
          id: `web-freetogame-${game.id}`, slug,
          title_en: game.title,
          title_ar: game.title,
          summary_en: typeof game.short_description === 'string' && game.short_description.trim()
            ? game.short_description.trim()
            : `${game.title} is a browser game. Launch it directly from its verified destination.`,
          summary_ar: `لعبة متصفح من فئة ${genre} من تطوير ${developer}، برابط مباشر إلى موقع اللعب.`,
          external_url: officialUrl.href,
          genre, genres: [genre], tags: [genre], cover_url: coverUrl, screenshots: [coverUrl],
          rating: 4.5, featured: false, allow_iframe: false, playMode: 'external',
        };
      } catch {
        // A failed or unresolved FreeToGame redirect is not a publishable official link.
      }
    }
  }));
  return results.filter(Boolean);
}

async function main() {
  const previous = await fs.readFile(outputPath, 'utf8').then((text) => JSON.parse(text)).catch(() => []);
  const curated = await loadCuratedWebGames();
  const bySlug = new Map();
  for (const game of [...curated, ...previous]) {
    assert.ok(game.slug && game.title_en?.trim() && game.title_ar?.trim(), 'Every Web game needs its stable slug and bilingual titles.');
    assert.ok(game.summary_en?.trim() && game.summary_ar?.trim(), `${game.slug}: bilingual descriptions are required.`);
    const externalUrl = verifiedDirectUrl(game.external_url);
    if (!externalUrl && String(game.id).startsWith('web-freetogame-')) continue;
    assert.ok(externalUrl, `${game.slug}: external launch must be a direct, non-aggregator HTTPS URL.`);
    const coverUrl = verifiedCoverUrl(game.cover_url);
    if (!bySlug.has(game.slug)) bySlug.set(game.slug, { ...game, external_url: externalUrl, cover_url: coverUrl });
  }
  try {
    const newGames = await loadVerifiedFreeToGameBrowserGames(new Set(bySlug.keys()));
    for (const game of newGames) bySlug.set(game.slug, game);
    if (newGames.length) console.log(`Added ${newGames.length} FreeToGame titles with verified non-aggregator final URLs.`);
  } catch (error) {
    console.warn(`FreeToGame browser sync skipped: ${error instanceof Error ? error.message : 'unavailable'}`);
  }
  const games = [...bySlug.values()].map((game) => {
    const coverUrl = verifiedCoverUrl(game.cover_url);
    const screenshots = Array.isArray(game.screenshots)
      ? game.screenshots.map((url) => {
        const verified = verifiedDirectUrl(url);
        return verified ? versionBrandFallbackImage(verified) : null;
      }).filter(Boolean)
      : [];
    const hasCuratedGameplayDetails = !String(game.id).startsWith('web-freetogame-');
    return ({
    id: game.id,
    slug: game.slug,
    title_en: game.title_en,
    title_ar: game.title_ar,
    summary_en: game.summary_en,
    summary_ar: game.summary_ar,
    guide_en: game.guide_en,
    guide_ar: game.guide_ar,
    tips_en: game.tips_en,
    tips_ar: game.tips_ar,
    ...(hasCuratedGameplayDetails && Array.isArray(game.controls_json) ? { controls_json: game.controls_json } : {}),
    external_url: game.external_url,
    genre: game.genre,
    genres: game.genres ?? [game.genre],
    tags: game.tags ?? [],
    cover_url: coverUrl,
    screenshots: screenshots.length ? screenshots : [coverUrl],
    rating: game.rating ?? 4.5,
    releaseYear: game.releaseYear ?? '',
    featured: Boolean(game.featured),
    hidden: Boolean(game.hidden),
    ...(hasCuratedGameplayDetails && game.difficulty ? { difficulty: game.difficulty } : {}),
    ...(hasCuratedGameplayDetails && game.playtime_label ? { playtime_label: game.playtime_label } : {}),
    created_at: game.created_at,
    allow_iframe: false,
    playMode: 'external',
  });
  });
  assert.ok(games.length >= 100, `At least 100 curated Web games are required; found ${games.length}.`);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(games, null, 2)}\n`, 'utf8');
  console.log(`Synced ${games.length} existing curated Web games to public/data/web-games.json (all direct links remain external; no embed mode is enabled).`);
}

main().catch((error) => {
  console.error('Web catalog sync failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});