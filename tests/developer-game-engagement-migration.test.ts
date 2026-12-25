import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_developer_game_engagement.sql', 'utf8');

describe('developer game engagement migration', () => {
  it('enforces one game like per authenticated user and keeps raw likes private', () => {
    expect(migration).toMatch(/create table if not exists public\.developer_game_likes[\s\S]*?primary key \(game_submission_id, user_id\)/i);
    expect(migration).toMatch(/create policy "Users can like approved developer games"[\s\S]*?for insert to authenticated[\s\S]*?auth\.uid\(\) = user_id[\s\S]*?developer_published_games submission/i);
    expect(migration).not.toMatch(/grant\s+select\s+on public\.developer_game_likes to anon/i);
    expect(migration).toMatch(/get_developer_total_game_likes[\s\S]*?count\(\*\)::bigint[\s\S]*?submission\.user_id = target_user_id and submission\.status = 'approved'/i);
  });

  it('restricts comments to approved games and hides moderated comments from public reads', () => {
    expect(migration).toMatch(/create table if not exists public\.developer_game_comments[\s\S]*?parent_id uuid references public\.developer_game_comments\(id\)[\s\S]*?is_hidden boolean not null default false/i);
    expect(migration).toMatch(/for select to anon, authenticated[\s\S]*?is_hidden = false[\s\S]*?public\.developer_published_games submission/i);
    expect(migration).toMatch(/for select to anon, authenticated[\s\S]*?developer_published_games submission/i);
    expect(migration).toMatch(/create policy "Users can comment on approved developer games"[\s\S]*?for insert to authenticated[\s\S]*?auth\.uid\(\) = user_id[\s\S]*?developer_published_games submission/i);
    expect(migration).toMatch(/parent\.parent_id is null[\s\S]*?Please wait before posting another comment/i);
    expect(migration).toMatch(/new\.created_at := now\(\)/i);
    expect(migration).toMatch(/can_moderate_developer_game_comment[\s\S]*submission\.platform = 'web'[\s\S]*submission\.platform = 'pc'[\s\S]*submission\.platform = 'mobile'/i);
    expect(migration).not.toMatch(/has_admin_scope\('manage_game_submissions'\)/i);
  });

  it('returns paginated plain comment data and exposes aggregate counts through RPCs', () => {
    expect(migration).toMatch(/get_developer_game_comments\([\s\S]*?target_limit integer default 10[\s\S]*?greatest\(1, least\(coalesce\(target_limit, 10\), 10\)\)/i);
    expect(migration).toMatch(/'replies',[\s\S]*?reply\.parent_id = root\.id/i);
    expect(migration).toMatch(/get_developer_game_engagement[\s\S]*?count\(\*\)[\s\S]*?liked_by_viewer/i);
    expect(migration).toMatch(/notify pgrst, 'reload schema'/i);
    expect(migration).not.toMatch(/drop\s+table/i);
  });
});