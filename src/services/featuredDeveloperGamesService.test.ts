import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({ getSession: vi.fn(), from: vi.fn(), rpc: vi.fn() }));

vi.mock('./supabaseClient', () => ({
  supabase: { auth: { getSession: authMocks.getSession }, from: authMocks.from, rpc: authMocks.rpc },
}));

import {
  previewFeaturedDeveloperGameEmail,
  previewGameSubmissionEmail,
  sendGameSubmissionEmail,
  sendFeaturedDeveloperGameEmail,
  saveFeaturedDeveloperGameSlot,
  listActiveFeaturedDeveloperGames,
} from './featuredDeveloperGamesService';

describe('featured developer email service', () => {
  beforeEach(() => {
    authMocks.getSession.mockResolvedValue({ data: { session: { access_token: 'admin-jwt' } }, error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('persists badge_type when saving a featured slot and defaults old callers to editorial', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    authMocks.from.mockReturnValue({ upsert });

    await saveFeaturedDeveloperGameSlot({ slotNumber: 1, submissionId: 'approved-submission', expiresAt: null, userId: 'admin-id', badgeType: 'sponsored' });
    expect(authMocks.from).toHaveBeenCalledWith('featured_developer_games');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ badge_type: 'sponsored' }), { onConflict: 'slot_number' });

    await saveFeaturedDeveloperGameSlot({ slotNumber: 2, submissionId: 'another-submission', expiresAt: null, userId: 'admin-id' });
    expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ badge_type: 'editorial' }), { onConflict: 'slot_number' });
  });

  it('filters hidden developer games from active homepage spotlight reads', async () => {
    authMocks.rpc.mockImplementation(async (name: string) => name === 'get_active_featured_developer_games'
      ? { data: [
        { submission_id: 'visible', platform: 'web', published_route: '/game/visible' },
        { submission_id: 'hidden', platform: 'mobile', published_route: '/mobile-games/hidden' },
      ], error: null }
      : { data: [{ catalog: 'mobile_official', slug: 'hidden' }], error: null });

    const active = await listActiveFeaturedDeveloperGames();

    expect(active.map(({ submission_id }) => submission_id)).toEqual(['visible']);
    expect(authMocks.rpc).toHaveBeenNthCalledWith(1, 'get_active_featured_developer_games');
    expect(authMocks.rpc).toHaveBeenNthCalledWith(2, 'list_hidden_managed_game_slugs');
  });

  it('sends an authenticated preview request and maps the structured response', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({
      subject: 'Featured title',
      body: 'Email body',
      bodyBeforeNote: 'Before',
      bodyAfterNote: 'After',
      editableNote: 'Polished note',
      aiPolished: true,
      fallbackUsed: false,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await previewFeaturedDeveloperGameEmail({
      submissionId: 'submission-id', slotNumber: 2, language: 'en',
      expiresAt: '2027-01-25T23:59:59.999Z', customNote: 'Quick note',
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/game-submission-notify', expect.objectContaining({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-jwt' },
      body: JSON.stringify({
        action: 'featured_game_preview', send: false, submissionId: 'submission-id', slotNumber: 2,
        language: 'en', expiresAt: '2027-01-25T23:59:59.999Z', customNote: 'Quick note',
      }),
    }));
    expect(result).toMatchObject({ subject: 'Featured title', editableNote: 'Polished note', aiPolished: true });
  });

  it('sends notification requests without including developer contact details', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({
      emailSent: true, emailStatus: 'sent', emailError: null, aiPolished: false,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendFeaturedDeveloperGameEmail({
      submissionId: 'submission-id', slotNumber: 1, language: 'ar', preparedNote: '', noteAiPolished: false,
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      action: 'featured_game_added', send: true, submissionId: 'submission-id', slotNumber: 1,
      language: 'ar', preparedNote: '', noteAiPolished: false,
    });
    expect(result).toEqual({ emailSent: true, emailStatus: 'sent', aiPolished: false });
  });

  it('preserves a safe delivery failure code from the API response', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({
      emailSent: false, emailStatus: 'skipped_not_configured', emailError: 'resend_not_configured', aiPolished: false,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendFeaturedDeveloperGameEmail({ submissionId: 'submission-id', slotNumber: 1, language: 'en' });

    expect(result).toEqual({
      emailSent: false, emailStatus: 'skipped_not_configured', emailError: 'resend_not_configured', aiPolished: false,
    });
  });

  it('preserves a safe API error code and HTTP status for unexpected failures', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(
      { error: 'FEATURED_SLOT_LOOKUP_FAILED', upstreamStatus: 403, upstreamCode: '42501' },
      { status: 503 },
    ));
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendFeaturedDeveloperGameEmail({ submissionId: 'submission-id', slotNumber: 1, language: 'en' }))
      .rejects.toMatchObject({ code: 'FEATURED_SLOT_LOOKUP_FAILED', httpStatus: 503, upstreamStatus: 403, upstreamCode: '42501' });
  });

  it('uses the same authenticated endpoint for submission email preview and send actions', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body)) as { action: string };
      return Response.json(request.action === 'submission_email_preview' ? {
        subject: 'Approved on PlayForge Hub', body: 'Game approved.', bodyBeforeNote: 'Before', bodyAfterNote: 'After',
        editableNote: 'Polished note', aiPolished: true, fallbackUsed: false,
      } : { emailSent: true, emailStatus: 'sent', aiPolished: true });
    });
    vi.stubGlobal('fetch', fetchMock);

    const preview = await previewGameSubmissionEmail({
      submissionId: 'submission-id', platform: 'web', decision: 'approved', language: 'ar',
      customNote: 'ملاحظة', publishedRoute: '/game/star-trail',
    });
    const sent = await sendGameSubmissionEmail({
      submissionId: 'submission-id', platform: 'web', decision: 'approved', language: 'ar',
      preparedNote: preview.editableNote, noteAiPolished: true, editedSubject: preview.subject,
    });

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/game-submission-notify', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-jwt' },
      body: JSON.stringify({
        action: 'submission_email_preview', send: false, submissionId: 'submission-id', platform: 'web',
        decision: 'approved', language: 'ar', customNote: 'ملاحظة', publishedRoute: '/game/star-trail',
      }),
    }));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      action: 'submission_email_send', send: true, submissionId: 'submission-id', decision: 'approved',
      platform: 'web', language: 'ar', preparedNote: 'Polished note', noteAiPolished: true, editedSubject: 'Approved on PlayForge Hub',
    });
    expect(sent).toEqual({ emailSent: true, emailStatus: 'sent', aiPolished: true });
  });

  it('keeps safe API failure reasons and status available to submission email callers', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(
      { error: 'ADMIN_SCOPE_REQUIRED' }, { status: 403 },
    ));
    vi.stubGlobal('fetch', fetchMock);
    await expect(sendGameSubmissionEmail({
      submissionId: 'submission-id', platform: 'web', decision: 'rejected', language: 'en',
    })).rejects.toMatchObject({ code: 'ADMIN_SCOPE_REQUIRED', httpStatus: 403 });
  });

  it('refuses to call the email endpoint without an active session', async () => {
    authMocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendFeaturedDeveloperGameEmail({ submissionId: 'submission-id', slotNumber: 1, language: 'en' }))
      .rejects.toThrow('An active admin session is required.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});