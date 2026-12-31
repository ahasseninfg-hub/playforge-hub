import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('./supabaseClient', () => ({
  supabase: { auth: { getSession: mocks.getSession } },
}));

import { triggerSeoRebuild } from './seoRebuildService';

describe('triggerSeoRebuild', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: 'admin-jwt' } }, error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the admin session JWT to the existing protected endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true, triggered: true, jobId: 'vercel-job-1' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(triggerSeoRebuild({ reason: 'web-game-saved' })).resolves.toEqual({
      triggered: true,
      jobId: 'vercel-job-1',
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/game-submission-notify', expect.objectContaining({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-jwt' },
    }));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      mode: 'seo_rebuild_trigger',
      reason: 'web-game-saved',
      force: false,
    });
  });

  it('resolves safely when session lookup, HTTP, or network delivery fails', async () => {
    mocks.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(triggerSeoRebuild({ reason: 'submission-approved' })).resolves.toMatchObject({
      triggered: false,
      reason: 'AUTH_SESSION_UNAVAILABLE',
    });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(triggerSeoRebuild({ reason: 'submission-approved' })).resolves.toMatchObject({
      triggered: false,
      reason: 'REBUILD_REQUEST_FAILED',
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'VERCEL_DEPLOY_HOOK_FAILED' }, { status: 502 })));
    await expect(triggerSeoRebuild({ reason: 'submission-approved' })).resolves.toMatchObject({
      triggered: false,
      reason: 'VERCEL_DEPLOY_HOOK_FAILED',
      httpStatus: 502,
    });
  });
});