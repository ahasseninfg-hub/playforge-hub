// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeveloperEmailAdminPanel } from './DeveloperEmailAdminPanel';

const serviceMocks = vi.hoisted(() => ({
  listDeveloperEmailRecipients: vi.fn(),
  listDeveloperEmailLogs: vi.fn(),
  polishDeveloperEmailDraft: vi.fn(),
  sendDeveloperOutreach: vi.fn(),
}));

vi.mock('../../services/developerEmailService', () => serviceMocks);

const submissionRecipient = {
  source_type: 'submission' as const,
  source_id: '123e4567-e89b-12d3-a456-426614174000',
  recipient_email: 'dev@example.com',
  recipient_name: 'Studio North',
  game_title: 'Star Trail',
  source_url: '/game/star-trail',
  source_status: 'approved',
  language: 'en' as const,
  source_created_at: '2026-12-27T12:00:00.000Z',
};

const promotionRecipient = {
  ...submissionRecipient,
  source_type: 'promotion_request' as const,
  source_id: '123e4567-e89b-12d3-a456-426614174001',
  recipient_email: 'promo@example.com',
  recipient_name: null,
  game_title: 'Orbit Bloom',
  language: 'ar' as const,
  source_status: 'new',
};

const successfulLog = {
  id: 'log-1',
  sender_user_id: 'admin-1',
  sender_email: 'admin@example.com',
  recipient_email: 'dev@example.com',
  recipient_name: 'Studio North',
  game_title: 'Star Trail',
  template_key: 'spotlight_invite' as const,
  language: 'en' as const,
  subject: 'An invitation for Star Trail',
  body_text: 'Hello, developer.',
  status: 'sent' as const,
  provider_message_id: 'resend-1',
  error_summary: null,
  created_at: '2026-12-27T12:00:00.000Z',
};

describe('DeveloperEmailAdminPanel', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    serviceMocks.listDeveloperEmailRecipients.mockReset().mockResolvedValue([submissionRecipient, promotionRecipient]);
    serviceMocks.listDeveloperEmailLogs.mockReset().mockResolvedValue([successfulLog]);
    serviceMocks.polishDeveloperEmailDraft.mockReset().mockResolvedValue({ subject: 'Polished Star Trail', bodyText: 'A reviewed and polished message about Star Trail.' });
    serviceMocks.sendDeveloperOutreach.mockReset().mockResolvedValue({ emailSent: true, emailStatus: 'sent', logged: true });
  });

  it('auto-fills a selected submission and applies an editable template', async () => {
    render(<DeveloperEmailAdminPanel isArabic={false} showToast={vi.fn()} />);

    expect(await screen.findByDisplayValue('dev@example.com')).toBeTruthy();
    expect(screen.getByDisplayValue('Studio North')).toBeTruthy();
    expect(screen.getByDisplayValue('Star Trail')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'English (EN)' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Spotlight invite / cross-promo' }));
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toContain('Star Trail');
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toContain('Studio North');
  });

  it('shows only email-source promotions and permits independently selecting Arabic email language', async () => {
    render(<DeveloperEmailAdminPanel isArabic={false} showToast={vi.fn()} />);
    await screen.findByDisplayValue('dev@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Promotion Requests (/promote)' }));
    expect(await screen.findByDisplayValue('promo@example.com')).toBeTruthy();
    expect(screen.getByText(/Only promotion requests with an email contact are listed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'العربية (AR)' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'English (EN)' }));
    expect(screen.getByRole('button', { name: 'English (EN)' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Spotlight invite / cross-promo' }));
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toContain('An invitation');
  });

  it('uses the selected email language for templates even when the Admin UI is Arabic', async () => {
    render(<DeveloperEmailAdminPanel isArabic showToast={vi.fn()} />);
    await screen.findByDisplayValue('dev@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'دعوة للظهور / تبادل نشر' }));
    expect((screen.getByLabelText('الموضوع') as HTMLInputElement).value).toContain('An invitation');
    expect((screen.getByLabelText('نص الرسالة') as HTMLTextAreaElement).value).toContain('Hello Studio North');
  });

  it('polishes subject and body for review, supports undo, and never sends from the polish action', async () => {
    render(<DeveloperEmailAdminPanel isArabic={false} showToast={vi.fn()} />);
    await screen.findByDisplayValue('dev@example.com');
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Rough subject' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'A rough note about Star Trail.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Improve with AI' }));

    expect(await screen.findByDisplayValue('Polished Star Trail')).toBeTruthy();
    expect(screen.getByDisplayValue('A reviewed and polished message about Star Trail.')).toBeTruthy();
    expect(serviceMocks.sendDeveloperOutreach).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore original draft' }));
    expect(screen.getByDisplayValue('Rough subject')).toBeTruthy();
    expect(screen.getByDisplayValue('A rough note about Star Trail.')).toBeTruthy();
  });

  it('confirms sending and displays a read-only searchable sent log', async () => {
    const showToast = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<DeveloperEmailAdminPanel isArabic={false} showToast={showToast} />);
    await screen.findByDisplayValue('dev@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Spotlight invite / cross-promo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }));

    await waitFor(() => expect(serviceMocks.sendDeveloperOutreach).toHaveBeenCalledWith(expect.objectContaining({
      recipientEmail: 'dev@example.com',
      sourceType: 'submission',
      submissionId: submissionRecipient.source_id,
      templateKey: 'spotlight_invite',
      language: 'en',
    })));
    expect(showToast).toHaveBeenCalledWith('Email sent and recorded in the outbox log.', 'success');
    fireEvent.click(screen.getByRole('tab', { name: 'Sent Log' }));
    expect(await screen.findByText('An invitation for Star Trail')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search email, game, or subject'), { target: { value: 'no match' } });
    expect(screen.getByText('No emails match this filter.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
  });
});