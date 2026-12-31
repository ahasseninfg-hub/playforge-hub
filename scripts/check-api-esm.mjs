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

const loadedHandlers = await Promise.all(handlers.map((handler) => import(new URL(handler, import.meta.url))));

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

const environmentKeys = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];
const originalEnvironment = Object.fromEntries(environmentKeys.map((key) => [key, process.env[key]]));
const originalFetchForMetadataSmoke = globalThis.fetch;
process.env.SUPABASE_URL = 'https://supabase.example.test';
process.env.SUPABASE_ANON_KEY = 'public-anon-key';
globalThis.fetch = async (input) => {
  const url = String(input);
  if (url.endsWith('/data/web-games.json')) {
    return new Response(JSON.stringify([{
      slug: 'krunker-io',
      title_en: 'Krunker.io',
      title_ar: 'كرونكر',
      summary_en: 'A browser FPS.',
      summary_ar: 'لعبة متصفح.',
      genre: 'Action',
      cover_url: 'https://images.example.test/krunker.jpg',
      tags: ['free'],
    }]), { status: 200 });
  }
  if (url.endsWith('/data/pc-games.json') || url.endsWith('/data/mobile-games.json')) {
    return new Response('[]', { status: 200 });
  }
  if (url.includes('/rest/v1/managed_games')) return new Response('[]', { status: 200 });
  if (url.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) return new Response('[]', { status: 200 });
  if (url.includes('/rest/v1/developer_published_game_cards')) {
    return new Response(JSON.stringify([{ published_route: '/game/developer-node-game', profile_username: 'dev_owner' }]), { status: 200 });
  }
  return new Response('[]', { status: 200 });
};

try {
  let metadataStatus = 0;
  let metadataBody = '';
  const metadataResponse = {
    setHeader() {},
    status(status) { metadataStatus = status; return this; },
    send(body) { metadataBody = body; },
    json(body) { metadataBody = JSON.stringify(body); },
  };
  await loadedHandlers[4].default({ method: 'GET', query: { route: '/game/krunker-io', lang: 'en' } }, metadataResponse);
  if (metadataStatus !== 200 || !metadataBody.includes('<link rel="canonical" href="https://www.playforgehub.me/game/krunker-io">')
    || !metadataBody.includes('"@type":"VideoGame"') || !metadataBody.includes('Krunker.io')) {
    throw new Error(`Pure Node ESM api/og-meta.ts smoke test failed with status ${metadataStatus}.`);
  }

  let sitemapStatus = 0;
  let sitemapBody = '';
  const sitemapResponse = {
    setHeader() {},
    status(status) { sitemapStatus = status; return this; },
    send(body) { sitemapBody = body; },
  };
  await loadedHandlers[7].default({ method: 'GET' }, sitemapResponse);
  if (sitemapStatus !== 200 || !sitemapBody.includes('https://www.playforgehub.me/game/krunker-io')
    || !sitemapBody.includes('https://www.playforgehub.me/game/developer-node-game')
    || !sitemapBody.includes('https://www.playforgehub.me/u/dev_owner')) {
    throw new Error(`Pure Node ESM api/sitemap.ts smoke test failed with status ${sitemapStatus}.`);
  }
  console.log('Pure Node ESM smoke tests passed for curated Web metadata and dynamic sitemap handlers.');
} finally {
  globalThis.fetch = originalFetchForMetadataSmoke;
  for (const key of environmentKeys) {
    if (originalEnvironment[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnvironment[key];
  }
}

console.log(`Native Node ESM loaded ${handlers.length} API handlers.`);