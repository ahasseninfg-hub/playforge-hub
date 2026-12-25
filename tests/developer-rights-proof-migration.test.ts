import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_developer_rights_proof_upload.sql', 'utf8');

describe('Developer Rights private proof storage migration', () => {
  it('configures a private, size- and MIME-limited bucket with narrowly scoped object policies', () => {
    expect(migration).toMatch(/insert into storage\.buckets[\s\S]*?'developer-rights-proofs'[\s\S]*?false[\s\S]*?5242880[\s\S]*?image\/png[\s\S]*?image\/jpeg[\s\S]*?image\/webp[\s\S]*?on conflict \(id\) do update/i);
    expect(migration).toMatch(/for insert to anon, authenticated[\s\S]*?bucket_id = 'developer-rights-proofs'[\s\S]*?proofs\/\[0-9a-f\]/i);
    expect(migration).toMatch(/for select to authenticated[\s\S]*?public\.can_access_support_tickets\(\)/i);
    expect(migration).toMatch(/for delete to authenticated[\s\S]*?public\.can_access_support_tickets\(\)/i);
    expect(migration).not.toMatch(/for update[^;]*developer-rights-proofs/i);
    expect(migration).not.toMatch(/for select to anon[^;]*developer-rights-proofs/i);
  });

  it('requires a valid stored proof path in the replacement RPC and formats full PlayForge Hub names', () => {
    expect(migration).toMatch(/add column if not exists proof_image_path text/i);
    expect(migration).toMatch(/proof_image_path is null[\s\S]*?proofs\/\[0-9a-f\]\{8\}/i);
    expect(migration).toMatch(/drop function if exists public\.submit_developer_rights_request\([^;]+\);[\s\S]*?create or replace function public\.submit_developer_rights_request/);
    expect(migration).toMatch(/p_proof_image_path text[\s\S]*?ownership_proof text := nullif[\s\S]*?char_length\(coalesce\(ownership_proof, ''\)\) > 500/i);
    expect(migration).toMatch(/proof_image_path !~[\s\S]*?not exists \([\s\S]*?storage\.objects[\s\S]*?object\.name = proof_image_path[\s\S]*?\) then/i);
    expect(migration).toMatch(/PlayForge Hub Page URL:[\s\S]*?PlayForge Hub Username:/);
    expect(migration).toMatch(/insert into public\.support_tickets \(name, email, ticket_type, details, proof_image_path\)/i);
    expect(migration).toMatch(/grant execute on function public\.submit_developer_rights_request\([^;]+ to anon, authenticated/i);
  });

  it('limits ticket proof cleanup and ticket deletion to authorized support inbox admins', () => {
    expect(migration).toMatch(/grant update \(proof_image_path\) on public\.support_tickets to authenticated/i);
    expect(migration).toMatch(/grant delete on public\.support_tickets to authenticated[\s\S]*?for delete to authenticated[\s\S]*?public\.can_access_support_tickets\(\)/i);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/i);
  });
});