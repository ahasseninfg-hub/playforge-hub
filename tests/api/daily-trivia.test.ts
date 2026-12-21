import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { clearDailyTriviaMemoryCache, CURATED_QUESTIONS, getPuzzleNumber, isFutureDate, selectCuratedQuestions } from '../../api/daily-trivia.js';

interface TestResponse {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
}

function makeResponse(): { response: TestResponse & Record<string, unknown>; result: TestResponse } {
  const result: TestResponse = { statusCode: 200, body: undefined, headers: {} };
  const response = {
    ...result,
    setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; return this; },
    status(code: number) { result.statusCode = code; return this; },
    json(body: unknown) { result.body = body; },
  };
  return { response, result };
}

async function callHandler(request: Record<string, unknown>) {
  const { response, result } = makeResponse();
  await handler(request as never, response as never);
  return result;
}

function decodeTokenPayload(token: string): Record<string, unknown> {
  const payload = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
  const decoded = atob(payload + '='.repeat((4 - payload.length % 4) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded, (character) => character.charCodeAt(0)))) as Record<string, unknown>;
}

function encodeBase64(value: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
}

describe('/api/daily-trivia', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T11:22:00.000Z'));
    vi.stubEnv('DAILY_TRIVIA_SECRET', 'daily-trivia-test-secret');
    vi.stubEnv('DAILY_GUESS_SECRET', '');
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', '');
    clearDailyTriviaMemoryCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    clearDailyTriviaMemoryCache();
  });

  it('has a valid bilingual fallback bank of 60 or more distinct questions', () => {
    expect(CURATED_QUESTIONS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(CURATED_QUESTIONS.map((question) => question.id)).size).toBe(CURATED_QUESTIONS.length);
    for (const question of CURATED_QUESTIONS) {
      expect(question.question_en).toBeTruthy();
      expect(question.question_ar).toBeTruthy();
      expect(question.options_en).toHaveLength(4);
      expect(question.options_ar).toHaveLength(4);
      expect(question.correct_index).toBeGreaterThanOrEqual(0);
      expect(question.correct_index).toBeLessThan(4);
      expect(question.explanation_en).toBeTruthy();
      expect(question.explanation_ar).toBeTruthy();
    }
  });

  it('uses the fixed UTC epoch and deterministic distinct daily fallback questions', () => {
    expect(getPuzzleNumber('2026-12-21')).toBe(1);
    expect(getPuzzleNumber('2026-12-22')).toBe(2);
    expect(isFutureDate('2026-12-22', '2026-12-21')).toBe(true);
    const first = selectCuratedQuestions('2026-12-21');
    expect(selectCuratedQuestions('2026-12-21').map((question) => [question.id, question.correct_index])).toEqual(first.map((question) => [question.id, question.correct_index]));
    expect(new Set(first.map((question) => question.id)).size).toBe(5);
    expect(new Set(first.map((question) => question.correct_index)).size).toBeGreaterThan(1);
    expect(selectCuratedQuestions('2026-12-22').map((question) => question.id)).not.toEqual(first.map((question) => question.id));
  });

  it('rejects invalid and future dates, and never returns answer keys or explanations from GET', async () => {
    expect((await callHandler({ method: 'GET', query: { date: '2026-12-22' } })).statusCode).toBe(400);
    expect((await callHandler({ method: 'GET', query: { date: '2026-02-31' } })).statusCode).toBe(400);
    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    const payload = response.body as Record<string, unknown>;
    expect(response.statusCode).toBe(200);
    expect(payload).toMatchObject({ puzzleNumber: 1, totalQuestions: 5, passThreshold: 3, source: 'curated' });
    expect(response.headers['cache-control']).toContain('s-maxage');
    const questions = payload.questions as Array<Record<string, unknown>>;
    expect(questions).toHaveLength(5);
    expect(JSON.stringify(payload)).not.toMatch(/correct_index|correctIndex|explanation_(en|ar)/i);
    const tokenPayload = decodeTokenPayload(payload.sessionToken as string);
    expect(tokenPayload.answered).toEqual([]);
    expect(JSON.stringify(tokenPayload)).not.toContain('correct_index');
  });

  it('decodes Open Trivia DB base64 questions and deterministically persists the canonical set', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-service-key');
    const sourceQuestions = Array.from({ length: 5 }, (_, index) => ({
      category: encodeBase64('Video Games'),
      type: encodeBase64('multiple'),
      difficulty: encodeBase64(index < 2 ? 'easy' : 'medium'),
      question: encodeBase64(`Who created game ${index + 1}?`),
      correct_answer: encodeBase64(`Studio ${index + 1}`),
      incorrect_answers: [encodeBase64('Studio A'), encodeBase64('Studio B'), encodeBase64('Studio C')],
    }));
    let persisted: Record<string, unknown> | null = null;
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('opentdb.com')) return new Response(JSON.stringify({ response_code: 0, results: sourceQuestions }));
      if (init?.method === 'POST') {
        persisted = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(persisted ? [persisted] : []));
    });
    vi.stubGlobal('fetch', fetcher);

    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    const payload = response.body as Record<string, unknown>;
    const questions = payload.questions as Array<Record<string, unknown>>;
    expect(payload.source).toBe('opentdb');
    expect(questions[0].question_en).toBe('Who created game 1?');
    expect(questions[0].question_ar).toBeNull();
    expect(questions[0].options_ar).toBeNull();
    expect(questions[0].options_en).toContain('Studio 1');
    expect(questions[0]).not.toHaveProperty('correct_index');
    expect(persisted).toMatchObject({ puzzle_date: '2026-12-21', puzzle_number: 1, source: 'opentdb' });
    expect(fetcher.mock.calls.some(([input]) => String(input).includes('amount=5&category=15&type=multiple&encode=base64'))).toBe(true);
  });

  it('uses one validated Gemini response to localize all five Open Trivia questions', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-service-key');
    vi.stubEnv('GEMINI_API_KEY', 'server-only-gemini-key');
    const sourceQuestions = Array.from({ length: 5 }, (_, index) => ({
      category: encodeBase64('Video Games'),
      type: encodeBase64('multiple'),
      difficulty: encodeBase64('easy'),
      question: encodeBase64(`Game question ${index + 1}?`),
      correct_answer: encodeBase64(`Right ${index + 1}`),
      incorrect_answers: [encodeBase64('Wrong A'), encodeBase64('Wrong B'), encodeBase64('Wrong C')],
    }));
    const translations = Array.from({ length: 5 }, (_, index) => ({
      question_ar: `سؤال اللعبة ${index + 1}؟`,
      options_ar: ['إجابة أ', 'إجابة ب', 'إجابة ج', 'إجابة د'],
      explanation_ar: 'هذه معلومة موجزة عن اللعبة.',
    }));
    let persisted: Record<string, unknown> | null = null;
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('opentdb.com')) return new Response(JSON.stringify({ response_code: 0, results: sourceQuestions }));
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(translations) }] } }] }));
      }
      if (init?.method === 'POST') {
        persisted = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(persisted ? [persisted] : []));
    });
    vi.stubGlobal('fetch', fetcher);

    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    const payload = response.body as Record<string, unknown>;
    const questions = payload.questions as Array<Record<string, unknown>>;
    expect(payload.source).toBe('opentdb');
    expect(questions.map((question) => question.question_ar)).toEqual(translations.map((question) => question.question_ar));
    expect(questions.every((question) => Array.isArray(question.options_ar) && question.options_ar.length === 4)).toBe(true);
    expect(questions.every((question) => !('correct_index' in question))).toBe(true);
    expect(fetcher.mock.calls.filter(([input]) => String(input).includes('generativelanguage.googleapis.com'))).toHaveLength(1);
  });

  it('falls back to the deterministic bilingual bank when Open Trivia DB fails', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-service-key');
    let persisted: Record<string, unknown> | null = null;
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (String(_input).includes('opentdb.com')) return new Response('upstream unavailable', { status: 503 });
      if (init?.method === 'POST') {
        persisted = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(persisted ? [persisted] : []));
    }));

    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    const payload = response.body as Record<string, unknown>;
    expect(payload.source).toBe('curated');
    expect((payload.questions as Array<Record<string, unknown>>)[0].question_ar).toBeTruthy();
    expect(persisted).toMatchObject({ source: 'curated', puzzle_date: '2026-12-21' });
  });

  it('uses DAILY_GUESS_SECRET only as the documented signing-secret fallback', async () => {
    vi.stubEnv('DAILY_TRIVIA_SECRET', '');
    vi.stubEnv('DAILY_GUESS_SECRET', 'daily-guess-fallback-secret');
    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    expect(response.statusCode).toBe(200);
    expect(typeof (response.body as Record<string, unknown>).sessionToken).toBe('string');
  });

  it('refuses to sign with a service-role key when both dedicated secrets are absent', async () => {
    vi.stubEnv('DAILY_TRIVIA_SECRET', '');
    vi.stubEnv('DAILY_GUESS_SECRET', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'must-never-sign-tokens');
    const response = await callHandler({ method: 'GET', query: { date: '2026-12-21' } });
    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({ error: 'DAILY_TRIVIA_SECRET or DAILY_GUESS_SECRET is not configured on the server.' });
  });

  it('grades only sequential answers and rejects altered session tokens', async () => {
    const date = '2026-12-21';
    const puzzle = await callHandler({ method: 'GET', query: { date } });
    const initial = puzzle.body as Record<string, unknown>;
    const questions = selectCuratedQuestions(date);
    const skipped = await callHandler({ method: 'POST', body: { action: 'answer', date, questionIndex: 1, selectedIndex: 0 } });
    expect(skipped.statusCode).toBe(400);
    expect(skipped.body).toMatchObject({ error: 'ANSWERS_MUST_BE_SEQUENTIAL' });

    const first = await callHandler({ method: 'POST', body: {
      action: 'answer', date, questionIndex: 0, selectedIndex: questions[0].correct_index, sessionToken: initial.sessionToken,
    } });
    const firstBody = first.body as Record<string, unknown>;
    expect(firstBody).toMatchObject({ questionIndex: 0, correct: true, answeredCount: 1, correctCount: 1, finished: false });
    expect(firstBody).not.toHaveProperty('completionToken');
    const tokenPayload = decodeTokenPayload(firstBody.updatedSessionToken as string);
    expect(tokenPayload.answered).toEqual([{ qIndex: 0, selectedIndex: questions[0].correct_index, correct: true }]);
    expect(JSON.stringify(tokenPayload)).not.toContain('correct_index');

    const duplicate = await callHandler({ method: 'POST', body: {
      action: 'answer', date, questionIndex: 0, selectedIndex: questions[0].correct_index, sessionToken: firstBody.updatedSessionToken,
    } });
    expect(duplicate.statusCode).toBe(400);
    const [payload, signature] = (firstBody.updatedSessionToken as string).split('.');
    const tampered = `${payload}.${signature.slice(0, -1)}${signature.endsWith('A') ? 'B' : 'A'}`;
    const invalid = await callHandler({ method: 'POST', body: { action: 'answer', date, questionIndex: 1, selectedIndex: 0, sessionToken: tampered } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.body).toMatchObject({ error: 'INVALID_SESSION_TOKEN' });
  });

  it('issues a completion token only after five grades and records through verified Supabase identity', async () => {
    const date = '2026-12-21';
    const puzzle = await callHandler({ method: 'GET', query: { date } });
    const puzzleBody = puzzle.body as Record<string, unknown>;
    const questions = selectCuratedQuestions(date);
    let sessionToken = puzzleBody.sessionToken as string;
    let completionToken = '';
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-role-only-key');
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'verified-user-id' }));
      return new Response(JSON.stringify({ already_recorded: false, xp_earned: 100, total_xp: 500, current_streak: 3, best_streak: 3, games_played: 4, games_won: 3 }));
    }));

    for (let questionIndex = 0; questionIndex < 5; questionIndex += 1) {
      const response = await callHandler({
        method: 'POST',
        headers: questionIndex === 4 ? { Authorization: 'Bearer access-token' } : {},
        body: { action: 'answer', date, questionIndex, selectedIndex: questions[questionIndex].correct_index, sessionToken },
      });
      expect(response.statusCode).toBe(200);
      const body = response.body as Record<string, unknown>;
      expect(body.answeredCount).toBe(questionIndex + 1);
      if (questionIndex < 4) expect(body).not.toHaveProperty('completionToken');
      sessionToken = body.updatedSessionToken as string;
      if (questionIndex === 4) {
        expect(body).toMatchObject({ finished: true, won: true, correctCount: 5, results: [true, true, true, true, true] });
        expect(body.recordedProfile).toMatchObject({ already_recorded: false, total_xp: 500 });
        completionToken = body.completionToken as string;
      }
    }
    expect(decodeTokenPayload(completionToken)).toMatchObject({ correctCount: 5, won: true, maxAttempts: 5, resultsPattern: [true, true, true, true, true] });
    expect(calls.map((call) => call.url)).toEqual([
      'https://project.supabase.co/auth/v1/user',
      'https://project.supabase.co/rest/v1/rpc/record_daily_challenge_result_for_user',
    ]);
    expect(JSON.parse(String(calls[1].init?.body))).toMatchObject({
      p_user_id: 'verified-user-id',
      p_challenge_type: 'daily_trivia',
      p_puzzle_date: date,
      p_won: true,
      p_attempts_used: 5,
      p_max_attempts: 5,
      p_result_summary: { correct_count: 5, results_pattern: [true, true, true, true, true] },
    });
    expect((calls[1].init?.headers as Record<string, string>).Authorization).toBe('Bearer server-role-only-key');

    const claimed = await callHandler({
      method: 'POST',
      headers: { Authorization: 'Bearer access-token' },
      body: { action: 'claim', completionToken },
    });
    expect(claimed.statusCode).toBe(200);
    expect(claimed.body).toMatchObject({ recordedProfile: { already_recorded: false, total_xp: 500 } });
    expect(calls.map((call) => call.url)).toEqual([
      'https://project.supabase.co/auth/v1/user',
      'https://project.supabase.co/rest/v1/rpc/record_daily_challenge_result_for_user',
      'https://project.supabase.co/auth/v1/user',
      'https://project.supabase.co/rest/v1/rpc/record_daily_challenge_result_for_user',
    ]);
  });

  it('requires auth to claim and rejects tampered completion tokens', async () => {
    const unauthenticated = await callHandler({ method: 'POST', body: { action: 'claim', completionToken: 'invalid' } });
    expect(unauthenticated.statusCode).toBe(401);

    const date = '2026-12-21';
    const puzzle = await callHandler({ method: 'GET', query: { date } });
    let token = (puzzle.body as Record<string, unknown>).sessionToken as string;
    const questions = selectCuratedQuestions(date);
    let completionToken = '';
    for (let index = 0; index < 5; index += 1) {
      const result = await callHandler({ method: 'POST', body: { action: 'answer', date, questionIndex: index, selectedIndex: questions[index].correct_index, sessionToken: token } });
      const body = result.body as Record<string, unknown>;
      token = body.updatedSessionToken as string;
      if (index === 4) completionToken = body.completionToken as string;
    }
    const [payload, signature] = completionToken.split('.');
    const altered = `${payload}.${signature.slice(0, -1)}${signature.endsWith('A') ? 'B' : 'A'}`;
    const invalid = await callHandler({ method: 'POST', headers: { Authorization: 'Bearer access-token' }, body: { action: 'claim', completionToken: altered } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.body).toMatchObject({ error: 'INVALID_COMPLETION_TOKEN' });

    vi.advanceTimersByTime(48 * 60 * 60 * 1000 + 1000);
    const expired = await callHandler({ method: 'POST', headers: { Authorization: 'Bearer access-token' }, body: { action: 'claim', completionToken } });
    expect(expired.statusCode).toBe(400);
    expect(expired.body).toMatchObject({ error: 'INVALID_COMPLETION_TOKEN' });
  });
});