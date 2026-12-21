import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { escapeTelegramHtml, isValidDiscordWebhook } from '../../api/broadcast-radar';

interface MockOptions {
  giveaways?: Array<Record<string, unknown>>;
  aiDeals?: Array<Record<string, unknown>>;
  aiFeed?: string;
  existingKeys?: string[];
  photoStatus?: number;
}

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

async function invoke(request: { method?: string; headers?: Record<string, string>; body?: unknown }) {
  const { result, response } = makeResponse();
  await handler(request, response);
  return result;
}

function setupEnv() {
  vi.stubEnv('SUPABASE_URL', 'https://supabase.example.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test-only');
  vi.stubEnv('SUPABASE_ANON_KEY', 'public-anon-test');
  vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
  vi.stubEnv('TELEGRAM_CHANNEL_ID', '');
  vi.stubEnv('DISCORD_WEBHOOK_URL', '');
}

function installFetch(options: MockOptions = {}) {
  const giveaways = options.giveaways ?? [];
  const aiDeals = options.aiDeals ?? [];
  const existingKeys = options.existingKeys ?? [];
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, init });
    if (url.includes('gamerpower.com')) return new Response(JSON.stringify(giveaways), { status: 200 });
    if (url.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: 'verified-user' }), { status: 200 });
    if (url.includes('/rpc/has_admin_permission')) return new Response('true', { status: 200 });
    if (url.includes('/rest/v1/ai_deals?')) return new Response(JSON.stringify(aiDeals), { status: 200 });
    if (url.includes('/rest/v1/ai_news?')) return new Response('[]', { status: 200 });
    if (url.includes('openai.com/news/rss.xml') || url.includes('huggingface.co/blog/feed.xml')
      || url.includes('github.blog/feed') || url.includes('blog.google/technology/ai/rss')
      || url.includes('deepmind.google/blog/rss.xml')) return new Response(options.aiFeed ?? '<rss><channel></channel></rss>', { status: 200 });
    if (url.includes('/rest/v1/radar_broadcast_log?select=item_key')) return new Response(JSON.stringify(existingKeys.map((item_key) => ({ item_key }))), { status: 200 });
    if (url.includes('/rest/v1/radar_broadcast_log') && init?.method === 'POST') return new Response('', { status: 201 });
    if (url.includes('/sendPhoto')) return new Response(JSON.stringify({ ok: false }), { status: options.photoStatus ?? 400 });
    if (url.includes('/sendMessage')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
    if (url.includes('discord.com/api/webhooks') || url.includes('discordapp.com/api/webhooks')) return new Response(null, { status: 204 });
    return new Response('[]', { status: 200 });
  });
  vi.stubGlobal('fetch', mock);
  return { mock, requests };
}

