import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({ supabase: { auth: { getSession: supabaseMocks.getSession, refreshSession: supabaseMocks.refreshSession } } }));

import {
  generateGameWithAI,
  getUserStudioQuota,
  polishGameWithAI,
  StudioServiceError,
} from './studioService';

describe('studioService', () => {
  beforeEach(() => {
    supabaseMocks.getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'user-1' }, access_token: 'fresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600 } }, error: null });
    supabaseMocks.refreshSession.mockReset();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-anon-key');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ quota: {
      base_limit: 2, used_generations: 0, bonus_credits_earned: 0, remaining_credits: 2,
      monthly_bonus_used: 0, monthly_bonus_cap: 5, newly_awarded: [], next_milestone_hint: 'publish_a_game',
    } }), { status: 200 })));
  });

  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('maps the server-calculated engagement quota and newly awarded milestone', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ quota: {
        base_limit: 2,
        used_generations: 2,
        bonus_credits_earned: 1,
        remaining_credits: 1,
        monthly_bonus_used: 1,
        monthly_bonus_cap: 5,
        newly_awarded: ['engagement:my-game:tier1'],
        next_milestone_hint: 'tier2_engagement',
      } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getUserStudioQuota('user-1')).resolves.toEqual({
      used: 2,
      max: 3,
      remaining: 1,
      baseLimit: 2,
      bonusCreditsEarned: 1,
      monthlyBonusUsed: 1,
      monthlyBonusCap: 5,
      newlyAwarded: ['engagement:my-game:tier1'],
      nextMilestoneHint: 'tier2_engagement',
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/studio-generate', expect.objectContaining({
      method: 'GET', headers: { Authorization: 'Bearer fresh-token' },
    }));
  });

  it('refreshes near-expiry sessions before requesting the quota endpoint', async () => {
    supabaseMocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' }, access_token: 'stale-token', expires_at: Math.floor(Date.now() / 1000) + 5 } }, error: null });
    supabaseMocks.refreshSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' }, access_token: 'refreshed-token', expires_at: Math.floor(Date.now() / 1000) + 3600 } }, error: null });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ quota: {
      base_limit: 2, used_generations: 0, bonus_credits_earned: 0, remaining_credits: 2,
      monthly_bonus_used: 0, monthly_bonus_cap: 5,
    } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getUserStudioQuota('user-1')).resolves.toMatchObject({ remaining: 2 });
    expect(supabaseMocks.refreshSession).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/studio-generate', expect.objectContaining({ headers: { Authorization: 'Bearer refreshed-token' } }));
  });

  it('shows the full base balance for a new signed-in user with zero prior generations', async () => {
    await expect(getUserStudioQuota('user-1')).resolves.toMatchObject({ used: 0, max: 2, remaining: 2 });
  });

  it('refreshes once and retries the quota request when the server rejects an expired bearer token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'AUTH_REQUIRED' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ quota: {
        base_limit: 2, used_generations: 1, bonus_credits_earned: 0, remaining_credits: 1,
        monthly_bonus_used: 0, monthly_bonus_cap: 5,
      } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    supabaseMocks.refreshSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' }, access_token: 'retried-token' } }, error: null });
    await expect(getUserStudioQuota('user-1')).resolves.toMatchObject({ used: 1, remaining: 1 });
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/studio-generate', expect.objectContaining({ headers: { Authorization: 'Bearer fresh-token' } }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/studio-generate', expect.objectContaining({ headers: { Authorization: 'Bearer retried-token' } }));
  });

  it('does not request quota using a missing or mismatched auth session', async () => {
    supabaseMocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'other-user' }, access_token: 'token' } }, error: null });
    await expect(getUserStudioQuota('user-1')).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exposes a safe diagnostic code when the quota endpoint remains unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'QUOTA_UNAVAILABLE', errorCode: 'quota_read_failed' }), { status: 503 })));
    await expect(getUserStudioQuota('user-1')).rejects.toMatchObject({ code: 'QUOTA_UNAVAILABLE', diagnosticCode: 'quota_read_failed' });
  });

  it('posts the authenticated remix request and returns its owned draft metadata', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      html: '<!doctype html><html></html>',
      model: 'gemini-2.5-flash',
      draftId: 'draft-id',
      polishesRemaining: 2,
      quota: {
        used: 1,
        max: 3,
        remaining: 2,
        baseLimit: 2,
        bonusCreditsEarned: 1,
      },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateGameWithAI({
      prompt: 'Add a shield ability',
      titleHint: 'Orbit',
      genre: 'Arcade',
      language: 'en',
      mode: 'remix',
      sourceSlug: 'orbit-game',
    }, 'access-token');

    expect(result.draftId).toBe('draft-id');
    expect(result.polishesRemaining).toBe(2);
    expect(result.quota).toMatchObject({ max: 3, bonusCreditsEarned: 1, remaining: 2 });
    expect(fetchMock).toHaveBeenCalledWith('/api/studio-generate', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer access-token' }),
    }));
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(requestBody).toMatchObject({ mode: 'remix', sourceSlug: 'orbit-game' });
  });

  it('returns a polish result and preserves clean server error codes', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ html: '<html></html>', polishesRemaining: 1 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'POLISH_LIMIT_REACHED' }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(polishGameWithAI({ draftId: 'draft-id', html: '<html></html>', language: 'ar', preset: 'arabic_rtl' }, 'token'))
      .resolves.toEqual({ html: '<html></html>', polishesRemaining: 1 });
    const limitedRequest = polishGameWithAI({ draftId: 'draft-id', html: '<html></html>', language: 'ar', preset: 'arabic_rtl' }, 'token');
    await expect(limitedRequest).rejects.toBeInstanceOf(StudioServiceError);
    await expect(limitedRequest).rejects.toMatchObject({ code: 'POLISH_LIMIT_REACHED' });
  });
});