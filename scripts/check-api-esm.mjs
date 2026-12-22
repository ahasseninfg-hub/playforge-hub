const handlers = [
  '../api/ai-radar.ts',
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
console.log(`Native Node ESM loaded ${handlers.length} API handlers.`);