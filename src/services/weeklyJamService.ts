import { supabase } from './supabaseClient';
import type { WeeklyJam, WeeklyJamStatus } from '../types';

export interface WeeklyJamEntry {
  id: string;
  slug: string;
  creator_id: string;
  creator_name: string;
  title: string;
  description: string;
  genre: string;
  art_style: string;
  game_language: 'ar' | 'en';
  cover_image: string;
  tags: string[];
  plays_count: number;
  likes_count: number;
  player_mode: 'single' | 'local_2p';
  jam_score: number;
  real_likes: number;
  distinct_players: number;
  valid_remixes: number;
}

export interface WeeklyJamArchiveItem {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  starts_at: string;
  ends_at: string;
  winner_slugs: string[];
}

export interface WeeklyJamSpotlight {
  jam: WeeklyJam | null;
  entries: WeeklyJamEntry[];
  top_three: WeeklyJamEntry[];
  past_jams: WeeklyJamArchiveItem[];
}

export type WeeklyJamSaveInput = Omit<WeeklyJam, 'created_at' | 'created_by' | 'finalized_at' | 'winner_slugs'> & {
  winner_slugs?: string[];
  finalized_at?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function normalizeJam(value: unknown): WeeklyJam | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.slug !== 'string') return null;
  const status = value.status;
  if (status !== 'upcoming' && status !== 'active' && status !== 'completed') return null;
  return {
    id: value.id,
    slug: value.slug,
    title_ar: stringValue(value.title_ar),
    title_en: stringValue(value.title_en),
    theme_ar: stringValue(value.theme_ar),
    theme_en: stringValue(value.theme_en),
    rules_ar: stringValue(value.rules_ar),
    rules_en: stringValue(value.rules_en),
    starts_at: stringValue(value.starts_at),
    ends_at: stringValue(value.ends_at),
    status: status as WeeklyJamStatus,
    winner_slugs: Array.isArray(value.winner_slugs) ? value.winner_slugs.filter((slug): slug is string => typeof slug === 'string') : [],
    finalized_at: typeof value.finalized_at === 'string' ? value.finalized_at : null,
    created_by: typeof value.created_by === 'string' ? value.created_by : null,
    created_at: typeof value.created_at === 'string' ? value.created_at : undefined,
  };
}

function normalizeEntry(value: unknown): WeeklyJamEntry | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.slug !== 'string') return null;
  return {
    id: value.id,
    slug: value.slug,
    creator_id: stringValue(value.creator_id),
    creator_name: stringValue(value.creator_name, 'Creator'),
    title: stringValue(value.title, value.slug),
    description: stringValue(value.description),
    genre: stringValue(value.genre, 'Arcade'),
    art_style: stringValue(value.art_style, 'Neon Cyberpunk'),
    game_language: value.game_language === 'ar' ? 'ar' : 'en',
    cover_image: stringValue(value.cover_image),
    tags: Array.isArray(value.tags) ? value.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    plays_count: numberValue(value.plays_count),
    likes_count: numberValue(value.likes_count),
    player_mode: value.player_mode === 'local_2p' ? 'local_2p' : 'single',
    jam_score: numberValue(value.jam_score),
    real_likes: numberValue(value.real_likes),
    distinct_players: numberValue(value.distinct_players),
    valid_remixes: numberValue(value.valid_remixes),
  };
}

function normalizeArchiveItem(value: unknown): WeeklyJamArchiveItem | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.slug !== 'string') return null;
  return {
    id: value.id,
    slug: value.slug,
    title_ar: stringValue(value.title_ar),
    title_en: stringValue(value.title_en),
    starts_at: stringValue(value.starts_at),
    ends_at: stringValue(value.ends_at),
    winner_slugs: Array.isArray(value.winner_slugs) ? value.winner_slugs.filter((slug): slug is string => typeof slug === 'string') : [],
  };
}

export async function fetchWeeklyJamSpotlight(jamSlug?: string | null): Promise<WeeklyJamSpotlight> {
  if (!supabase) return { jam: null, entries: [], top_three: [], past_jams: [] };
  const { data, error } = await supabase.rpc('get_weekly_jam_spotlight', { p_jam_slug: jamSlug || null });
  if (error) throw new Error('Weekly Jam data is temporarily unavailable.');
  const result = Array.isArray(data) ? data[0] : data;
  if (!isRecord(result)) return { jam: null, entries: [], top_three: [], past_jams: [] };
  const normalizeEntries = (value: unknown) => Array.isArray(value)
    ? value.map(normalizeEntry).filter((entry): entry is WeeklyJamEntry => entry !== null)
    : [];
  return {
    jam: normalizeJam(result.jam),
    entries: normalizeEntries(result.entries),
    top_three: normalizeEntries(result.top_three),
    past_jams: Array.isArray(result.past_jams)
      ? result.past_jams.map(normalizeArchiveItem).filter((item): item is WeeklyJamArchiveItem => item !== null)
      : [],
  };
}

export async function listWeeklyJamsForAdmin(): Promise<WeeklyJam[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('weekly_jams').select('*').order('starts_at', { ascending: false });
  if (error) throw new Error('Could not load Weekly Jams.');
  return (data ?? []).map(normalizeJam).filter((jam): jam is WeeklyJam => jam !== null);
}

export async function saveWeeklyJam(input: WeeklyJamSaveInput): Promise<WeeklyJam> {
  if (!supabase) throw new Error('Weekly Jam management requires Supabase.');
  const { data, error } = await supabase.rpc('save_weekly_jam', { p_jam: input });
  if (error) throw new Error(error.message || 'Could not save this Weekly Jam.');
  const jam = normalizeJam(Array.isArray(data) ? data[0] : data);
  if (!jam) throw new Error('The saved Weekly Jam response was invalid.');
  return jam;
}

export async function finalizeWeeklyJam(jamId: string): Promise<{ winner_slugs: string[]; awarded_creators: number }> {
  if (!supabase) throw new Error('Weekly Jam management requires Supabase.');
  const { data, error } = await supabase.rpc('finalize_weekly_jam', { p_jam_id: jamId });
  if (error) throw new Error(error.message || 'Could not finalize this Weekly Jam.');
  const result = Array.isArray(data) ? data[0] : data;
  if (!isRecord(result)) throw new Error('The finalization response was invalid.');
  return {
    winner_slugs: Array.isArray(result.winner_slugs) ? result.winner_slugs.filter((slug): slug is string => typeof slug === 'string') : [],
    awarded_creators: numberValue(result.awarded_creators),
  };
}