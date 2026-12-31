import { supabase } from './supabaseClient';
import type { FeaturedSlotDailyStat } from '../utils/featuredSlotAnalytics';

export class FeaturedSlotAnalyticsLoadError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'FeaturedSlotAnalyticsLoadError';
  }
}

export async function listFeaturedSlotAnalytics(input: { from: string | null; to: string }): Promise<FeaturedSlotDailyStat[]> {
  if (!supabase) throw new FeaturedSlotAnalyticsLoadError('SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
  const rows: FeaturedSlotDailyStat[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase.from('featured_slot_stats_daily')
      .select('stat_date,slot_index,submission_id,game_slug,game_title,platform,device_type,locale,clicks,impressions,last_event_at')
      .lte('stat_date', input.to)
      .order('stat_date', { ascending: true })
      .order('slot_index', { ascending: true })
      .order('game_slug', { ascending: true })
      .order('submission_id', { ascending: true })
      .order('device_type', { ascending: true })
      .order('locale', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (input.from) query = query.gte('stat_date', input.from);
    const { data, error } = await query;
    if (error) throw new FeaturedSlotAnalyticsLoadError(error.code ?? 'ANALYTICS_QUERY_FAILED', error.message);
    const page = (data ?? []) as FeaturedSlotDailyStat[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function isFeaturedSlotAnalyticsMigrationMissing(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; message?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code : '';
  const message = typeof candidate.message === 'string' ? candidate.message : '';
  return ['PGRST205', '42P01', '42703'].includes(code)
    || /featured_slot_stats_daily.*(not found|does not exist|schema cache)|(?:table|relation).*featured_slot_stats_daily.*(?:missing|not found|does not exist)/i.test(message);
}