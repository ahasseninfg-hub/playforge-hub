import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/sitemap';

const environment = (
  globalThis as typeof globalThis & {
    process: { env: Record<string, string | undefined> };
  }
).process.env;
const envNames = [
  'SUPABASE_URL',
  'VITE_SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
];
let savedEnvironment: Record<string, string | undefined>;

function createResponse() {
  return {
    headers: {} as Record<string, string>,
    statusCode: 0,
    body: '',
    setHeader(name: string, value: string) {
      this.headers[name] = value;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    send(body: string) {
      this.body = body;
    },
  };
}

describe('sitemap serverless handler', () => {
  beforeEach(() => {
    savedEnvironment = Object.fromEntries(envNames.map((name) => [name, environment[name]]));
    for (const name of envNames) delete environment[name];
  });

  afterEach(() => {
    for (const name of envNames) {
      if (savedEnvironment[name] === undefined) delete environment[name];
      else environment[name] = savedEnvironment[name];
    }
    vi.unstubAllGlobals();
  });

  it('serves catalog sitemap fallback when Supabase env is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      const slugs = url.includes('web-games') ? [{ slug: 'krunker-io' }] : url.includes('pc-games') ? [{ slug: 'catalog-pc-game' }] : [{ slug: 'catalog-mobile-game' }];
      return new Response(JSON.stringify(slugs), { status: 200 });
    }));
    const response = createResponse();
    await handler({ method: 'GET' }, response);

    expect(response.statusCode).toBe(200);
    expect(response.headers['X-Sitemap-Source']).toBe('static-catalog');
    expect(response.headers['Content-Type']).toBe('application/xml; charset=utf-8');
    expect(response.body).toContain('https://www.playforgehub.me/game/krunker-io');
    expect(response.body).toContain('https://www.playforgehub.me/pc-game/catalog-pc-game');
    expect(response.body).toContain('https://www.playforgehub.me/mobile-games/catalog-mobile-game');
    expect(response.body).toContain('https://www.playforgehub.me/daily-trivia');
    expect(response.body).not.toContain('https://www.playforgehub.me/ai-radar');
    expect(response.body).not.toContain('https://www.playforgehub.me/ai-news');
    expect(response.body).not.toContain('https://www.playforgehub.me/ai-offers');
    expect(response.body).not.toContain('https://www.playforgehub.me/github-student-pack');
    expect(response.body).toContain('https://www.playforgehub.me/developer-games');
    expect(response.body).toContain('https://www.playforgehub.me/submit-game');
    expect(response.body).not.toContain('https://www.playforgehub.me/studio');
  });

  it('merges visible database games and removes hidden static overrides', async () => {
    environment.SUPABASE_URL = 'https://project.supabase.co';
    environment.SUPABASE_ANON_KEY = 'public-anon-key';
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = String(input);
      if (requestUrl.includes('/rest/v1/managed_games?')) {
        const headers = new Headers(init?.headers);
        expect(headers.get('apikey')).toBe('public-anon-key');
        expect(headers.get('authorization')).toBe('Bearer public-anon-key');
        expect(requestUrl).toContain('catalog=in.(web_arcade,pc_official,mobile_official)');
        expect(requestUrl).toContain('hidden=eq.false');
        return new Response(
          JSON.stringify([
            { catalog: 'web_arcade', slug: 'custom-browser-game' },
            { catalog: 'pc_official', slug: 'custom-pc-game' },
            { catalog: 'mobile_official', slug: 'custom-mobile-game' },
          ])
        );
      }
      if (requestUrl.includes('/rest/v1/rpc/list_hidden_managed_game_slugs')) {
        const headers = new Headers(init?.headers);
        expect(headers.get('apikey')).toBe('public-anon-key');
        expect(headers.get('authorization')).toBe('Bearer public-anon-key');
        return new Response(JSON.stringify([{ catalog: 'web_arcade', slug: 'krunker-io' }]));
      }
      if (requestUrl.includes('/rest/v1/developer_published_game_cards?')) {
        const headers = new Headers(init?.headers);
        expect(headers.get('apikey')).toBe('public-anon-key');
        expect(requestUrl).toContain('select=published_route,profile_username');
        expect(requestUrl).not.toContain('contact_email');
        expect(requestUrl).not.toContain('user_id');
        expect(headers.get('range')).toBe('0-999');
        return new Response(JSON.stringify([
          { published_route: '/pc-game/until-you-fall', profile_username: 'dev_owner' },
          { published_route: '/game/unsafe?param=true', profile_username: '../other' },
        ]));
      }
      const slugs = requestUrl.includes('web-games') ? [{ slug: 'krunker-io' }] : requestUrl.includes('pc-games') ? [{ slug: 'catalog-pc-game' }] : [{ slug: 'catalog-mobile-game' }];
      return new Response(JSON.stringify(slugs));
    });
    vi.stubGlobal('fetch', fetcher);

    const response = createResponse();
    await handler({ method: 'GET' }, response);

    expect(response.statusCode).toBe(200);
    expect(response.headers['Cache-Control']).toBe('no-store, max-age=0');
    expect(response.headers['X-Sitemap-Source']).toBe('supabase');
    expect(response.body).toContain('https://www.playforgehub.me/free-games');
    expect(response.body).toContain('https://www.playforgehub.me/game/custom-browser-game');
    expect(response.body).toContain('https://www.playforgehub.me/pc-game/custom-pc-game');
    expect(response.body).toContain('https://www.playforgehub.me/mobile-games/custom-mobile-game');
    expect(response.body).toContain('https://www.playforgehub.me/pc-game/until-you-fall');
    expect(response.body).toContain('https://www.playforgehub.me/u/dev_owner');
    expect(response.body).not.toContain('https://www.playforgehub.me/u/other');
    expect(response.body).not.toContain('https://www.playforgehub.me/game/krunker-io');
    expect(response.body).not.toMatch(/<loc>[^<]*\?/);
    expect(fetcher).toHaveBeenCalledTimes(6);
  });

  it('rejects non-GET requests', async () => {
    const response = createResponse();
    await handler({ method: 'POST' }, response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe('GET');
  });
});
