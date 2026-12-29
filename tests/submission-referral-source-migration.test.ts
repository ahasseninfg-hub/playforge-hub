import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/add_submission_referral_source.sql', 'utf8');

describe('submission referral source migration', () => {
  it('adds nullable, constrained referral fields without destructive changes', () => {
    expect(migration).toMatch(/add column if not exists referral_source text/i);
    expect(migration).toMatch(/add column if not exists referral_source_other text/i);
    expect(migration).toMatch(/referral_source is null or referral_source in \('reddit', 'discord', 'itch_io', 'other'\)/i);
    expect(migration).toMatch(/referral_source = 'other'[\s\S]*?char_length\(btrim\(referral_source_other\)\) between 1 and 60[\s\S]*?referral_source_other !~ E'\[\\r\\n\]'/i);
    expect(migration).not.toMatch(/\b(drop\s+table|drop\s+column|delete\s+from)\b/i);
  });

  it('removes direct referral-column reads from authenticated clients and provides a scope-checked admin RPC', () => {
    expect(migration).toMatch(/revoke select, insert, update on public\.game_submissions from public, anon, authenticated/i);
    expect(migration).toMatch(/grant select \([\s\S]*?updated_at\s*\) on public\.game_submissions to authenticated/i);
    expect(migration).toMatch(/grant insert \([\s\S]*?referral_source,\s*referral_source_other\s*\) on public\.game_submissions to authenticated/i);
    expect(migration).toMatch(/get_game_submission_referral_sources_admin\(\)[\s\S]*?security definer[\s\S]*?public\.is_platform_owner\(\)[\s\S]*?public\.has_admin_scope\('manage_game_submissions'\)/i);
    expect(migration).toMatch(/revoke all on function public\.get_game_submission_referral_sources_admin\(\) from public, anon, authenticated/i);
    expect(migration).toMatch(/grant execute on function public\.get_game_submission_referral_sources_admin\(\) to authenticated/i);
  });

  it('keeps the published view private-field-free and adds the actual approval timestamp', () => {
    const view = migration.split('create or replace view public.developer_published_game_cards')[1]?.split('revoke all on public.developer_published_game_cards')[0] ?? '';
    const projectedFields = view.split(/\nfrom public\.game_submissions/i)[0] ?? '';
    expect(view).toMatch(/submission\.status = 'approved'/i);
    expect(view).toMatch(/submission\.reviewed_at as approved_at/i);
    expect(projectedFields).not.toMatch(/referral_source|contact_email|user_id/i);
    expect(migration.trim().endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });
});