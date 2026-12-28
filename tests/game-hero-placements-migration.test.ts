import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_game_hero_placements.sql', 'utf8');
const scopeMigration = readFileSync('supabase/migrations/add_manage_hero_placements_scope.sql', 'utf8');

describe('game hero placements migration', () => {
  it('adds two independent placements with explicit ordering and public read-only access', () => {
    expect(migration).toMatch(/create table if not exists public\.game_hero_placements/i);
    expect(migration).toMatch(/primary key \(catalog, slug, placement\)/i);
    expect(migration).toMatch(/placement in \('homepage', 'section'\)/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/grant select \(catalog, slug, placement, display_order\)[\s\S]*to anon, authenticated/i);
    expect(migration).toMatch(/create trigger clear_deleted_game_hero_placements_trigger[\s\S]*after delete on public\.managed_games/i);
    expect(migration).toMatch(/create policy "Public can read game hero placements"[\s\S]*using \(true\)/i);
    expect(migration).toMatch(/revoke all on public\.game_hero_placements from public, anon, authenticated/i);
  });

  it('requires the distinct homepage or section admin scopes and has no public write grant', () => {
    expect(migration).toMatch(/security definer[\s\S]*set search_path = public, pg_temp/i);
    expect(migration).toMatch(/when p_placement = 'homepage' then 'manage_featured_games'/i);
    expect(migration).toMatch(/when p_catalog = 'web_arcade' then 'manage_web_games'/i);
    expect(migration).toMatch(/when p_catalog = 'pc_official' then 'manage_pc_games'/i);
    expect(migration).toMatch(/else 'manage_mobile_games'/i);
    expect(migration).toMatch(/public\.is_platform_owner\(\) or public\.has_admin_scope\(placement_scope\)/i);
    expect(migration).toMatch(/revoke all on function public\.set_game_hero_placement[\s\S]*grant execute[\s\S]*to authenticated/i);
    expect(migration).not.toMatch(/drop table|drop column/i);
    expect(migration.trim().endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });

  it('registers the standalone Hero scope and allows it in the server-side placement RPC', () => {
    expect(scopeMigration).toMatch(/'manage_hero_placements'\s*,\s*'send_developer_emails'/i);
    expect(scopeMigration).toMatch(/when 'manage_hero_placements' then false/i);
    expect(scopeMigration).toMatch(/public\.has_admin_scope\('manage_hero_placements'\)[\s\S]*public\.has_admin_scope\(placement_scope\)/i);
    expect(scopeMigration).toMatch(/revoke all on function public\.set_game_hero_placement[\s\S]*grant execute[\s\S]*to authenticated/i);
    expect(scopeMigration).not.toMatch(/drop table|drop column/i);
    expect(scopeMigration.trim().endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });
});