// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import type { FeaturedSlotDailyStat } from '../../utils/featuredSlotAnalytics';
import { FeaturedSlotAnalyticsPanel } from './FeaturedSlotAnalyticsPanel';

const serviceMocks = vi.hoisted(() => ({ listFeaturedSlotAnalytics: vi.fn() }));
vi.mock('../../services/featuredSlotAnalyticsService', () => ({
  listFeaturedSlotAnalytics: serviceMocks.listFeaturedSlotAnalytics,
  isFeaturedSlotAnalyticsMigrationMissing: (error: unknown) => Boolean(error && typeof error === 'object' && 'code' in error && ['PGRST205', '42P01', '42703'].includes(String((error as { code: unknown }).code))),
}));
vi.mock('../../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: en }) }));

function makeRow(overrides: Partial<FeaturedSlotDailyStat> = {}): FeaturedSlotDailyStat {
  return {
    stat_date: '2026-12-30',
    slot_index: 1,
    submission_id: '5e8a5112-4088-47d6-82cf-60903c149b10',
    game_slug: 'rotated-out-game',
    game_title: 'Rotated Out Game',
    platform: 'web',
    device_type: 'mobile',
    locale: 'en',
    clicks: 3,
    impressions: 10,
    last_event_at: '2026-12-30T12:00:00.000Z',
    ...overrides,
  };
}

describe('FeaturedSlotAnalyticsPanel', () => {
  beforeEach(() => {
    serviceMocks.listFeaturedSlotAnalytics.mockResolvedValue([makeRow()]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('renders KPIs, all five slot rows, and historical games with a safe CTR', async () => {
    serviceMocks.listFeaturedSlotAnalytics.mockResolvedValue([
      makeRow(),
      makeRow({ stat_date: '2026-12-31', slot_index: 4, submission_id: 'd6a11e5a-47f0-4461-a9a8-cfa2fcfe8e59', game_slug: 'fresh-game', game_title: 'Fresh Game', clicks: 0, impressions: 0 }),
    ]);
    render(<FeaturedSlotAnalyticsPanel />);

    expect((await screen.findAllByText('Rotated Out Game')).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Featured games click analytics' })).toBeTruthy();
    expect(screen.getAllByText('30.0%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Fresh Game').length).toBeGreaterThan(0);
    const slotSection = screen.getByRole('heading', { name: 'Slot performance (1–5)' }).closest('section');
    expect(slotSection?.querySelectorAll('article')).toHaveLength(5);
  });

  it('filters by range, searches historical games, and sorts the leaderboard', async () => {
    serviceMocks.listFeaturedSlotAnalytics.mockResolvedValue([
      makeRow(),
      makeRow({ stat_date: '2026-12-31', slot_index: 2, submission_id: 'd6a11e5a-47f0-4461-a9a8-cfa2fcfe8e59', game_slug: 'another-game', game_title: 'Another Game', clicks: 1, impressions: 1 }),
    ]);
    render(<FeaturedSlotAnalyticsPanel />);

    await screen.findAllByText('Rotated Out Game');
    fireEvent.click(screen.getByRole('button', { name: 'All Time' }));
    await waitFor(() => expect(serviceMocks.listFeaturedSlotAnalytics).toHaveBeenLastCalledWith({ from: null, to: expect.any(String) }));
    await screen.findByRole('searchbox', { name: 'Search game, slug, or platform' });
    const leaderboard = screen.getByRole('heading', { name: 'Historical game leaderboard' }).closest('section');
    expect(leaderboard).toBeTruthy();
    fireEvent.change(within(leaderboard!).getByRole('searchbox', { name: 'Search game, slug, or platform' }), { target: { value: 'another' } });
    await waitFor(() => expect(within(leaderboard!).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual(['Another Game']));
    fireEvent.click(screen.getByRole('button', { name: 'Highest CTR' }));
    expect(screen.getByRole('button', { name: 'Highest CTR' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('copies a bilingual-ready report, exports CSV, and shows the exact migration when missing', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const createObjectURL = vi.fn(() => 'blob:featured-stats');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<FeaturedSlotAnalyticsPanel />);

    await screen.findAllByText('Rotated Out Game');
    fireEvent.click(screen.getByRole('button', { name: 'Copy pitch report' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Impressions: 10')));
    fireEvent.click(screen.getByRole('button', { name: 'العربية (AR)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copied!' }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('مرات الظهور: 10')));
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:featured-stats'), { timeout: 2000 });

    serviceMocks.listFeaturedSlotAnalytics.mockRejectedValueOnce({ code: 'PGRST205', message: 'table missing' });
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByText('Analytics setup required')).toBeTruthy();
    expect(screen.getByText('supabase/migrations/add_featured_slot_analytics.sql')).toBeTruthy();
  });
});