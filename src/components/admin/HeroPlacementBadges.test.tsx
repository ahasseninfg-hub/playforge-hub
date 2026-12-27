// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { HeroPlacementBadges } from './HeroPlacementBadges';

afterEach(() => cleanup());

describe('HeroPlacementBadges', () => {
  it.each([
    { isArabic: true, home: 'هيرو الرئيسية', section: 'هيرو PC', absent: 'لا يظهر في هيرو' },
    { isArabic: false, home: 'Homepage Hero', section: 'PC Hero', absent: 'Not in any Hero' },
  ])('shows both independent assignment states in the selected language', ({ isArabic, home, section, absent }) => {
    const placements = [
      { catalog: 'pc_official' as const, slug: 'game-one', placement: 'homepage' as const, display_order: 10 },
      { catalog: 'pc_official' as const, slug: 'game-one', placement: 'section' as const, display_order: 20 },
    ];
    const { rerender } = render(<HeroPlacementBadges isArabic={isArabic} catalog="pc_official" slug="game-one" hidden={false} placements={placements} />);

    expect(screen.getByText(home)).toBeTruthy();
    expect(screen.getByText(section)).toBeTruthy();
    rerender(<HeroPlacementBadges isArabic={isArabic} catalog="pc_official" slug="not-assigned" hidden={false} placements={placements} />);
    expect(screen.getByText(absent)).toBeTruthy();
  });
});