import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../supabase/migrations/enforce_featured_promotion_ownership.sql', import.meta.url), 'utf8');

describe('featured promotion ownership and notification migration', () => {
  it('keeps old requests while adding nullable linkage and notification tracking', () => {
    expect(migration).toContain('add column if not exists submission_id uuid');
    expect(migration).toContain('add column if not exists last_notification_status text');
    expect(migration).toContain('references public.game_submissions(id) on delete set null');
    expect(migration).toContain('alter table public.featured_promotion_requests enable row level security');
    expect(migration).toContain('update (last_notified_at, last_notification_status, last_notification_language, last_notification_decision, last_notification_error)');
    expect(migration).toContain('to service_role');
    expect(migration).not.toMatch(/\bdelete\s+from\s+public\.featured_promotion_requests\b/i);
    expect(migration).not.toMatch(/\bdrop\s+(table|column)\b/i);
  });

  it('requires an authenticated owner with an approved published game for all new requests', () => {
    expect(migration).toContain("if v_user_id is null then");
    expect(migration).toContain("if p_submission_id is null then");
    expect(migration).toContain('submission.user_id = v_user_id');
    expect(migration).toContain("submission.status = 'approved'");
    expect(migration).toContain("submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$'");
    expect(migration).toContain("values (\n    v_user_id, eligible_submission.id, eligible_submission.title, canonical_game_url,");
    expect(migration).toContain('v_request_type, p_duration_days, v_budget_offer,');
    expect(migration).toContain("v_contact_value, v_notes, v_language, 'new'");
    expect(migration).toContain('to authenticated;');
  });

  it('protects the pending-count and email-status RPCs with the featured-game admin scope', () => {
    expect(migration).toContain('public.count_new_featured_promotion_requests_admin()');
    expect(migration).toContain('public.record_featured_promotion_notification_admin(');
    expect(migration.match(/public\.has_admin_scope\('manage_featured_games'\)/g)?.length).toBeGreaterThanOrEqual(2);
    expect(migration).toContain("last_notification_status in ('sent', 'failed')");
    expect(migration).toContain("notify pgrst, 'reload schema';");
  });
});