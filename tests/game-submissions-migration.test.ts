import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/fix_game_submissions_rls_and_insert.sql', 'utf8');

describe('game submissions RLS repair migration', () => {
  it('grants authenticated insert and review access without granting anon table reads', () => {
    expect(migration).toMatch(/grant select, insert, update on public\.game_submissions to authenticated/i);
    expect(migration).toMatch(/grant select on public\.developer_published_games to anon, authenticated/i);
    expect(migration).not.toMatch(/grant\s+select[^;]*public\.game_submissions\s+to\s+anon/i);
  });

  it('keeps the anti-spam trigger security-definer and uses a fixed search path', () => {
    expect(migration).toMatch(/create or replace function public\.guard_game_submission\(\)[\s\S]*?security definer\s+set search_path = public, pg_temp/i);
    expect(migration).toMatch(/pg_advisory_xact_lock[\s\S]*?active_pending_count >= 5/i);
  });

  it('aligns owner and platform moderator reads/updates with granular scopes', () => {
    expect(migration).toMatch(/auth\.uid\(\) = user_id[\s\S]*?public\.is_platform_owner\(\)[\s\S]*?public\.has_admin_scope\('manage_pc_games'\)[\s\S]*?public\.has_admin_scope\('manage_mobile_games'\)[\s\S]*?public\.has_admin_scope\('manage_web_games'\)/i);
    expect(migration).toMatch(/for insert to authenticated\s+with check \(auth\.uid\(\) = user_id and status = 'pending'\)/i);
    expect(migration).toMatch(/notify pgrst, 'reload schema'/i);
    expect(migration).not.toMatch(/drop\s+table/i);
  });
});