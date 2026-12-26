import { supabase } from './supabaseClient';
import type {
  FeaturedDeveloperGameAdminSlot,
  FeaturedDeveloperGameCandidate,
  FeaturedDeveloperGameSlot,
} from '../utils/featuredDeveloperGames';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export async function listActiveFeaturedDeveloperGames(): Promise<FeaturedDeveloperGameSlot[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_active_featured_developer_games');
  if (error) throw error;
  return (data ?? []) as FeaturedDeveloperGameSlot[];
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