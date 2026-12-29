import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dashboard = readFileSync('src/pages/AdminDashboard.tsx', 'utf8');
const mobileAdmin = readFileSync('src/components/MobileGamesAdminPanel.tsx', 'utf8');
const submitPage = readFileSync('src/pages/SubmitGamePage.tsx', 'utf8');
const submissionsAdmin = readFileSync('src/components/admin/GameSubmissionsAdminPanel.tsx', 'utf8');
const developerGames = readFileSync('src/pages/DeveloperGamesPage.tsx', 'utf8');
const pcGames = readFileSync('src/pages/PcGamesPage.tsx', 'utf8');
const freeGames = readFileSync('src/pages/FreeGamesPage.tsx', 'utf8');
const categorySelect = readFileSync('src/components/UnifiedCategorySelect.tsx', 'utf8');
const stylesheet = readFileSync('src/index.css', 'utf8');

describe('admin catalog display and form direction', () => {
  it('uses the fixed thumbnail identity component and calculates visible/hidden totals from one admin source', () => {
    expect(dashboard).toContain('<AdminCatalogIdentity game={game} language={lang} />');
    expect(dashboard).toContain('catalogCounts.visible} visible');
    expect(dashboard).toContain('catalogCounts.hidden} hidden');
    expect(dashboard).not.toContain('publicWebGameCount');
    expect(mobileAdmin).toContain('lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]');
    expect(mobileAdmin).toContain('bg-[var(--accent)] text-[var(--on-accent)]');
    expect(mobileAdmin).toContain('entry.managed && canDelete');
    expect(mobileAdmin).toContain('entry.game.title');
    expect(mobileAdmin).toContain('lg:max-h-[calc(100dvh-6.5rem-env(safe-area-inset-top))]');
    expect(mobileAdmin).toContain('lg:overflow-y-auto');
    expect(dashboard).toContain('lg:top-[calc(5rem+env(safe-area-inset-top))]');
    expect(dashboard).toContain('admin-form-scrollbar');
    expect(stylesheet).toContain('.admin-form-scrollbar::-webkit-scrollbar-thumb');
  });

  it('uses the same five-option unified native category select in editors and dropdown filters', () => {
    for (const component of [dashboard, mobileAdmin, submitPage, submissionsAdmin, developerGames, pcGames, freeGames]) {
      expect(component).toContain('<UnifiedCategorySelect');
    }
    expect(categorySelect).toContain('UNIFIED_CATEGORIES.map');
    expect(categorySelect).toContain('appearance-none');
    expect(categorySelect).toContain('absolute end-3');
    expect(categorySelect).toContain('min-h-11');
    expect(categorySelect).toContain('text-base');
  });

  it('keeps submission and review fields LTR where URLs, email, English text, tags, or JSON are entered', () => {
    expect(submitPage).toContain("'Game title'");
    expect(submitPage).toContain('dir="ltr" required maxLength={120}');
    expect(submitPage).toContain('dir="ltr" required type="email"');
    expect(submitPage).toContain('dir="ltr" required type="url" inputMode="url"');
    expect(submissionsAdmin).toContain('dir="ltr" value={editing.game_url}');
    expect(submissionsAdmin).toContain('dir="ltr" rows={4} value={platformMetaText}');
    expect(submitPage).toContain('<OptionalGameDetailsFields');
    expect(submissionsAdmin).toContain('<OptionalGameDetailsFields');
  });
});