import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listDeveloperEmailLogs, listDeveloperEmailRecipients, polishDeveloperEmailDraft, sendDeveloperOutreach } from './developerEmailService';

const serviceMocks = vi.hoisted(() => ({ rpc: vi.fn(), postAdminDeveloperEmailAction: vi.fn() }));

vi.mock('./supabaseClient', () => ({ supabase: { rpc: serviceMocks.rpc } }));
vi.mock('./featuredDeveloperGamesService', () => ({ postAdminDeveloperEmailAction: serviceMocks.postAdminDeveloperEmailAction }));

describe('developerEmailService', () => {
  beforeEach(() => {
    serviceMocks.rpc.mockReset().mockResolvedValue({ data: [], error: null });
    serviceMocks.postAdminDeveloperEmailAction.mockReset().mockResolvedValue({});
  });

  it('loads only the scoped recipient RPC and a bounded status-filtered log', async () => {
    await listDeveloperEmailRecipients();
    await listDeveloperEmailLogs('failed');

    expect(serviceMocks.rpc).toHaveBeenNthCalledWith(1, 'get_email_composer_recipients_admin');
    expect(serviceMocks.rpc).toHaveBeenNthCalledWith(2, 'get_developer_email_logs_admin', { p_limit: 200, p_status: 'failed' });
  });

  it('routes polish and send through the existing authenticated email action helper', async () => {
    serviceMocks.postAdminDeveloperEmailAction
      .mockResolvedValueOnce({ subject: 'Polished subject', bodyText: 'Polished body' })
      .mockResolvedValueOnce({ emailSent: true, emailStatus: 'sent', logged: true });

    const draft = await polishDeveloperEmailDraft({
      subject: 'Rough subject',
      bodyText: 'Rough body text',
      language: 'en',
      tone: 'friendly_professional',
      gameTitle: 'Star Trail',
    });
    const result = await sendDeveloperOutreach({
      recipientEmail: 'dev@example.com',
      sourceType: 'manual',
      templateKey: 'custom',
      language: 'en',
      subject: 'Polished subject',
      bodyText: 'Polished body',
    });

    expect(draft).toEqual({ subject: 'Polished subject', bodyText: 'Polished body' });
    expect(result).toEqual({ emailSent: true, emailStatus: 'sent', logged: true });
    expect(serviceMocks.postAdminDeveloperEmailAction).toHaveBeenNthCalledWith(1, expect.objectContaining({ mode: 'polish_email_draft' }));
    expect(serviceMocks.postAdminDeveloperEmailAction).toHaveBeenNthCalledWith(2, expect.objectContaining({ mode: 'admin_outreach' }));
  });

  it('rejects malformed polish responses and propagates scoped RPC errors', async () => {
    serviceMocks.postAdminDeveloperEmailAction.mockResolvedValue({ subject: 'Missing body' });
    await expect(polishDeveloperEmailDraft({ subject: 'x', bodyText: 'draft', language: 'ar', tone: 'concise_direct', gameTitle: '' }))
      .rejects.toThrow('response was invalid');
    serviceMocks.rpc.mockResolvedValue({ data: null, error: new Error('RPC denied') });
    await expect(listDeveloperEmailRecipients()).rejects.toThrow('RPC denied');
  });
});