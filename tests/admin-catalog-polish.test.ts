import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dashboard = readFileSync('src/pages/AdminDashboard.tsx', 'utf8');
const mobileAdmin = readFileSync('src/components/MobileGamesAdminPanel.tsx', 'utf8');
const submitPage = readFileSync('src/pages/SubmitGamePage.tsx', 'utf8');
const submissionsAdmin = readFileSync('src/components/admin/GameSubmissionsAdminPanel.tsx', 'utf8');

describe('admin catalog display and form direction', () => {
  it('uses the fixed thumbnail identity component and calculates visible/hidden totals from one admin source', () => {
    expect(dashboard).toContain('<AdminCatalogIdentity game={game} />');
    expect(dashboard).toContain('catalogCounts.visible} visible');
    expect(dashboard).toContain('catalogCounts.hidden} hidden');
    expect(dashboard).not.toContain('publicWebGameCount');
    expect(mobileAdmin).toContain('space-y-5 text-[var(--text-primary)]');
    expect(mobileAdmin).toContain('entry.game.title');
  });

  it('keeps submission and review fields LTR where URLs, email, English text, tags, or JSON are entered', () => {
    expect(submitPage).toContain("'Game title'");
    expect(submitPage).toContain('dir="ltr" required maxLength={120}');
    expect(submitPage).toContain('dir="ltr" required type="email"');
    expect(submitPage).toContain('dir="ltr" required type="url" inputMode="url"');
    expect(submissionsAdmin).toContain('dir="ltr" value={editing.game_url}');
    expect(submissionsAdmin).toContain('dir="ltr" rows={4} value={platformMetaText}');
  });
});