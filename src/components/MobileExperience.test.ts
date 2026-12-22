import { expect, it } from 'vitest';
import { getMobileNavActiveKey, getMobileNavItemState } from './MobileBottomNav';
import { countActiveFilters, getFilterDisclosureState, toggleFilterExpansion } from './ResponsiveFilters';
import { getPaginationPages } from './ResponsivePagination';
import { dailyChallengeCardHeaderClass, dailyChallengeTitleClass, formatCompactCounter, getMobileScrollBehavior } from '../utils/mobileLayout';

it('marks the correct core hub active in mobile navigation and exposes current-page semantics', () => {
  expect(getMobileNavActiveKey('/mobile-games/clash-royale')).toBe('mobile');
  expect(getMobileNavActiveKey('/pc-game/elden-ring')).toBe('games');
  expect(getMobileNavActiveKey('/developer-games')).toBe('games');
  expect(getMobileNavActiveKey('/free-games?tab=deals')).toBe('free');
  expect(getMobileNavActiveKey('/ai-radar')).toBe('radar');
  expect(getMobileNavActiveKey('/forge-admin')).toBeNull();
  expect(getMobileNavActiveKey('/')).toBe('home');
  expect(getMobileNavItemState('/ai-radar', 'radar')).toEqual({ active: true, ariaCurrent: 'page' });
  expect(getMobileNavItemState('/ai-radar', 'mobile')).toEqual({ active: false, ariaCurrent: undefined });
});

it('renders an accessible responsive filter disclosure with an active-filter count', () => {
  expect(countActiveFilters([false, 'all', 'ALL', '', true, 'action'])).toBe(2);
  expect(toggleFilterExpansion(false)).toBe(true);
  expect(toggleFilterExpansion(true)).toBe(false);
  expect(getFilterDisclosureState('filters', false)).toEqual({ expanded: false, controls: 'filters' });
  expect(getFilterDisclosureState('filters', true)).toEqual({ expanded: true, controls: 'filters' });
});

it('keeps pagination compact on phones and bounded on larger screens', () => {
  expect(getPaginationPages(1, 4)).toEqual([1, 2, 3, 4]);
  expect(getPaginationPages(5, 12)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 12]);
  expect(getPaginationPages(12, 12)).toEqual([1, 'ellipsis', 9, 10, 11, 12]);
  expect(getPaginationPages(7, 0)).toEqual([1]);
  expect(formatCompactCounter(2, 12)).toBe('2 / 12');
  expect(getMobileScrollBehavior(false)).toBe('smooth');
  expect(getMobileScrollBehavior(true)).toBe('instant');
  expect(dailyChallengeCardHeaderClass).toContain('flex-col');
  expect(dailyChallengeCardHeaderClass).toContain('sm:flex-row');
  expect(dailyChallengeTitleClass).toContain('break-words');
});