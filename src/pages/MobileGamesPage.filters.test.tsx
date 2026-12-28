// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileGamesPage } from './MobileGamesPage';
import { RouteScrollReset } from '../components/RouteScrollReset';

const mocks = vi.hoisted(() => ({
  getMobileGameCatalog: vi.fn(),
  listLiveHeroCatalogGames: vi.fn().mockResolvedValue([]),
}));

vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en' }) }));
vi.mock('../services/mobileGameService', () => ({ getMobileGameCatalog: mocks.getMobileGameCatalog }));
vi.mock('../services/heroCatalogService', () => ({ listLiveHeroCatalogGames: mocks.listLiveHeroCatalogGames }));
vi.mock('../hooks/useGameHeroPlacements', () => ({ useGameHeroPlacements: () => ({ placements: [] }) }));
vi.mock('../hooks/useSavedGames', () => ({ useSavedGames: () => ({ isSaved: () => false, isPending: () => false, toggleSavedGame: vi.fn() }) }));
vi.mock('../components/SavedGameButton', () => ({ SavedGameButton: () => null }));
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
  summary_en: '',
  coverUrl: '',
  officialLinks: {},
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
    await screen.findByText('30 games');
    scrollTo.mockClear();

    fireEvent.click(screen.getByRole('tab', { name: /Store Games/ }));

    await waitFor(() => expect(screen.getByRole('tab', { name: /Store Games/ }).getAttribute('aria-selected')).toBe('true'));
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Open PC catalog' }));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
  });
});