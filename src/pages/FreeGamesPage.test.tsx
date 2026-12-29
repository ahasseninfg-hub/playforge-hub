// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { FreeGamesPage } from './FreeGamesPage';
import type { FreeGameStore } from '../utils/freeGameNormalization';

const serviceMocks = vi.hoisted(() => ({
  getCachedFreeGamesData: vi.fn(),
  getFreeGamesData: vi.fn(),
  lang: 'en' as 'ar' | 'en',
}));
const providerMocks = vi.hoisted(() => ({ listVisibleOfficialPcGames: vi.fn() }));

vi.mock('../services/freeGamesService', () => serviceMocks);
vi.mock('../services/dataProvider', () => ({ dataProvider: providerMocks }));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: serviceMocks.lang }) }));

function makeOffer(
  id: string,
  title: string,
  platform: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    title,
    rawTitle: title,
    image: 'https://images.example/game.webp',
    store: platform as FreeGameStore,
    platforms: ['PC' as const],
    worth: '$19.99',
    originalPrice: '$19.99',
    startDate: null,
    publishedAt: new Date(Date.now() - 60_000).toISOString(),
    endDate: new Date(Date.now() + 7 * 86400_000).toISOString(),
    claimUrl: `https://store.example/${id}`,
    description: `${title} giveaway description`,
    source: 'gamerpower' as const,
    ...overrides,
  };
}

function makeData(liveGiveaways = [makeOffer('newest', 'Newest Offer', 'Epic Games')]) {
  return {
    updatedAt: new Date().toISOString(),
    liveGiveaways,
    upcomingFreebies: [],
    freeToPlayPc: [],
    sources: {
      gamerpower: { status: 'ok' as const },
      epic: { status: 'ok' as const },
      freetogame: { status: 'ok' as const },
    },
  };
}

const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="location-search">{location.search}</output>;
};

