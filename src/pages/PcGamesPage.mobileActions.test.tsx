// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getPcGameCatalog: vi.fn(),
  listVisibleOfficialPcGames: vi.fn(),
  listHiddenManagedGameSlugs: vi.fn(),
  listLiveHeroCatalogGames: vi.fn(),
}));

vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: {
  profile: { saveGame: 'Save game', removeSavedGame: 'Remove saved game' },
  explore: { addToFavorite: 'Add to favorites', removeFavorite: 'Remove from favorites' },
} }) }));
vi.mock('../services/catalogService', () => ({ getPcGameCatalog: mocks.getPcGameCatalog }));
vi.mock('../services/dataProvider', () => ({ dataProvider: {
  listVisibleOfficialPcGames: mocks.listVisibleOfficialPcGames,
  listHiddenManagedGameSlugs: mocks.listHiddenManagedGameSlugs,
} }));
vi.mock('../services/heroCatalogService', () => ({ listLiveHeroCatalogGames: mocks.listLiveHeroCatalogGames }));
vi.mock('../hooks/useGameHeroPlacements', () => ({ useGameHeroPlacements: () => ({ placements: [] }) }));
vi.mock('../hooks/useSavedGames', () => ({ useSavedGames: () => ({ isSaved: () => false, isPending: () => false, toggleSavedGame: vi.fn() }) }));
vi.mock('../utils/seo', () => ({ getDefaultSeoMetadata: () => ({ description: 'PC catalog' }), updatePageMetadata: vi.fn() }));

import { PcGamesPage } from './PcGamesPage';

const catalog = [{
  id: 'pc-1',
  slug: 'pc-game-one',
  title_en: 'PC Game One',
  title_ar: 'لعبة PC',
  summary_en: 'A PC game description.',
  summary_ar: 'وصف اللعبة.',
  genre: 'Action',
  tags: ['action'],
  pricing: 'free' as const,
  publisher: 'Studio',
  developer: 'Studio',
  releaseYear: '2026',
  officialUrl: 'https://store.steampowered.com/app/12345',
  coverUrl: '',
  rating: 4.5,
  source: 'curated' as const,
}];

describe('PcGamesPage touch actions', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.getPcGameCatalog.mockResolvedValue(catalog);
    mocks.listVisibleOfficialPcGames.mockResolvedValue([]);
    mocks.listHiddenManagedGameSlugs.mockResolvedValue([]);
    mocks.listLiveHeroCatalogGames.mockResolvedValue([]);
  });

  it('keeps PC details, favorite, and save actions visible with touch-sized controls', async () => {
    render(<MemoryRouter><PcGamesPage /></MemoryRouter>);

    const title = await screen.findByRole('heading', { name: 'PC Game One' }, { timeout: 5000 });
    expect(title.getAttribute('dir')).toBe('auto');
    expect(title.closest('a')?.getAttribute('href')).toBe('/pc-game/pc-game-one');

    const card = title.closest('article');
    expect(card).not.toBeNull();
    const favorite = within(card as HTMLElement).getByRole('button', { name: 'Add to favorites' });
    const save = within(card as HTMLElement).getByRole('button', { name: 'Save game' });
    expect(favorite.className).toContain('h-11 w-11');
    expect(save.className).toContain('h-11 w-11');

    fireEvent.click(favorite);
    await waitFor(() => expect(favorite.getAttribute('aria-pressed')).toBe('true'));
  });
});