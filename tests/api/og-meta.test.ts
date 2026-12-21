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

async function invoke(query: Record<string, string>, method = 'GET') {
  const { result, response } = makeResponse();
  await handler({ method, query }, response);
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
    expect(response.body).toContain('https://www.playforgehub.me/og-playforge.png');
    expect(response.body).not.toContain('cover.svg');
    expect(response.body).not.toContain('cover.png');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ apikey: 'public-key', Authorization: 'Bearer public-key' });
  });

  it('restricts OG rewrites to social crawlers while keeping the SPA fallback last', () => {
    expect(vercelConfig.redirects).toContainEqual({ source: '/web-games', destination: '/web-arcade', statusCode: 301 });
    const crawlerRules = vercelConfig.rewrites.filter((rule) => rule.destination.startsWith('/api/og-meta'));
    expect(crawlerRules).toHaveLength(19);
    expect(crawlerRules.map((rule) => rule.source)).toEqual([
      '/play/:slug', '/pc-game/:slug', '/pc-games', '/mobile-games', '/mobile-games/:slug', '/daily-guess', '/daily-trivia', '/weekly-jam',
      '/free-games', '/free-games', '/pc-deals', '/steam-updates', '/free-games',
      '/ai-radar', '/ai-news', '/ai-offers', '/github-student-pack', '/github-student-developer-pack', '/studio',
    ]);
    for (const rule of crawlerRules) {
      const userAgent = rule.has?.find((condition) => condition.type === 'header' && condition.key === 'user-agent')?.value;
      expect(userAgent).toContain('Discordbot');
      if (!userAgent) throw new Error('Social crawler rewrite must constrain user-agent.');
      const matcher = new RegExp(userAgent.replace(/^\(\?i\)/, ''), 'i');
      expect(matcher.test('Mozilla/5.0 Chrome/131 Safari/537.36')).toBe(false);
      expect(matcher.test('Twitterbot')).toBe(true);
    }
    expect(vercelConfig.rewrites[vercelConfig.rewrites.length - 1]?.destination).toBe('/index.html');
    const appShellIndex = vercelConfig.rewrites.findIndex((rule) => rule.destination === '/index.html');
    expect(vercelConfig.rewrites.findIndex((rule) => rule.source === '/icons/icon-192.png')).toBeLessThan(appShellIndex);
    expect(vercelConfig.rewrites.find((rule) => rule.source === '/icons/icon-192.png')?.destination).toBe('/icon-192.png');
    expect(vercelConfig.rewrites.find((rule) => rule.source === '/icons/icon-512.png')?.destination).toBe('/icon-512.png');
  });

  it.each([
    ['/', 'PlayForge Hub'],
    ['/daily-guess', 'Guess the Daily Game'],
    ['/daily-trivia', 'Daily Gaming Trivia'],
    ['/free-games', 'Free Games'],
    ['/mobile-games', 'Mobile Games'],
    ['/pc-games', 'Official PC Games'],
    ['/studio', 'AI Game Studio'],
  ])('returns branded route metadata for %s', async (route, title) => {
    const response = await invoke({ route, lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.headers.vary).toBe('User-Agent');
    expect(response.body).toContain(title);
    expect(response.body).toContain('property="og:image:width" content="1200"');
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
    ['/free-games', 'deals', 'PC Game Deals', 'https://www.playforgehub.me/free-games?tab=deals'],
    ['/free-games', 'updates', 'Official Steam Updates', 'https://www.playforgehub.me/free-games?tab=updates'],
    ['/pc-deals', undefined, 'PC Game Deals', 'https://www.playforgehub.me/free-games?tab=deals'],
    ['/steam-updates', undefined, 'Official Steam Updates', 'https://www.playforgehub.me/free-games?tab=updates'],
  ])('returns tab-specific canonical metadata for %s (%s)', async (route, tab, title, canonical) => {
    const response = await invoke({ route, ...(tab ? { tab } : {}), lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.headers.vary).toBe('User-Agent');
    expect(response.body).toContain(title);
    expect(response.body).toContain(`<link rel="canonical" href="${canonical}">`);
  });

  it.each([
    ['/ai-radar', 'news', 'Live AI News', 'https://www.playforgehub.me/ai-radar?tab=news'],
    ['/ai-radar', 'offers', 'Free AI Offers', 'https://www.playforgehub.me/ai-radar?tab=offers'],
    ['/ai-radar', 'student-pack', 'GitHub Student Developer Pack', 'https://www.playforgehub.me/ai-radar?tab=student-pack'],
    ['/ai-news', undefined, 'Live AI News', 'https://www.playforgehub.me/ai-radar?tab=news'],
    ['/ai-offers', undefined, 'Free AI Offers', 'https://www.playforgehub.me/ai-radar?tab=offers'],
    ['/github-student-pack', undefined, 'GitHub Student Developer Pack', 'https://www.playforgehub.me/ai-radar?tab=student-pack'],
    ['/github-student-developer-pack', undefined, 'GitHub Student Developer Pack', 'https://www.playforgehub.me/ai-radar?tab=student-pack'],
  ])('returns tab-specific canonical OG metadata for %s (%s)', async (route, tab, title, canonical) => {
    const response = await invoke({ route, ...(tab ? { tab } : {}), lang: 'en' });
    expect(response.statusCode).toBe(200);
    expect(response.headers.vary).toBe('User-Agent');
    expect(response.body).toContain(title);
    expect(response.body).toContain(`<link rel="canonical" href="${canonical}">`);
  });

  it('rejects unknown metadata routes', async () => {
    const response = await invoke({ route: '/not-a-live-page', lang: 'en' });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe('Not Found');
    expect(response.headers.vary).toBe('User-Agent');
  });

  it('includes the active Weekly Jam theme and falls back cleanly when data is unavailable', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{
      title_en: 'Neon Rush',
      theme_en: 'Fast Arcade Duel',
    }]), { status: 200 })));
    const jam = await invoke({ route: '/weekly-jam', lang: 'en' });
    expect(jam.body).toContain('Neon Rush');
    expect(jam.body).toContain('Fast Arcade Duel');

    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const fallback = await invoke({ route: '/weekly-jam' });
    expect(fallback.statusCode).toBe(200);
    expect(fallback.body).toContain('تحدي الألعاب الأسبوعي');
    expect(fallback.body).toContain('og-playforge.png');
  });

  it('rejects non-GET methods without returning an upstream error', async () => {
    const response = await invoke({ route: '/daily-guess' }, 'POST');
    expect(response.statusCode).toBe(405);
    expect(response.headers.allow).toBe('GET, HEAD');
  });
});