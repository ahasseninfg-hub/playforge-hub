import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_featured_developer_games.sql', 'utf8');

describe('featured developer games migration', () => {
  it('creates exactly five unique, expiring developer-game slots idempotently', () => {
    expect(migration).toMatch(/create table if not exists public\.featured_developer_games/i);
    expect(migration).toMatch(/slot_number smallint primary key check \(slot_number between 1 and 5\)/i);
    expect(migration).toMatch(/submission_id uuid not null unique references public\.game_submissions\(id\) on delete cascade/i);
    expect(migration).toMatch(/expires_at is null or expires_at > starts_at/i);
  });

  it('restricts slot writes and candidate reads to owner or featured-game moderators', () => {
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/public\.has_admin_scope\('manage_featured_games'\)/i);
    expect(migration).toMatch(/is_approved_featured_game_submission\(submission_id\)/i);
    for (const operation of ['select', 'insert', 'update', 'delete']) {
      expect(migration).toMatch(new RegExp(`for ${operation} to authenticated`, 'i'));
    }
    expect(migration).toMatch(/status = 'approved'/i);
  });

  it('grants only the notification API service role the read access it needs for saved-slot verification', () => {
    expect(migration).toMatch(/grant select on table public\.featured_developer_games to service_role/i);
    expect(migration).not.toMatch(/grant select on table public\.featured_developer_games to anon/i);
  });

  it('exposes only approved active public showcase fields and never returns private submission fields', () => {
    const start = migration.indexOf('function public.get_active_featured_developer_games');
    const end = migration.indexOf('$$;', start);
    expect(start).toBeGreaterThanOrEqual(0);
    const publicRpc = migration.slice(start, end);
    expect(publicRpc).toMatch(/slot\.expires_at is null or slot\.expires_at > now\(\)/i);
    expect(publicRpc).toMatch(/status = 'approved'/i);
    expect(publicRpc).toMatch(/published_route/i);
    expect(publicRpc).not.toMatch(/contact_email|user_id/i);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });
});