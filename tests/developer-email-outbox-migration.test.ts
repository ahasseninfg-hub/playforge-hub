import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_developer_email_outbox.sql', 'utf8');

describe('developer email outbox migration', () => {
  it('registers the new scope without assigning it to existing admin rows', () => {
    expect(migration).toMatch(/'manage_featured_games', 'send_developer_emails'/i);
    expect(migration).toMatch(/when 'send_developer_emails' then false/i);
    expect(migration).not.toMatch(/update\s+public\.admin_users/i);
  });

  it('creates a private append-only service-role outbox with bounded audit fields', () => {
    expect(migration).toMatch(/create table if not exists public\.developer_email_logs/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/revoke all on public\.developer_email_logs from public, anon, authenticated/i);
    expect(migration).toMatch(/grant select, insert on public\.developer_email_logs to service_role/i);
    expect(migration).toMatch(/revoke update, delete, truncate on public\.developer_email_logs from service_role/i);
    expect(migration).toMatch(/source_type in \('submission', 'promotion_request', 'manual'\)/i);
    expect(migration).toMatch(/template_key in \('spotlight_invite', 'promotion_followup', 'developer_update', 'custom'\)/i);
    expect(migration).toMatch(/status in \('sent', 'failed'\)/i);
    expect(migration).toMatch(/char_length\(error_summary\) <= 500/i);
    expect(migration).not.toMatch(/grant\s+(select|all).*developer_email_logs.*to\s+(anon|authenticated)/i);
    expect(migration).not.toMatch(/drop\s+(table|column)/i);
  });

  it('scope-checks recipient and log RPCs and excludes non-email promotion contacts', () => {
    expect(migration.match(/public\.is_platform_owner\(\) or public\.has_admin_scope\('send_developer_emails'\)/gi)).toHaveLength(2);
    expect(migration).toMatch(/request\.contact_channel = 'email'/i);
    expect(migration).toMatch(/request\.contact_value/i);
    expect(migration).toMatch(/profile\.display_name/i);
    expect(migration).toMatch(/profile\.username/i);
    expect(migration).toMatch(/request\.game_title/i);
    expect(migration).toMatch(/submission\.contact_email/i);
    expect(migration).toMatch(/submission\.developer_name/i);
    expect(migration).toMatch(/submission\.published_route/i);
    expect(migration).toMatch(/p_status not in \('sent', 'failed'\)/i);
    expect(migration).toMatch(/v_limit\.request_count >= 20/i);
    expect(migration).toMatch(/greatest\(1, least\(coalesce\(p_limit, 50\), 200\)\)/i);
    expect(migration).toMatch(/revoke all on function public\.get_email_composer_recipients_admin\(\) from public, anon/i);
    expect(migration).toMatch(/grant execute on function public\.get_developer_email_logs_admin\(integer, text\) to authenticated/i);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });

  it('does not expose raw email-log table access or add an incoming inbox', () => {
    expect(migration).not.toMatch(/create table if not exists public\.developer_email_inbox/i);
    expect(migration).not.toMatch(/create policy[^;]*developer_email_logs/i);
    expect(readFileSync('api/game-submission-notify.ts', 'utf8')).toMatch(/reply_to:\s*'playforgehub@playforgehub\.me'/i);
  });
});