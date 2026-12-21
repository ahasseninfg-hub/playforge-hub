import type { AdminScopeKey } from '../types';
import { dataProvider } from './dataProvider';
import { supabase } from './supabaseClient';

export type AdminAuditSection = 'web_games' | 'pc_games' | 'mobile_games' | 'ai_offers' | 'ai_news' | 'radar_bot' | 'complaints' | 'announcements' | 'team' | 'settings';
export type AdminAuditAction = 'create' | 'update' | 'delete' | 'hide' | 'unhide' | 'feature' | 'unfeature' | 'pin' | 'unpin' | 'resolve' | 'broadcast' | 'permissions_update';

export interface AdminActivityLog {
  id: string;
  actor_user_id: string | null;
  actor_email: string;
  actor_name: string | null;
  actor_role: 'owner' | 'moderator';
  section: AdminAuditSection;
  action: AdminAuditAction;
  target_id: string | null;
  target_title: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminActivityInput {
  section: AdminAuditSection;
  action: AdminAuditAction;
  targetId?: string | null;
  targetTitle: string;
  details?: Record<string, unknown>;
}

export function isAdminAuditOwner(access: { isOwner: boolean }): boolean {
  return access.isOwner;
}

export async function logAdminActivity(input: AdminActivityInput): Promise<boolean> {
  try {
    if (!supabase) return false;
    const { error } = await supabase.rpc('log_admin_activity', {
      p_section: input.section,
      p_action: input.action,
      p_target_id: input.targetId ?? null,
      p_target_title: input.targetTitle.slice(0, 200),
      p_details: input.details ?? {},
    });
    return !error;
  } catch {
    return false;
  }
}

export async function listAdminActivityLogs(): Promise<{ rows: AdminActivityLog[]; migrationMissing: boolean }> {
  const access = await dataProvider.getAdminAccess();
  if (!isAdminAuditOwner(access)) throw new Error('The activity log is available only to the primary owner.');
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(2000);
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205' || /admin_activity_logs/i.test(error.message)) {
      return { rows: [], migrationMissing: true };
    }
    throw error;
  }
  return { rows: (data ?? []) as AdminActivityLog[], migrationMissing: false };
}

export function canViewAdminSection(scopes: Record<AdminScopeKey, boolean>, scope: AdminScopeKey): boolean {
  return scopes[scope] === true;
}