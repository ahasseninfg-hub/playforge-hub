import { describe, expect, it } from 'vitest';
import { calculateWeeklyJamScore, formatJamCountdown, getJamCountdown } from './weeklyJam';

describe('weekly jam helpers', () => {
  it('calculates the published jam scoring formula', () => {
    expect(calculateWeeklyJamScore({ realLikes: 4, distinctPlayers: 3, validRemixes: 2 })).toBe(22);
    expect(calculateWeeklyJamScore({ realLikes: -2, distinctPlayers: Number.NaN, validRemixes: 1.8 })).toBe(2);
  });

  it('formats a live countdown in English and Arabic and clamps expired dates', () => {
    const now = Date.parse('2026-12-21T00:00:00Z');
    expect(getJamCountdown('2026-12-22T02:05:00Z', now)).toEqual({ days: 1, hours: 2, minutes: 5, expired: false });
    expect(formatJamCountdown('2026-12-22T02:05:00Z', 'en', now)).toBe('01d · 02h · 05m');
    expect(formatJamCountdown('2026-12-22T02:05:00Z', 'ar', now)).toContain('يوم');
    expect(getJamCountdown('2026-12-20T00:00:00Z', now).expired).toBe(true);
  });
});