function giveaway(id: number, title: string, platforms = 'PC (Steam)', image = 'https://cdn.example.test/game.jpg') {
  return {
    id,
    title,
    type: 'Game',
    platforms,
    worth: '$19.99',
    end_date: '2099-12-30 00:00:00',
    description: 'Limited-time free game',
    thumbnail: image,
    open_giveaway_url: 'https://store.steampowered.com/app/1234',
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Radar broadcast endpoint security and delivery', () => {
  it('escapes Telegram HTML and validates only real HTTPS Discord webhook URLs', () => {
    expect(escapeTelegramHtml('<b>A & "B"</b>')).toBe('&lt;b&gt;A &amp; &quot;B&quot;&lt;/b&gt;');
    expect(isValidDiscordWebhook('https://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123')).toBe(true);
    expect(isValidDiscordWebhook('http://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123')).toBe(false);
    expect(isValidDiscordWebhook('https://discord.com.evil.test/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123')).toBe(false);
    expect(isValidDiscordWebhook('https://discord.com/api/webhooks/123/a')).toBe(false);
  });

  it('fails closed with 500 if a cron-style bearer is sent without the scheduler secret', async () => {
    vi.stubEnv('CRON_SECRET', '');
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-token' }, body: {} });
    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({ error: 'CRON_SECRET is not configured on the server.' });
  });

  it('rejects an incorrect scheduler secret with 401 using the timing-safe comparison path', async () => {
    vi.stubEnv('CRON_SECRET', 'correct-scheduler-secret');
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer wrong-scheduler-secret' }, body: {} });
    expect(response.statusCode).toBe(401);
    expect(response.body).toEqual({ error: 'Unauthorized.' });
  });

  it('accepts a configured scheduler secret even when it resembles a JWT', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'eyJhbGciOi.test.signature');
    installFetch();
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer eyJhbGciOi.test.signature' },
      body: { dryRun: true },
    });
    expect(response.statusCode).toBe(200);
  });

  it('supports authorized Supabase admins with their verified JWT and permission RPC', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    const { requests } = installFetch();
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer eyJhbGciOi.test.signature' },
      body: { dryRun: true },
    });
    expect(response.statusCode).toBe(200);
    expect(requests.some(({ url }) => url.endsWith('/auth/v1/user'))).toBe(true);
    const permissionRequest = requests.find(({ url }) => url.endsWith('/rpc/has_admin_permission'));
    expect(permissionRequest?.init?.headers).toMatchObject({ Authorization: 'Bearer eyJhbGciOi.test.signature' });
    expect(permissionRequest?.init?.body).toBe(JSON.stringify({ permission_key: 'can_edit_games' }));
  });

  it('deduplicates stored items and applies the per-run free-game cap in dry-run mode', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    installFetch({
      giveaways: [giveaway(1, 'Already Seen'), giveaway(2, 'Epic Giveaway', 'Epic Games'), giveaway(3, 'Third Game', 'Steam')],
      existingKeys: ['free_game:1'],
    });
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer scheduler-secret' },
      body: { dryRun: true, maxFreeGames: 3, maxAiItems: 1 },
    });
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({ dryRun: true, candidatesFound: 2, broadcastCount: 0 });
    expect((response.body as { items: Array<{ title: string }> }).items.map((item) => item.title)).toEqual(['Third Game', 'Epic Giveaway']);
  });

  it('includes AI deal candidates with the offers tab URL and respects the AI cap', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    installFetch({
      giveaways: [giveaway(20, 'One'), giveaway(21, 'Two', 'Epic Games'), giveaway(22, 'Three', 'GOG')],
      aiDeals: [
        { id: 'deal-1', title: 'AI Deal One', status: 'published' },
        { id: 'deal-2', title: 'AI Deal Two', status: 'published' },
      ],
    });
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer scheduler-secret' },
      body: { dryRun: true, maxFreeGames: 2, maxAiItems: 1 },
    });
    const items = (response.body as { items: Array<{ category: string; title: string }> }).items;
    expect(response.statusCode).toBe(200);
    expect(items).toHaveLength(3);
    expect(items.filter((item) => item.category === 'free_game')).toHaveLength(2);
    const deal = items.find((item) => item.category === 'ai_deal');
    expect(deal).toMatchObject({ title: 'AI Deal One', target_url: 'https://www.playforgehub.me/ai-radar?tab=offers' });
    expect(items.some((item) => item.title === 'AI Deal Two')).toBe(false);
    expect(response.body).not.toHaveProperty('aiBroadcastSkippedReason');
  });

  it('broadcasts official RSS news to the news tab with a canonical non-404 destination', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    const feedXml = '<rss><channel><item><title>Official AI Update</title><link>https://openai.com/index/new-model/</link><description>Release news</description><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
    installFetch({ aiFeed: feedXml });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { dryRun: true, maxAiItems: 1 } });
    const items = (response.body as { items: Array<{ category: string; target_url: string }> }).items;
    expect(response.statusCode).toBe(200);
    expect(items).toContainEqual({
      item_key: expect.stringMatching(/^ai_news:/),
      category: 'ai_news',
      title: 'Official AI Update',
      target_url: 'https://www.playforgehub.me/ai-radar?tab=news',
      summary: 'Release news',
      image: '',
    });
  });

  it('skips missing Telegram and Discord configuration without failing free-game processing', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    const { requests } = installFetch({ giveaways: [giveaway(30, 'Free Game')] });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: {} });
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({ telegramConfigured: false, discordConfigured: false, broadcastCount: 0 });
    expect(requests.some(({ url }) => url.includes('/sendPhoto') || url.includes('/sendMessage') || url.includes('discord.com/api/webhooks'))).toBe(false);
  });

  it('seeds the baseline without calling either delivery channel', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    const { requests } = installFetch({ giveaways: [giveaway(10, 'Seed This')] });
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer scheduler-secret' },
      body: { seedOnly: true },
    });
    expect(response.statusCode).toBe(200);
    expect((response.body as { items: Array<{ seeded: boolean }> }).items[0].seeded).toBe(true);
    const insertion = requests.find(({ url, init }) => url.endsWith('/rest/v1/radar_broadcast_log') && init?.method === 'POST');
    expect(JSON.parse(String(insertion?.init?.body))).toMatchObject({ telegram_sent: false, discord_sent: false, metadata: { seeded: true } });
    expect(requests.some(({ url }) => url.includes('/sendPhoto') || url.includes('/sendMessage') || url.includes('discord.com/api/webhooks'))).toBe(false);
  });

  it('falls back from sendPhoto to escaped sendMessage and logs after delivery succeeds', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'telegram-test-token');
    vi.stubEnv('TELEGRAM_CHANNEL_ID', '@playforge-test');
    vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123');
    const { requests } = installFetch({ giveaways: [giveaway(12, 'A <B> & "C"')] });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: {} });
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({ broadcastCount: 1, telegramConfigured: true, discordConfigured: true });
    const message = requests.find(({ url }) => url.includes('/sendMessage'));
    const text = JSON.parse(String(message?.init?.body)).text as string;
    expect(text).toContain('A &lt;B&gt; &amp; &quot;C&quot;');
    expect(text).not.toContain('A <B>');
    expect(requests.some(({ url }) => url.includes('/sendPhoto'))).toBe(true);
    const logRequest = requests.find(({ url, init }) => url.endsWith('/rest/v1/radar_broadcast_log') && init?.method === 'POST');
    expect(JSON.parse(String(logRequest?.init?.body))).toMatchObject({ telegram_sent: true, discord_sent: true });
  });
});