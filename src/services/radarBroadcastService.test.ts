import { afterEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: { auth: { getSession: supabaseMocks.getSession } },
}));

import { runRadarBroadcast } from './radarBroadcastService';

describe('Radar Broadcast service client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('preserves translated preview text, per-item status, and safe warning codes', async () => {
    supabaseMocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'fresh-access-token' } },
      error: null,
    });
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({
      dryRun: true,
      seedOnly: false,
      telegramConfigured: true,
      discordConfigured: false,
      candidatesFound: 1,
      broadcastCount: 0,
      translationWarningCode: 'gemini_rate_limited',
      items: [{
        item_key: 'ai_news:abc',
        category: 'ai_news',
        title: 'تحديث OpenAI',
        target_url: 'https://www.playforgehub.me/ai-radar?tab=news',
        summary: 'ملخص عربي',
        image: '',
        translated: true,
      }],
    })));
    vi.stubGlobal('fetch', fetchMock);

    const result = await runRadarBroadcast({ dryRun: true });

    const [, options] = fetchMock.mock.calls[0] as [unknown, RequestInit | undefined];
    expect((options?.headers as Record<string, string>).Authorization).toBe('Bearer fresh-access-token');
    expect(result.translationWarningCode).toBe('gemini_rate_limited');
    expect(result.items[0]).toMatchObject({ title: 'تحديث OpenAI', summary: 'ملخص عربي', translated: true });
  });

  it('ignores malformed translation warning codes from the endpoint', async () => {
    supabaseMocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'fresh-access-token' } },
      error: null,
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      dryRun: true,
      items: [],
      translationWarningCode: 'invalid code <script>',
    }))));

    await expect(runRadarBroadcast({ dryRun: true })).resolves.not.toHaveProperty('translationWarningCode');
  });
});