import type { DeveloperRightsRpcPayload } from '../utils/developerRights';
import { supabase } from './supabaseClient';

export async function submitDeveloperRightsRequest(payload: DeveloperRightsRpcPayload): Promise<void> {
  if (!supabase) throw new Error('Developer Rights requests are unavailable until Supabase is configured.');
  const { error } = await supabase.rpc('submit_developer_rights_request', payload);
  if (error) throw error;
}