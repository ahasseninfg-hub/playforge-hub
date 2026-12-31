import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { escapeHtml } from '../../api/og-meta';
import vercelConfig from '../../vercel.json';

function makeResponse() {
  const result: { statusCode: number; headers: Record<string, string>; body: string } = {
    statusCode: 0,
    headers: {},
    body: '',
  };
  const response = {
    setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; },
    status(code: number) { result.statusCode = code; return this; },
    send(body: string) { result.body = body; },
    json(body: unknown) { result.body = JSON.stringify(body); },
  };
  return { result, response };
}

async function invoke(query: Record<string, string>, method = 'GET', headers: Record<string, string> = {}) {
  const { result, response } = makeResponse();
  await handler({ method, query, headers }, response);
  return result;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('dynamic social metadata handler', () => {
  it('escapes HTML entities before metadata interpolation', () => {
    expect(escapeHtml(`<script a="b">&'`)).toBe('&lt;script a=&quot;b&quot;&gt;&amp;&#39;');
  });

  it('creates a short-lived Beat My Score preview with sanitized challenger text', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{
      title: 'Neon <Arena>',
      description: 'Challenge description',
      cover_image: 'https://cdn.example.test/neon.png',
    }]), { status: 200 })));

    const response = await invoke({ route: '/play/neon-arena', beat: '420', from: '<img src=x onerror=alert(1)>', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toContain('s-maxage=30');
    expect(response.body).toContain('Can you beat 420 points');
    expect(response.body).toContain('Neon &lt;Arena&gt;');
    expect(response.body).not.toContain('<img');
    expect(response.body).toContain('cdn.example.test/neon.png');
  });

  it.each([
    ['missing', undefined],
    ['SVG', 'https://cdn.example.test/cover.svg'],
    ['non-HTTPS', 'http://cdn.example.test/cover.png'],
  ])('uses the branded PNG for %s cover URLs', async (_label, coverImage) => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify([{
      title: 'Safe Game',
      description: 'Game description',
      ...(coverImage ? { cover_image: coverImage } : {}),
    }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await invoke({ route: '/play/safe-game' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('https://www.playforgehub.me/og-playforge.png?v=2');
    expect(response.body).toContain('property="og:image:type" content="image/png"');
    expect(response.body).toContain('property="og:image:alt" content="PlayForge Hub — Indie Developer Games · Web Arcade"');
    expect(response.body).toContain('property="og:image:width" content="1200"');
    expect(response.body).toContain('property="og:image:height" content="630"');
    expect(response.body).toContain('name="twitter:card" content="summary_large_image"');
    expect(response.body).not.toContain('cover.svg');
    expect(response.body).not.toContain('cover.png');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ apikey: 'public-key', Authorization: 'Bearer public-key' });
  });

  it('keeps the active Daily Trivia page metadata and uses current bilingual brand copy', async () => {
    const english = await invoke({ route: '/', lang: 'en' });
    const arabic = await invoke({ route: '/', lang: 'ar' });
    const trivia = await invoke({ route: '/daily-trivia', lang: 'en' });

    expect(english.body).toContain('Discover indie developer games, play instant web arcade titles');
    expect(arabic.body).toContain('اكتشف ألعاب المطورين المستقلين');
    expect(trivia.body).toContain('Daily Gaming Trivia — PlayForge Hub');
    expect(trivia.body).toContain('Five daily gaming questions');
  });

  it('restricts OG rewrites to social crawlers while keeping the SPA fallback last', () => {
    expect(vercelConfig.redirects).toContainEqual({ source: '/web-games', destination: '/web-arcade', statusCode: 301 });
    expect(vercelConfig.redirects).toContainEqual({ source: '/pc-deals', destination: '/free-games', statusCode: 301 });
    expect(vercelConfig.redirects).toContainEqual({ source: '/steam-updates', destination: '/free-games', statusCode: 301 });
    expect(vercelConfig.redirects).toContainEqual({ source: '/daily-guess', destination: '/daily-trivia', statusCode: 301 });
    expect(vercelConfig.redirects).toContainEqual({ source: '/weekly-jam', destination: '/web-arcade', statusCode: 301 });
    expect(vercelConfig.redirects).toContainEqual({ source: '/weekly-jam/:path*', destination: '/web-arcade', statusCode: 301 });
    for (const source of ['/ai-radar', '/ai-radar/:path*', '/ai-news', '/ai-offers', '/github-student-pack', '/github-student-developer-pack', '/api/ai-radar']) {
      expect(vercelConfig.redirects).toContainEqual({ source, destination: '/', statusCode: 301 });
    }
    const crawlerRules = vercelConfig.rewrites.filter((rule) => rule.destination.startsWith('/api/og-meta'));
    expect(vercelConfig.rewrites[vercelConfig.rewrites.length - 1]?.source).toContain('sitemap-base\\.xml$');
    expect(crawlerRules).toHaveLength(11);
    expect(crawlerRules.map((rule) => rule.source)).toEqual([
      '/play/:slug', '/game/:slug', '/web-arcade', '/pc-game/:slug', '/pc-games', '/mobile-games', '/mobile-games/:slug',
      '/daily-trivia', '/free-games', '/developer-games', '/submit-game',
    ]);
    for (const rule of crawlerRules) {
      const userAgent = rule.has?.find((condition) => condition.type === 'header' && condition.key === 'user-agent')?.value;
      expect(userAgent).toContain('Discordbot');
      if (!userAgent) throw new Error('Social crawler rewrite must constrain user-agent.');
      const matcher = new RegExp(userAgent.replace(/^\(\?i\)/, ''), 'i');
      expect(matcher.test('Mozilla/5.0 Chrome/131 Safari/537.36')).toBe(false);
      expect(matcher.test('Twitterbot')).toBe(true);
      expect(matcher.test('Googlebot')).toBe(true);
    }
    expect(vercelConfig.rewrites[vercelConfig.rewrites.length - 1]?.destination).toBe('/index.html');
    const appShellIndex = vercelConfig.rewrites.findIndex((rule) => rule.destination === '/index.html');
    expect(vercelConfig.rewrites.findIndex((rule) => rule.source === '/icons/icon-192.png')).toBeLessThan(appShellIndex);
    expect(vercelConfig.rewrites.find((rule) => rule.source === '/icons/icon-192.png')?.destination).toBe('/icon-192.png');
    expect(vercelConfig.rewrites.find((rule) => rule.source === '/icons/icon-512.png')?.destination).toBe('/icon-512.png');
  });

  it.each([
    ['/', 'PlayForge Hub'],
    ['/daily-trivia', 'Daily Gaming Trivia'],
    ['/free-games', 'Free Games'],
    ['/mobile-games', 'Mobile Games'],
    ['/pc-games', 'Official PC Games'],
    ['/web-arcade', 'Browser Arcade'],
    ['/developer-games', 'Developer Games'],
    ['/submit-game', 'Submit Your Game'],
  ])('returns branded route metadata for %s', async (route, title) => {
    const response = await invoke({ route, lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.headers.vary).toBe('User-Agent');
    expect(response.body).toContain(title);
    expect(response.body).toContain('property="og:image:width" content="1200"');
  });

  it('keeps until-you-fall self-canonical in the crawler-rendered PC game response', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => String(input).includes('/data/pc-games.json')
      ? new Response(JSON.stringify([{
        slug: 'until-you-fall', title_en: 'Until You Fall', title_ar: 'حتى تسقط',
        summary_en: 'A VR action roguelike.', summary_ar: 'لعبة أكشن.', coverUrl: 'https://images.example.test/until.jpg',
      }]), { status: 200 })
      : new Response('[]', { status: 200 })));
    const response = await invoke({ route: '/pc-game/until-you-fall', lang: 'en' });

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<link rel="canonical" href="https://www.playforgehub.me/pc-game/until-you-fall">');
    expect(response.body).toContain('<meta property="og:url" content="https://www.playforgehub.me/pc-game/until-you-fall">');
    expect(response.body).not.toContain('canonical" href="https://www.playforgehub.me/"');
  });

  it('marks unavailable PC and Mobile game routes as noindex', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));

    const pc = await invoke({ route: '/pc-game/missing-pc-game' });
    const mobile = await invoke({ route: '/mobile-games/missing-mobile-game' });
    expect(pc.statusCode).toBe(404);
    expect(pc.body).toContain('name="robots" content="noindex, nofollow"');
    expect(mobile.statusCode).toBe(404);
    expect(mobile.body).toContain('name="robots" content="noindex, nofollow"');
  });

  it('renders complete, self-canonical Web Game metadata from the curated static catalog', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/data/web-games.json')) {
        return new Response(JSON.stringify([
          {
            slug: 'krunker-io',
            title_en: 'Krunker.io',
            title_ar: 'كرونكر (Krunker.io)',
            summary_en: '<b>Fast FPS</b> browser action.',
            summary_ar: 'لعبة تصويب سريعة.',
            genre: 'Action',
            cover_url: 'https://images.example.test/krunker.jpg',
            tags: ['free'],
          },
          { slug: 'shell-shockers', title_en: 'Shell Shockers', title_ar: 'شيل شوكرز', genre: 'Action', summary_en: 'A browser shooter.', summary_ar: 'لعبة تصويب.', cover_url: 'https://images.example.test/shell.jpg' },
          { slug: 'hidden-web', title_en: 'Hidden Web', title_ar: 'مخفية', genre: 'Action', hidden: false },
        ]), { status: 200 });
      }
      if (url.includes('/rest/v1/managed_games')) {
        return new Response(JSON.stringify([
          { catalog: 'web_arcade', slug: 'admin-added-web', title_en: 'Admin Added Web', title_ar: 'لعبة الإدارة', summary_en: 'Current managed metadata.', summary_ar: 'بيانات حية.', genre: 'Puzzle', cover_url: 'https://images.example.test/admin.jpg', payload: {} },
          { catalog: 'web_arcade', slug: 'developer-origin-row', title_en: 'Developer Origin Row', payload: { developerSubmissionId: 'submission-id' } },
        ]), { status: 200 });
      }
      if (url.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) {
        return new Response(JSON.stringify([{ catalog: 'web_arcade', slug: 'hidden-web' }]), { status: 200 });
      }
      if (url.includes('/rest/v1/developer_published_game_cards')) return new Response('[]', { status: 200 });
      return new Response('[]', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await invoke({ route: '/game/krunker-io' }, 'GET', { 'accept-language': 'en-US,en;q=0.9' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<title>Krunker.io — Free Browser Game | PlayForge Hub</title>');
    expect(response.body).toContain('<link rel="canonical" href="https://www.playforgehub.me/game/krunker-io">');
    expect(response.body).toContain('<meta property="og:url" content="https://www.playforgehub.me/game/krunker-io">');
    expect(response.body).toContain('<meta property="og:type" content="website">');
    expect(response.body).toContain('name="robots" content="index, follow"');
    expect(response.body).toContain('Fast FPS browser action.');
    expect(response.body).toContain('images.example.test/krunker.jpg');
    expect(response.body).toContain('gamePlatform":"Web Browser"');
    expect(response.body).toContain('"price":"0"');
    expect(response.body).not.toContain('aggregateRating');
    expect(response.body).toContain('https://www.playforgehub.me/game/shell-shockers');
    expect(response.body).not.toContain('developer-origin-row');
  });

  it('prefers the live curated managed-game override for Web metadata', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/data/web-games.json')) return new Response(JSON.stringify([{
        slug: 'shell-shockers', title_en: 'Old Shell Title', title_ar: 'عنوان قديم',
        summary_en: 'Old bundled description.', genre: 'Arcade', cover_url: 'https://images.example.test/old.jpg',
      }]), { status: 200 });
      if (url.includes('/rest/v1/managed_games')) return new Response(JSON.stringify([{
        catalog: 'web_arcade', slug: 'shell-shockers', title_en: 'Shell Shockers', title_ar: 'شيل شوكرز',
        summary_en: 'Live managed description.', summary_ar: 'الوصف الحي.', genre: 'Action',
        cover_url: 'https://images.example.test/live.jpg', payload: {},
      }]), { status: 200 });
      if (url.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) return new Response('[]', { status: 200 });
      return new Response('[]', { status: 200 });
    }));

    const response = await invoke({ route: '/game/shell-shockers', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<title>Shell Shockers — Free Browser Game | PlayForge Hub</title>');
    expect(response.body).toContain('Live managed description.');
    expect(response.body).toContain('images.example.test/live.jpg');
    expect(response.body).not.toContain('Old Shell Title');
    expect(response.body).not.toContain('Old bundled description.');
  });

  it('keeps approved developer web metadata indexable without leaking private fields', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/data/web-games.json')) return new Response('[]', { status: 200 });
      if (url.includes('/rest/v1/managed_games')) return new Response(JSON.stringify([{
        catalog: 'web_arcade', slug: 'developer-game', title_en: 'Should not be curated',
        payload: { developerSubmissionId: 'private-submission-id' },
      }]), { status: 200 });
      if (url.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) return new Response('[]', { status: 200 });
      if (url.includes('/rest/v1/developer_published_game_cards')) {
        expect(url).toContain('select=title%2Cdescription%2Cgenre%2Ccover_image_url%2Cplatform%2Cpublished_route%2Cplatform_meta');
        expect(url).not.toContain('contact_email');
        expect(url).not.toContain('user_id');
        return new Response(JSON.stringify([{
          title: 'Developer Browser Game', description: 'Approved public description.', genre: 'Action',
          cover_image_url: 'https://images.example.test/dev.jpg', platform: 'web', published_route: '/game/developer-game',
          platform_meta: { title_ar: 'لعبة مطوّر', summary_ar: 'الوصف العربي.' },
        }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await invoke({ route: '/game/developer-game', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<title>Developer Browser Game — Free Browser Game | PlayForge Hub</title>');
    expect(response.body).toContain('Approved public description.');
    expect(response.body).toContain('name="robots" content="index, follow"');
    expect(response.body).not.toContain('private-submission-id');
    expect(response.body).not.toContain('contact_email');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('exposes visible curated managed Web games in the crawlable listing and omits hidden/developer rows', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/data/web-games.json')) return new Response(JSON.stringify([
        { slug: 'seed-visible', title_en: 'Seed Visible', title_ar: 'ظاهرة', genre: 'Arcade' },
        { slug: 'hidden-seed', title_en: 'Hidden Seed', title_ar: 'مخفية', genre: 'Arcade' },
      ]), { status: 200 });
      if (url.includes('/rest/v1/managed_games')) return new Response(JSON.stringify([
        { catalog: 'web_arcade', slug: 'managed-visible', title_en: 'Managed Visible', payload: {} },
        { catalog: 'web_arcade', slug: 'dev-owned', title_en: 'Dev Owned', payload: { developerSubmissionId: 'submission-id' } },
      ]), { status: 200 });
      if (url.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) return new Response(JSON.stringify([
        { catalog: 'web_arcade', slug: 'hidden-seed' },
      ]), { status: 200 });
      return new Response('[]', { status: 200 });
    }));

    const response = await invoke({ route: '/web-arcade', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<h1>Browser Arcade — Free Web Games | PlayForge Hub</h1>');
    expect(response.body).toContain('https://www.playforgehub.me/game/seed-visible');
    expect(response.body).toContain('https://www.playforgehub.me/game/managed-visible');
    expect(response.body).not.toContain('game/hidden-seed');
    expect(response.body).not.toContain('game/dev-owned');
    expect(response.body).toContain('"@type":"CollectionPage"');
    expect(response.body).toContain('"@type":"ItemList"');
  });

  it('marks unavailable curated game routes noindex and gives them a not-found response', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).includes('/data/web-games.json')) return new Response('[]', { status: 200 });
      return new Response('[]', { status: 200 });
    }));
    const response = await invoke({ route: '/game/missing-game' });
    expect(response.statusCode).toBe(404);
    expect(response.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(response.body).toContain('name="robots" content="noindex, nofollow"');
  });

  it('fails closed for bundled Web games when the hidden-state lookup is unavailable', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/data/web-games.json')) return new Response(JSON.stringify([
        { slug: 'possibly-hidden', title_en: 'Possibly Hidden', title_ar: 'قد تكون مخفية', genre: 'Action' },
      ]), { status: 200 });
      if (url.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) return new Response('unavailable', { status: 503 });
      return new Response('[]', { status: 200 });
    }));

    const response = await invoke({ route: '/game/possibly-hidden', lang: 'en' });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain('Possibly Hidden');
    expect(response.body).toContain('name="robots" content="noindex, nofollow"');
  });

  it('creates safe bilingual-compatible metadata for mobile game detail slugs', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).includes('/rest/v1/managed_games')) return new Response('[]', { status: 200 });
      return new Response(JSON.stringify([{
        slug: 'rocket-league-sideswipe',
        title: 'Rocket League Sideswipe',
        summary_en: 'Arcade car soccer built for mobile.',
        coverUrl: 'https://images.example.test/rls.jpg',
      }]), { status: 200 });
    }));
    const response = await invoke({ route: '/mobile-games/rocket-league-sideswipe', slug: 'rocket-league-sideswipe', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('Rocket League Sideswipe — Mobile Games');
    expect(response.body).toContain('https://www.playforgehub.me/mobile-games/rocket-league-sideswipe');
    expect(response.body).toContain('images.example.test/rls.jpg');
  });

  it('uses visible admin-managed Mobile metadata before static catalog fallback', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([{
      title_en: 'Admin Mobile Game',
      summary_en: 'An admin-managed title.',
      summary_ar: 'لعبة أضافها المشرف.',
      cover_url: 'https://images.example.test/admin-mobile.jpg',
    }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await invoke({ route: '/mobile-games/admin-mobile-game', slug: 'admin-mobile-game', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('Admin Mobile Game — Mobile Games');
    expect(response.body).toContain('An admin-managed title.');
    expect(response.body).toContain('images.example.test/admin-mobile.jpg');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['/free-games', 'deals'],
    ['/free-games', 'steam'],
    ['/free-games', 'updates'],
    ['/pc-deals', undefined],
    ['/steam-updates', undefined],
  ])('returns the canonical Free Games metadata for legacy route %s (%s)', async (route, tab) => {
    const response = await invoke({ route, ...(tab ? { tab } : {}), lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.headers.vary).toBe('User-Agent');
    expect(response.body).toContain('<title>Free Games — PlayForge Hub</title>');
    expect(response.body).toContain('<link rel="canonical" href="https://www.playforgehub.me/free-games">');
    expect(response.body).not.toContain('PC Game Deals');
    expect(response.body).not.toContain('Official Steam Updates');
  });

  it.each(['/ai-radar', '/ai-news', '/ai-offers', '/github-student-pack', '/github-student-developer-pack'])('rejects retired social metadata route %s', async (route) => {
    const response = await invoke({ route, lang: 'en' });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe('Not Found');
  });

  it('rejects unknown metadata routes', async () => {
    const response = await invoke({ route: '/not-a-live-page', lang: 'en' });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe('Not Found');
    expect(response.headers.vary).toBe('User-Agent');
  });

  it('uses generic community metadata for an unrecognized play slug', async () => {
    const response = await invoke({ route: '/play/removed-arcade-title', slug: 'removed-arcade-title', lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('removed arcade title');
    expect(response.body).not.toContain('Break neon prisms');
  });

  it('rejects non-GET methods without returning an upstream error', async () => {
    const response = await invoke({ route: '/daily-trivia' }, 'POST');
    expect(response.statusCode).toBe(405);
    expect(response.headers.allow).toBe('GET, HEAD');
  });
});