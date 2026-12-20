import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('./supabaseClient', () => ({ supabase: { rpc: supabaseMocks.rpc } }));

import {
  generateGameWithAI,
  getUserStudioQuota,
  polishGameWithAI,
  StudioServiceError,
} from './studioService';

describe('studioService', () => {
  beforeEach(() => {
    supabaseMocks.rpc.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('maps the server-calculated engagement quota and newly awarded milestone', async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: {
        base_limit: 2,
        used_generations: 2,
        bonus_credits_earned: 1,
        remaining_credits: 1,
        monthly_bonus_used: 1,
        monthly_bonus_cap: 5,
        newly_awarded: ['engagement:my-game:tier1'],
        next_milestone_hint: 'tier2_engagement',
      },
      error: null,
    });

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
    expect(supabaseMocks.rpc).toHaveBeenCalledWith('sync_and_get_studio_credits');
  });

  it('fails closed when the quota RPC is unavailable', async () => {
    supabaseMocks.rpc.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(getUserStudioQuota('user-1')).rejects.toMatchObject({ code: 'QUOTA_UNAVAILABLE' });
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