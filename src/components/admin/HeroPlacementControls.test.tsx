// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { HeroPlacementControls } from './HeroPlacementControls';

afterEach(() => cleanup());

describe('HeroPlacementControls', () => {
  it.each([
    { isArabic: true, home: 'هيرو الصفحة الرئيسية', section: 'هيرو ألعاب PC' },
    { isArabic: false, home: 'Homepage Hero', section: 'PC Games Hero' },
  ])('labels homepage and section placement independently in both languages', ({ isArabic, home, section }) => {
    const { container } = render(<HeroPlacementControls
      isArabic={isArabic}
      catalog="pc_official"
      homepageEnabled={false}
      sectionEnabled={false}
      canManageHomepage
      canManageSection
      hidden={false}
      hasBanner
      onHomepageChange={vi.fn()}
      onSectionChange={vi.fn()}
    />);

    expect(screen.getByText(home)).toBeTruthy();
    expect(screen.getByText(section)).toBeTruthy();
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
  });

  it('warns when an assigned game is hidden or has no banner art', () => {
    const { rerender } = render(<HeroPlacementControls isArabic={false} catalog="web_arcade" homepageEnabled canManageHomepage sectionEnabled={false} canManageSection hidden hasBanner onHomepageChange={vi.fn()} onSectionChange={vi.fn()} />);
    expect(screen.getByText('This game is hidden and will not appear in a Hero until it is visible again.')).toBeTruthy();
    rerender(<HeroPlacementControls isArabic={false} catalog="web_arcade" homepageEnabled canManageHomepage sectionEnabled={false} canManageSection hidden={false} hasBanner={false} onHomepageChange={vi.fn()} onSectionChange={vi.fn()} />);
    expect(screen.getByText('Add a clear banner image so the game has suitable Hero artwork.')).toBeTruthy();
  });
});