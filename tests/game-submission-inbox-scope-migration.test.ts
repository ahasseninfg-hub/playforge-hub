import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_game_submission_inbox_scope.sql', 'utf8');

describe('game submission inbox scope migration', () => {
  it('registers the dedicated scope and permits it to read the complete submissions inbox', () => {
    expect(migration).toMatch(/'manage_game_submissions'/i);
    expect(migration).toMatch(/create policy "Developers and authorized moderators can read submissions"[\s\S]*?for select[\s\S]*?public\.has_admin_scope\('manage_game_submissions'\)/i);
  });

  it('does not grant the inbox-only scope permission to update submissions', () => {
    expect(migration).not.toMatch(/create policy[^;]*for update[^;]*manage_game_submissions/i);
    expect(migration).not.toMatch(/grant\s+update[^;]*manage_game_submissions/i);
  });
});