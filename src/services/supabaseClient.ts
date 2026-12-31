import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeSupabaseBaseUrl } from '../utils/supabaseUrl';

const supabaseUrl = normalizeSupabaseBaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY
) as string | undefined;

const isConfigured =
  Boolean(supabaseUrl && supabaseUrl.trim().length > 0 && !supabaseUrl.includes('your-project-id')) &&
  Boolean(supabaseKey && supabaseKey.trim().length > 0 && !supabaseKey.includes('your-public-anon-key'));

export const supabasePublicConfig = isConfigured
  ? { url: supabaseUrl!, anonKey: supabaseKey!.trim() }
  : null;

export const supabase: SupabaseClient | null = isConfigured
  ? createClient(supabaseUrl!, supabaseKey!.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export const isSupabaseConfigured = Boolean(supabase);
