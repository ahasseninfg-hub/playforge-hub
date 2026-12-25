import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendDeveloperRightsDecisionEmail } from './developerRightsAdminService';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  supabase: { auth: { getSession: vi.fn() } },
}));

vi.mock('./supabaseClient', () => ({ supabase: mocks.supabase }));

describe('Developer Rights decision email client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['claim', 'remove', 'reject'] as const)('uses the existing notification endpoint for %s decisions', async (decision) => {
    mocks.supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'admin-token' } }, error: null });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ emailSent: true, emailStatus: 'sent' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendDeveloperRightsDecisionEmail('ticket-id', decision)).resolves.toEqual({ sent: true, emailStatus: 'sent' });
    expect(fetchMock).toHaveBeenCalledWith('/api/game-submission-notify', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer admin-token' }),
      body: JSON.stringify({ supportTicketId: 'ticket-id', decision }),
    }));
  });

  it('returns a non-throwing delivery failure for UI warning feedback', async () => {
    mocks.supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'admin-token' } }, error: null });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));

    await expect(sendDeveloperRightsDecisionEmail('ticket-id', 'reject')).resolves.toMatchObject({
      sent: false, emailStatus: 'failed', errorCode: 'notification_request_failed',
    });
  });
});