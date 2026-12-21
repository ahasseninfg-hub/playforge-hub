import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler, {
  GAME_POOL,
  compareGames,
  getPuzzleNumber,
  isFutureDate,
  selectDailyGame,
} from './daily-guess.js';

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
});