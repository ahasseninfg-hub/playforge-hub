// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileGamesPage } from './MobileGamesPage';
import { RouteScrollReset } from '../components/RouteScrollReset';

const mocks = vi.hoisted(() => ({
  getMobileGameCatalog: vi.fn(),
  listLiveHeroCatalogGames: vi.fn().mockResolvedValue([]),
}));

vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: {
  profile: { saveGame: 'Save game', removeSavedGame: 'Remove saved game' },
  explore: { addToFavorite: 'Add to favorites', removeFavorite: 'Remove from favorites' },
} }) }));
vi.mock('../services/mobileGameService', () => ({ getMobileGameCatalog: mocks.getMobileGameCatalog }));
vi.mock('../services/heroCatalogService', () => ({ listLiveHeroCatalogGames: mocks.listLiveHeroCatalogGames }));
vi.mock('../hooks/useGameHeroPlacements', () => ({ useGameHeroPlacements: () => ({ placements: [] }) }));
vi.mock('../hooks/useSavedGames', () => ({ useSavedGames: () => ({ isSaved: () => false, isPending: () => false, toggleSavedGame: vi.fn() }) }));
vi.mock('../services/catalogInvalidation', () => ({ CATALOG_UPDATED_EVENT: 'playforge:catalog-updated' }));

const games = Array.from({ length: 30 }, (_, index) => ({
  id: `mobile-${index + 1}`,
  slug: `mobile-${index + 1}`,
  title: `Mobile Game ${index + 1}`,
  developer: 'Studio',
  mode: 'store' as const,
  platforms: ['android', 'ios'] as ('android' | 'ios')[],
  genre: 'action' as const,
  orientation: 'portrait' as const,
  pricing: 'free' as const,
  offlinePlayable: false,
  multiplayer: false,
  sizeLabel: '',
  summary_ar: '',
  summary_en: index === 0 ? 'Fast defense game. Android: https://play.google.com/store/apps/details?id=mobile-1 | iPhone: https://apps.apple.com/app/mobile-1' : '',
  coverUrl: index === 0 ? 'https://cdn.example.com/mobile-icon.webp' : '',
  officialLinks: index === 0 ? { googlePlay: 'https://play.google.com/store/apps/details?id=mobile-1' } : {},
}));

describe('MobileGamesPage filters', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
    mocks.getMobileGameCatalog.mockResolvedValue(games);
    mocks.listLiveHeroCatalogGames.mockResolvedValue([]);
  });

  it('does not reset scroll when switching mobile game mode filters in the URL', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(<MemoryRouter><RouteScrollReset /><Link to="/pc-games">Open PC catalog</Link><MobileGamesPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText('30 games').length).toBeGreaterThan(0));
    scrollTo.mockClear();

    fireEvent.click(screen.getByRole('tab', { name: /Store Games/ }));

    await waitFor(() => expect(screen.getByRole('tab', { name: /Store Games/ }).getAttribute('aria-selected')).toBe('true'));
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Open PC catalog' }));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
  }, 10000);

  it('keeps Mobile card details, favorite, and save actions visible with touch-sized controls', async () => {
    render(<MemoryRouter><MobileGamesPage /></MemoryRouter>);

    const title = await screen.findByRole('heading', { name: 'Mobile Game 1' });
    expect(title.getAttribute('dir')).toBe('ltr');
    expect(title.className).toContain('text-left');
    expect(title.closest('a')?.getAttribute('href')).toBe('/mobile-games/mobile-1');

    const card = title.closest('article');
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByAltText('Mobile Game 1').className).toContain('object-cover');
    expect(card?.textContent).not.toContain('play.google.com');
    expect(card?.textContent).not.toContain('apps.apple.com');
    expect(card?.textContent).toContain('Official Store');
    const favorite = within(card as HTMLElement).getByRole('button', { name: 'Add to favorites' });
    const save = within(card as HTMLElement).getByRole('button', { name: 'Save game' });
    expect(favorite.getAttribute('aria-pressed')).toBe('false');
    expect(favorite.className).toContain('h-11 w-11');
    expect(save.className).toContain('h-11 w-11');
  });

  it('keeps developer-submitted mobile games out of the curated catalog feed', async () => {
    mocks.getMobileGameCatalog.mockResolvedValue([
      ...games,
      { ...games[0], id: 'submission-developer-mobile', slug: 'developer-mobile', title: 'Developer mobile submission', developerSubmitted: true },
    ]);
    render(<MemoryRouter><MobileGamesPage /></MemoryRouter>);

    await waitFor(() => expect(screen.getAllByText('30 games').length).toBeGreaterThan(0));
    expect(screen.queryByText('Developer mobile submission')).toBeNull();
  });
});