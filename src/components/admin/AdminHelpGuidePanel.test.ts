import { describe, expect, it } from 'vitest';
import { getVisibleAdminGuideSectionIds } from './AdminHelpGuidePanel';

describe('admin help guide section access', () => {
  it('uses dashboard tab identifiers and hides team/audit guidance from moderators', () => {
    expect(getVisibleAdminGuideSectionIds(false)).toEqual([
      'games', 'pc-games', 'mobile-games', 'submissions', 'featured-games', 'hero-placements', 'developer-email', 'tickets', 'settings',
    ]);
    expect(getVisibleAdminGuideSectionIds(true)).toEqual([
      'games', 'pc-games', 'mobile-games', 'submissions', 'featured-games', 'hero-placements', 'developer-email', 'tickets', 'settings', 'ownership', 'audit',
    ]);
  });
});