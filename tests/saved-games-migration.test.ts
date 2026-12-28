import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/fix_saved_games.sql', 'utf8');

describe('saved games migration', () => {
  it('creates a cross-catalog store with safe slug formats and owner-only RLS', () => {
    expect(migration).toMatch(/create table if not exists public\.saved_games/i);
    expect(migration).toMatch(/catalog in \('web_arcade', 'pc_official', 'mobile_official'\)/i);
    expect(migration).toMatch(/game_slug ~ '\^\[a-z0-9\._-\]\+\$'/i);
    expect(migration).toMatch(/unique \(user_id, catalog, game_slug\)/i);
    expect(migration).toMatch(/alter table public\.saved_games enable row level security/i);
    expect(migration).toMatch(/revoke all on public\.saved_games from public, anon, authenticated/i);
    expect(migration.match(/auth\.uid\(\) = user_id/g)).toHaveLength(4);
    expect(migration).toMatch(/grant select, insert, delete on public\.saved_games to authenticated/i);
  });

  it('backfills legacy Web bookmarks and removes public visibility without dropping data', () => {
    expect(migration).toMatch(/from public\.game_bookmarks as bookmark[\s\S]*join public\.external_games as game on game\.id = bookmark\.external_game_id/i);
    expect(migration).toMatch(/on conflict \(user_id, catalog, game_slug\) do nothing/i);
    expect(migration).toMatch(/drop policy if exists "Bookmarks are publicly readable"/i);
    expect(migration).toMatch(/create policy "Users can read own bookmarks"[\s\S]*using \(auth\.uid\(\) = user_id\)/i);
    expect(migration).toMatch(/revoke select on public\.game_bookmarks from anon/i);
    expect(migration).not.toMatch(/drop table|drop column/i);
    expect(migration.trim().endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });
});