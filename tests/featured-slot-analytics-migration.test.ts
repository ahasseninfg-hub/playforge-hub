import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_featured_slot_analytics.sql', 'utf8');

describe('featured slot analytics migration', () => {
  it('creates a compact daily snapshot table without collecting visitor identifiers', () => {
    expect(migration).toMatch(/create table if not exists public\.featured_slot_stats_daily/i);
    expect(migration).toMatch(/primary key \(stat_date, slot_index, game_slug, submission_id, device_type, locale\)/i);
    expect(migration).toContain("game_slug ~ '^[a-z0-9._%-]+$'");
    expect(migration).toMatch(/clicks integer not null default 0/i);
    expect(migration).toMatch(/impressions integer not null default 0/i);
    expect(migration).toMatch(/last_event_at timestamptz not null default now\(\)/i);
    expect(migration).not.toMatch(/\b(ip_address|email|user_agent|user_id|cookie|fingerprint)\b/i);
    expect(migration).not.toMatch(/drop\s+(table|column)|delete\s+from/i);
  });

  it('restricts reads to featured-game admins and grants no raw write access', () => {
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/grant select on public\.featured_slot_stats_daily to authenticated/i);
    expect(migration).toMatch(/\(select auth\.uid\(\)\) is not null/i);
    expect(migration).toMatch(/public\.is_platform_owner\(\) or public\.has_admin_scope\('manage_featured_games'\)/i);
    expect(migration).not.toMatch(/grant\s+(insert|update|delete).*featured_slot_stats_daily\s+to\s+anon/i);
  });

  it('validates event bounds and uses an atomic rotation-safe daily upsert', () => {
    const start = migration.indexOf('function public.track_featured_slot_event');
    const end = migration.indexOf('$$;', start);
    const rpc = migration.slice(start, end);
    expect(rpc).toMatch(/security definer/i);
    expect(rpc).toMatch(/set search_path = public/i);
    expect(rpc).toMatch(/p_slot_index not between 1 and 5/i);
    expect(rpc).toMatch(/p_event_type not in \('click', 'impression'\)/i);
    expect(rpc).toMatch(/p_device_type not in \('mobile', 'desktop'\)/i);
    expect(rpc).toMatch(/p_locale not in \('ar', 'en'\)/i);
    expect(rpc).toMatch(/on conflict \(stat_date, slot_index, game_slug, submission_id, device_type, locale\)\s+do update set/i);
    expect(rpc).toMatch(/featured_slot_stats_daily\.clicks \+ excluded\.clicks/i);
    expect(rpc).not.toMatch(/featured_developer_games/i);
    expect(migration).toMatch(/grant execute on function public\.track_featured_slot_event\([^;]+ to anon, authenticated/i);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });
});