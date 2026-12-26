import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('./supabaseClient', () => ({
  supabase: { auth: { getSession: authMocks.getSession } },
}));

import {
  previewFeaturedDeveloperGameEmail,
  sendFeaturedDeveloperGameEmail,
} from './featuredDeveloperGamesService';

describe('featured developer email service', () => {
  beforeEach(() => {
    authMocks.getSession.mockResolvedValue({ data: { session: { access_token: 'admin-jwt' } }, error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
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

  it('refuses to call the email endpoint without an active session', async () => {
    authMocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendFeaturedDeveloperGameEmail({ submissionId: 'submission-id', slotNumber: 1, language: 'en' }))
      .rejects.toThrow('An active admin session is required.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});