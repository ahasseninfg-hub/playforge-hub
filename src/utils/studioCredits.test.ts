import { describe, expect, it } from 'vitest';
import {
  calculateStudioCreditQuota,
  canAwardMonthlyBonus,
  getEngagementMilestoneTiers,
  getNextPolishPass,
} from './studioCredits';

describe('Studio engagement credit limits', () => {
  it('recognizes the two published-game engagement tiers', () => {
    expect(getEngagementMilestoneTiers({ distinctPlayers: 3, realLikes: 0, distinctRemixers: 0 })).toEqual([1]);
    expect(getEngagementMilestoneTiers({ distinctPlayers: 10, realLikes: 0, distinctRemixers: 0 })).toEqual([1, 2]);
    expect(getEngagementMilestoneTiers({ distinctPlayers: 0, realLikes: 0, distinctRemixers: 1 })).toEqual([1]);
    expect(getEngagementMilestoneTiers({ distinctPlayers: 0, realLikes: 0, distinctRemixers: 0 })).toEqual([]);
  });

  it('caps bonus awards at five credits in a rolling 30-day window', () => {
    expect(canAwardMonthlyBonus(4)).toBe(true);
    expect(canAwardMonthlyBonus(5)).toBe(false);
    expect(canAwardMonthlyBonus(3, 2)).toBe(true);
    expect(canAwardMonthlyBonus(4, 2)).toBe(false);
  });

  it('computes remaining generations from base and earned credits', () => {
    expect(calculateStudioCreditQuota(2, 2, 3)).toEqual({ totalLimit: 5, remainingCredits: 3 });
    expect(calculateStudioCreditQuota(2, 7, 3)).toEqual({ totalLimit: 5, remainingCredits: 0 });
  });

  it('reserves no more than two one-click polish passes', () => {
    expect(getNextPolishPass([])).toBe(1);
    expect(getNextPolishPass([1])).toBe(2);
    expect(getNextPolishPass([1, 2])).toBeNull();
  });
});