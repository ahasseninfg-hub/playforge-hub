import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/sync_featured_and_developer_games_live_metadata.sql', 'utf8');
const featuredMigration = readFileSync('supabase/migrations/add_featured_developer_games.sql', 'utf8');
const serviceWorker = readFileSync('public/sw.js', 'utf8');

function functionBody(name: string): string {
  const start = migration.indexOf(`function public.${name}`);
  const end = migration.indexOf('$$;', start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return migration.slice(start, end);
}

describe('live developer-game metadata migration', () => {
  it('uses the live managed catalog first and falls back to approved submission snapshots', () => {
    const viewStart = migration.indexOf('create or replace view public.developer_published_game_cards');
    const viewEnd = migration.indexOf('grant select on public.developer_published_game_cards', viewStart);
    const view = migration.slice(viewStart, viewEnd);

    expect(view).toMatch(/submission\.status\s*=\s*'approved'/i);
    expect(view).toMatch(/game\.id::text\s*=\s*submission\.published_game_id/i);
    expect(view).toMatch(/payload\s*->>\s*'developerSubmissionId'/i);
    for (const [liveField, snapshotField] of [
      ['title_en', 'title'],
      ['summary_en', 'description'],
      ['genre', 'genre'],
      ['cover_url', 'cover_image_url'],
    ]) {
      expect(view).toMatch(new RegExp(`coalesce\\(nullif\\(btrim\\(live_game\\.${liveField}\\), ''\\), submission\\.${snapshotField}\\)`, 'i'));
    }
    expect(view).toMatch(/live_game\.payload[\s\S]*developer[\s\S]*submission\.developer_name/i);
    expect(view).not.toMatch(/submission\.user_id\s*,|submission\.contact_email|\bas\s+user_id\b/i);
    expect(view).not.toMatch(/\bcontact_email\b|\breview_note\b|\breviewed_by\b/i);
    expect(migration).toMatch(/revoke all on public\.developer_published_games from anon, authenticated/i);
  });

  it('feeds active, admin-slot, and candidate RPCs from the curated live public view', () => {
    for (const name of [
      'get_active_featured_developer_games',
      'get_featured_developer_games_admin',
      'get_approved_featured_developer_game_candidates',
    ]) {
      expect(functionBody(name)).toMatch(/(?:from|join) public\.developer_published_game_cards/i);
    }
    const activeRpc = functionBody('get_active_featured_developer_games');
    expect(activeRpc).toMatch(/slot\.expires_at is null or slot\.expires_at > now\(\)/i);
    expect(activeRpc).toMatch(/slot\.starts_at <= now\(\)/i);
    expect(activeRpc).not.toMatch(/contact_email|user_id/i);
    expect(migration).toMatch(/grant select on table public\.featured_developer_games to service_role/i);
    expect(migration).not.toMatch(/grant select on table public\.featured_developer_games to anon/i);
    expect(featuredMigration).toMatch(/enable row level security/i);
    expect(featuredMigration).toMatch(/for select to authenticated/i);
  });

  it('exposes a developer badge flag on comments instead of exposing the game owner ID', () => {
    const commentsRpc = functionBody('get_developer_game_comments_public');
    expect(commentsRpc).toMatch(/is_game_developer/i);
    expect(commentsRpc).toMatch(/public\.get_developer_game_comments\(/i);
    expect(commentsRpc).not.toMatch(/'owner_user_id'|\bas\s+owner_user_id\b/i);
  });

  it('is idempotent and reloads the PostgREST schema cache', () => {
    expect(migration).toMatch(/create or replace view/i);
    expect(migration).not.toMatch(/\bdrop\s+(table|column)\b/i);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });

  it('keeps Supabase RPCs outside the service worker cache', () => {
    expect(serviceWorker).toContain("url.pathname.startsWith('/api/')");
    expect(serviceWorker).toContain('isSupabaseRequest(url)');
  });
});