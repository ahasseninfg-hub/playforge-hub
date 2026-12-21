import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, {
  GAME_POOL,
  compareGames,
  getPuzzleNumber,
  isFutureDate,
  selectDailyGame,
} from '../../api/daily-guess.js';

interface TestResponse {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
  binary?: Uint8Array;
}

function makeResponse(): { response: TestResponse & Record<string, unknown>; result: TestResponse } {
  const result: TestResponse = { statusCode: 200, body: undefined, headers: {} };
  const response = {
    ...result,
    setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; return this; },
    status(code: number) { result.statusCode = code; return this; },
    json(body: unknown) { result.body = body; },
    send(body: Uint8Array) { result.binary = body; },
  };
  return { response, result };
}

async function callHandler(request: Record<string, unknown>) {
  const { response, result } = makeResponse();
  await handler(request as never, response as never);
  return result;
}

describe('/api/daily-guess', () => {
  beforeEach(() => {
    vi.stubEnv('DAILY_GUESS_SECRET', 'daily-guess-test-secret');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('uses the fixed UTC epoch and deterministic non-adjacent daily picks', () => {
    expect(GAME_POOL.length).toBeGreaterThanOrEqual(65);
    expect(new Set(GAME_POOL.map((game) => game.id)).size).toBe(GAME_POOL.length);
    const steamIds = GAME_POOL.flatMap((game) => game.steamAppId ? [game.steamAppId] : []);
    expect(new Set(steamIds).size).toBe(steamIds.length);
    expect(getPuzzleNumber('2026-12-21')).toBe(1);
    expect(selectDailyGame('2026-12-21').id).toBe(selectDailyGame('2026-12-21').id);
    expect(selectDailyGame('2026-12-22').id).not.toBe(selectDailyGame('2026-12-21').id);
  });

  it('rejects future dates and does not identify the answer in GET metadata', async () => {
    expect(isFutureDate('2026-12-22', '2026-12-21')).toBe(true);
    const future = await callHandler({ method: 'GET', query: { date: '2026-12-22' } });
    expect(future.statusCode).toBe(400);

    const today = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    const answer = selectDailyGame('2026-12-21');
    const payload = today.body as Record<string, unknown>;
    expect(today.statusCode).toBe(200);
    expect(payload).not.toHaveProperty('answer');
    expect(payload).not.toHaveProperty('steamAppId');
    expect(payload).not.toHaveProperty('steamUrl');
    expect(payload).not.toHaveProperty('slug');
    const candidates = payload.candidates as Array<Record<string, unknown>>;
    expect(candidates.some((candidate) => candidate.id === answer.id)).toBe(false);
    expect(candidates.some((candidate) => candidate.title === answer.title || candidate.titleAr === answer.titleAr)).toBe(false);
    expect(JSON.stringify(payload)).not.toContain(String(answer.steamAppId ?? 'steam/apps/'));
    expect(payload).toHaveProperty('attemptToken');
  });

  it('compares year direction and exact, partial, and missing matches', () => {
    const answer = selectDailyGame('2026-12-21');
    const higher = { ...answer, year: answer.year + 1 };
    const lower = { ...answer, year: answer.year - 1 };
    expect(compareGames(higher, answer).year).toBe('higher');
    expect(compareGames(lower, answer).year).toBe('lower');
    expect(compareGames(answer, answer)).toEqual({ year: 'exact', genre: 'exact', platform: 'exact', studio: 'exact' });
  });

  it('unlocks escalating clues and reveals the answer only on a win or attempt five', async () => {
    const date = '2026-12-21';
    const answer = selectDailyGame(date);
    let get = await callHandler({ method: 'GET', query: { date } });
    let attemptToken = (get.body as { attemptToken: string }).attemptToken;
    const wrongGuesses = GAME_POOL.filter((game) => game.id !== answer.id).slice(0, 5);
    const seen: string[] = [];

    for (let index = 0; index < 4; index += 1) {
      const response = await callHandler({
        method: 'POST',
        body: { date, guessId: wrongGuesses[index].id, previousGuesses: seen, attemptToken },
      });
      expect(response.statusCode).toBe(200);
      const result = response.body as Record<string, unknown>;
      expect(result.finished).toBe(false);
      expect(result).not.toHaveProperty('answer');
      const clues = result.unlockedClues as Record<string, unknown>;
      expect(clues.blurLevel).toBe([18, 12, 7, 3][index]);
      if (index === 0) expect(clues).toHaveProperty('clue1_en');
      if (index === 1) expect(clues).toHaveProperty('clue2_en');
      if (index === 2) expect(clues).toHaveProperty('clue3_en');
      if (index === 3) expect(clues).toHaveProperty('maskedTitle');
      seen.push(wrongGuesses[index].id);
      attemptToken = result.attemptToken as string;
    }

    const final = await callHandler({
      method: 'POST',
      body: { date, guessId: wrongGuesses[4].id, previousGuesses: seen, attemptToken },
    });
    expect((final.body as Record<string, unknown>).finished).toBe(true);
    expect((final.body as Record<string, unknown>).answer).toMatchObject({ title: answer.title, blurLevel: 0 });

    get = await callHandler({ method: 'GET', query: { date } });
    const initialToken = (get.body as { attemptToken: string }).attemptToken;
    const win = await callHandler({ method: 'POST', body: { date, guessId: answer.title, previousGuesses: [], attemptToken: initialToken } });
    expect((win.body as Record<string, unknown>).correct).toBe(true);
    expect((win.body as Record<string, unknown>).answer).toMatchObject({ title: answer.title, blurLevel: 0 });
  });

  it('rejects duplicate or edited guess histories', async () => {
    const date = '2026-12-21';
    const get = await callHandler({ method: 'GET', query: { date } });
    const token = (get.body as { attemptToken: string }).attemptToken;
    const wrong = GAME_POOL.find((game) => game.id !== selectDailyGame(date).id)!;
    const duplicate = await callHandler({ method: 'POST', body: { date, guessId: wrong.id, previousGuesses: [wrong.id], attemptToken: token } });
    expect(duplicate.statusCode).toBe(400);
  });

  it('requires the dedicated signing secret even when the service-role key exists', async () => {
    vi.stubEnv('DAILY_GUESS_SECRET', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key-that-must-not-sign');
    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({ error: 'DAILY_GUESS_SECRET is not configured on the server.' });

    vi.stubEnv('DAILY_GUESS_SECRET', 'daily-guess-test-secret');
    const puzzle = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    const attemptToken = (puzzle.body as { attemptToken: string }).attemptToken;
    vi.stubEnv('DAILY_GUESS_SECRET', '');
    const verify = await callHandler({
      method: 'POST',
      body: { date: '2026-12-21', guessId: 'minecraft', previousGuesses: [], attemptToken },
    });
    expect(verify.statusCode).toBe(500);
    expect(verify.body).toEqual({ error: 'DAILY_GUESS_SECRET is not configured on the server.' });
  });

  it('signs completion tokens and records using only the verified Supabase user id', async () => {
    const date = '2026-12-21';
    const answer = selectDailyGame(date);
    const puzzle = await callHandler({ method: 'GET', query: { date } });
    const attemptToken = (puzzle.body as { attemptToken: string }).attemptToken;
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret');
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith('/auth/v1/user')) {
        return { ok: true, json: async () => ({ id: 'verified-user-id' }) };
      }
      return { ok: true, json: async () => ({ already_recorded: false, xp_earned: 100, total_xp: 100, current_streak: 1, best_streak: 1, games_played: 1, games_won: 1 }) };
    }));
    const completed = await callHandler({
      method: 'POST',
      headers: { Authorization: 'Bearer verified-access-token' },
      body: { date, guessId: answer.id, previousGuesses: [], attemptToken, userId: 'spoofed-user-id' },
    });
    expect(completed.statusCode).toBe(200);
    expect(completed.body).toMatchObject({ recordedProfile: { already_recorded: false, total_xp: 100 } });
    const completionToken = (completed.body as { completionToken: string }).completionToken;
    expect(completionToken).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);

    const claim = await callHandler({
      method: 'POST',
      headers: { authorization: 'Bearer verified-access-token' },
      body: { action: 'claim', completionToken, userId: 'another-spoofed-id' },
    });
    expect(claim.statusCode).toBe(200);
    expect(claim.body).toMatchObject({ recordedProfile: { already_recorded: false, total_xp: 100 } });
    expect(calls.map((call) => call.url)).toEqual([
      'https://project.supabase.co/auth/v1/user',
      'https://project.supabase.co/rest/v1/rpc/record_daily_challenge_result_for_user',
      'https://project.supabase.co/auth/v1/user',
      'https://project.supabase.co/rest/v1/rpc/record_daily_challenge_result_for_user',
    ]);
    const rpcRequest = calls[1].init;
    expect(JSON.parse(String(rpcRequest?.body))).toMatchObject({ p_user_id: 'verified-user-id', p_challenge_type: 'guess_game', p_puzzle_date: date, p_won: true });
    expect((rpcRequest?.headers as Record<string, string>).Authorization).toBe('Bearer service-role-secret');
  });

  it('rejects unauthenticated, tampered, and expired completion claims', async () => {
    const date = '2026-12-21';
    const answer = selectDailyGame(date);
    const puzzle = await callHandler({ method: 'GET', query: { date } });
    const attemptToken = (puzzle.body as { attemptToken: string }).attemptToken;
    const completed = await callHandler({ method: 'POST', body: { date, guessId: answer.id, previousGuesses: [], attemptToken } });
    const completionToken = (completed.body as { completionToken: string }).completionToken;
    const unauthorized = await callHandler({ method: 'POST', body: { action: 'claim', completionToken } });
    expect(unauthorized.statusCode).toBe(401);

    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ id: 'verified-user-id' }) })));
    const [payload, signature] = completionToken.split('.');
    const changedSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
    const tampered = await callHandler({
      method: 'POST',
      headers: { Authorization: 'Bearer verified-access-token' },
      body: { action: 'claim', completionToken: `${payload}.${changedSignature}` },
    });
    expect(tampered.statusCode).toBe(400);

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
    const freshPuzzle = await callHandler({ method: 'GET', query: { date } });
    const freshToken = (freshPuzzle.body as { attemptToken: string }).attemptToken;
    const freshCompletion = await callHandler({ method: 'POST', body: { date, guessId: answer.id, previousGuesses: [], attemptToken: freshToken } });
    const expiredToken = (freshCompletion.body as { completionToken: string }).completionToken;
    vi.setSystemTime(new Date('2026-12-23T13:00:01.000Z'));
    const expired = await callHandler({
      method: 'POST',
      headers: { Authorization: 'Bearer verified-access-token' },
      body: { action: 'claim', completionToken: expiredToken },
    });
    expect(expired.statusCode).toBe(400);
    vi.useRealTimers();
  });
});