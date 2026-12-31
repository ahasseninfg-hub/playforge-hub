import { describe, expect, it, vi } from 'vitest';
import {
  buildFeaturedSlotDailyTrend,
  buildFeaturedSlotEvent,
  buildFeaturedSlotPitchReport,
  formatFeaturedSlotPercent,
  getFeaturedSlotDateRange,
  getFeaturedGameSlug,
  isAutomatedFeaturedAnalyticsClient,
  sendFeaturedSlotEvent,
  shouldEnableFeaturedSlotTracking,
  shouldRecordFeaturedSlotEvent,
  summarizeFeaturedSlotStats,
  type FeaturedSlotDailyStat,
  type FeaturedSlotEvent,
} from './featuredSlotAnalytics';

const event: FeaturedSlotEvent = {
  slotIndex: 2,
  submissionId: '5e8a5112-4088-47d6-82cf-60903c149b10',
  gameSlug: 'narrow.one',
  gameTitle: 'Narrow One',
  platform: 'web',
  eventType: 'click',
  deviceType: 'desktop',
  locale: 'en',
};

function makeStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

function makeRow(overrides: Partial<FeaturedSlotDailyStat> = {}): FeaturedSlotDailyStat {
  return {
    stat_date: '2026-12-30',
    slot_index: 1,
    submission_id: '5e8a5112-4088-47d6-82cf-60903c149b10',
    game_slug: 'old-game',
    game_title: 'Rotated Out Game',
    platform: 'web',
    device_type: 'mobile',
    locale: 'ar',
    clicks: 2,
    impressions: 10,
    last_event_at: '2026-12-30T12:00:00.000Z',
    ...overrides,
  };
}

