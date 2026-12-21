import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { escapeTelegramHtml, formatTelegramBidiText, isValidDiscordWebhook } from '../../api/broadcast-radar';

interface MockOptions {
  giveaways?: Array<Record<string, unknown>>;
  aiDeals?: Array<Record<string, unknown>>;
  aiFeed?: string;
  existingKeys?: string[];
  photoStatus?: number;
  authStatus?: number;
  rpcStatus?: number;
  geminiStatus?: number;
  geminiStatuses?: number[];
  geminiResponse?: unknown | ((requestBody: Record<string, unknown>) => unknown);
  geminiError?: Error;
  geminiErrorBody?: unknown;
  geminiModels?: unknown;
  geminiModelsStatus?: number;
  groqStatus?: number;
  groqStatuses?: number[];
  groqErrorBody?: unknown;
  groqModels?: unknown;
  groqModelsStatus?: number;
  openRouterStatus?: number;
  groqResponse?: unknown | ((requestBody: Record<string, unknown>) => unknown);
  openRouterResponse?: unknown | ((requestBody: Record<string, unknown>) => unknown);
  rpcScopes?: Record<string, boolean>;
  customArticle?: Record<string, unknown>;
  existingLogs?: Array<Record<string, unknown>>;
  photoOk?: boolean;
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
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('GEMINI_MODEL', '');
  vi.stubEnv('RADAR_GEMINI_MODEL', '');
  vi.stubEnv('GROQ_API_KEY', '');
  vi.stubEnv('GROQ_MODEL', '');
  vi.stubEnv('OPENROUTER_API_KEY', '');
  vi.stubEnv('OPENROUTER_MODEL', '');
}

function installFetch(options: MockOptions = {}) {
  const giveaways = options.giveaways ?? [];
  const aiDeals = options.aiDeals ?? [];
  const existingKeys = options.existingKeys ?? [];
  let geminiCall = 0;
  let groqCall = 0;
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, init });
    if (url === 'https://generativelanguage.googleapis.com/v1beta/models') {
      return new Response(JSON.stringify(options.geminiModels ?? { models: [] }), { status: options.geminiModelsStatus ?? 200 });
    }
    if (url.includes('generativelanguage.googleapis.com')) {
      if (options.geminiError) throw options.geminiError;
      const requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const payload = typeof options.geminiResponse === 'function'
        ? options.geminiResponse(requestBody)
        : options.geminiResponse ?? makeTranslationResponse(requestBody);
      const status = options.geminiStatuses?.[geminiCall] ?? options.geminiStatus ?? 200;
      geminiCall++;
      return new Response(JSON.stringify(status >= 400 ? options.geminiErrorBody ?? { error: { message: 'Model not found' } } : payload), { status });
    }
    if (url === 'https://api.groq.com/openai/v1/models') {
      return new Response(JSON.stringify(options.groqModels ?? { data: [] }), { status: options.groqModelsStatus ?? 200 });
    }
    if (url.includes('api.groq.com/openai/v1/chat/completions')) {
      const requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const payload = typeof options.groqResponse === 'function'
        ? options.groqResponse(requestBody)
        : options.groqResponse ?? makeOpenAiTranslationResponse(requestBody);
      const status = options.groqStatuses?.[groqCall] ?? options.groqStatus ?? 200;
      groqCall++;
      return new Response(JSON.stringify(status >= 400 ? options.groqErrorBody ?? { error: { message: 'Model not found' } } : payload), { status });
    }
    if (url.includes('openrouter.ai/api/v1/chat/completions')) {
      const requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const payload = typeof options.openRouterResponse === 'function'
        ? options.openRouterResponse(requestBody)
        : options.openRouterResponse ?? makeOpenAiTranslationResponse(requestBody);
      return new Response(JSON.stringify(payload), { status: options.openRouterStatus ?? 200 });
    }
    if (url.includes('gamerpower.com')) return new Response(JSON.stringify(giveaways), { status: 200 });
    if (url.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: 'verified-user' }), { status: options.authStatus ?? 200 });
    if (url.includes('/rpc/has_admin_scope')) {
      if (options.rpcStatus && options.rpcStatus >= 400) return new Response(JSON.stringify({ code: 'PGRST202' }), { status: options.rpcStatus });
      const body = JSON.parse(String(init?.body)) as { required_scope?: string };
      return new Response(JSON.stringify(options.rpcScopes ? options.rpcScopes[body.required_scope ?? ''] === true : true), { status: 200 });
    }
    if (url.includes('/rest/v1/ai_deals?')) return new Response(JSON.stringify(aiDeals), { status: 200 });
    if (url.includes('/rest/v1/ai_news?')) return new Response('[]', { status: 200 });
    if (url.includes('/rest/v1/managed_ai_news?')) return new Response(JSON.stringify(options.customArticle ? [options.customArticle] : []), { status: 200 });
    if (url.includes('openai.com/news/rss.xml') || url.includes('huggingface.co/blog/feed.xml')
      || url.includes('github.blog/feed') || url.includes('blog.google/technology/ai/rss')
      || url.includes('deepmind.google/blog/rss.xml')) return new Response(options.aiFeed ?? '<rss><channel></channel></rss>', { status: 200 });
    if (url.includes('/rest/v1/radar_broadcast_log?select=item_key')) {
      return new Response(JSON.stringify(url.includes('sent_at')
        ? options.existingLogs ?? existingKeys.map((item_key) => ({ item_key, sent_at: '2026-12-20T12:00:00Z', telegram_sent: true, discord_sent: false }))
        : existingKeys.map((item_key) => ({ item_key }))), { status: 200 });
    }
    if (url.includes('/rest/v1/radar_broadcast_log') && init?.method === 'POST') return new Response('', { status: 201 });
    if (url.includes('/rpc/log_admin_activity')) return new Response('', { status: 204 });
    if (url.includes('/sendPhoto')) return new Response(JSON.stringify({ ok: options.photoOk === true }), { status: options.photoStatus ?? (options.photoOk ? 200 : 400) });
    if (url.includes('/sendMessage')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
    if (url.includes('discord.com/api/webhooks') || url.includes('discordapp.com/api/webhooks')) return new Response(null, { status: 204 });
    return new Response('[]', { status: 200 });
  });
  vi.stubGlobal('fetch', mock);
  return { mock, requests };
}

