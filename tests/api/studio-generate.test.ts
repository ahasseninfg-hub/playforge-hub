import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: supabaseMocks.createClient }));

import handler, {
  buildPolishInstruction,
  buildStudioSystemInstruction,
  getNextPolishPass,
  getQuotaQueryErrorCode,
  hasRequiredScoreBridge,
  isValidPlayerMode,
  isValidGameHtml,
  stripMarkdownFences,
} from '../../api/studio-generate.js';

const VALID_GAME_HTML = '<!doctype html><html><body><canvas></canvas><script>let score = 0; window.playforgeReportScore?.(score, \'playing\'); window.playforgeReportScore?.(score, \'gameover\');</script></body></html>';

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

function stubStudioFetch(onGeneration: () => Response = () => geminiResponse(VALID_GAME_HTML)) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => String(input).endsWith('/auth/v1/user')
    ? new Response(JSON.stringify({ id: 'user-1' }), { status: 200 })
    : onGeneration());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('/api/studio-generate', () => {
  let existingPolishPasses: Array<{ pass_number: number }> = [];
  const logQuery = {
    insert: vi.fn(),
    select: vi.fn(),
    single: vi.fn(),
    update: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve({ error: null }).then(resolve, reject),
  };
  const sourceQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  const polishesQuery = {
    delete: vi.fn(),
    insert: vi.fn(),
    select: vi.fn(),
    single: vi.fn(),
    update: vi.fn(),
    eq: vi.fn(),
    lt: vi.fn(),
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve({ data: existingPolishPasses, error: null }).then(resolve, reject),
  };

  beforeEach(() => {
    existingPolishPasses = [];
    vi.stubEnv('GEMINI_API_KEY', 'private-gemini-key');
    vi.stubEnv('SUPABASE_URL', 'https://supabase.example');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'private-service-role-key');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-anon-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');

    supabaseMocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    supabaseMocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'consume_studio_quota'
        ? { allowed: true, used: 1, max: 2, remaining: 1, base_limit: 2, bonus_credits_earned: 0 }
        : name === 'sync_and_get_studio_credits'
          ? { base_limit: 2, used_generations: 0, bonus_credits_earned: 0, remaining_credits: 2, monthly_bonus_used: 0, monthly_bonus_cap: 5, newly_awarded: [], next_milestone_hint: 'publish_a_game' }
          : { used: 0, max: 2, remaining: 2 },
      error: null,
    }));
    supabaseMocks.from.mockImplementation((table: string) => {
      if (table === 'community_games') return sourceQuery;
      if (table === 'studio_draft_polishes') return polishesQuery;
      return logQuery;
    });
    logQuery.insert.mockReturnValue(logQuery);
    logQuery.select.mockReturnValue(logQuery);
    logQuery.single.mockResolvedValue({ data: { id: 'log-1' }, error: null });
    logQuery.update.mockReturnValue(logQuery);
    logQuery.eq.mockReturnValue(logQuery);
    logQuery.maybeSingle.mockResolvedValue({
      data: { id: 'draft-id', user_id: 'user-1', status: 'completed', generation_mode: 'generate' },
      error: null,
    });
    sourceQuery.select.mockReturnValue(sourceQuery);
    sourceQuery.eq.mockReturnValue(sourceQuery);
    sourceQuery.maybeSingle.mockResolvedValue({
      data: {
        slug: 'original-game',
        title: 'Original Game',
        genre: 'Arcade',
        game_language: 'en',
        html_code: VALID_GAME_HTML,
        status: 'published',
        creator: { display_name: 'Creator', username: 'creator' },
      },
      error: null,
    });
    polishesQuery.delete.mockReturnValue(polishesQuery);
    polishesQuery.insert.mockReturnValue(polishesQuery);
    polishesQuery.select.mockReturnValue(polishesQuery);
    polishesQuery.single.mockResolvedValue({ data: { id: 'polish-1' }, error: null });
    polishesQuery.update.mockReturnValue(polishesQuery);
    polishesQuery.eq.mockReturnValue(polishesQuery);
    polishesQuery.lt.mockReturnValue(polishesQuery);
    supabaseMocks.createClient.mockReturnValue({
      auth: { getUser: supabaseMocks.getUser },
      rpc: supabaseMocks.rpc,
      from: supabaseMocks.from,
    });
    stubStudioFetch();
  });

  it('validates the supported player modes and injects complete local multiplayer controls', () => {
    expect(isValidPlayerMode('single')).toBe(true);
    expect(isValidPlayerMode('local_2p')).toBe(true);
    expect(isValidPlayerMode('online')).toBe(false);
    const instructions = buildStudioSystemInstruction('generate', 'local_2p');
    expect(instructions).toContain('Player 1 uses W/A/S/D');
    expect(instructions).toContain('Arrow Keys plus Enter or /');
    expect(instructions).toContain('event.preventDefault()');
    expect(instructions).toContain('split-side or opposite-side touch controls');
    expect(instructions).toContain("window.playforgeReportScore?.(topScore, 'gameover')");
    expect(buildStudioSystemInstruction('generate', 'single')).not.toContain('local two-player game');
  });

  it('rejects invalid player modes before calling Gemini', async () => {
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en', playerMode: 'online' },
    }, writer.response);
    expect(writer.getStatus()).toBe(400);
    expect(writer.getBody()).toEqual({ error: 'INVALID_PROMPT' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes validated local two-player controls into Gemini', async () => {
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Create a duel', language: 'en', playerMode: 'local_2p' },
    }, writer.response);
    expect(writer.getStatus()).toBe(200);
    const generationRequest = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => String(url).includes('generativelanguage.googleapis.com'));
    const requestBody = JSON.parse(generationRequest?.[1].body as string);
    expect(requestBody.systemInstruction.parts[0].text).toContain('Player 1 uses W/A/S/D');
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
    expect(hasRequiredScoreBridge(VALID_GAME_HTML)).toBe(true);
    expect(hasRequiredScoreBridge('<html><script>window.playforgeReportScore?.(score, \'playing\')</script></html>')).toBe(false);
  });

  it('builds focused polish instructions and enforces the two-pass draft limit', () => {
    expect(buildPolishInstruction('mobile_controls', undefined)).toContain('mobile/touch controls');
    expect(buildPolishInstruction('unknown', 'fix one label')).toContain('single custom fix');
    expect(buildPolishInstruction(undefined, 'x'.repeat(301))).toBeNull();
    expect(getNextPolishPass([])).toBe(1);
    expect(getNextPolishPass([1])).toBe(2);
    expect(getNextPolishPass([1, 2])).toBeNull();
  });

  it('rejects missing bearer credentials without calling Supabase or Gemini', async () => {
    const writer = responseWriter();
    await handler({ method: 'POST', body: { prompt: 'Build a game', language: 'en' } }, writer.response);

    expect(writer.getStatus()).toBe(401);
    expect(writer.getBody()).toEqual({ error: 'AUTH_REQUIRED', errorCode: 'auth_header_missing' });
    expect(supabaseMocks.createClient).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns a full balance to a signed-in first-time user with no quota row', async () => {
    const emptyQuotaQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    emptyQuotaQuery.select.mockReturnValue(emptyQuotaQuery);
    emptyQuotaQuery.eq.mockReturnValue(emptyQuotaQuery);
    const emptyRewardsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(resolve, reject),
    };
    emptyRewardsQuery.select.mockReturnValue(emptyRewardsQuery);
    emptyRewardsQuery.eq.mockReturnValue(emptyRewardsQuery);
    supabaseMocks.from.mockImplementation((table: string) => table === 'user_studio_quotas' ? emptyQuotaQuery : emptyRewardsQuery);
    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ quota: {
      base_limit: 2,
      used_generations: 0,
      bonus_credits_earned: 0,
      remaining_credits: 2,
      monthly_bonus_used: 0,
      monthly_bonus_cap: 5,
      next_milestone_hint: 'publish_a_game',
      newly_awarded: [],
    }, used: 0, remaining: 2, dailyLimit: 2, resetAt: null, fallback: true });
    expect(fetch).toHaveBeenCalledWith('https://supabase.example/auth/v1/user', expect.objectContaining({
      headers: expect.objectContaining({ apikey: 'public-anon-key', Authorization: 'Bearer valid-access-token' }),
    }));
    expect(supabaseMocks.rpc).not.toHaveBeenCalledWith('sync_and_get_studio_credits');
  });

  it('trims server Supabase values and verifies with the service key when the anon key is rejected', async () => {
    vi.stubEnv('SUPABASE_URL', '  https://supabase.example/  ');
    vi.stubEnv('SUPABASE_ANON_KEY', '  invalid-anon-key\n');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '  valid-service-key\n');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY', '');
    const attemptedKeys: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/auth/v1/user')) {
        const headers = init?.headers as Record<string, string>;
        attemptedKeys.push(headers.apikey);
        return headers.apikey === 'invalid-anon-key'
          ? new Response(JSON.stringify({ message: 'Invalid API key' }), { status: 401 })
          : new Response(JSON.stringify({ id: 'user-1' }), { status: 200 });
      }
      return geminiResponse(VALID_GAME_HTML);
    });
    vi.stubGlobal('fetch', fetchMock);

    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(attemptedKeys).toEqual(['invalid-anon-key', 'valid-service-key']);
    expect(supabaseMocks.createClient).toHaveBeenCalledWith('https://supabase.example', 'valid-service-key', expect.any(Object));
  });

  it('uses the anon key successfully without relying on a misconfigured service key', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '  invalid-service-key  ');
    const attemptedKeys: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/auth/v1/user')) {
        attemptedKeys.push((init?.headers as Record<string, string>).apikey);
        return new Response(JSON.stringify({ id: 'user-1' }), { status: 200 });
      }
      return geminiResponse(VALID_GAME_HTML);
    }));
    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(attemptedKeys).toEqual(['public-anon-key']);
    expect(supabaseMocks.createClient).toHaveBeenCalledWith('https://supabase.example', 'invalid-service-key', expect.any(Object));
  });

  it('maps quota table, column, RLS, HTTP, and network errors to non-secret diagnostics', () => {
    expect(getQuotaQueryErrorCode({ code: 'PGRST205' })).toBe('quota_table_missing');
    expect(getQuotaQueryErrorCode({ code: '42P01' })).toBe('quota_table_missing');
    expect(getQuotaQueryErrorCode({ code: '42703' })).toBe('quota_column_mismatch');
    expect(getQuotaQueryErrorCode({ code: 'PGRST204' })).toBe('quota_column_mismatch');
    expect(getQuotaQueryErrorCode({ code: '42501' })).toBe('quota_rls_denied');
    expect(getQuotaQueryErrorCode({ status: 403 })).toBe('quota_rls_denied');
    expect(getQuotaQueryErrorCode({ status: 502 })).toBe('quota_postgrest_http_502');
    expect(getQuotaQueryErrorCode({ status: 404 })).toBe('quota_postgrest_http_404');
    expect(getQuotaQueryErrorCode({ name: 'FetchError', message: 'network unavailable' })).toBe('quota_network_error');
  });

  it('reports the exact missing quota resource when PostgREST returns 404 for its table', async () => {
    const missingQuotaTable = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { status: 404 } }),
    };
    missingQuotaTable.select.mockReturnValue(missingQuotaTable);
    missingQuotaTable.eq.mockReturnValue(missingQuotaTable);
    supabaseMocks.from.mockReturnValue(missingQuotaTable);
    supabaseMocks.rpc.mockResolvedValue({ data: null, error: { status: 404 } });
    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(503);
    expect(writer.getBody()).toEqual({
      error: 'QUOTA_UNAVAILABLE',
      errorCode: 'quota_postgrest_http_404',
      failingPath: 'rest/v1/user_studio_quotas',
    });
    expect(supabaseMocks.from).toHaveBeenCalledWith('user_studio_quotas');
  });

  it('keeps the base quota available when the optional reward table returns HTTP 404', async () => {
    const quotaQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { used: 0, max_generations: 2 }, error: null }),
    };
    quotaQuery.select.mockReturnValue(quotaQuery);
    quotaQuery.eq.mockReturnValue(quotaQuery);
    const rewardsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: null, error: { status: 404 } }).then(resolve, reject),
    };
    rewardsQuery.select.mockReturnValue(rewardsQuery);
    rewardsQuery.eq.mockReturnValue(rewardsQuery);
    supabaseMocks.from.mockImplementation((table: string) => table === 'user_studio_quotas' ? quotaQuery : rewardsQuery);
    supabaseMocks.rpc.mockResolvedValue({ data: null, error: { status: 404 } });

    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({
      quota: { base_limit: 2, used_generations: 0, bonus_credits_earned: 0, remaining_credits: 2 },
      used: 0,
      remaining: 2,
      dailyLimit: 2,
      resetAt: null,
      fallback: true,
    });
    expect(supabaseMocks.from).toHaveBeenCalledWith('studio_credit_rewards');
    expect(supabaseMocks.rpc).not.toHaveBeenCalledWith('sync_and_get_studio_credits');
  });

  it('normalizes quoted Supabase URLs ending in /rest/v1 before auth and PostgREST client creation', async () => {
    vi.stubEnv('SUPABASE_URL', '  "https://supabase.example/rest/v1/"  ');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe('https://supabase.example/auth/v1/user');
      return new Response(JSON.stringify({ id: 'user-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const writer = responseWriter();

    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(supabaseMocks.createClient).toHaveBeenCalledWith('https://supabase.example', 'public-anon-key', expect.any(Object));
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('returns a distinct diagnostic when no Bearer token is supplied', async () => {
    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);

    expect(writer.getStatus()).toBe(401);
    expect(writer.getBody()).toEqual({ error: 'AUTH_REQUIRED', errorCode: 'auth_header_missing' });
  });

  it('distinguishes an invalid user token from an invalid Supabase API key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'bad_jwt', message: 'JWT expired' }), { status: 401 })));
    const invalidTokenWriter = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer expired-token' } }, invalidTokenWriter.response);
    expect(invalidTokenWriter.getStatus()).toBe(401);
    expect(invalidTokenWriter.getBody()).toEqual({ error: 'AUTH_REQUIRED', errorCode: 'auth_token_expired_or_invalid' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'Invalid API key' }), { status: 401 })));
    const invalidKeyWriter = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, invalidKeyWriter.response);
    expect(invalidKeyWriter.getStatus()).toBe(503);
    expect(invalidKeyWriter.getBody()).toEqual({ error: 'SERVICE_UNAVAILABLE', errorCode: 'supabase_apikey_invalid' });
  });

  it('reads the quota using the public anon key and user bearer when the service-role key is absent', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(supabaseMocks.createClient).toHaveBeenCalledOnce();
    expect(supabaseMocks.createClient).toHaveBeenCalledWith('https://supabase.example', 'public-anon-key', expect.objectContaining({
      global: { headers: { Authorization: 'Bearer valid-access-token' } },
    }));
  });

  it('reads quota and rewards directly without requiring the optional credit RPC on GET', async () => {
    const quotaQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { used: 1, max_generations: 2 }, error: null }),
    };
    quotaQuery.select.mockReturnValue(quotaQuery);
    quotaQuery.eq.mockReturnValue(quotaQuery);
    const rewardRows = [{ credits_awarded: 1, reward_key: 'engagement:featured:tier1', created_at: new Date().toISOString() }];
    const rewardsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: rewardRows, error: null }).then(resolve, reject),
    };
    rewardsQuery.select.mockReturnValue(rewardsQuery);
    rewardsQuery.eq.mockReturnValue(rewardsQuery);
    supabaseMocks.from.mockImplementation((table: string) => table === 'user_studio_quotas' ? quotaQuery : rewardsQuery);
    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer valid-access-token' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ quota: {
      base_limit: 2,
      used_generations: 1,
      bonus_credits_earned: 1,
      remaining_credits: 2,
      monthly_bonus_used: 1,
      monthly_bonus_cap: 5,
      next_milestone_hint: 'publish_a_game',
      newly_awarded: [],
    }, used: 1, remaining: 2, dailyLimit: 2, resetAt: null, fallback: true });
    expect(supabaseMocks.rpc).not.toHaveBeenCalledWith('sync_and_get_studio_credits');
  });

  it('uses the atomic quota RPC when the optional credit-sync RPC and reward table are missing', async () => {
    const quotaQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { used: 0, max_generations: 2 }, error: null }),
    };
    quotaQuery.select.mockReturnValue(quotaQuery);
    quotaQuery.eq.mockReturnValue(quotaQuery);
    const rewardsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: null, error: { status: 404 } }).then(resolve, reject),
    };
    rewardsQuery.select.mockReturnValue(rewardsQuery);
    rewardsQuery.eq.mockReturnValue(rewardsQuery);
    supabaseMocks.from.mockImplementation((table: string) => {
      if (table === 'user_studio_quotas') return quotaQuery;
      if (table === 'studio_credit_rewards') return rewardsQuery;
      return logQuery;
    });
    supabaseMocks.rpc.mockImplementation(async (name: string) => name === 'sync_and_get_studio_credits'
      ? { data: null, error: { status: 404 } }
      : { data: { allowed: true, used: 1, max: 2, remaining: 1, base_limit: 2, bonus_credits_earned: 0 }, error: null });

    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(supabaseMocks.rpc.mock.calls.map(([name]) => name)).toEqual(['sync_and_get_studio_credits', 'consume_studio_quota']);
    expect(writer.getBody()).toMatchObject({
      quota: { used: 1, max: 2, remaining: 1, bonusCreditsEarned: 0 },
    });
  });

  it('returns a safe diagnostic when quota auth is missing or invalid', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'bad_jwt', message: 'invalid' }), { status: 401 })));
    const writer = responseWriter();
    await handler({ method: 'GET', headers: { authorization: 'Bearer invalid-token' } }, writer.response);

    expect(writer.getStatus()).toBe(401);
    expect(writer.getBody()).toEqual({ error: 'AUTH_REQUIRED', errorCode: 'auth_token_expired_or_invalid' });
  });

  it('returns a clean 429 and skips Gemini when the atomic quota is exhausted', async () => {
    supabaseMocks.rpc.mockImplementation(async (name: string) => ({
      data: name === 'sync_and_get_studio_credits'
        ? { base_limit: 2, used_generations: 2, bonus_credits_earned: 0, remaining_credits: 0, monthly_bonus_used: 0, monthly_bonus_cap: 5, newly_awarded: [], next_milestone_hint: 'publish_a_game' }
        : { allowed: false, used: 2, max: 2, remaining: 0, base_limit: 2, bonus_credits_earned: 0 },
      error: null,
    }));
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(429);
    expect(writer.getBody()).toEqual({ error: 'QUOTA_EXCEEDED', used: 2, max: 2, remaining: 0, baseLimit: 2, bonusCreditsEarned: 0 });
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url]) => String(url).includes('generativelanguage.googleapis.com'))).toBe(false);
    expect(supabaseMocks.from).not.toHaveBeenCalled();
  });

  it('generates and returns sanitized-shape HTML after consuming quota and logging completion', async () => {
    stubStudioFetch(() => geminiResponse(`\`\`\`html\n${VALID_GAME_HTML}\n\`\`\``));
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', titleHint: 'Test', genre: 'Arcade', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({
      html: VALID_GAME_HTML,
      quota: {
        used: 1, max: 2, remaining: 1, baseLimit: 2, bonusCreditsEarned: 0,
        monthlyBonusUsed: 0, monthlyBonusCap: 5, nextMilestoneHint: 'publish_a_game', newlyAwarded: [],
      },
      model: 'gemini-2.5-flash',
      draftId: 'log-1',
      polishesRemaining: 2,
    });
    expect(supabaseMocks.rpc.mock.calls.map(([name]) => name)).toEqual(['sync_and_get_studio_credits', 'consume_studio_quota']);
    expect(logQuery.insert).toHaveBeenCalledWith({ user_id: 'user-1', status: 'pending', model: 'gemini-2.5-flash', generation_mode: 'generate', source_slug: null });
    expect(logQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('resolves a published source and charges a remix as one generation', async () => {
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { mode: 'remix', sourceSlug: 'original-game', prompt: 'Add a shield power', titleHint: 'Remix', genre: 'Arcade', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(sourceQuery.maybeSingle).toHaveBeenCalled();
    expect(supabaseMocks.rpc.mock.calls.map(([name]) => name)).toEqual(['sync_and_get_studio_credits', 'consume_studio_quota']);
    expect(logQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      generation_mode: 'remix',
      source_slug: 'original-game',
      user_id: 'user-1',
    }));
    const generationRequest = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => String(url).includes('generativelanguage.googleapis.com'));
    const requestBody = JSON.parse(generationRequest?.[1].body as string);
    expect(requestBody.systemInstruction.parts[0].text).toContain('secure HTML5 game remixer');
    expect(requestBody.contents[0].parts[0].text).toContain('Original Game');
  });

  it('uses a persisted free polish pass without consuming a generation quota', async () => {
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: {
        mode: 'polish',
        draftId: '00000000-0000-4000-8000-000000000001',
        html: VALID_GAME_HTML,
        language: 'en',
        preset: 'mobile_controls',
      },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ html: VALID_GAME_HTML, polishesRemaining: 1 });
    expect(supabaseMocks.rpc).not.toHaveBeenCalled();
    expect(polishesQuery.insert).toHaveBeenCalledWith(expect.objectContaining({ pass_number: 1, status: 'pending', user_id: 'user-1' }));
    expect(polishesQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('rejects a third polish pass before calling Gemini', async () => {
    existingPolishPasses = [{ pass_number: 1 }, { pass_number: 2 }];
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: {
        mode: 'polish',
        draftId: '00000000-0000-4000-8000-000000000001',
        html: VALID_GAME_HTML,
        language: 'en',
        preset: 'visual_juice',
      },
    }, writer.response);

    expect(writer.getStatus()).toBe(409);
    expect(writer.getBody()).toEqual({ error: 'POLISH_LIMIT_REACHED' });
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url]) => String(url).includes('generativelanguage.googleapis.com'))).toBe(false);
    expect(polishesQuery.insert).not.toHaveBeenCalled();
    expect(supabaseMocks.rpc).not.toHaveBeenCalled();
  });

  it('refunds quota and marks the log failed after Gemini errors without exposing secrets', async () => {
    stubStudioFetch(() => new Response('private-gemini-key stack trace', { status: 500 }));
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
      'sync_and_get_studio_credits',
      'consume_studio_quota',
      'refund_studio_quota',
    ]);
    expect(logQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });

  it('refunds the credit when Gemini returns invalid game HTML', async () => {
    stubStudioFetch(() => geminiResponse('<html><body>not a game</body></html>'));
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-access-token' },
      body: { prompt: 'Build a game', language: 'en' },
    }, writer.response);

    expect(writer.getStatus()).toBe(502);
    expect(writer.getBody()).toEqual({ error: 'INVALID_HTML' });
    expect(supabaseMocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      'sync_and_get_studio_credits',
      'consume_studio_quota',
      'refund_studio_quota',
    ]);
    expect(logQuery.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });
});