describe('featured slot analytics', () => {
  it('creates only valid slot snapshots and extracts dotted slugs', () => {
    expect(buildFeaturedSlotEvent({
      game: { slot_number: 1, submission_id: event.submissionId, title: 'Narrow One', platform: 'web', published_route: '/game/Narrow.one' },
      eventType: 'impression', locale: 'ar', isMobile: true,
    })).toEqual({ ...event, slotIndex: 1, gameSlug: 'narrow.one', eventType: 'impression', deviceType: 'mobile', locale: 'ar' });
    expect(getFeaturedGameSlug('/game/narrow.one')).toBe('narrow.one');
    expect(getFeaturedGameSlug('//evil.test')).toBeNull();
    expect(buildFeaturedSlotEvent({
      game: { slot_number: 6, submission_id: event.submissionId, title: 'Bad Slot', platform: 'web', published_route: '/game/bad-slot' },
      eventType: 'click', locale: 'en', isMobile: false,
    })).toBeNull();
  });

  it('deduplicates one impression per session and clicks for five seconds', () => {
    const storage = makeStorage();
    const impression = { ...event, eventType: 'impression' as const };
    expect(shouldRecordFeaturedSlotEvent(impression, storage, 1000)).toBe(true);
    expect(shouldRecordFeaturedSlotEvent(impression, storage, 2000)).toBe(false);
    expect(shouldRecordFeaturedSlotEvent(event, storage, 3000)).toBe(true);
    expect(shouldRecordFeaturedSlotEvent(event, storage, 7999)).toBe(false);
    expect(shouldRecordFeaturedSlotEvent(event, storage, 8000)).toBe(true);
  });

  it('skips crawlers and waits until a signed-in user is verified as a non-admin', () => {
    expect(isAutomatedFeaturedAnalyticsClient({ webdriver: true })).toBe(true);
    expect(isAutomatedFeaturedAnalyticsClient({ userAgent: 'Googlebot/2.1' })).toBe(true);
    expect(isAutomatedFeaturedAnalyticsClient({ userAgent: 'Mozilla/5.0' })).toBe(false);
    expect(shouldEnableFeaturedSlotTracking({ authLoading: true, userId: null })).toBe(false);
    expect(shouldEnableFeaturedSlotTracking({ authLoading: false, userId: null })).toBe(true);
    expect(shouldEnableFeaturedSlotTracking({ authLoading: false, userId: 'admin', adminCheck: { userId: 'admin', isAdmin: true } })).toBe(false);
    expect(shouldEnableFeaturedSlotTracking({ authLoading: false, userId: 'user', adminCheck: { userId: 'user', isAdmin: false } })).toBe(true);
    expect(shouldEnableFeaturedSlotTracking({ authLoading: false, userId: 'changed-user', adminCheck: { userId: 'admin', isAdmin: false } })).toBe(false);
  });

  it('posts a keepalive RPC payload with no visitor identity and swallows network failures', () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    expect(() => sendFeaturedSlotEvent(event, {
      endpoint: 'https://project.supabase.co/rest/v1/rpc/track_featured_slot_event',
      anonKey: 'public-key',
      fetchImpl,
    })).not.toThrow();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, options] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/rpc/track_featured_slot_event');
    expect(options.keepalive).toBe(true);
    const payload = JSON.parse(String(options.body));
    expect(payload).toMatchObject({ p_slot_index: 2, p_game_slug: 'narrow.one', p_event_type: 'click', p_locale: 'en' });
    expect(payload).not.toHaveProperty('user_id');
    expect(payload).not.toHaveProperty('email');
    expect(payload).not.toHaveProperty('ip_address');
    expect(payload).not.toHaveProperty('user_agent');
  });

  it('aggregates clicks, impressions, CTR, audiences and historical rotated games safely', () => {
    const summary = summarizeFeaturedSlotStats([
      makeRow(),
      makeRow({ stat_date: '2026-12-31', slot_index: 4, game_slug: 'new-game', submission_id: 'new-submission', game_title: 'New Game', device_type: 'desktop', locale: 'en', clicks: 0, impressions: 5 }),
      makeRow({ slot_index: 2, clicks: 1, impressions: 0 }),
    ]);
    expect(summary.totalClicks).toBe(3);
    expect(summary.totalImpressions).toBe(15);
    expect(summary.ctr).toBe(20);
    expect(summary.topSlot?.slotIndex).toBe(1);
    expect(summary.games.some((game) => game.title === 'Rotated Out Game')).toBe(true);
    expect(summary.slots).toHaveLength(5);
    expect(summary.slots[1].ctr).toBe(0);
    expect(formatFeaturedSlotPercent(0)).toBe('0.0%');
  });

  it('uses the latest event timestamp for the slot name even after a same-day rotation', () => {
    const summary = summarizeFeaturedSlotStats([
      makeRow({ last_event_at: '2026-12-30T12:00:00.000Z' }),
      makeRow({ slot_index: 1, game_slug: 'new-same-day', submission_id: 'new-same-day', game_title: 'Latest Slot Game', last_event_at: '2026-12-30T13:00:00.000Z', clicks: 1, impressions: 2 }),
    ]);
    expect(summary.slots[0].title).toBe('Latest Slot Game');
  });

  it('calculates ranges and produces Arabic and English pitch summaries', () => {
    expect(getFeaturedSlotDateRange('7d', new Date('2026-12-31T12:00:00Z'))).toEqual({ from: '2026-12-25', to: '2026-12-31' });
    expect(getFeaturedSlotDateRange('all', new Date('2026-12-31T12:00:00Z'))).toEqual({ from: null, to: '2026-12-31' });
    const summary = summarizeFeaturedSlotStats([makeRow()]);
    expect(buildFeaturedSlotPitchReport({ language: 'ar', rangeLabel: 'آخر 7 أيام', summary })).toContain('النقرات:');
    expect(buildFeaturedSlotPitchReport({ language: 'en', rangeLabel: 'Last 7 days', summary })).toContain('Impressions: 10');
  });

  it('fills quiet calendar days with zeroes in the selected trend window', () => {
    const summary = summarizeFeaturedSlotStats([makeRow({ stat_date: '2026-12-31', clicks: 1, impressions: 3 })]);
    const trend = buildFeaturedSlotDailyTrend(summary.daily, '7d', '2026-12-31');
    expect(trend).toHaveLength(7);
    expect(trend[0]).toMatchObject({ date: '2026-12-25', clicks: 0, impressions: 0 });
    expect(trend[6]).toMatchObject({ date: '2026-12-31', clicks: 1, impressions: 3 });
  });
});