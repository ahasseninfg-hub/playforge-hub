import type { DeveloperPublishedGame, Profile } from '../types';
import { supabase } from './supabaseClient';

export interface DeveloperGameEngagementSummary {
  likesCount: number;
  commentsCount: number;
  liked: boolean;
}

export const DEVELOPER_GAME_LIKES_UPDATED_EVENT = 'playforge:developer-game-likes-updated';


export interface DeveloperGameComment {
  id: string;
  game_submission_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  updated_at: string;
  likes_count: number;
  liked_by_viewer: boolean;
  is_game_developer: boolean;
  user: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>;
  replies: DeveloperGameComment[];
}

export interface DeveloperGameCommentPage {
  total_count: number;
  root_count: number;
  comments: DeveloperGameComment[];
}

function requireSupabase() {
  if (!supabase) throw new Error('Comments and likes require a configured Supabase project.');
  return supabase;
}

export async function getDeveloperGameEngagementSummary(
  submissionId: string,
): Promise<DeveloperGameEngagementSummary> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_developer_game_engagement', {
    target_submission_id: submissionId,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    likesCount: Number(row?.likes_count ?? 0),
    commentsCount: Number(row?.comments_count ?? 0),
    liked: row?.liked_by_viewer === true,
  };
}

export async function toggleDeveloperGameLike(submissionId: string): Promise<{
  likesCount: number;
  liked: boolean;
}> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('toggle_developer_game_like', {
    target_submission_id: submissionId,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return { likesCount: Number(row?.likes_count ?? 0), liked: row?.liked_by_viewer === true };
}

export async function getDeveloperGameLikeCounts(submissionIds: readonly string[]): Promise<Record<string, number>> {
  if (submissionIds.length === 0) return {};
  requireSupabase();
  const counts: Record<string, number> = {};
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < submissionIds.length) {
      const index = nextIndex++;
      const id = submissionIds[index];
      counts[id] = (await getDeveloperGameEngagementSummary(id)).likesCount;
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, submissionIds.length) }, () => worker()));
  return counts;
}

export async function listDeveloperGameComments(
  submissionId: string,
  offset: number,
  sort: 'newest' | 'top',
): Promise<DeveloperGameCommentPage> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_developer_game_comments_public', {
    target_submission_id: submissionId,
    target_offset: offset,
    target_limit: 10,
    target_sort: sort,
  });
  if (error) throw error;
  return {
    total_count: Number(data?.total_count ?? 0),
    root_count: Number(data?.root_count ?? 0),
    comments: (data?.comments ?? []) as DeveloperGameComment[],
  };
}

export async function addDeveloperGameComment(
  submissionId: string,
  userId: string,
  content: string,
  parentId: string | null = null,
): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length > 500) throw new Error('Comment must be between 1 and 500 characters.');
  const client = requireSupabase();
  const { error } = await client.from('developer_game_comments').insert({
    game_submission_id: submissionId,
    user_id: userId,
    parent_id: parentId,
    content: trimmed,
  });
  if (error) throw error;
}

export async function updateDeveloperGameComment(commentId: string, content: string): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length > 500) throw new Error('Comment must be between 1 and 500 characters.');
  const { error } = await requireSupabase()
    .from('developer_game_comments')
    .update({ content: trimmed })
    .eq('id', commentId);
  if (error) throw error;
}

export async function deleteDeveloperGameComment(commentId: string): Promise<void> {
  const { error } = await requireSupabase().from('developer_game_comments').delete().eq('id', commentId);
  if (error) throw error;
}

export async function toggleDeveloperCommentLike(commentId: string): Promise<{
  likesCount: number;
  liked: boolean;
}> {
  const { data, error } = await requireSupabase().rpc('toggle_developer_comment_like', {
    target_comment_id: commentId,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return { likesCount: Number(row?.likes_count ?? 0), liked: row?.liked_by_viewer === true };
}

export async function reportDeveloperGameComment(
  commentId: string,
  reporterId: string,
  reason: string,
): Promise<void> {
  const trimmed = reason.trim();
  if (trimmed.length < 3 || trimmed.length > 500) throw new Error('Report reason must be between 3 and 500 characters.');
  const { error } = await requireSupabase().from('developer_game_comment_reports').insert({
    comment_id: commentId,
    reporter_id: reporterId,
    reason: trimmed,
  });
  if (error) throw error;
}

export type DeveloperGameIdentity = Pick<
  DeveloperPublishedGame,
  'id' | 'profile_username' | 'profile_display_name' | 'platform'
>;