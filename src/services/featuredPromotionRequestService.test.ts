import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listFeaturedPromotionRequestsForAdmin,
  submitFeaturedPromotionRequest,
  updateFeaturedPromotionRequestForAdmin,
} from './featuredPromotionRequestService';

const supabaseMocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('./supabaseClient', () => ({ supabase: { rpc: supabaseMocks.rpc } }));

const requestInput = {
  gameTitle: 'Star Trail',
  gameUrl: 'https://studio.example.com/star-trail',
  requestType: 'sponsored' as const,
  durationDays: 14 as const,
  budgetOffer: '',
  contactChannel: 'email' as const,
  contactValue: 'dev@studio.example',
  notes: '',
  language: 'en' as const,
  submissionId: null,
};

describe('featured promotion request service', () => {
  beforeEach(() => vi.clearAllMocks());

  it('submits only the new request receipt and maps form fields to the validated RPC contract', async () => {
    supabaseMocks.rpc.mockResolvedValue({ data: [{ id: 'request-id', created_at: '2026-12-27T12:00:00Z' }], error: null });
    await expect(submitFeaturedPromotionRequest(requestInput)).resolves.toEqual({ id: 'request-id', created_at: '2026-12-27T12:00:00Z' });
    expect(supabaseMocks.rpc).toHaveBeenCalledWith('submit_featured_promotion_request', {
      p_game_title: 'Star Trail',
      p_game_url: 'https://studio.example.com/star-trail',
      p_request_type: 'sponsored',
      p_duration_days: 14,
      p_budget_offer: null,
      p_contact_channel: 'email',
      p_contact_value: 'dev@studio.example',
      p_notes: null,
      p_language: 'en',
      p_submission_id: null,
    });
  });

  it('exposes admin list and update only through their dedicated RPCs', async () => {
    supabaseMocks.rpc.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ data: true, error: null });
    await expect(listFeaturedPromotionRequestsForAdmin()).resolves.toEqual([]);
    await updateFeaturedPromotionRequestForAdmin({ id: 'request-id', status: 'reviewing', adminNotes: ' Follow up ' });
    expect(supabaseMocks.rpc).toHaveBeenNthCalledWith(1, 'get_featured_promotion_requests_admin', { target_status: null });
    expect(supabaseMocks.rpc).toHaveBeenNthCalledWith(2, 'update_featured_promotion_request_admin', {
      target_id: 'request-id', target_status: 'reviewing', target_admin_notes: 'Follow up',
    });
  });

  it('preserves clean duplicate errors from the server RPC', async () => {
    supabaseMocks.rpc.mockResolvedValue({ data: null, error: { message: 'DUPLICATE_REQUEST' } });
    await expect(submitFeaturedPromotionRequest(requestInput)).rejects.toThrow('DUPLICATE_REQUEST');
  });
});