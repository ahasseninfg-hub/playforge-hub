import type { DeveloperPublishedGame, GameSubmission, GameSubmissionPlatform, GameSubmissionReferralSource } from '../types';
import { compressImageToWebP } from '../utils/imageCompressor';
import { formatGameSubmissionError } from '../utils/gameSubmissionErrors';
import { supabase } from './supabaseClient';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sanitizeReferralSourceOther, SUBMISSION_REFERRAL_SOURCES } from '../utils/submissionReferralSource';

const GAME_SUBMISSION_SAFE_SELECT = 'id,user_id,developer_name,contact_email,platform,title,description,genre,tags,game_url,cover_image_url,platform_meta,status,review_note,reviewed_by,reviewed_at,published_game_id,published_route,email_notification_status,created_at,updated_at';

export interface SubmitGameSubmissionResult {
  submission: GameSubmission;
  referralSourceSaved: boolean;
}

export interface AdminSubmissionReferralSource {
  submission_id: string;
  referral_source: GameSubmissionReferralSource;
  referral_source_other: string | null;
}

function isMissingReferralSourceColumn(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? '';
  return /referral_source/i.test(message)
    && (error.code === '42703' || error.code === 'PGRST204');
}

function isMissingReferralSourceRpc(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST202' || error.code === '42883'
    || /get_game_submission_referral_sources_admin.*(not found|schema cache)|could not find the function/i.test(error.message ?? '');
}

export type NewGameSubmission = Omit<GameSubmission,
  'id' | 'status' | 'review_note' | 'reviewed_by' | 'reviewed_at' | 'published_game_id'
  | 'published_route' | 'email_notification_status' | 'created_at' | 'updated_at'>;

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export async function getSubmissionContactEmail(): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.email) throw new Error('Your account does not have a verified contact email.');
  return data.user.email;
}

