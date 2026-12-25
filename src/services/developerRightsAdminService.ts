import type { DeveloperRightsAction } from '../utils/developerRights';
import { supabase } from './supabaseClient';

export type DeveloperRightsDecision = DeveloperRightsAction | 'reject';

export interface DeveloperRightsEmailResult {
  sent: boolean;
  emailStatus: string;
  errorCode?: string;
}

export async function sendDeveloperRightsDecisionEmail(
  ticketId: string,
  decision: DeveloperRightsDecision,
): Promise<DeveloperRightsEmailResult> {
  if (!supabase) return { sent: false, emailStatus: 'failed', errorCode: 'supabase_unavailable' };

  try {
    const { data, error } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (error || !token) return { sent: false, emailStatus: 'failed', errorCode: 'auth_session_missing' };

    const response = await fetch('/api/game-submission-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ supportTicketId: ticketId, decision }),
    });
    const result = await response.json() as { emailSent?: boolean; emailStatus?: string; emailError?: string; error?: string };
    if (!response.ok) {
      return { sent: false, emailStatus: 'failed', errorCode: result.error ?? `notification_http_${response.status}` };
    }
    return {
      sent: result.emailSent === true,
      emailStatus: result.emailStatus ?? 'failed',
      ...(result.emailError ? { errorCode: result.emailError } : {}),
    };
  } catch {
    return { sent: false, emailStatus: 'failed', errorCode: 'notification_request_failed' };
  }
}