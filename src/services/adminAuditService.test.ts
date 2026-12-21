import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auditMocks = vi.hoisted(() => ({
  getAdminAccess: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('./dataProvider', () => ({ dataProvider: { getAdminAccess: auditMocks.getAdminAccess } }));
vi.mock('./supabaseClient', () => ({ supabase: { rpc: auditMocks.rpc, from: auditMocks.from } }));

import { isAdminAuditOwner, listAdminActivityLogs, logAdminActivity } from './adminAuditService';

describe('admin audit log owner access and best-effort writes', () => {
  beforeEach(() => {
    auditMocks.getAdminAccess.mockReset();
    auditMocks.rpc.mockReset().mockResolvedValue({ error: null });
    auditMocks.from.mockReset();
  });
  afterEach(() => vi.clearAllMocks());

  it('shows the Audit Log only to the verified primary owner', () => {
    expect(isAdminAuditOwner({ isOwner: true })).toBe(true);
    expect(isAdminAuditOwner({ isOwner: false })).toBe(false);
  });

  it('blocks moderator reads before querying admin_activity_logs', async () => {
    auditMocks.getAdminAccess.mockResolvedValue({ isOwner: false });
    await expect(listAdminActivityLogs()).rejects.toThrow('only to the primary owner');
    expect(auditMocks.from).not.toHaveBeenCalled();
  });

  it('allows the owner to read the append-only activity rows', async () => {
    const rows = [{ id: 'log-1', actor_email: 'moderator@example.test', target_title: 'Catalog update' }];
    const query = { select: vi.fn(), order: vi.fn(), limit: vi.fn() };
    query.select.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.limit.mockResolvedValue({ data: rows, error: null });
    auditMocks.getAdminAccess.mockResolvedValue({ isOwner: true });
    auditMocks.from.mockReturnValue(query);

    await expect(listAdminActivityLogs()).resolves.toEqual({ rows, migrationMissing: false });
    expect(auditMocks.from).toHaveBeenCalledWith('admin_activity_logs');
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });

  it('keeps logging failures non-blocking for the caller', async () => {
    auditMocks.rpc.mockRejectedValue(new Error('offline'));
    await expect(logAdminActivity({ section: 'radar_bot', action: 'broadcast', targetTitle: 'Radar' })).resolves.toBe(false);
  });
});