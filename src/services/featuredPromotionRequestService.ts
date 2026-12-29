import { supabase } from './supabaseClient';
import type {
  FeaturedPromotionRequestInput,
  FeaturedPromotionContactChannel,
  FeaturedPromotionRequestType,
  FeaturedPromotionDuration,
  FeaturedPromotionStatus,
} from '../utils/featuredPromotionRequests';
import type { FeaturedDeveloperEmailPreview, FeaturedEmailLanguage } from '../utils/featuredDeveloperGames';
import { postAdminDeveloperEmailAction } from './featuredDeveloperGamesService';

export const FEATURED_PROMOTION_REQUESTS_CHANGED = 'playforge:featured-promotion-requests-changed';

export function notifyFeaturedPromotionRequestsChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FEATURED_PROMOTION_REQUESTS_CHANGED));
}

export interface FeaturedPromotionRequest {
  id: string;
  user_id: string | null;
  submission_id: string | null;
  game_title: string;
  game_url: string;
  request_type: FeaturedPromotionRequestType;
  duration_days: FeaturedPromotionDuration;
  budget_offer: string | null;
  contact_channel: FeaturedPromotionContactChannel;
  contact_value: string;
  notes: string | null;
  language: 'ar' | 'en';
  status: FeaturedPromotionStatus;
  admin_notes: string | null;
  last_notified_at: string | null;
  last_notification_status: 'sent' | 'failed' | null;
  last_notification_language: FeaturedEmailLanguage | null;
  last_notification_decision: 'accepted' | 'declined' | null;
  last_notification_error: string | null;
  created_at: string;
  updated_at: string;
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function rpcInput(input: FeaturedPromotionRequestInput) {
  return {
    p_game_title: input.gameTitle.trim(),
    p_game_url: input.gameUrl.trim(),
    p_request_type: input.requestType,
    p_duration_days: input.durationDays,
    p_budget_offer: input.budgetOffer.trim() || null,
    p_contact_channel: input.contactChannel,
    p_contact_value: input.contactValue.trim(),
    p_notes: input.notes.trim() || null,
    p_language: input.language,
    p_submission_id: input.submissionId,
  };
}

export async function submitFeaturedPromotionRequest(input: FeaturedPromotionRequestInput): Promise<{ id: string; created_at: string }> {
  const { data, error } = await requireSupabase().rpc('submit_featured_promotion_request', rpcInput(input));
  if (error) throw new Error(error.message || 'PROMOTION_REQUEST_FAILED');
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row.id !== 'string' || typeof row.created_at !== 'string') {
    throw new Error('PROMOTION_REQUEST_RESPONSE_INVALID');
  }
  notifyFeaturedPromotionRequestsChanged();
  return { id: row.id, created_at: row.created_at };
}

export async function listFeaturedPromotionRequestsForAdmin(): Promise<FeaturedPromotionRequest[]> {
  const { data, error } = await requireSupabase().rpc('get_featured_promotion_requests_admin', { target_status: null });
  if (error) throw error;
  return (data ?? []) as FeaturedPromotionRequest[];
}

export async function updateFeaturedPromotionRequestForAdmin(input: {
  id: string;
  status: FeaturedPromotionStatus;
  adminNotes: string;
}): Promise<void> {
  const { error } = await requireSupabase().rpc('update_featured_promotion_request_admin', {
    target_id: input.id,
    target_status: input.status,
    target_admin_notes: input.adminNotes.trim() || null,
  });
  if (error) throw error;
  notifyFeaturedPromotionRequestsChanged();
}

export async function countNewFeaturedPromotionRequestsForAdmin(): Promise<number> {
  const { data, error } = await requireSupabase().rpc('count_new_featured_promotion_requests_admin');
  if (error) throw error;
  const count = typeof data === 'number' ? data : Number(data);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('PROMOTION_REQUEST_COUNT_INVALID');
  return count;
}

export interface PromotionDecisionEmailPreview extends FeaturedDeveloperEmailPreview {
  recipientEmail: string;
  replyTo: string;
}

export async function previewPromotionDecisionEmail(input: {
  requestId: string;
  decision: 'accepted' | 'declined';
  language: FeaturedEmailLanguage;
  customNote: string;
}): Promise<PromotionDecisionEmailPreview> {
  const result = await postAdminDeveloperEmailAction({
    mode: 'promotion_decision_notify',
    action: 'preview',
    send: false,
    ...input,
  });
  if (typeof result.subject !== 'string' || typeof result.body !== 'string'
    || typeof result.bodyBeforeNote !== 'string' || typeof result.bodyAfterNote !== 'string'
    || typeof result.editableNote !== 'string' || typeof result.recipientEmail !== 'string'
    || typeof result.replyTo !== 'string') {
    throw new Error('PROMOTION_EMAIL_PREVIEW_INVALID');
  }
  return {
    subject: result.subject,
    body: result.body,
    bodyBeforeNote: result.bodyBeforeNote,
    bodyAfterNote: result.bodyAfterNote,
    editableNote: result.editableNote,
    aiPolished: result.aiPolished === true,
    fallbackUsed: result.fallbackUsed === true,
    recipientEmail: result.recipientEmail,
    replyTo: result.replyTo,
  };
}

export async function sendPromotionDecisionEmail(input: {
  requestId: string;
  decision: 'accepted' | 'declined';
  language: FeaturedEmailLanguage;
  customNote?: string;
  preparedNote?: string;
  noteAiPolished?: boolean;
  editedSubject?: string;
}): Promise<{ emailSent: boolean; emailStatus: 'sent' | 'failed'; error?: string; logged: boolean; notificationStatusSaved: boolean }> {
  const result = await postAdminDeveloperEmailAction({
    mode: 'promotion_decision_notify',
    action: 'send',
    send: true,
    ...input,
  });
  return {
    emailSent: result.emailSent === true,
    emailStatus: result.emailStatus === 'sent' ? 'sent' : 'failed',
    ...(typeof result.emailError === 'string' ? { error: result.emailError }
      : typeof result.error === 'string' ? { error: result.error } : {}),
    logged: result.logged === true,
    notificationStatusSaved: result.notificationStatusSaved === true,
  };
}

export async function recordPromotionDecisionEmailFailure(input: {
  requestId: string;
  decision: 'accepted' | 'declined';
  language: FeaturedEmailLanguage;
  errorCode: string;
  status?: 'sent' | 'failed';
}): Promise<void> {
  const safeError = /^[a-z0-9_]{2,80}$/.test(input.errorCode) ? input.errorCode : 'notification_request_failed';
  const { error } = await requireSupabase().rpc('record_featured_promotion_notification_admin', {
    p_request_id: input.requestId,
    p_decision: input.decision,
    p_language: input.language,
    p_status: input.status ?? 'failed',
    p_error_code: input.status === 'sent' ? null : safeError,
  });
  if (error) throw error;
}