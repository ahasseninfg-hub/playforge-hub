import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generateSeoShells,
  normalizeSeoRoute,
  serializeJsonLd,
} from '../scripts/generate-seo-shells.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporaryRoots = [];

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

async function createFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'playforge-seo-shell-'));
  temporaryRoots.push(root);
  const publicData = path.join(root, 'public', 'data');
  const dist = path.join(root, 'dist');
  await fs.mkdir(publicData, { recursive: true });
  await fs.mkdir(dist, { recursive: true });
  const baseHtml = `<!doctype html><html lang="en" dir="ltr" class="dark"><head><title>PlayForge Hub</title><meta name="description" content="generic"><meta property="og:title" content="generic"><meta property="og:description" content="generic"><meta property="og:image" content="https://www.playforgehub.me/og-playforge.png?v=2"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><link rel="modulepreload" href="/assets/vendor-hash.js"><link rel="stylesheet" href="/assets/site-hash.css"><script type="application/ld+json">{"@type":"WebSite"}</script></head><body class="antialiased"><div id="root"></div><script type="module" src="/assets/app-hash.js"></script><script src="https://static.cloudflareinsights.com/beacon.min.js"></script></body></html>`;
  await fs.writeFile(path.join(dist, 'index.html'), baseHtml);
  await fs.writeFile(path.join(publicData, 'web-games.json'), JSON.stringify([
    { slug: 'static-web', title_en: 'Static Web Game', summary_en: 'Local catalog description.', genre: 'Action', cover_url: 'https://images.example.test/static.webp', hidden: false, tags: ['free'] },
    { slug: 'hidden-override', title_en: 'Must stay hidden', summary_en: 'Hidden by managed catalog.', hidden: false },
    { slug: '../unsafe', title_en: 'Unsafe', hidden: false },
    { slug: 'local-hidden', title_en: 'Locally hidden', hidden: true },
  ]));
  await fs.writeFile(path.join(publicData, 'pc-games.json'), JSON.stringify([
    { slug: 'local-pc', title_en: 'Local PC Game', summary_en: 'PC catalog summary.', coverUrl: 'https://images.example.test/pc.jpg', genre: 'RPG' },
  ]));
  await fs.writeFile(path.join(publicData, 'mobile-games.json'), JSON.stringify([
    { slug: 'local-mobile', title: 'Local Mobile Game', summary_en: 'Mobile catalog summary.', coverUrl: 'https://images.example.test/mobile.jpg', genre: 'Puzzle' },
  ]));
  return { root, dist, baseHtml };
}

