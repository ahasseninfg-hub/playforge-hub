import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_featured_promotion_requests.sql', 'utf8');
const liveMetadataMigration = readFileSync('supabase/migrations/sync_featured_and_developer_games_live_metadata.sql', 'utf8');

describe('featured promotion requests migration', () => {
  it('adds badge support without destructive schema changes and retains live metadata RPCs', () => {
    expect(migration).toMatch(/add column if not exists badge_type text not null default 'editorial'/i);
    expect(migration).toMatch(/badge_type in \('editorial', 'sponsored', 'featured'\)/i);
    expect(migration).toMatch(/developer_published_game_cards/i);
    expect(migration).toMatch(/pfh=/i);
    expect(migration).toMatch(/grant select on table public\.featured_developer_games to service_role/i);
    expect(migration).toMatch(/join public\.developer_published_game_cards as game on game\.id = slot\.submission_id/i);
    expect(migration).toMatch(/left join public\.developer_published_game_cards as game on game\.id = slot\.submission_id/i);
    expect(migration.match(/drop function if exists/gi)).toHaveLength(2);
    const activeRpc = migration.split('create function public.get_active_featured_developer_games()')[1]?.split('drop function if exists public.get_featured_developer_games_admin()')[0] ?? '';
    expect(activeRpc).toContain('badge_type');
    expect(activeRpc).not.toMatch(/contact_email|user_id/i);
    expect(liveMetadataMigration).toMatch(/where submission\.status = 'approved'/i);
    expect(liveMetadataMigration).toMatch(/greatest\(submission\.updated_at, coalesce\(live_game\.updated_at/i);
    expect(liveMetadataMigration).toMatch(/security_barrier = true/i);
    expect(migration).not.toMatch(/drop\s+(table|column)/i);
  });

  it('creates private requests and validates submissions through a rate-limited SECURITY DEFINER RPC', () => {
    expect(migration).toMatch(/create table if not exists public\.featured_promotion_requests/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/revoke all on public\.featured_promotion_requests from public, anon, authenticated/i);
    expect(migration).not.toMatch(/grant\s+select\s+on\s+public\.featured_promotion_requests\s+to\s+(anon|authenticated)/i);
    expect(migration).toMatch(/function public\.submit_featured_promotion_request/i);
    expect(migration).toMatch(/security definer/i);
    expect(migration).toMatch(/auth\.uid\(\)/i);
    expect(migration).toMatch(/language, status\s*\) values[\s\S]*'new'/i);
    expect(migration).toMatch(/interval '10 minutes'/i);
    expect(migration).toMatch(/game_url/i);
    expect(migration).toMatch(/contact_value/i);
    expect(migration).toMatch(/grant execute on function public\.submit_featured_promotion_request[\s\S]*to anon, authenticated/i);
    expect(migration).toMatch(/status = 'approved'/i);
    expect(migration).toMatch(/game_url\) = lower\(v_game_url\)/i);
    expect(migration).toMatch(/contact_value\) = lower\(v_contact_value\)/i);
  });

  it('limits request listing and updates to authorized featured-game admins', () => {
    expect(migration).toMatch(/function public\.get_featured_promotion_requests_admin/i);
    expect(migration).toMatch(/function public\.update_featured_promotion_request_admin/i);
    expect(migration).toMatch(/public\.is_platform_owner\(\) or public\.has_admin_scope\('manage_featured_games'\)/i);
    expect(migration).toMatch(/target_status is null or target_status not in \('new', 'reviewing', 'accepted', 'declined'\)/i);
    expect(migration).toMatch(/grant execute on function public\.get_featured_promotion_requests_admin[\s\S]*to authenticated/i);
    expect(migration).toMatch(/grant execute on function public\.update_featured_promotion_request_admin[\s\S]*to authenticated/i);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });
});