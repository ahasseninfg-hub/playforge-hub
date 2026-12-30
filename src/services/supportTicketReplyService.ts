import { postAdminDeveloperEmailAction } from './featuredDeveloperGamesService';

export type SupportReplyLanguage = 'ar' | 'en';
export type SupportReplyKind = 'resolved' | 'review' | 'details';

export async function previewSupportTicketReply(input: {
  supportTicketId: string;
  language: SupportReplyLanguage;
  draft: string;
  replyKind: SupportReplyKind;
}): Promise<{ subject: string; bodyText: string }> {
  const result = await postAdminDeveloperEmailAction({ mode: 'support_ticket_reply_preview', ...input });
  if (typeof result.subject !== 'string' || typeof result.bodyText !== 'string') {
    throw new Error('SUPPORT_REPLY_PREVIEW_INVALID');
  }
  return { subject: result.subject, bodyText: result.bodyText };
}

export async function sendSupportTicketReply(input: {
  supportTicketId: string;
  language: SupportReplyLanguage;
  replyKind: SupportReplyKind;
  subject: string;
  bodyText: string;
}): Promise<{ recipientEmail: string }> {
  const result = await postAdminDeveloperEmailAction({ mode: 'support_ticket_reply_send', ...input });
  if (result.emailSent !== true || typeof result.recipientEmail !== 'string') {
    throw new Error('SUPPORT_REPLY_NOT_SENT');
  }
  return { recipientEmail: result.recipientEmail };
}