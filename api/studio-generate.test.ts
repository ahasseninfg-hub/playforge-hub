import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: supabaseMocks.createClient }));

import handler, { isValidGameHtml, stripMarkdownFences } from './studio-generate';

const VALID_GAME_HTML = '<!doctype html><html><body><canvas></canvas><script>let score = 0;</script></body></html>';

function responseWriter() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown;
  const response = {
    setHeader(name: string, value: string) { headers[name] = value; return this; },
    status(code: number) { statusCode = code; return this; },
    json(payload: unknown) { body = payload; },
  };
  return { headers, response, getStatus: () => statusCode, getBody: () => body };
}

function geminiResponse(text: string, status = 200): Response {
  return new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text }] } }],
  }), { status });
}

describe('/api/studio-generate', () => {
  const logQuery = {
    insert: vi.fn(),
    select: vi.fn(),
    single: vi.fn(),
    update: vi.fn(),
    eq: vi.fn(),
  };

  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'private-gemini-key');
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'private-service-role-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');

    supabaseMocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    supabaseMocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'consume_studio_quota'
        ? { allowed: true, used: 1, max: 2, remaining: 1 }
        : { used: 0, max: 2, remaining: 2 },
      error: null,
    }));
    supabaseMocks.from.mockReturnValue(logQuery);
    logQuery.insert.mockReturnValue(logQuery);
    logQuery.select.mockReturnValue(logQuery);
    logQuery.single.mockResolvedValue({ data: { id: 'log-1' }, error: null });
    logQuery.update.mockReturnValue(logQuery);
    logQuery.eq.mockResolvedValue({ error: null });
    supabaseMocks.createClient.mockReturnValue({
      auth: { getUser: supabaseMocks.getUser },
      rpc: supabaseMocks.rpc,
      from: supabaseMocks.from,
    });
    vi.stubGlobal('fetch', vi.fn(async () => geminiResponse(VALID_GAME_HTML)));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('strips markdown fences and validates self-contained game markup', () => {
    expect(stripMarkdownFences(`\`\`\`html\n${VALID_GAME_HTML}\n\`\`\``)).toBe(VALID_GAME_HTML);
    expect(isValidGameHtml(VALID_GAME_HTML)).toBe(true);
    expect(isValidGameHtml(VALID_GAME_HTML.replace('</body>', '<script src="https://cdn.example/game.js"></script></body>'))).toBe(false);
  });

  it('rejects missing bearer credentials without calling Supabase or Gemini', async () => {
    const writer = responseWriter();
    await handler({ method: 'POST', body: { prompt: 'Build a game', language: 'en' } }, writer.response);

    expect(writer.getStatus()).toBe(401);
    expect(writer.getBody()).toEqual({ error: 'AUTH_REQUIRED' });
    expect(supabaseMocks.createClient).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns a clean 429 and skips Gemini when the atomic quota is exhausted', async () => {
    supabaseMocks.rpc.mockResolvedValueOnce({
      data: { allowed: false, used: 2, max: 2, remaining: 0 },
      error: null,
    });
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(429);
    expect(writer.getBody()).toEqual({ error: 'QUOTA_EXCEEDED', used: 2, max: 2, remaining: 0 });
    expect(fetch).not.toHaveBeenCalled();
    expect(supabaseMocks.from).not.toHaveBeenCalled();
  });

  it('generates and returns sanitized-shape HTML after consuming quota and logging completion', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => geminiResponse(`\`\`\`html\n${VALID_GAME_HTML}\n\`\`\``)));
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', titleHint: 'Test', genre: 'Arcade', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({
      html: VALID_GAME_HTML,
      quota: { used: 1, max: 2, remaining: 1 },
      model: 'gemini-2.5-flash',
    });
    expect(supabaseMocks.rpc.mock.calls[0][0]).toBe('consume_studio_quota');
    expect(logQuery.insert).toHaveBeenCalledWith({ user_id: 'user-1', status: 'pending', model: 'gemini-2.5-flash' });
    expect(logQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('refunds quota and marks the log failed after Gemini errors without exposing secrets', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('private-gemini-key stack trace', { status: 500 })));
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(502);
    expect(writer.getBody()).toEqual({ error: 'GENERATION_FAILED' });
    expect(JSON.stringify(writer.getBody())).not.toContain('private-gemini-key');
    expect(supabaseMocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      'consume_studio_quota',
      'refund_studio_quota',
    ]);
    expect(logQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });

  it('refunds the credit when Gemini returns invalid game HTML', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => geminiResponse('<html><body>not a game</body></html>')));
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(502);
    expect(writer.getBody()).toEqual({ error: 'INVALID_HTML' });
    expect(supabaseMocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      'consume_studio_quota',
      'refund_studio_quota',
    ]);
    expect(logQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });
});