import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_developer_rights_requests.sql', 'utf8');

describe('Developer Rights inbox migration', () => {
  it('validates guests server-side and inserts into the existing complaint inbox with a cooldown', () => {
    expect(migration).toMatch(/create or replace function public\.submit_developer_rights_request[\s\S]*?security definer/i);
    expect(migration).toMatch(/p_honeypot text[\s\S]*?Invalid request/i);
    expect(migration).toMatch(/ownership_proof\) not between 5 and 1000/i);
    expect(migration).toMatch(/ticket\.created_at > now\(\) - interval '10 minutes'/i);
    expect(migration).toMatch(/insert into public\.support_tickets \(name, email, ticket_type, details\)[\s\S]*?'complaint'/i);
    expect(migration).toMatch(/\[Developer Rights - Claim\][\s\S]*?Game Name\/URL:[\s\S]*?PlayForge Hub Page URL:[\s\S]*?Submission ID:[\s\S]*?Requested Action:[\s\S]*?Official Contact Email:[\s\S]*?Ownership Proof:/i);
  });

  it('routes Developer Rights inserts through the validated RPC while preserving inbox read/update/delete rules', () => {
    expect(migration).toMatch(/grant execute on function public\.submit_developer_rights_request\([^;]+ to anon, authenticated/i);
    expect(migration).toMatch(/notify pgrst, 'reload schema'/i);
    expect(migration).toMatch(/create policy "Public can submit support tickets"[\s\S]*?for insert to anon, authenticated/i);
    expect(migration).toContain(String.raw`details !~* '^\[(developer rights|حقوق المطورين)'`);
    expect(migration).not.toMatch(/create table|drop table|create policy[^;]*for (select|update|delete)|drop policy[^;]*for (select|update|delete)/i);
    expect(migration).not.toMatch(/grant\s+(select|update|delete)[^;]*support_tickets/i);
  });
});