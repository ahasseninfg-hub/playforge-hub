import type { DeveloperEmailLog, DeveloperEmailRecipient, DeveloperEmailStatus } from '../types';
import { postAdminDeveloperEmailAction } from './featuredDeveloperGamesService';
import { supabase } from './supabaseClient';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export async function listDeveloperEmailRecipients(): Promise<DeveloperEmailRecipient[]> {
  const { data, error } = await requireSupabase().rpc('get_email_composer_recipients_admin');
  if (error) throw error;
  return (data ?? []) as DeveloperEmailRecipient[];
}

export async function listDeveloperEmailLogs(status: DeveloperEmailStatus | null = null): Promise<DeveloperEmailLog[]> {
  const { data, error } = await requireSupabase().rpc('get_developer_email_logs_admin', {
    p_limit: 200,
    p_status: status,
  });
  if (error) throw error;
  return (data ?? []) as DeveloperEmailLog[];
}

export async function polishDeveloperEmailDraft(input: {
  subject: string;
  bodyText: string;
  language: 'ar' | 'en';
  tone: 'friendly_professional' | 'concise_direct' | 'collaboration_pitch';
  gameTitle: string;
}): Promise<{ subject: string; bodyText: string }> {
  const result = await postAdminDeveloperEmailAction({ mode: 'polish_email_draft', ...input });
  if (typeof result.subject !== 'string' || typeof result.bodyText !== 'string') {
    throw new Error('The polished email draft response was invalid.');
  }
  return { subject: result.subject, bodyText: result.bodyText };
}

export async function sendDeveloperOutreach(input: {
  recipientEmail: string;
  sourceType: 'submission' | 'promotion_request' | 'manual';
  submissionId?: string | null;
  promotionRequestId?: string | null;
  recipientName?: string;
  gameTitle?: string;
  templateKey: 'spotlight_invite' | 'promotion_followup' | 'developer_update' | 'custom';
  language: 'ar' | 'en';
  subject: string;
  bodyText: string;
}): Promise<{ emailSent: boolean; emailStatus: string; error?: string; logged: boolean }> {
  const result = await postAdminDeveloperEmailAction({ mode: 'admin_outreach', ...input });
  return {
    emailSent: result.emailSent === true,
    emailStatus: typeof result.emailStatus === 'string' ? result.emailStatus : 'failed',
    ...(typeof result.error === 'string' ? { error: result.error } : {}),
    logged: result.logged === true,
  };
}