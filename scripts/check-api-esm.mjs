import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';

const handlers = [
  '../api/broadcast-radar.ts',
  '../api/daily-trivia.ts',
  '../api/free-games.ts',
  '../api/game-submission-notify.ts',
  '../api/og-meta.ts',
  '../api/pc-game.ts',
  '../api/pc-pulse.ts',
  '../api/sitemap.ts',
];

await Promise.all(handlers.map((handler) => import(new URL(handler, import.meta.url))));

const freeGamesSource = await readFile(new URL('../api/free-games.ts', import.meta.url), 'utf8');
if (/^\s*import\s/m.test(freeGamesSource)) {
  throw new Error('api/free-games.ts must remain self-contained for the Vercel Node runtime.');
}
if (/\b(?:window|document|localStorage|navigator|location)\b/.test(freeGamesSource)) {
  throw new Error('api/free-games.ts must not depend on browser globals.');
}

const compiledFreeGames = await transform(freeGamesSource, {
  loader: 'ts',
  format: 'esm',
  target: 'node22',
});
const freeGamesModule = await import(`data:text/javascript;base64,${Buffer.from(compiledFreeGames.code).toString('base64')}`);
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  const url = String(input);
  const payload = url.includes('gamerpower')
    ? [{
      id: 'node-smoke-offer',
      title: 'Node ESM Smoke Offer',
      platforms: 'Steam',
      published_date: new Date().toISOString(),
      end_date: new Date(Date.now() + 86_400_000).toISOString(),
      open_giveaway_url: 'https://www.gamerpower.com/open/node-smoke-offer',
    }]
    : url.includes('store-site-backend')
      ? { data: { Catalog: { searchStore: { elements: [] } } } }
      : [];
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

try {
  let responseStatus = 0;
  let responseBody;
  const response = {
    setHeader() {},
    status(status) { responseStatus = status; return this; },
    json(body) { responseBody = body; },
  };
  await freeGamesModule.default({ method: 'GET' }, response);
  if (responseStatus !== 200 || !responseBody || !Array.isArray(responseBody.liveGiveaways)) {
    throw new Error(`Compiled api/free-games.ts smoke test failed with status ${responseStatus}.`);
  }
  console.log('Compiled api/free-games.ts executed as Node 22 ESM and returned valid HTTP 200 JSON.');
} finally {
  globalThis.fetch = originalFetch;
}

console.log(`Native Node ESM loaded ${handlers.length} API handlers.`);