import type { DeveloperPublishedGame, GameSubmission, GameSubmissionPlatform } from '../types';
import { compressImageToWebP } from '../utils/imageCompressor';
import { supabase } from './supabaseClient';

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

export async function submitGameSubmission(input: NewGameSubmission): Promise<GameSubmission> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').insert({ ...input, status: 'pending' }).select('*').single();
  if (error) throw error;
  return data as GameSubmission;
}

export async function listMyGameSubmissions(userId: string): Promise<GameSubmission[]> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as GameSubmission[];
}

export async function listDeveloperPublishedGames(userId?: string): Promise<DeveloperPublishedGame[]> {
  const client = requireSupabase();
  let query = client.from('developer_published_games').select('*').order('created_at', { ascending: false });
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as DeveloperPublishedGame[];
}

export async function listGameSubmissionsForReview(): Promise<GameSubmission[]> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as GameSubmission[];
}

export async function updateGameSubmission(
  submissionId: string,
  updates: Partial<Pick<GameSubmission, 'developer_name' | 'platform' | 'title' | 'description' | 'genre' | 'tags' | 'game_url' | 'cover_image_url' | 'platform_meta' | 'status' | 'review_note' | 'reviewed_by' | 'reviewed_at' | 'published_game_id' | 'published_route' | 'email_notification_status'>>,
): Promise<GameSubmission> {
  const client = requireSupabase();
  const { data, error } = await client.from('game_submissions').update(updates).eq('id', submissionId).select('*').single();
  if (error) throw error;
  return data as GameSubmission;
}

export async function countPublishedDeveloperGames(userId: string): Promise<number> {
  const client = requireSupabase();
  const { count, error } = await client.from('developer_published_games').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) throw error;
  return count ?? 0;
}

export function getSubmissionRoute(platform: GameSubmissionPlatform, slug: string): string {
  if (platform === 'pc') return `/pc-game/${encodeURIComponent(slug)}`;
  if (platform === 'mobile') return `/mobile-games/${encodeURIComponent(slug)}`;
  return `/game/${encodeURIComponent(slug)}`;
}