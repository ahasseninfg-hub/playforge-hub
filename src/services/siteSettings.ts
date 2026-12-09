import type { SiteSetting } from '../types';
import { supabase } from './supabaseClient';

export async function listSiteSettings(): Promise<SiteSetting[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('site_settings').select('key, value');
  if (error) throw error;
  return (data ?? []) as SiteSetting[];
}
