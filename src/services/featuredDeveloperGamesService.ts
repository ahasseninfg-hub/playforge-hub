import { supabase } from './supabaseClient';
import type {
  FeaturedDeveloperGameAdminSlot,
  FeaturedDeveloperGameCandidate,
  FeaturedDeveloperEmailPreview,
  FeaturedDeveloperEmailResult,
  FeaturedEmailLanguage,
  FeaturedDeveloperGameSlot,
} from '../utils/featuredDeveloperGames';
import type { FeaturedSlotBadgeType } from '../utils/featuredPromotionRequests';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export class FeaturedDeveloperEmailRequestError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number,
    readonly upstreamStatus?: number,
    readonly upstreamCode?: string,
  ) {
    super(code);
    this.name = 'FeaturedDeveloperEmailRequestError';
  }
}

export async function postAdminDeveloperEmailAction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) throw new Error('An active admin session is required.');

  const response = await fetch('/api/game-submission-notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  let result: Record<string, unknown> = {};
  try {
    const payload: unknown = await response.json();
    if (typeof payload === 'object' && payload !== null && !Array.isArray(payload)) {
      result = payload as Record<string, unknown>;
    }
  } catch {
    // Keep an HTTP failure useful even if the server response is not JSON.
  }
  if (!response.ok) {
    const responseCode = typeof result.error === 'string' && /^[A-Z0-9_]{2,80}$/.test(result.error)
      ? result.error
      : `notification_http_${response.status}`;
    const upstreamStatus = Number.isInteger(result.upstreamStatus)
      && Number(result.upstreamStatus) >= 100 && Number(result.upstreamStatus) <= 599
      ? Number(result.upstreamStatus)
      : undefined;
    const upstreamCode = typeof result.upstreamCode === 'string'
      && (/^[A-Z0-9_]{2,80}$/.test(result.upstreamCode) || /^\d{5}$/.test(result.upstreamCode))
      ? result.upstreamCode
      : undefined;
    throw new FeaturedDeveloperEmailRequestError(responseCode, response.status, upstreamStatus, upstreamCode);
  }
  return result;
}

export async function previewFeaturedDeveloperGameEmail(input: {
  submissionId: string;
  slotNumber: number;
  language: FeaturedEmailLanguage;
  expiresAt: string | null;
  customNote: string;
}): Promise<FeaturedDeveloperEmailPreview> {
  const result = await postAdminDeveloperEmailAction({ action: 'featured_game_preview', send: false, ...input });
  if (typeof result.subject !== 'string' || typeof result.body !== 'string'
    || typeof result.bodyBeforeNote !== 'string' || typeof result.bodyAfterNote !== 'string'
    || typeof result.editableNote !== 'string') {
    throw new Error('The featured email preview response was invalid.');
  }
  return {
    subject: result.subject,
    body: result.body,
    bodyBeforeNote: result.bodyBeforeNote,
    bodyAfterNote: result.bodyAfterNote,
    editableNote: result.editableNote,
    aiPolished: result.aiPolished === true,
    fallbackUsed: result.fallbackUsed === true,
  };
}

export async function sendFeaturedDeveloperGameEmail(input: {
  submissionId: string;
  slotNumber: number;
  language: FeaturedEmailLanguage;
  customNote?: string;
  preparedNote?: string;
  noteAiPolished?: boolean;
  editedSubject?: string;
}): Promise<FeaturedDeveloperEmailResult> {
  const result = await postAdminDeveloperEmailAction({ action: 'featured_game_added', send: true, ...input });
  return {
    emailSent: result.emailSent === true,
    emailStatus: typeof result.emailStatus === 'string' ? result.emailStatus : 'failed',
    ...(typeof result.emailError === 'string'
      ? { emailError: result.emailError }
      : typeof result.error === 'string' ? { emailError: result.error } : {}),
    ...(Number.isInteger(result.providerStatus) ? { providerStatus: Number(result.providerStatus) } : {}),
    aiPolished: result.aiPolished === true,
  };
}

export async function previewGameSubmissionEmail(input: {
  submissionId: string;
  platform: 'web' | 'pc' | 'mobile';
  decision: 'approved' | 'rejected';
  language: FeaturedEmailLanguage;
  customNote: string;
  reviewNote?: string;
  publishedRoute?: string;
}): Promise<FeaturedDeveloperEmailPreview> {
  const result = await postAdminDeveloperEmailAction({ action: 'submission_email_preview', send: false, ...input });
  if (typeof result.subject !== 'string' || typeof result.body !== 'string'
    || typeof result.bodyBeforeNote !== 'string' || typeof result.bodyAfterNote !== 'string'
    || typeof result.editableNote !== 'string') {
    throw new Error('The game submission email preview response was invalid.');
  }
  return {
    subject: result.subject,
    body: result.body,
    bodyBeforeNote: result.bodyBeforeNote,
    bodyAfterNote: result.bodyAfterNote,
    editableNote: result.editableNote,
    aiPolished: result.aiPolished === true,
    fallbackUsed: result.fallbackUsed === true,
  };
}

