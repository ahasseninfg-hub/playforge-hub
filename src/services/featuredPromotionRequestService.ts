import { supabase } from './supabaseClient';
import type {
  FeaturedPromotionRequestInput,
  FeaturedPromotionContactChannel,
  FeaturedPromotionRequestType,
  FeaturedPromotionDuration,
  FeaturedPromotionStatus,
} from '../utils/featuredPromotionRequests';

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
}