export async function uploadGameSubmissionCover(file: File, userId: string): Promise<{
  url: string;
  compression: { originalSize: number; compressedSize: number; savingsPercent: number };
}> {
  if (file.size > 2 * 1024 * 1024) throw new Error('Choose an image smaller than 2 MB.');
  const client = requireSupabase();
  const result = await compressImageToWebP(file, 'cover');
  const extension = result.file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `developer_submissions/${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from('game-assets').upload(path, result.file, {
    cacheControl: '31536000',
    contentType: result.file.type,
    upsert: false,
  });
  if (error) throw error;
  const { data } = client.storage.from('game-assets').getPublicUrl(path);
  return {
    url: data.publicUrl,
    compression: { originalSize: result.originalSize, compressedSize: result.compressedSize, savingsPercent: result.savingsPercent },
  };
}

export async function submitGameSubmission(input: NewGameSubmission): Promise<SubmitGameSubmissionResult> {
  return submitGameSubmissionWithClient(requireSupabase(), input);
}

export async function submitGameSubmissionWithClient(
  client: SupabaseClient,
  input: NewGameSubmission,
): Promise<SubmitGameSubmissionResult> {
  let { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw new Error(`auth_session_error: ${formatGameSubmissionError(sessionError)}`);
  let session = sessionData.session;
  if (!session?.access_token || !session.user?.id) {
    throw new Error('auth_session_missing: Sign in again before submitting your game.');
  }
  if (session.user.id !== input.user_id) {
    throw new Error('auth_user_mismatch: The active account changed. Refresh the page and try again.');
  }
  if (session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 15) {
    const refreshed = await client.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session?.access_token) {
      throw new Error(`auth_session_expired: ${formatGameSubmissionError(refreshed.error ?? 'Refresh the page and sign in again.')}`);
    }
    session = refreshed.data.session;
    if (session.user.id !== input.user_id) {
      throw new Error('auth_user_mismatch: The active account changed. Refresh the page and try again.');
    }
  }

  const payload = {
    user_id: session.user.id,
    developer_name: input.developer_name,
    contact_email: input.contact_email,
    platform: input.platform,
    title: input.title,
    description: input.description,
    genre: input.genre,
    tags: input.tags,
    game_url: input.game_url,
    cover_image_url: input.cover_image_url,
    platform_meta: input.platform_meta,
    status: 'pending' as const,
    ...(input.referral_source && SUBMISSION_REFERRAL_SOURCES.includes(input.referral_source)
      ? {
        referral_source: input.referral_source,
        referral_source_other: input.referral_source === 'other'
          ? sanitizeReferralSourceOther(input.referral_source_other ?? '') || null
          : null,
      }
      : {}),
  };
  const { referral_source: referralSource, ...submissionPayload } = payload;
  let referralSourceSaved = !referralSource;
  let { data, error } = await client.from('game_submissions').insert(payload).select(GAME_SUBMISSION_SAFE_SELECT).single();
  if (error && referralSource && isMissingReferralSourceColumn(error)) {
    referralSourceSaved = false;
    ({ data, error } = await client.from('game_submissions').insert(submissionPayload).select(GAME_SUBMISSION_SAFE_SELECT).single());
  }
  if (error) throw new Error(formatGameSubmissionError(error));
  if (!data?.id || data.status !== 'pending' || !data.created_at) {
    throw new Error('submission_not_confirmed: Supabase did not return a persisted pending submission.');
  }
  return { submission: data as GameSubmission, referralSourceSaved };
}

export async function listMyGameSubmissions(userId: string): Promise<GameSubmission[]> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').select(GAME_SUBMISSION_SAFE_SELECT).eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as GameSubmission[];
}

export async function listDeveloperPublishedGames(profileUsername?: string): Promise<DeveloperPublishedGame[]> {
  const client = requireSupabase();
  let query = client.from('developer_published_game_cards').select('*').order('created_at', { ascending: false });
  if (profileUsername) query = query.eq('profile_username', profileUsername);
  const { data, error } = await query;
  if (error) throw error;
  return filterHiddenDeveloperGames((data ?? []) as DeveloperPublishedGame[]);
}

export async function getDeveloperPublishedGameByRoute(route: string): Promise<DeveloperPublishedGame | null> {
  if (!route) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('developer_published_game_cards')
    .select('*')
    .eq('published_route', route)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const game = (data as DeveloperPublishedGame | null) ?? null;
  if (!game) return null;
  return (await filterHiddenDeveloperGames([game])).length ? game : null;
}

async function filterHiddenDeveloperGames(games: DeveloperPublishedGame[]): Promise<DeveloperPublishedGame[]> {
  if (!games.length) return games;
  const { data, error } = await requireSupabase().rpc('list_hidden_managed_game_slugs');
  if (error) throw error;
  const hiddenKeys = new Set((data ?? []).flatMap((row: { catalog?: unknown; slug?: unknown }) =>
    typeof row.catalog === 'string' && typeof row.slug === 'string' ? [`${row.catalog}:${row.slug}`] : []
  ));
  return games.filter((game) => {
    const route = /^\/(game|pc-game|mobile-games)\/([^/?#]+)$/.exec(game.published_route ?? '');
    if (!route) return true;
    let slug = route[2];
    try { slug = decodeURIComponent(slug); } catch { /* Keep the encoded route segment. */ }
    const catalog = route[1] === 'pc-game' ? 'pc_official' : route[1] === 'mobile-games' ? 'mobile_official' : 'web_arcade';
    return !hiddenKeys.has(`${catalog}:${slug}`);
  });
}

export async function getDeveloperTotalGameLikes(userId: string): Promise<number> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_developer_total_game_likes', {
    target_user_id: userId,
  });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function listGameSubmissionsForReview(): Promise<GameSubmission[]> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').select(GAME_SUBMISSION_SAFE_SELECT).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as GameSubmission[];
}

export async function listSubmissionReferralSourcesForAdmin(): Promise<{
  sources: AdminSubmissionReferralSource[];
  available: boolean;
}> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_game_submission_referral_sources_admin');
  if (error) {
    if (isMissingReferralSourceRpc(error)) return { sources: [], available: false };
    throw error;
  }
  return { sources: (data ?? []) as AdminSubmissionReferralSource[], available: true };
}

export async function countPendingGameSubmissions(): Promise<number> {
  const client = requireSupabase();
  const { count, error } = await client
    .from('game_submissions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');
  if (error) throw error;
  if (count === null) throw new Error('submission_count_unavailable: Supabase did not return a count.');
  return count;
}

export async function updateGameSubmission(
  submissionId: string,
  updates: Partial<Pick<GameSubmission, 'developer_name' | 'platform' | 'title' | 'description' | 'genre' | 'tags' | 'game_url' | 'cover_image_url' | 'platform_meta' | 'status' | 'review_note' | 'reviewed_by' | 'reviewed_at' | 'published_game_id' | 'published_route' | 'email_notification_status'>>,
): Promise<GameSubmission> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').update(updates).eq('id', submissionId).select(GAME_SUBMISSION_SAFE_SELECT).single();
  if (error) throw error;
  return data as GameSubmission;
}

export async function countPublishedDeveloperGames(profileUsername: string): Promise<number> {
  return (await listDeveloperPublishedGames(profileUsername)).length;
}

export function getSubmissionRoute(platform: GameSubmissionPlatform, slug: string): string {
  if (platform === 'pc') return `/pc-game/${encodeURIComponent(slug)}`;
  if (platform === 'mobile') return `/mobile-games/${encodeURIComponent(slug)}`;
  return `/game/${encodeURIComponent(slug)}`;
}