export async function sendGameSubmissionEmail(input: {
  submissionId: string;
  platform: 'web' | 'pc' | 'mobile';
  decision: 'approved' | 'rejected';
  language: FeaturedEmailLanguage;
  customNote?: string;
  reviewNote?: string;
  preparedNote?: string;
  noteAiPolished?: boolean;
  editedSubject?: string;
  skipEmail?: boolean;
}): Promise<FeaturedDeveloperEmailResult> {
  const result = await postAdminDeveloperEmailAction({ action: 'submission_email_send', send: true, ...input });
  return {
    emailSent: result.emailSent === true,
    emailStatus: typeof result.emailStatus === 'string' ? result.emailStatus : 'failed',
    ...(typeof result.emailError === 'string'
      ? { emailError: result.emailError }
      : typeof result.error === 'string' ? { emailError: result.error } : {}),
    ...(Number.isInteger(result.providerStatus) ? { providerStatus: Number(result.providerStatus) } : {}),
    aiPolished: result.aiPolished === true,
  };
}

export async function listActiveFeaturedDeveloperGames(): Promise<FeaturedDeveloperGameSlot[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_active_featured_developer_games');
  if (error) throw error;
  const slots = (data ?? []) as FeaturedDeveloperGameSlot[];
  if (!slots.length) return slots;
  const { data: hiddenRows, error: hiddenError } = await supabase.rpc('list_hidden_managed_game_slugs');
  if (hiddenError) throw hiddenError;
  const hiddenKeys = new Set((hiddenRows ?? []).flatMap((row: { catalog?: unknown; slug?: unknown }) =>
    typeof row.catalog === 'string' && typeof row.slug === 'string' ? [`${row.catalog}:${row.slug}`] : []
  ));
  return slots.filter((slot) => {
    const route = /^\/(game|pc-game|mobile-games)\/([^/?#]+)$/.exec(slot.published_route ?? '');
    if (!route) return true;
    let slug = route[2];
    try { slug = decodeURIComponent(slug); } catch { /* Keep the encoded route segment. */ }
    const catalog = slot.platform === 'pc' ? 'pc_official' : slot.platform === 'mobile' ? 'mobile_official' : 'web_arcade';
    return !hiddenKeys.has(`${catalog}:${slug}`);
  });
}

export async function listFeaturedDeveloperGameSlotsForAdmin(): Promise<FeaturedDeveloperGameAdminSlot[]> {
  const { data, error } = await requireSupabase().rpc('get_featured_developer_games_admin');
  if (error) throw error;
  return (data ?? []) as FeaturedDeveloperGameAdminSlot[];
}

export async function listApprovedFeaturedDeveloperGameCandidates(): Promise<FeaturedDeveloperGameCandidate[]> {
  const { data, error } = await requireSupabase().rpc('get_approved_featured_developer_game_candidates');
  if (error) throw error;
  return (data ?? []) as FeaturedDeveloperGameCandidate[];
}

export async function saveFeaturedDeveloperGameSlot(input: {
  slotNumber: number;
  submissionId: string;
  expiresAt: string | null;
  userId: string;
  badgeType?: FeaturedSlotBadgeType;
}): Promise<void> {
  if (!Number.isInteger(input.slotNumber) || input.slotNumber < 1 || input.slotNumber > 5) {
    throw new Error('Choose a valid featured slot.');
  }
  if (!input.submissionId || !input.userId) throw new Error('Choose an approved game before saving.');
  const { error } = await requireSupabase().from('featured_developer_games').upsert({
    slot_number: input.slotNumber,
    submission_id: input.submissionId,
    starts_at: new Date().toISOString(),
    expires_at: input.expiresAt,
    badge_type: input.badgeType ?? 'editorial',
    updated_by: input.userId,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'slot_number' });
  if (error) throw error;
}

export async function removeFeaturedDeveloperGameSlot(slotNumber: number): Promise<void> {
  if (!Number.isInteger(slotNumber) || slotNumber < 1 || slotNumber > 5) {
    throw new Error('Choose a valid featured slot.');
  }
  const { error } = await requireSupabase().from('featured_developer_games').delete().eq('slot_number', slotNumber);
  if (error) throw error;
}