function makeTranslationResponse(requestBody: Record<string, unknown>, translate?: (item: Record<string, unknown>, index: number) => { title_ar: string; summary_ar: string }) {
  const contents = Array.isArray(requestBody.contents) ? requestBody.contents : [];
  const firstContent = contents[0] as { parts?: Array<{ text?: string }> } | undefined;
  const source = JSON.parse(firstContent?.parts?.[0]?.text ?? '{"items":[]}') as { items?: Array<Record<string, unknown>> };
  const translations = (source.items ?? []).map((item, index) => ({
    item_key: item.item_key,
    ...(translate?.(item, index) ?? {
      title_ar: item.translate_title === true ? `عنوان عربي ${index + 1}` : '',
      summary_ar: `ملخص عربي ${index + 1}`,
    }),
  }));
  return { candidates: [{ content: { parts: [{ text: JSON.stringify({ translations }) }] } }] };
}

function makeOpenAiTranslationResponse(requestBody: Record<string, unknown>, translate?: (item: Record<string, unknown>, index: number) => { title_ar: string; summary_ar: string }) {
  const messages = Array.isArray(requestBody.messages) ? requestBody.messages : [];
  const userMessage = messages[1] as { content?: string } | undefined;
  const source = JSON.parse(userMessage?.content ?? '{"items":[]}') as { items?: Array<Record<string, unknown>> };
  const translations = (source.items ?? []).map((item, index) => ({
    item_key: item.item_key,
    ...(translate?.(item, index) ?? {
      title_ar: item.translate_title === true ? `عنوان عربي ${index + 1}` : '',
      summary_ar: `ملخص عربي ${index + 1}`,
    }),
  }));
  return { choices: [{ message: { content: JSON.stringify({ translations }) } }] };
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

const manualArticle = {
  id: 'article-id-1',
  slug: 'openai-voyager-news',
  source_name: 'PlayForge Editorial',
  title_ar: 'إطلاق OpenAI Voyager',
  title_en: 'OpenAI Voyager Launch',
  summary_ar: 'خبر عربي مختصر',
  official_url: 'https://openai.com/index/voyager/',
  cover_url: 'https://cdn.example.test/voyager.jpg',
  is_hidden: false,
};

function customPublishBody(overrides: Record<string, unknown> = {}) {
  return {
    action: 'publish_custom_news',
    slug: manualArticle.slug,
    preset: 'model',
    headerTitle: 'إطلاق نموذج جديد',
    emoji: '✨',
    buttonLabel: 'اقرأ التفاصيل كاملة',
    message: 'إطلاق OpenAI Voyager اليوم.',
    attachImage: true,
    channels: { telegram: true, discord: true },
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Radar broadcast endpoint security and delivery', () => {
  it('escapes Telegram HTML and validates only real HTTPS Discord webhook URLs', () => {
    expect(escapeTelegramHtml('<b>A & "B"</b>')).toBe('&lt;b&gt;A &amp; &quot;B&quot;&lt;/b&gt;');
    expect(isValidDiscordWebhook('https://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123')).toBe(true);
    expect(isValidDiscordWebhook('http://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123')).toBe(false);
    expect(isValidDiscordWebhook('https://discord.com.evil.test/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123')).toBe(false);
    expect(isValidDiscordWebhook('https://discord.com/api/webhooks/123/a')).toBe(false);
  });

  it('uses direction-aware bidi controls so English punctuation stays at the end of fallback lines', () => {
    const english = formatTelegramBidiText('Standard Model in real time.');
    const arabic = formatTelegramBidiText('إطلاق OpenAI Voyager في الوقت الفعلي.');
    expect(english.startsWith('\u200E')).toBe(true);
    expect(english.startsWith('\u200F')).toBe(false);
    expect(english).toContain('real time.');
    expect(english).not.toContain('.Standard');
    expect(arabic.startsWith('\u200F\u2067')).toBe(true);
    expect(arabic).toContain('\u2066OpenAI Voyager\u2069');
  });

  it('fails closed with 500 if a cron-style bearer is sent without the scheduler secret', async () => {
    vi.stubEnv('CRON_SECRET', '');
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-token' }, body: {} });
    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({ error: 'CRON_SECRET is not configured on the server.', code: 'cron_secret_missing' });
  });

  it('rejects an incorrect scheduler secret with 401 using the timing-safe comparison path', async () => {
    vi.stubEnv('CRON_SECRET', 'correct-scheduler-secret');
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer wrong-scheduler-secret' }, body: {} });
    expect(response.statusCode).toBe(401);
    expect(response.body).toEqual({ error: 'Unauthorized.', code: 'unauthorized' });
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
    const userRequest = requests.find(({ url }) => url.endsWith('/auth/v1/user'));
    expect(userRequest?.url).toBe('https://supabase.example.test/auth/v1/user');
    expect(userRequest?.init?.headers).toMatchObject({ apikey: 'public-anon-test', Authorization: 'Bearer eyJhbGciOi.test.signature' });
    const permissionRequest = requests.find(({ url }) => url.endsWith('/rpc/has_admin_scope'));
    expect(permissionRequest?.url).toBe('https://supabase.example.test/rest/v1/rpc/has_admin_scope');
    expect(permissionRequest?.init?.headers).toMatchObject({ apikey: 'public-anon-test', Authorization: 'Bearer eyJhbGciOi.test.signature' });
    expect(permissionRequest?.init?.body).toBe(JSON.stringify({ required_scope: 'manage_radar_bot' }));
  });

  it('uses the VITE URL and public-key fallbacks and normalizes trailing slashes', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://vite-supabase.example.test///');
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'vite-public-anon');
    const { requests } = installFetch();

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: { dryRun: true } });

    expect(response.statusCode).toBe(200);
    expect(requests.find(({ url }) => url.endsWith('/auth/v1/user'))).toMatchObject({
      url: 'https://vite-supabase.example.test/auth/v1/user',
      init: { headers: { apikey: 'vite-public-anon', Authorization: 'Bearer eyJhbGciOi.test.signature' } },
    });
    expect(requests.find(({ url }) => url.endsWith('/rpc/has_admin_scope'))).toMatchObject({
      url: 'https://vite-supabase.example.test/rest/v1/rpc/has_admin_scope',
      init: {
        headers: { apikey: 'vite-public-anon', Authorization: 'Bearer eyJhbGciOi.test.signature' },
        body: JSON.stringify({ required_scope: 'manage_radar_bot' }),
      },
    });
  });

  it('keeps the user authorization check independent of the service-role storage key', async () => {
    setupEnv();
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    const { requests } = installFetch();

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: { dryRun: true } });

    expect(requests.some(({ url }) => url.endsWith('/auth/v1/user'))).toBe(true);
    expect(requests.some(({ url }) => url.endsWith('/rpc/has_admin_scope'))).toBe(true);
    expect(response.statusCode).toBe(503);
    expect(response.body).toEqual({ error: 'Radar storage is not configured.', code: 'missing_supabase_env' });
  });

  it('returns a safe RPC error code and emits a secret-free structured diagnostic', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    installFetch({ rpcStatus: 404 });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: { dryRun: true } });

    expect(response.statusCode).toBe(503);
    expect(response.body).toEqual({ error: 'Admin authorization is temporarily unavailable.', code: 'rpc_permission_error' });
    expect(errorSpy).toHaveBeenCalledWith('[broadcast-radar] auth check failed', {
      stage: 'admin_permission_rpc', status: 404, code: 'rpc_permission_error',
    });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('eyJhbGciOi.test.signature');
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('service-role-test-only');
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('public-anon-test');
  });

  it('returns a safe missing-environment code when no public Supabase key is configured', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY', '');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: { dryRun: true } });

    expect(response.statusCode).toBe(503);
    expect(response.body).toEqual({ error: 'Admin authorization is temporarily unavailable.', code: 'missing_supabase_env' });
    expect(errorSpy).toHaveBeenCalledWith('[broadcast-radar] auth check failed', {
      stage: 'configuration', status: 0, code: 'missing_supabase_env',
    });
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
      translated: false,
      translationStatus: 'translation_providers_unconfigured',
      translationErrorCode: 'translation_providers_unconfigured',
    });
  });

  it('translates a single batch and uses Arabic text in Telegram and Discord with RTL isolation', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', '"gemini-test-key"\n');
    vi.stubEnv('RADAR_GEMINI_MODEL', 'gemini-2.0-flash-radar');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'telegram-test-token');
    vi.stubEnv('TELEGRAM_CHANNEL_ID', '@playforge-test');
    vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123');
    const aiFeed = '<rss><channel><item><title>OpenAI Update</title><link>https://openai.com/index/new-model/</link><description>Fresh model release</description></item></channel></rss>';
    const { requests } = installFetch({
      giveaways: [giveaway(41, 'Official Game Title')],
      aiDeals: [{ id: 'deal-translate', title: 'AI Offer', summary: 'A new creator offer', status: 'published' }],
      aiFeed,
      geminiResponse: (requestBody: Record<string, unknown>) => makeTranslationResponse(requestBody, (item) => ({
        title_ar: item.translate_title === true ? 'عنوان <مترجم> & OpenAI' : '',
        summary_ar: item.category === 'free_game' ? 'وصف عربي & واضح' : '<script>ملخص عربي & آمن</script>',
      })),
    });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { maxFreeGames: 1, maxAiItems: 2 } });

    expect(response.statusCode).toBe(200);
    const geminiRequests = requests.filter(({ url }) => url.includes('generativelanguage.googleapis.com'));
    expect(geminiRequests).toHaveLength(1);
    expect(geminiRequests[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-radar:generateContent');
    expect(new Headers(geminiRequests[0].init?.headers).get('x-goog-api-key')).toBe('gemini-test-key');
    const geminiBody = JSON.parse(String(geminiRequests[0].init?.body)) as Record<string, unknown>;
    expect(geminiBody.generationConfig).toMatchObject({ responseMimeType: 'application/json' });
    expect(geminiBody.generationConfig).not.toHaveProperty('temperature');
    expect(geminiRequests[0].init?.signal).toBeInstanceOf(AbortSignal);

    const results = (response.body as { items: Array<{ title: string; translated: boolean }> }).items;
    expect(results).toHaveLength(3);
    expect(results.every((item) => item.translated)).toBe(true);
    const telegramMessages = requests.filter(({ url }) => url.includes('/sendMessage')).map(({ init }) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    const gameMessage = telegramMessages.find((message) => String(message.text).includes('Official Game Title'));
    expect(gameMessage?.text).toContain('وصف عربي &amp; واضح');
    expect(gameMessage?.text).toContain('\u200F\u2067🎁');
    expect(gameMessage?.text).toContain('\u200E🎮 Official Game Title');
    const gameButton = (gameMessage?.reply_markup as { inline_keyboard: Array<Array<{ text: string }>> }).inline_keyboard[0][0].text;
    expect(gameButton).toContain('\u200F');
    expect(gameButton).toContain('\u2066PlayForge Hub\u2069');

    const aiMessage = telegramMessages.find((message) => String(message.text).includes('عنوان'));
    expect(aiMessage?.text).toContain('عنوان &lt;مترجم&gt; &amp;');
    expect(aiMessage?.text).toContain('&lt;');
    expect(aiMessage?.text).toContain('script');
    expect(aiMessage?.text).toContain('&amp; آمن');
    expect(aiMessage?.text).not.toContain('<script>');
    expect(aiMessage?.text).toContain('\u200F\u2067🤖');
    expect(aiMessage?.text).toContain('\u200F\u2067✨');
    const aiButton = (aiMessage?.reply_markup as { inline_keyboard: Array<Array<{ text: string }>> }).inline_keyboard[0][0].text;
    expect(aiButton).toContain('\u200F');
    expect(aiButton).toContain('اقرأ التفاصيل كاملة');

    const embeds = requests.filter(({ url }) => url.includes('discord.com/api/webhooks')).map(({ init }) => JSON.parse(String(init?.body)).embeds[0] as Record<string, unknown>);
    expect(embeds.some((embed) => String(embed.title).includes('عنوان <مترجم> & ') && String(embed.title).includes('OpenAI')
      && String(embed.description).includes('script') && String(embed.description).includes('ملخص عربي & آمن'))).toBe(true);
    expect(embeds.some((embed) => String(embed.title).includes('Official Game Title') && String(embed.description).includes('وصف عربي & واضح'))).toBe(true);
  });

  it('never calls Gemini while seeding the baseline', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-test-key');
    const { requests } = installFetch({
      aiFeed: '<rss><channel><item><title>English Feed Item</title><link>https://openai.com/index/seeded/</link><description>English summary</description></item></channel></rss>',
    });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { seedOnly: true } });

    expect(response.statusCode).toBe(200);
    expect(requests.some(({ url }) => url.includes('generativelanguage.googleapis.com'))).toBe(false);
  });

  it('returns translated Arabic text and per-item status in dry-run previews using the Studio model', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-test-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-studio-active');
    const { requests } = installFetch({
      aiFeed: '<rss><channel><item><title>English Preview Title</title><link>https://openai.com/index/preview/</link><description>English preview summary</description></item></channel></rss>',
    });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { dryRun: true, maxAiItems: 1 } });

    expect(response.statusCode).toBe(200);
    expect(requests.some(({ url }) => url === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-studio-active:generateContent')).toBe(true);
    expect((response.body as { items: Array<{ title: string; summary: string; translated: boolean; translationStatus: string }> }).items).toContainEqual(expect.objectContaining({
      title: 'عنوان عربي 1',
      summary: 'ملخص عربي 1',
      translated: true,
      translationStatus: 'translated_ok',
    }));
    expect(response.body).not.toHaveProperty('translationWarningCode');
  });

  it('discovers and retries an active Gemini model after a 404, normalizing models/ prefixes and redacting upstream details', async () => {
    setupEnv();
    vi.stubEnv('GEMINI_API_KEY', '  "gemini-secret-key"  ');
    vi.stubEnv('GEMINI_MODEL', '  "models/models/retired-gemini"  ');
    const { requests } = installFetch({
      geminiStatuses: [404, 200],
      geminiErrorBody: { error: { message: 'Model models/retired-gemini not found; key=gemini-secret-key' } },
      geminiModels: { models: [
        { name: 'models/gemini-2.0-flash-tts', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.0-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['generateContent'] },
      ] },
    });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer valid-user-token' }, body: { action: 'test_translation' } });
    const result = response.body as { ok: boolean; modelUsed: string; attempts: Array<Record<string, unknown>> };
    const geminiAttempts = result.attempts.filter((attempt) => attempt.provider === 'gemini');
    const initialRequest = requests.find(({ url }) => url.includes(':generateContent'));

    expect(response.statusCode).toBe(200);
    expect(result).toMatchObject({ ok: true, modelUsed: 'gemini-2.0-flash' });
    expect(requests.some(({ url }) => url === 'https://generativelanguage.googleapis.com/v1beta/models')).toBe(true);
    expect(initialRequest?.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/retired-gemini:generateContent');
    expect(new Headers(initialRequest?.init?.headers).get('x-goog-api-key')).toBe('gemini-secret-key');
    expect(geminiAttempts[0]).toMatchObject({
      status: 'failed', errorCode: 'gemini_http_404', endpointPath: '/v1beta/models/retired-gemini:generateContent',
      upstreamMessage: expect.stringContaining('not found'),
    });
    expect(String(geminiAttempts[0].upstreamMessage)).not.toContain('gemini-secret-key');
    expect(geminiAttempts[1]).toMatchObject({ status: 'translated_ok', model: 'gemini-2.0-flash' });
  });

  it('discovers and retries an active Groq chat model after a 404 at the canonical endpoint', async () => {
    setupEnv();
    vi.stubEnv('GROQ_API_KEY', ' "groq-secret-key" ');
    vi.stubEnv('GROQ_MODEL', ' "retired-groq-model" ');
    const { requests } = installFetch({
      groqStatuses: [404, 200],
      groqErrorBody: { error: { message: 'Unknown model retired-groq-model; Bearer groq-secret-key' } },
      groqModels: { data: [
        { id: 'whisper-large-v3' },
        { id: 'guard-llama-3' },
        { id: 'llama-active-chat' },
      ] },
    });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer valid-user-token' }, body: { action: 'test_translation' } });
    const result = response.body as { ok: boolean; providerUsed: string; modelUsed: string; attempts: Array<Record<string, unknown>> };
    const groqAttempts = result.attempts.filter((attempt) => attempt.provider === 'groq');

    expect(response.statusCode).toBe(200);
    expect(result).toMatchObject({ ok: true, providerUsed: 'groq', modelUsed: 'llama-active-chat' });
    expect(requests.some(({ url }) => url === 'https://api.groq.com/openai/v1/models')).toBe(true);
    expect(requests.filter(({ url }) => url === 'https://api.groq.com/openai/v1/chat/completions')).toHaveLength(2);
    expect(groqAttempts[0]).toMatchObject({
      status: 'failed', errorCode: 'groq_http_404', endpointPath: '/openai/v1/chat/completions',
      upstreamMessage: expect.stringContaining('Unknown model'),
    });
    expect(String(groqAttempts[0].upstreamMessage)).not.toContain('groq-secret-key');
    expect(groqAttempts[1]).toMatchObject({ status: 'translated_ok', model: 'llama-active-chat' });
  });

  it('skips translation when AI item text is already predominantly Arabic', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-test-key');
    const { requests } = installFetch({ aiDeals: [{
      id: 'arabic-deal', title: 'عرض عربي من OpenAI', summary: 'ملخص عربي واضح ومختصر', status: 'published',
    }] });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { dryRun: true } });

    expect(response.statusCode).toBe(200);
    expect(requests.some(({ url }) => url.includes('generativelanguage.googleapis.com'))).toBe(false);
    expect((response.body as { items: Array<{ translated: boolean; translationStatus: string }> }).items[0]).toMatchObject({ translated: false, translationStatus: 'already_arabic' });
    expect(response.body).not.toHaveProperty('translationWarningCode');
  });

  it.each([
    { name: 'missing translation provider keys', key: '', options: {}, warning: 'translation_providers_unconfigured' },
    { name: 'timeout', key: 'gemini-test-key', options: { geminiError: Object.assign(new Error('timeout'), { name: 'AbortError' }) }, warning: 'gemini_timeout' },
    { name: 'HTTP 429', key: 'gemini-test-key', options: { geminiStatus: 429 }, warning: 'gemini_http_429' },
    { name: 'HTTP 500', key: 'gemini-test-key', options: { geminiStatus: 500 }, warning: 'gemini_http_500' },
    { name: 'malformed model JSON', key: 'gemini-test-key', options: { geminiResponse: { candidates: [{ content: { parts: [{ text: '{not-json' }] } }] } }, warning: 'gemini_parse_error' },
  ])('falls back to original English for $name', async ({ key, options, warning }) => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', key);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { requests } = installFetch({
      aiFeed: '<rss><channel><item><title>English AI Update</title><link>https://openai.com/index/fallback/</link><description>English description</description></item></channel></rss>',
      ...options,
    });

    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { dryRun: true, maxAiItems: 1 } });

    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({ translationWarningCode: warning });
    expect((response.body as { items: Array<{ title: string; summary: string; translated: boolean; translationStatus: string; translationErrorCode: string }> }).items).toContainEqual(expect.objectContaining({
      item_key: expect.stringMatching(/^ai_news:/),
      category: 'ai_news',
      title: 'English AI Update',
      target_url: 'https://www.playforgehub.me/ai-radar?tab=news',
      summary: 'English description',
      image: '',
      translated: false,
      translationStatus: warning,
      translationErrorCode: warning,
    }));
    expect(requests.some(({ url }) => url.includes('generativelanguage.googleapis.com'))).toBe(key !== '');
  });

  it('recovers newline-delimited translation records when Gemini does not return the requested JSON object', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-test-key');
    const { requests } = installFetch({
      aiFeed: '<rss><channel><item><title>Standard Model Update</title><link>https://openai.com/index/line-format/</link><description>Standard Model in real time.</description></item></channel></rss>',
      geminiResponse: (requestBody: Record<string, unknown>) => {
        const content = requestBody.contents as Array<{ parts: Array<{ text: string }> }>;
        const request = JSON.parse(content[0].parts[0].text) as { items: Array<{ item_key: string }> };
        return { candidates: [{ content: { parts: [{ text: `${request.items[0].item_key}|تحديث النموذج القياسي|يعمل النموذج القياسي في الوقت الفعلي.` }] } }] };
      },
    });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { dryRun: true, maxAiItems: 1 } });
    expect(response.statusCode).toBe(200);
    expect((response.body as { items: Array<{ summary: string; translationStatus: string }> }).items[0]).toMatchObject({
      summary: 'يعمل النموذج القياسي في الوقت الفعلي.', translationStatus: 'translated_ok',
    });
    expect(requests.filter(({ url }) => url.includes('generativelanguage.googleapis.com'))).toHaveLength(1);
  });

  it('discovers and retries a live Gemini model after a configured-model 404', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'scheduler-secret');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-test-key');
    vi.stubEnv('RADAR_GEMINI_MODEL', 'retired-model');
    const { requests } = installFetch({
      geminiStatuses: [404, 200],
      geminiModels: { models: [{ name: 'models/gemini-2.0-flash', supportedGenerationMethods: ['generateContent'] }] },
      aiFeed: '<rss><channel><item><title>Fresh AI News</title><link>https://openai.com/index/fallback-model/</link><description>Fresh model release.</description></item></channel></rss>',
    });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer scheduler-secret' }, body: { dryRun: true, maxAiItems: 1 } });
    const geminiRequests = requests.filter(({ url }) => url.includes('generativelanguage.googleapis.com'));
    expect(geminiRequests.map(({ url }) => url)).toEqual([
      'https://generativelanguage.googleapis.com/v1beta/models/retired-model:generateContent',
      'https://generativelanguage.googleapis.com/v1beta/models',
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
    ]);
    expect((response.body as { items: Array<{ translationStatus: string; translationErrorCode: string }> }).items[0]).toMatchObject({
      translationStatus: 'translated_ok', translationErrorCode: 'gemini_http_404_fallback_succeeded_gemini',
    });
  });

  it('runs a guarded translation test for an AI-content moderator without posting or logging', async () => {
    setupEnv();
    vi.stubEnv('GEMINI_API_KEY', 'never-return-this-gemini-secret');
    vi.stubEnv('GROQ_API_KEY', 'never-return-this-groq-secret');
    const { requests } = installFetch({
      rpcScopes: { manage_ai_content: true, manage_radar_bot: false },
      geminiStatus: 429,
      aiFeed: '<rss><channel></channel></rss>',
    });
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer eyJhbGciOi.test.signature' },
      body: { action: 'test_translation' },
    });
    const body = response.body as { ok: boolean; providerUsed: string; modelUsed: string; translatedTitle: string; attempts: Array<{ provider: string; status: string }> };
    expect(response.statusCode).toBe(200);
    expect(body).toMatchObject({ ok: true, providerUsed: 'groq', modelUsed: 'llama-3.3-70b-versatile' });
    expect(body.translatedTitle).toContain('عنوان عربي');
    expect(body.attempts.map(({ provider, status }) => [provider, status])).toEqual([['gemini', 'failed'], ['groq', 'translated_ok']]);
    expect(JSON.stringify(body)).not.toContain('never-return-this');
    expect(requests.some(({ url }) => url.includes('/sendMessage') || url.includes('/sendPhoto') || (url.includes('/radar_broadcast_log') && !url.includes('select=item_key')))).toBe(false);
    expect(requests.some(({ url }) => url.includes('/rpc/has_admin_scope'))).toBe(true);
  });

  it('falls through Gemini and Groq failures to OpenRouter and verifies Arabic before accepting output', async () => {
    setupEnv();
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    vi.stubEnv('GROQ_API_KEY', 'groq-secret');
    vi.stubEnv('OPENROUTER_API_KEY', 'openrouter-secret');
    const { requests } = installFetch({
      geminiStatus: 500,
      groqStatus: 429,
      rpcScopes: { manage_ai_content: true, manage_radar_bot: false },
    });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: { action: 'test_translation' } });
    const body = response.body as { ok: boolean; providerUsed: string; attempts: Array<{ provider: string; status: string; errorCode?: string }> };
    expect(response.statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.providerUsed).toBe('openrouter');
    expect(body.attempts.map(({ provider }) => provider)).toEqual(['gemini', 'groq', 'openrouter']);
    expect(body.attempts.slice(0, 2).map(({ status }) => status)).toEqual(['failed', 'failed']);
    expect(requests.some(({ url, init }) => url.includes('openrouter.ai/api/v1/chat/completions')
      && new Headers(init?.headers).get('HTTP-Referer') === 'https://www.playforgehub.me')).toBe(true);
  });

  it('rejects unchanged English output and reports all optional providers as skipped when keys are absent', async () => {
    setupEnv();
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    const { requests } = installFetch({
      rpcScopes: { manage_ai_content: true, manage_radar_bot: false },
      geminiResponse: (requestBody: Record<string, unknown>) => makeTranslationResponse(requestBody, () => ({
        title_ar: 'OpenAI Voyager real-time update', summary_ar: 'Standard Model in real time.',
      })),
    });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: { action: 'test_translation' } });
    const body = response.body as { ok: boolean; attempts: Array<{ provider: string; status: string; errorCode?: string }> };
    expect(body.ok).toBe(false);
    expect(body.attempts).toMatchObject([
      { provider: 'gemini', status: 'failed', errorCode: 'gemini_non_arabic_output' },
      { provider: 'groq', status: 'skipped', errorCode: 'missing_groq_key' },
      { provider: 'openrouter', status: 'skipped', errorCode: 'missing_openrouter_key' },
    ]);
    expect(requests.some(({ url }) => url.includes('api.groq.com') || url.includes('openrouter.ai/api/v1/chat/completions'))).toBe(false);
  });

  it('rejects unauthenticated translation test requests', async () => {
    setupEnv();
    const { requests } = installFetch();
    const response = await invoke({ method: 'POST', body: { action: 'test_translation' } });
    expect(response.statusCode).toBe(401);
    expect(requests.some(({ url }) => url.includes('generativelanguage.googleapis.com') || url.includes('api.groq.com'))).toBe(false);
  });

  it('publishes a custom article for AI-content-only moderators, escapes text, attaches an image with fallback, and audits it', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'telegram-test-token');
    vi.stubEnv('TELEGRAM_CHANNEL_ID', '@playforge-test');
    vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://discord.com/api/webhooks/123456789012345678/Abcdefghijklmnopqrstuvwxyz_123');
    const { requests } = installFetch({ rpcScopes: { manage_ai_content: true, manage_radar_bot: false }, customArticle: manualArticle });
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer eyJhbGciOi.test.signature' },
      body: customPublishBody({ message: '<script>Standard Model in real time.</script>' }),
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({
      item_key: `manual_ai_news:${manualArticle.slug}`,
      telegramSent: true,
      discordSent: true,
      photoSent: false,
      logged: true,
      translationStatus: 'manual_arabic',
    });
    const photoRequest = requests.find(({ url }) => url.endsWith('/sendPhoto'));
    expect(JSON.parse(String(photoRequest?.init?.body))).toMatchObject({ photo: manualArticle.cover_url, parse_mode: 'HTML' });
    const messageRequest = requests.find(({ url }) => url.endsWith('/sendMessage'));
    const messageText = JSON.parse(String(messageRequest?.init?.body)).text as string;
    expect(messageText).toContain('&lt;script&gt;Standard Model in real time.&lt;/script&gt;');
    expect(messageText).not.toContain('<script>');
    expect(messageText).toContain('\u200E&lt;script&gt;Standard Model in real time.');
    const logRequest = requests.find(({ url, init }) => url.includes('radar_broadcast_log?on_conflict') && init?.method === 'POST');
    expect(JSON.parse(String(logRequest?.init?.body))).toMatchObject({
      item_key: `manual_ai_news:${manualArticle.slug}`,
      target_url: manualArticle.official_url,
      metadata: { source: 'manual_ai_news', photoSent: false, translationStatus: 'manual_arabic' },
    });
    expect(requests.some(({ url }) => url.endsWith('/rpc/log_admin_activity'))).toBe(true);
    expect(requests.some(({ url }) => url.includes('gamerpower.com') || url.includes('rss.xml'))).toBe(false);
  });

  it('uses Telegram sendPhoto when the checked image caption fits its limit and reports photoSent', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'telegram-test-token');
    vi.stubEnv('TELEGRAM_CHANNEL_ID', '@playforge-test');
    const { requests } = installFetch({
      rpcScopes: { manage_ai_content: false, manage_radar_bot: true },
      customArticle: manualArticle,
      photoOk: true,
    });
    const response = await invoke({ method: 'POST', headers: { authorization: 'Bearer eyJhbGciOi.test.signature' }, body: customPublishBody({ channels: { telegram: true, discord: false } }) });
    expect(response.body).toMatchObject({ telegramSent: true, discordSent: false, photoSent: true });
    expect(requests.some(({ url }) => url.endsWith('/sendMessage'))).toBe(false);
  });

  it('protects duplicate custom posts and sends again only after explicit confirmation', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'telegram-test-token');
    vi.stubEnv('TELEGRAM_CHANNEL_ID', '@playforge-test');
    const { requests } = installFetch({
      rpcScopes: { manage_ai_content: true, manage_radar_bot: false },
      customArticle: manualArticle,
      existingLogs: [{ item_key: `manual_ai_news:${manualArticle.slug}`, sent_at: '2026-12-20T12:00:00Z', telegram_sent: true, discord_sent: false }],
    });
    const headers = { authorization: 'Bearer eyJhbGciOi.test.signature' };
    const duplicate = await invoke({ method: 'POST', headers, body: customPublishBody({ channels: { telegram: true, discord: false } }) });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.body).toMatchObject({ code: 'duplicate_send', existing: { telegram_sent: true } });
    expect(requests.some(({ url }) => url.endsWith('/sendMessage') || url.endsWith('/sendPhoto'))).toBe(false);
    const confirmed = await invoke({ method: 'POST', headers, body: customPublishBody({ channels: { telegram: true, discord: false }, confirmResend: true }) });
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.body).toMatchObject({ telegramSent: true, logged: true });
  });

  it('rejects private-network official and image URLs and blocks AI-only roles from baseline/global broadcast actions', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    const { requests } = installFetch({ rpcScopes: { manage_ai_content: true, manage_radar_bot: false }, customArticle: {
      ...manualArticle,
      official_url: 'https://127.0.0.1/private',
      cover_url: 'https://localhost/image.png',
    } });
    const headers = { authorization: 'Bearer eyJhbGciOi.test.signature' };
    const invalidLink = await invoke({ method: 'POST', headers, body: customPublishBody() });
    expect(invalidLink.statusCode).toBe(404);
    expect(invalidLink.body).toMatchObject({ code: 'invalid_source' });
    const globalBroadcast = await invoke({ method: 'POST', headers, body: { seedOnly: true } });
    expect(globalBroadcast.statusCode).toBe(403);
    expect(globalBroadcast.body).toMatchObject({ code: 'admin_permission_required' });
    expect(requests.some(({ url }) => url.includes('gamerpower.com') || url.includes('rss.xml'))).toBe(false);
  });

  it('falls back to sendMessage instead of exceeding the Telegram photo-caption limit', async () => {
    setupEnv();
    vi.stubEnv('CRON_SECRET', 'configured-cron-secret');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'telegram-test-token');
    vi.stubEnv('TELEGRAM_CHANNEL_ID', '@playforge-test');
    const { requests } = installFetch({ rpcScopes: { manage_ai_content: true }, customArticle: manualArticle });
    const response = await invoke({
      method: 'POST',
      headers: { authorization: 'Bearer eyJhbGciOi.test.signature' },
      body: customPublishBody({ message: 'تفصيل '.repeat(190), channels: { telegram: true, discord: false } }),
    });
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({ telegramSent: true, photoSent: false });
    expect(requests.some(({ url }) => url.endsWith('/sendPhoto'))).toBe(false);
    expect(requests.some(({ url }) => url.endsWith('/sendMessage'))).toBe(true);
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