import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_developer_rights_decision_workflows.sql', 'utf8');

describe('Developer Rights decision workflow migration', () => {
  it('adds final ticket states and resolution audit/email metadata idempotently', () => {
    expect(migration).toMatch(/add column if not exists resolution_action text/i);
    expect(migration).toMatch(/add column if not exists resolution_game_title text/i);
    expect(migration).toMatch(/add column if not exists resolution_email_status text/i);
    expect(migration).toMatch(/check \(status in \('new', 'processed', 'resolved', 'rejected'\)\)/i);
  });

  it('secures all decisions with support inbox authorization and validates the transfer target', () => {
    for (const functionName of ['approve_developer_rights_claim', 'approve_developer_rights_removal', 'reject_developer_rights_request']) {
      const start = migration.indexOf(`function public.${functionName}`);
      const end = migration.indexOf('$$;', start);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(migration.slice(start, end)).toMatch(/public\.can_access_support_tickets\(\)/i);
    }
    expect(migration).toMatch(/from public\.profiles profile[\s\S]*?lower\(profile\.username\) = target_username/i);
    expect(migration).toMatch(/new\.user_id is distinct from old\.user_id[\s\S]*?public\.can_access_support_tickets\(\)[\s\S]*?to_jsonb\(new\) - 'user_id' - 'updated_at'/i);
  });

  it('removes the linked published catalog row and appends rejection and resolution records', () => {
    expect(migration).toMatch(/delete from public\.managed_games managed[\s\S]*?payload ->> 'developerSubmissionId' = submission\.id::text/i);
    expect(migration).toMatch(/delete from public\.game_submissions where id = submission\.id/i);
    expect(migration).toMatch(/status = 'rejected'[\s\S]*?resolution_action = 'reject'[\s\S]*?details = left\(details,/i);
    expect(migration).toContain('Resolution: the Developer Rights request was rejected.');
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });
});