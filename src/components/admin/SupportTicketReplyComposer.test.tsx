// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupportTicket } from '../../types';
import { SupportTicketReplyComposer } from './SupportTicketReplyComposer';

const serviceMocks = vi.hoisted(() => ({
  previewSupportTicketReply: vi.fn(),
  sendSupportTicketReply: vi.fn(),
}));

vi.mock('../../services/supportTicketReplyService', () => serviceMocks);

const makeTicket = (details: string): SupportTicket => ({
  id: '123e4567-e89b-12d3-a456-426614174000',
  name: 'Lantern Dynasty team',
  email: 'contact@example.com',
  type: 'maintenance',
  details,
  status: 'new',
  created_at: '2026-12-25T00:00:00.000Z',
});

describe('SupportTicketReplyComposer', () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    serviceMocks.previewSupportTicketReply.mockReset().mockResolvedValue({
      subject: 'Re: Support / Suggestion Request',
      bodyText: 'Thank you for contacting PlayForge Hub.',
    });
    serviceMocks.sendSupportTicketReply.mockReset().mockResolvedValue({ recipientEmail: 'contact@example.com' });
  });

  it('defaults to English for meaningful English messages and allows an empty ready-made reply', async () => {
    render(<SupportTicketReplyComposer ticket={makeTicket('Please help our team with an account issue.')} isArabic={false} onCancel={vi.fn()} onSent={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'English (EN)' }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByLabelText('Reply text or a quick note') as HTMLTextAreaElement).getAttribute('dir')).toBe('auto');
    expect((screen.getByRole('button', { name: 'Send email' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText('Leave blank to send the ready-made template, or add a quick note to merge into it (directly or polished with AI).')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }));
    await waitFor(() => expect(serviceMocks.sendSupportTicketReply).toHaveBeenCalledWith({
      supportTicketId: '123e4567-e89b-12d3-a456-426614174000',
      language: 'en',
      replyKind: 'review',
      subject: 'Re: Support / Suggestion Request',
      bodyText: '',
    }));

    serviceMocks.sendSupportTicketReply.mockClear();
    fireEvent.change(screen.getByLabelText('Reply text or a quick note'), { target: { value: 'I can help with this.' } });
    expect(screen.getByText('21 / 500')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Send email' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('defaults to Arabic for Arabic complaints and toggles the writing direction', () => {
    render(<SupportTicketReplyComposer ticket={makeTicket('أحتاج إلى مساعدة بخصوص الحساب.')} isArabic={false} onCancel={vi.fn()} onSent={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'العربية (AR)' }).getAttribute('aria-pressed')).toBe('true');
    const draft = screen.getByLabelText('Reply text or a quick note') as HTMLTextAreaElement;
    expect(draft.getAttribute('dir')).toBe('auto');
    fireEvent.click(screen.getByRole('button', { name: 'English (EN)' }));
    expect(draft.getAttribute('dir')).toBe('auto');
  });

  it('uses the message language rather than the contact name to choose the default', () => {
    const ticket = { ...makeTicket('Please help with our account.'), name: 'مطور الألعاب' };
    render(<SupportTicketReplyComposer ticket={ticket} isArabic onCancel={vi.fn()} onSent={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'English (EN)' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('does not treat a short random Latin string as meaningful English', () => {
    const ticket = { ...makeTicket('gh huvt'), name: 'فريق' };
    render(<SupportTicketReplyComposer ticket={ticket} isArabic onCancel={vi.fn()} onSent={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'العربية (AR)' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('previews with the support context, permits edits, and sends only on explicit click', async () => {
    const onSent = vi.fn();
    const ticket = makeTicket('Lantern Dynasty team asks about a maintenance request.');
    render(<SupportTicketReplyComposer ticket={ticket} isArabic={false} onCancel={vi.fn()} onSent={onSent} />);
    fireEvent.change(screen.getByLabelText('Reply text or a quick note'), { target: { value: 'We will review this request.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Polish & Preview with AI' }));

    expect(await screen.findByDisplayValue('Thank you for contacting PlayForge Hub.')).toBeTruthy();
    expect(serviceMocks.previewSupportTicketReply).toHaveBeenCalledWith({
      supportTicketId: ticket.id,
      language: 'en',
      draft: 'We will review this request.',
      replyKind: 'review',
    });
    expect(screen.getByText('PlayForge Hub · Customer Support')).toBeTruthy();
    expect(screen.getByText('Ticket reference:')).toBeTruthy();
    expect(screen.getByText('Reply from the PlayForge Hub team')).toBeTruthy();
    expect(screen.getByText('Your original message')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove enhancement / Return to ready-made template' })).toBeTruthy();
    expect(serviceMocks.sendSupportTicketReply).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reply subject'), { target: { value: 'Re: Updated subject' } });
    fireEvent.change(screen.getByLabelText('Preview and edit reply text'), { target: { value: 'Edited final reply.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }));

    await waitFor(() => expect(serviceMocks.sendSupportTicketReply).toHaveBeenCalledWith({
      supportTicketId: ticket.id,
      language: 'en',
      replyKind: 'review',
      subject: 'Re: Updated subject',
      bodyText: 'Edited final reply.',
    }));
    expect(onSent).toHaveBeenCalledWith('contact@example.com');
  });

  it('preserves the typed draft after AI failure and allows a manual send', async () => {
    serviceMocks.previewSupportTicketReply.mockRejectedValue(new Error('SUPPORT_REPLY_AI_FAILED'));
    render(<SupportTicketReplyComposer ticket={makeTicket('I have a question.')} isArabic={false} onCancel={vi.fn()} onSent={vi.fn()} />);
    const draft = screen.getByLabelText('Reply text or a quick note') as HTMLTextAreaElement;
    fireEvent.change(draft, { target: { value: 'A manual reply that remains available.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Polish & Preview with AI' }));

    expect((await screen.findByRole('alert')).textContent).toContain('SUPPORT_REPLY_AI_FAILED');
    expect(draft.value).toBe('A manual reply that remains available.');
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }));
    await waitFor(() => expect(serviceMocks.sendSupportTicketReply).toHaveBeenCalled());
  });

  it('keeps the draft and exposes a safe error if email delivery fails; cancel closes via callback', async () => {
    serviceMocks.sendSupportTicketReply.mockRejectedValue(new Error('SUPPORT_REPLY_PROVIDER_TEMPORARILY_UNAVAILABLE'));
    const onCancel = vi.fn();
    render(<SupportTicketReplyComposer ticket={makeTicket('Help, please.')} isArabic onCancel={onCancel} onSent={vi.fn()} />);
    const draft = screen.getByLabelText('نص الرد أو ملاحظة سريعة') as HTMLTextAreaElement;
    fireEvent.change(draft, { target: { value: 'تم استلام رسالتك وسنراجعها.' } });
    fireEvent.click(screen.getByRole('button', { name: 'إرسال البريد' }));

    expect((await screen.findByRole('alert')).textContent).toContain('SUPPORT_REPLY_PROVIDER_TEMPORARILY_UNAVAILABLE');
    expect(draft.value).toBe('تم استلام رسالتك وسنراجعها.');
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('prevents a rapid double click from sending the same reply twice', async () => {
    let resolveSend: ((value: { recipientEmail: string }) => void) | undefined;
    const onSent = vi.fn();
    serviceMocks.sendSupportTicketReply.mockImplementation(() => new Promise((resolve) => { resolveSend = resolve; }));
    render(<SupportTicketReplyComposer ticket={makeTicket('Please help.')} isArabic={false} onCancel={vi.fn()} onSent={onSent} />);
    fireEvent.change(screen.getByLabelText('Reply text or a quick note'), { target: { value: 'A final support reply.' } });
    const sendButton = screen.getByRole('button', { name: 'Send email' });
    fireEvent.click(sendButton);
    fireEvent.click(sendButton);

    await waitFor(() => expect(serviceMocks.sendSupportTicketReply).toHaveBeenCalledOnce());
    resolveSend?.({ recipientEmail: 'contact@example.com' });
    await waitFor(() => expect(onSent).toHaveBeenCalledWith('contact@example.com'));
  });
});