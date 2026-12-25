import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataProvider } from './dataProvider';

const mocks = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    eq: vi.fn(),
    single: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const bucket = {
    createSignedUrl: vi.fn(),
    remove: vi.fn(),
  };
  const supabase = {
    from: vi.fn(() => query),
    storage: { from: vi.fn(() => bucket) },
    rpc: vi.fn().mockResolvedValue({ error: null }),
  };
  return { query, bucket, supabase };
});

vi.mock('./supabaseClient', () => ({ supabase: mocks.supabase, isSupabaseConfigured: true }));

const access = {
  isOwner: false,
  isSupportInbox: true,
  scopes: { manage_complaints: false },
} as never;

describe('support ticket proof storage operations', () => {
  beforeEach(() => {
    vi.spyOn(dataProvider, 'getAdminAccess').mockResolvedValue(access);
    mocks.query.select.mockReturnValue(mocks.query);
    mocks.query.order.mockResolvedValue({ data: [], error: null });
    mocks.query.eq.mockReturnValue(mocks.query);
    mocks.query.single.mockResolvedValue({ data: { proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png' }, error: null });
    mocks.query.update.mockReturnValue(mocks.query);
    mocks.query.delete.mockReturnValue(mocks.query);
    mocks.supabase.rpc.mockClear().mockResolvedValue({ error: null });
    mocks.bucket.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://storage.example/signed-proof' }, error: null });
    mocks.bucket.remove.mockResolvedValue({ error: null });
  });

  afterEach(() => vi.restoreAllMocks());

  it('creates a short-lived signed URL for a private proof and preserves its path', async () => {
    mocks.query.order.mockResolvedValue({
      data: [{
        id: 'ticket-1', name: null, email: 'dev@studio.example', ticket_type: 'complaint',
        details: 'Developer Rights', status: 'new', created_at: '2026-12-25T00:00:00Z',
        proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
      }],
      error: null,
    });

    await expect(dataProvider.listSupportTickets()).resolves.toMatchObject([{
      proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
      proof_image_url: 'https://storage.example/signed-proof',
    }]);
    expect(mocks.bucket.createSignedUrl).toHaveBeenCalledWith('proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png', 300);
  });

  it('removes a proof object and clears its ticket reference', async () => {
    await dataProvider.deleteSupportTicketProof('ticket-1');

    expect(mocks.bucket.remove).toHaveBeenCalledWith(['proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png']);
    expect(mocks.query.update).toHaveBeenCalledWith({ proof_image_path: null });
    expect(mocks.bucket.remove.mock.invocationCallOrder[0]).toBeLessThan(mocks.query.update.mock.invocationCallOrder[0]);
  });

  it('removes the private proof before deleting its ticket', async () => {
    await dataProvider.deleteSupportTicket('ticket-1');

    expect(mocks.bucket.remove).toHaveBeenCalledWith(['proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png']);
    expect(mocks.query.delete).toHaveBeenCalledOnce();
    expect(mocks.bucket.remove.mock.invocationCallOrder[0]).toBeLessThan(mocks.query.delete.mock.invocationCallOrder[0]);
  });

  it('routes each Developer Rights decision through its matching secure Supabase RPC', async () => {
    await dataProvider.approveDeveloperRightsClaim('ticket-1', '@neondev', 'Verified dashboard screenshot');
    await dataProvider.approveDeveloperRightsRemoval('ticket-2', 'Confirmed by the developer');
    await dataProvider.rejectDeveloperRightsRequest('ticket-3', 'The screenshot is unclear.');

    expect(mocks.supabase.rpc.mock.calls).toEqual([
      ['approve_developer_rights_claim', { p_ticket_id: 'ticket-1', p_target_username: 'neondev', p_admin_note: 'Verified dashboard screenshot' }],
      ['approve_developer_rights_removal', { p_ticket_id: 'ticket-2', p_admin_note: 'Confirmed by the developer' }],
      ['reject_developer_rights_request', { p_ticket_id: 'ticket-3', p_rejection_reason: 'The screenshot is unclear.' }],
    ]);
  });
});