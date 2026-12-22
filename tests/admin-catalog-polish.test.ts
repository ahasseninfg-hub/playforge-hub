import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dashboard = readFileSync('src/pages/AdminDashboard.tsx', 'utf8');
const mobileAdmin = readFileSync('src/components/MobileGamesAdminPanel.tsx', 'utf8');
const submitPage = readFileSync('src/pages/SubmitGamePage.tsx', 'utf8');
const submissionsAdmin = readFileSync('src/components/admin/GameSubmissionsAdminPanel.tsx', 'utf8');

describe('admin catalog display and form direction', () => {
  it('renders catalog title and metadata using theme-aware text tokens and discloses hidden entries', () => {
    expect(dashboard).toContain('text-[var(--text-primary)]" dir="ltr">{cardDetails.title}</p>');
    expect(dashboard).toContain('{cardDetails.genre}');
    expect(dashboard).toContain('hiddenGameCount} hidden games are included in the admin total');
    expect(mobileAdmin).toContain('space-y-5 text-[var(--text-primary)]');
  });

  it('keeps submission and review fields LTR where URLs, email, English text, tags, or JSON are entered', () => {
    expect(submitPage).toContain("'Game title'");
    expect(submitPage).toContain('dir="ltr" required maxLength={120}');
    expect(submitPage).toContain('dir="ltr" required type="email"');
    expect(submitPage).toContain('dir="ltr" required type="url" inputMode="url"');
    expect(submissionsAdmin).toContain('dir="ltr" value={editing.game_url}');
    expect(submissionsAdmin).toContain('dir="ltr" rows={4} value={JSON.stringify(editing.platform_meta, null, 2)}');
  });
});