function renderPage(path = '/free-games') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes>
        <Route path="/free-games" element={<FreeGamesPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('FreeGamesPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    serviceMocks.lang = 'en';
  });

  beforeEach(() => {
    providerMocks.listVisibleOfficialPcGames.mockResolvedValue([]);
    serviceMocks.getCachedFreeGamesData.mockReturnValue(null);
    serviceMocks.getFreeGamesData.mockResolvedValue(makeData());
  });

  it.each(['deals', 'steam', 'updates'])('renders the Free Games view for legacy ?tab=%s URLs', async (tab) => {
    renderPage(`/free-games?tab=${tab}`);

    expect(await screen.findByRole('heading', { name: 'Free Games' })).toBeTruthy();
    expect(screen.queryByText(/PC Deals|Steam Updates/i)).toBeNull();
    expect(screen.queryByRole('tab', { name: /PC Deals|Steam Updates/i })).toBeNull();
    await waitFor(() => expect(screen.getByTestId('location-search').textContent).toBe(''));
  });

  it('shows only Free Games navigation and the dedicated offer filters without a redundant hub switcher', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Free Games' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'PC Deals' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Steam Updates' })).toBeNull();
    expect(screen.getByRole('tab', { name: /Free Now/ })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Search free games or stores...' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Sort free games' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Official Telegram channel' }).getAttribute('href')).toBe('https://t.me/PlayForgeHub');
  });

  it('filters by real stores, searches offers, sorts newest-first, and excludes expired offers', async () => {
    const newest = makeOffer('newest', 'Newest Epic Game', 'Epic Games', {
      publishedAt: new Date(Date.now() - 1000).toISOString(),
      endDate: new Date(Date.now() + 5 * 86400_000).toISOString(),
    });
    const older = makeOffer('older', 'Older Steam Game', 'Steam', {
      publishedAt: new Date(Date.now() - 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 2 * 86400_000).toISOString(),
    });
    const expired = makeOffer('expired', 'Expired Steam Game', 'Steam', {
      endDate: new Date(Date.now() - 1000).toISOString(),
    });
    serviceMocks.getFreeGamesData.mockResolvedValue(makeData([older, expired, newest]));
    renderPage();

    const newestHeading = await screen.findByRole('heading', { name: 'Newest Epic Game' });
    expect(newestHeading.getAttribute('dir')).toBe('ltr');
    expect(newestHeading.className).toContain('text-left');
    expect(newestHeading).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Expired Steam Game' })).toBeNull();
    const cards = screen.getAllByRole('article');
    expect(within(cards[0]).getByRole('heading', { name: 'Newest Epic Game' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Epic Games' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Steam' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'GOG' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Steam' }));
    expect(screen.getByRole('heading', { name: 'Older Steam Game' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Newest Epic Game' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search free games or stores...' }), { target: { value: 'Newest Epic' } });
    expect(screen.getByRole('heading', { name: 'Newest Epic Game' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Older Steam Game' })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search free games or stores...' }), { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort free games' }), { target: { value: 'ending' } });
    const endingSoonCards = screen.getAllByRole('article');
    expect(within(endingSoonCards[0]).getByRole('heading', { name: 'Older Steam Game' })).toBeTruthy();
  });

  it('uses equal-height card slots, bidi-safe prices/dates, and only safe HTTPS claim links', async () => {
    serviceMocks.lang = 'ar';
    serviceMocks.getFreeGamesData.mockResolvedValue(makeData([
      makeOffer('safe', 'لعبة مجانية', 'Epic Games'),
      makeOffer('unsafe', 'Unsafe Link Game', 'Steam', { claimUrl: 'javascript:alert(1)' }),
    ]));
    const { container } = renderPage();

    await screen.findByRole('heading', { name: 'لعبة مجانية' });
    const grid = container.querySelector('.grid.items-stretch');
    expect(grid).toBeTruthy();
    const cards = screen.getAllByRole('article');
    expect(cards.every((card) => card.className.includes('flex') && card.className.includes('h-full') && card.className.includes('flex-col'))).toBe(true);
    expect(cards[0].querySelector('[dir="ltr"]')).toBeTruthy();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(container.querySelector('a[href="https://store.example/safe"]')?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('cleans noisy display titles, localizes title-echo descriptions, separates store/platform badges, and keeps card baselines grounded', async () => {
    serviceMocks.lang = 'ar';
    const endDate = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    serviceMocks.getFreeGamesData.mockResolvedValue(makeData([
      makeOffer('survivalists', 'The Survivalists (Epic Games) Giveaway', 'Epic Games', {
        rawTitle: 'The Survivalists (Epic Games) Giveaway',
        platforms: ['Mobile'],
        description: 'The Survivalists',
        endDate,
        originalPrice: '$24.99',
      }),
    ]));
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'The Survivalists' })).toBeTruthy();
    const card = screen.getByRole('article');
    expect(within(card).getByText('Epic Games')).toBeTruthy();
    expect(within(card).getByText('Mobile')).toBeTruthy();
    expect(within(card).getByText('مجاني 100%')).toBeTruthy();
    expect(within(card).getByText('ينتهي قريباً')).toBeTruthy();
    expect(within(card).getByText('عرض مجاني لفترة محدودة على Epic Games.')).toBeTruthy();
    expect(card.className).not.toContain('hover:-translate-y');
    expect(Array.from(container.querySelectorAll('div')).some((element) => String(element.className).includes('grid-rows-[1.25rem_2.25rem]'))).toBe(true);
  });

  it('renders platform and date values without putting the ending-soon badge in the crowded store row', async () => {
    serviceMocks.lang = 'ar';
    serviceMocks.getFreeGamesData.mockResolvedValue(makeData([
      makeOffer('exit-limbo', 'Exit Limbo: Opening (IndieGala) Giveaway', 'IndieGala', {
        store: 'IndieGala',
        platforms: ['PC'],
        rawTitle: 'Exit Limbo: Opening (IndieGala) Giveaway',
        endDate: '2026-12-31T23:59:00.000Z',
      }),
    ]));
    const { container } = renderPage();

    const card = await screen.findByRole('article');
    expect(within(card).getByRole('heading', { name: 'Exit Limbo: Opening' })).toBeTruthy();
    expect(within(card).getByText('IndieGala')).toBeTruthy();
    expect(within(card).getByText('PC')).toBeTruthy();
    expect(container.querySelector('[dir="rtl"][style*="unicode-bidi"]')?.textContent).toContain('31 ديسمبر 2026');
  });

  it('shows a single limited-time label and reserves the price slot when price and expiry are missing', async () => {
    serviceMocks.lang = 'en';
    serviceMocks.getFreeGamesData.mockResolvedValue(makeData([
      makeOffer('unknown-date', 'No Price Game', 'Steam', {
        description: 'No Price Game',
        originalPrice: null,
        endDate: null,
      }),
    ]));
    const { container } = renderPage();
    const card = await screen.findByRole('article');

    expect(within(card).getByText('Limited time')).toBeTruthy();
    expect(within(card).queryByText(/left$/)).toBeNull();
    expect(Array.from(container.querySelectorAll('div')).some((element) => String(element.className).includes('grid-rows-[1.25rem_2.25rem]'))).toBe(true);
    expect(within(card).getByText('Limited-time free offer on Steam.')).toBeTruthy();
  });

  it('keeps cached offers visible through a failed background refresh and refreshes on tab focus', async () => {
    const cachedData = makeData([makeOffer('cached', 'Cached Offer', 'Epic Games')]);
    serviceMocks.getCachedFreeGamesData.mockReturnValue(cachedData);
    serviceMocks.getFreeGamesData.mockRejectedValue(new Error('temporary network error'));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Cached Offer' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    const callsBeforeFocus = serviceMocks.getFreeGamesData.mock.calls.length;
    act(() => window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(serviceMocks.getFreeGamesData).toHaveBeenCalledTimes(callsBeforeFocus + 1));
    act(() => window.dispatchEvent(new Event('focus')));
    expect(serviceMocks.getFreeGamesData).toHaveBeenCalledTimes(callsBeforeFocus + 1);
    expect(screen.getByRole('heading', { name: 'Cached Offer' })).toBeTruthy();
  });

  it('leaves the skeleton on an initial fetch failure and the retry button recovers', async () => {
    serviceMocks.getFreeGamesData
      .mockRejectedValueOnce(new Error('temporary network failure'))
      .mockResolvedValueOnce(makeData([makeOffer('recovered', 'Recovered Offer', 'Steam')]));
    renderPage();

    const error = await screen.findByRole('alert');
    expect(error.textContent).toContain('Free games could not be loaded');
    fireEvent.click(within(error).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Recovered Offer' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(serviceMocks.getFreeGamesData).toHaveBeenCalledTimes(2);
  });
});