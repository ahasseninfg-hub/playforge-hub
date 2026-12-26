import { describe, expect, it } from 'vitest';
import {
  calculateFeaturedExpiry,
  filterFeaturedGameCandidates,
  getActiveFeaturedGames,
  getFeaturedDurationLabel,
  getFeaturedEmailLanguage,
  isSafeFeaturedGameRoute,
} from './featuredDeveloperGames';

const now = new Date('2026-12-26T12:00:00.000Z');

describe('featured developer games helpers', () => {
  it('calculates presets, bounded custom durations, fixed dates, and permanent slots', () => {
    expect(calculateFeaturedExpiry('7-days', now)).toEqual({
      valid: true,
      expiresAt: '2027-01-02T12:00:00.000Z',
    });
    expect(calculateFeaturedExpiry('custom-days', now, '365').valid).toBe(true);
    expect(calculateFeaturedExpiry('custom-days', now, '366').valid).toBe(false);
    expect(calculateFeaturedExpiry('custom-date', now, '', '2027-01-02')).toEqual({
      valid: true,
      expiresAt: '2027-01-02T23:59:59.999Z',
    });
    expect(calculateFeaturedExpiry('never', now)).toEqual({ valid: true, expiresAt: null });
  });

  it('keeps only active games with safe internal published routes', () => {
    const active = getActiveFeaturedGames([
      { slot_number: 1, starts_at: '2026-12-25T00:00:00.000Z', expires_at: null, published_route: '/game/indie-one' },
      { slot_number: 2, starts_at: '2026-12-20T00:00:00.000Z', expires_at: '2026-12-25T00:00:00.000Z', published_route: '/game/expired' },
      { slot_number: 3, starts_at: '2026-12-25T00:00:00.000Z', expires_at: null, published_route: 'https://outside.example/game' },
    ], now);

    expect(active.map((game) => game.slot_number)).toEqual([1]);
    expect(isSafeFeaturedGameRoute('/pc-game/valid-title')).toBe(true);
    expect(isSafeFeaturedGameRoute('//outside.example/path')).toBe(false);
  });

  it('searches approved-game candidates across title, developer, genre, and platform', () => {
    const games = [
      { submission_id: 'a', title: 'Star Trail', developer_name: 'Indie House', genre: 'Puzzle', platform: 'web' },
      { submission_id: 'b', title: 'Pocket Racer', developer_name: 'Studio B', genre: 'Racing', platform: 'mobile' },
    ];
    expect(filterFeaturedGameCandidates(games, 'indie').map((game) => game.submission_id)).toEqual(['a']);
    expect(filterFeaturedGameCandidates(games, 'mobile').map((game) => game.submission_id)).toEqual(['b']);
  });

  it('chooses the notification language from Arabic game copy', () => {
    expect(getFeaturedEmailLanguage('لعبة النجوم', 'A puzzle adventure')).toBe('ar');
    expect(getFeaturedEmailLanguage('Star Trail', 'Explore a distant galaxy')).toBe('en');
  });

  it('formats active, permanent, and expired slot durations in both languages', () => {
    const slot = { starts_at: '2026-12-25T00:00:00.000Z', expires_at: '2026-12-31T12:00:00.000Z' };
    expect(getFeaturedDurationLabel(slot, 'en', now)).toBe('Expires in 5 days');
    expect(getFeaturedDurationLabel({ ...slot, expires_at: null }, 'ar', now)).toContain('دائم');
    expect(getFeaturedDurationLabel({ ...slot, expires_at: '2026-12-24T12:00:00.000Z' }, 'en', now)).toBe('Expired 2 days ago');
  });
});