function mockedSupabaseFetch() {
  return async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/rest/v1/managed_games')) {
      if (url.searchParams.get('select')?.split(',').includes('pricing')) {
        throw new Error('managed_games has no pricing column; pricing is stored in payload.');
      }
      return new Response(JSON.stringify([
        { catalog: 'web_arcade', slug: 'static-web', title_en: 'Live Admin Override', summary_en: 'Current managed description.', cover_url: 'https://cdn.example.test/live-cover.webp', genre: 'Action', tags: ['free'], hidden: false },
        { catalog: 'web_arcade', slug: 'developer-origin-row', title_en: 'Do not merge developer records', payload: { developerSubmissionId: 'submission-123' }, hidden: false },
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.pathname.endsWith('/rest/v1/rpc/list_hidden_managed_game_slugs')) {
      return new Response(JSON.stringify([
        { catalog: 'web_arcade', slug: 'hidden-override' },
        { catalog: 'pc_official', slug: 'hidden-dev' },
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.pathname.endsWith('/rest/v1/developer_published_game_cards')) {
      return new Response(JSON.stringify([
        {
          platform: 'web',
          published_route: '/game/developer-game',
          title: 'Developer Submitted Game',
          description: 'A real approved developer game.',
          genre: 'Adventure',
          developer_name: 'Studio One',
          profile_username: 'dev_owner',
          profile_display_name: 'Developer Owner',
          cover_image_url: 'https://images.example.test/developer.png',
          platform_meta: { title_ar: 'لعبة المطور', pricing: 'free' },
          contact_email: 'private@example.test',
          user_id: 'private-user-id',
        },
        {
          platform: 'web',
          published_route: '/game/static-web',
          title: 'Duplicate Slug Game',
          developer_name: 'Second Developer',
          profile_username: 'dev_without_game_route',
          profile_display_name: 'Second Developer',
        },
        { platform: 'pc', published_route: '/pc-game/hidden-dev', title: 'Hidden Developer Game', status: 'approved' },
        { platform: 'mobile', published_route: '/mobile-games/pending-game', title: 'Pending Game', status: 'pending' },
        { platform: 'web', published_route: '/developer-rights?game=bad', title: 'Utility URL', status: 'approved' },
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected mocked request: ${url.href}`);
  };
}

describe('static SEO HTML shell generation', () => {
  it('accepts only safe public routes and safely encodes JSON-LD script delimiters', () => {
    expect(normalizeSeoRoute('/game/narrow.one')).toBe('/game/narrow.one');
    expect(normalizeSeoRoute('/u/dev_owner')).toBe('/u/dev_owner');
    for (const unsafe of [
      '//evil.example/game/x', '/game/../api', '/api/secret', '/assets/chunk.js', '/index',
      '/game/api', '/game/assets', '/game/title?x=1', '/developer-rights?game=private', '/game/%2F',
    ]) expect(normalizeSeoRoute(unsafe)).toBeNull();
    expect(serializeJsonLd({ text: '</script><img src=x>&' })).toContain('\\u003c/script\\u003e\\u003cimg src=x\\u003e\\u0026');
    expect(serializeJsonLd({ text: '</script>' })).not.toContain('</script>');
  });

  it('generates route shells from visible catalogs and approved developer data without changing the SPA fallback', async () => {
    const { root, dist, baseHtml } = await createFixture();
    const result = await generateSeoShells({
      rootDir: root,
      env: { SUPABASE_URL: 'https://supabase.example.test', SUPABASE_ANON_KEY: 'public-key' },
      fetchImpl: mockedSupabaseFetch(),
    });

    expect(result.counts).toEqual({ web: 1, pc: 1, mobile: 1, developerGames: 1, profiles: 2, staticPages: 11, total: 17 });
    const spaFallback = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
    expect(spaFallback).toBe(baseHtml);

    const webShell = await fs.readFile(path.join(dist, 'game', 'static-web.html'), 'utf8');
    expect(webShell).toContain('<title>Live Admin Override | PlayForge Hub</title>');
    expect(webShell).toContain('<link rel="canonical" href="https://www.playforgehub.me/game/static-web"');
    expect(webShell).toContain('<meta property="og:image" content="https://cdn.example.test/live-cover.webp"');
    expect(webShell).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(webShell).toContain('<main class="seo-shell">');
    expect(webShell).toContain('<h1>Live Admin Override</h1>');
    expect(webShell).toContain('<p>Current managed description.</p>');
    expect(webShell).toContain('<a href="/web-arcade">Browse Browser Arcade</a>');
    expect(webShell).toContain('"@type":"VideoGame"');
    expect(webShell).toContain('"gamePlatform":"Web Browser"');
    expect(webShell).not.toContain('aggregateRating');
    expect(webShell).not.toContain('contact_email');
    expect(webShell).not.toContain('private@example.test');
    expect(webShell).not.toContain('private-user-id');
    expect(webShell).not.toContain('display:none');
    expect(webShell).toContain('href="/assets/vendor-hash.js"');
    expect(webShell).toContain('href="/assets/site-hash.css"');
    expect(webShell).toContain('src="/assets/app-hash.js"');
    expect(webShell).toContain('static.cloudflareinsights.com/beacon.min.js');
    expect((webShell.match(/property="og:title"/g) ?? []).length).toBe(1);
    expect((webShell.match(/rel="canonical"/g) ?? []).length).toBe(1);

    const developerShell = await fs.readFile(path.join(dist, 'game', 'developer-game.html'), 'utf8');
    expect(developerShell).toContain('<title>Developer Submitted Game | PlayForge Hub</title>');
    expect(developerShell).toContain('Studio One');
    expect(developerShell).toContain('href="/u/dev_owner"');
    expect(developerShell).toContain('https://www.playforgehub.me/game/developer-game');
    expect(developerShell).not.toContain('private@example.test');

    const developerListing = await fs.readFile(path.join(dist, 'developer-games.html'), 'utf8');
    expect(developerListing).toContain('<h1>Developer Games — PlayForge Hub</h1>');
    expect(developerListing).toContain('<a href="/game/developer-game">Developer Submitted Game</a>');
    const profileShell = await fs.readFile(path.join(dist, 'u', 'dev_owner.html'), 'utf8');
    expect(profileShell).toContain('<title>Developer Owner (@dev_owner) — Developer Profile | PlayForge Hub</title>');
    expect(profileShell).toContain('<a href="/game/developer-game">Developer Submitted Game</a>');
    expect(profileShell).toContain('"@type":"ProfilePage"');
    const profileWithoutDistinctRoute = await fs.readFile(path.join(dist, 'u', 'dev_without_game_route.html'), 'utf8');
    expect(profileWithoutDistinctRoute).toContain('<h1>Second Developer');

    await expect(fs.readFile(path.join(dist, 'game', 'hidden-override.html'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.readFile(path.join(dist, 'game', 'local-hidden.html'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.readFile(path.join(dist, 'pc-game', 'hidden-dev.html'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.readFile(path.join(dist, 'mobile-games', 'pending-game.html'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.readFile(path.join(root, 'api', 'secret.html'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('falls back to local curated catalogs and static shells when Supabase is unavailable', async () => {
    const { root, dist } = await createFixture();
    const result = await generateSeoShells({ rootDir: root, env: {}, fetchImpl: async () => { throw new Error('offline'); } });
    expect(result.databaseAvailable).toBe(false);
    expect(result.counts).toMatchObject({ web: 2, pc: 1, mobile: 1, developerGames: 0, profiles: 0, staticPages: 11 });
    expect(await fs.readFile(path.join(dist, 'game', 'static-web.html'), 'utf8')).toContain('Static Web Game');
    expect(await fs.readFile(path.join(dist, 'pc-game', 'local-pc.html'), 'utf8')).toContain('Local PC Game');
    expect(await fs.readFile(path.join(dist, 'mobile-games', 'local-mobile.html'), 'utf8')).toContain('Local Mobile Game');
  });
});

describe('SEO shell integration contract', () => {
  it('keeps build, createRoot, Vercel clean URLs, and protected routes aligned', async () => {
    const [packageJson, vercel, main, robots] = await Promise.all([
      fs.readFile(path.join(projectRoot, 'package.json'), 'utf8').then(JSON.parse),
      fs.readFile(path.join(projectRoot, 'vercel.json'), 'utf8').then(JSON.parse),
      fs.readFile(path.join(projectRoot, 'src', 'main.tsx'), 'utf8'),
      fs.readFile(path.join(projectRoot, 'public', 'robots.txt'), 'utf8'),
    ]);
    expect(packageJson.scripts.build).toContain('vite build && npm run generate:seo-shells');
    expect(vercel.cleanUrls).toBe(true);
    expect(vercel.trailingSlash).toBe(false);
    expect(vercel.rewrites).toContainEqual({ source: '/sitemap.xml', destination: '/api/sitemap' });
    expect(vercel.rewrites.some((route) => route.source === '/:path((?!api/|robots\\.txt$|sitemap\\.xml$|sitemap-base\\.xml$).*)' && route.destination === '/index.html')).toBe(true);
    expect(main).toContain('ReactDOM.createRoot');
    expect(main).not.toContain('hydrateRoot');
    expect(robots).toContain('Disallow: /developer-rights?*');
    expect(robots).toContain('Sitemap: https://www.playforgehub.me/sitemap.xml');
  });
});