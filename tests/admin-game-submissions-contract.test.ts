import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync('src/components/admin/GameSubmissionsAdminPanel.tsx', 'utf8');

describe('admin game submission queue contract', () => {
  it('uses theme-aware dark-mode surfaces, visible text, and explicit LTR fields', () => {
    expect(panel).toContain('bg-[var(--surface-container)]');
    expect(panel).toContain('bg-[var(--bg-canvas)]');
    expect(panel).toContain('text-[var(--text-primary)]');
    expect(panel).toContain('placeholder:text-[var(--text-tertiary)]');
    expect(panel).toContain('<input dir="ltr" value={editing.game_url} type="url"');
    expect(panel).toContain('<textarea dir="ltr" rows={4}');
  });

  it('uses the mutable-only draft serializer and attaches reviewer fields only in the review path', () => {
    expect(panel).toContain('createSubmissionDraftUpdates(draft)');
    expect(panel).toMatch(/const savedReviewNote = decision === 'rejected'\s*\?/);
    expect(panel).toContain('review_note: savedReviewNote');
    expect(panel).toContain('reviewed_by: user.id');
  });

  it('refreshes pending counts on queue updates and avoids rendering duplicate rows', () => {
    expect(panel).toContain("table: 'game_submissions'");
    expect(panel).toContain("window.addEventListener('focus', refresh)");
    expect(panel).toContain('new Map(all.map((item) => [item.id, item]))');
    expect(panel).toContain('onPendingCountChange(uniqueRows.filter((item) => item.status === \'pending\').length)');
  });
});