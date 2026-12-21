import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { clearAiRadarCache, parseNewsFeed } from '../../api/ai-radar';

function makeResponse() {
  const result: { statusCode: number; headers: Record<string, string>; body: unknown } = {
    statusCode: 0,
    headers: {},
    body: null,
  };
  const response = {
    setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; },
    status(code: number) { result.statusCode = code; return this; },
    json(body: unknown) { result.body = body; },
  };
  return { result, response };
}

async function invoke(query?: Record<string, string | string[]>) {
  const { result, response } = makeResponse();
  await handler({ method: 'GET', query }, response);
  return result;
}

const openAiFeed = `<rss><channel><item>
  <title><![CDATA[Game AI &amp; Tools]]></title>
  <link>https://news.example.test/story/?utm_source=rss</link>
  <description><![CDATA[<p>Build <strong>AI &amp; games</strong><script>drop this</script></p>]]></description>
  <pubDate>Mon, 21 Dec 2026 12:00:00 GMT</pubDate>
</item></channel></rss>`;

function installLiveFeeds() {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    requests.push(url);
    if (url.includes('openai.com')) return new Response(openAiFeed, { status: 200 });
    if (url.includes('huggingface.co')) return new Response(`<feed xmlns="http://www.w3.org/2005/Atom"><entry>
      <title>Open Source Model Release</title><link rel="alternate" href="https://huggingface.co/blog/model-release" />
      <summary type="html"><![CDATA[<p>New weights and <em>community tools</em>.</p>]]></summary>
      <updated>2026-12-21T11:00:00Z</updated></entry></feed>`, { status: 200 });
    if (url.includes('github.blog')) return new Response(`<rss><channel><item>
      <title>Another Story</title><link>https://github.blog/2026/12/21/new-tools/</link>
      <description>Developer workflow updates</description><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate>
      </item><item><title>HTTP must be rejected</title><link>http://github.blog/insecure</link><description>unsafe</description></item></channel></rss>`, { status: 200 });
    if (url.includes('blog.google')) return new Response(`<rss><channel><item>
      <title>Game AI &amp; Tools</title><link>https://news.example.test/story/</link><description>Duplicate canonical story</description>
      <pubDate>Mon, 21 Dec 2026 09:00:00 GMT</pubDate></item></channel></rss>`, { status: 200 });
    return new Response(`<feed><entry><title>AI research update</title><link href="https://deepmind.google/blog/research-update/" rel="alternate" />
      <summary>New research for creators</summary><published>2026-12-21T08:00:00Z</published></entry></feed>`, { status: 200 });
  });
  vi.stubGlobal('fetch', fetcher);
  return { requests, fetcher };
}

beforeEach(() => clearAiRadarCache());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('/api/ai-radar', () => {
  it('parses RSS/Atom text, CDATA and HTML safely, accepts HTTPS only, and deduplicates canonical URLs', async () => {
    const { requests } = installLiveFeeds();
    const response = await invoke();
    const body = response.body as {
      news: Array<{ title: string; summary: string; url: string; category: string; publishedAt: string | null }>;
      sourceMode: string;
      sources: Record<string, string>;
    };

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, s-maxage=900, stale-while-revalidate=3600');
    expect(body.sourceMode).toBe('live');
    expect(body.news).toHaveLength(4);
    expect(body.news.map((item) => item.title)).toEqual([
      'Game AI & Tools', 'Open Source Model Release', 'Another Story', 'AI research update',
    ]);
    expect(body.news[0]).toMatchObject({
      summary: 'Build AI & games',
      url: 'https://news.example.test/story/?utm_source=rss',
      category: 'gamedev_ai',
    });
    expect(body.news[0].summary).not.toContain('<');
    expect(body.news[0].summary).not.toContain('drop this');
    expect(body.news.every((item) => item.url.startsWith('https://'))).toBe(true);
    expect(body.news.some((item) => item.title === 'HTTP must be rejected')).toBe(false);
    expect(body.sources.OpenAI).toBe('ok');
    expect(requests).toHaveLength(5);
  });

  it('returns the bilingual fallback when all feeds time out and aborts each request at the source deadline', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_input: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    vi.stubGlobal('fetch', fetcher);

    const responsePromise = invoke();
    await vi.advanceTimersByTimeAsync(3501);
    const response = await responsePromise;
    const body = response.body as { sourceMode: string; news: Array<{ url: string }>; sources: Record<string, string> };

    expect(response.statusCode).toBe(200);
    expect(body.sourceMode).toBe('fallback');
    expect(body.news.length).toBeGreaterThanOrEqual(4);
    expect(body.news.every((item) => item.url.startsWith('https://'))).toBe(true);
    expect(Object.values(body.sources).every((status) => status === 'error')).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it('caches the unified result for warm requests and exposes the optional section filters', async () => {
    const { fetcher } = installLiveFeeds();
    const full = await invoke();
    const offerSection = await invoke({ section: 'offers' });
    const studentSection = await invoke({ section: 'student-pack' });
    const body = full.body as {
      fetchedAt: string;
      offers: Array<{ url: string; title_ar: string; title_en: string }>;
      studentPack: { url: string; perks: Array<{ url: string; title_ar: string; title_en: string }>; activationGuide: Array<{ title_ar: string; title_en: string }> };
    };

    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(body.offers.length).toBeGreaterThanOrEqual(12);
    expect(body.offers.every((offer) => offer.url.startsWith('https://') && offer.title_ar && offer.title_en)).toBe(true);
    expect(body.studentPack.perks.length).toBeGreaterThanOrEqual(12);
    expect(body.studentPack.perks.every((perk) => perk.url.startsWith('https://') && perk.title_ar && perk.title_en)).toBe(true);
    expect(body.studentPack.activationGuide).toHaveLength(4);
    expect(body.studentPack.url).toBe('https://education.github.com/pack');
    expect(offerSection.body).toMatchObject({ fetchedAt: body.fetchedAt });
    expect(Object.keys(offerSection.body as object)).toEqual(['fetchedAt', 'offers']);
    expect(Object.keys(studentSection.body as object)).toEqual(['fetchedAt', 'studentPack']);
  });

  it('returns a clean 400 for an unsupported section without fetching sources', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const response = await invoke({ section: 'not-a-section' });
    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid section.' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('parses standalone feeds while dropping invalid links', () => {
    const items = parseNewsFeed(`<feed><entry><title><![CDATA[A <b>clean</b> title]]></title>
      <link href="javascript:alert(1)"/><summary>unsafe link</summary></entry></feed>`, 'Test');
    expect(items).toEqual([]);
  });
});