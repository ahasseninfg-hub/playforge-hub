// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getMobileGameCatalog: vi.fn(),
  toggleSavedGame: vi.fn(),
  toggleFavorite: vi.fn(),
  isFavorite: vi.fn(() => false),
}));

vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: {
  profile: { saveGame: 'Save game', removeSavedGame: 'Remove saved game' },
  explore: { addToFavorite: 'Add to favorites', removeFavorite: 'Remove from favorites' },
} }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../services/dataProvider', () => ({ dataProvider: {} }));
vi.mock('../services/mobileGameService', () => ({ getMobileGameCatalog: mocks.getMobileGameCatalog, isMobileGameOfficialLink: () => true }));
vi.mock('../utils/favorites', () => ({ useFavorites: () => ({ isFavorite: mocks.isFavorite, toggleFavorite: mocks.toggleFavorite }) }));
vi.mock('../hooks/useSavedGames', () => ({ useSavedGames: () => ({
  isSaved: () => false,
  isPending: () => false,
  toggleSavedGame: mocks.toggleSavedGame,
}) }));
vi.mock('../utils/seo', () => ({ getDefaultSeoMetadata: () => ({ description: 'Mobile game' }), updatePageMetadata: vi.fn() }));
vi.mock('../components/GameDetailsCard', () => ({ GameDetailsCard: () => null }));
vi.mock('../components/DeveloperGameInteractions', () => ({
  DeveloperGameAttribution: () => null,
  DeveloperGameCommentsSection: () => null,
  DeveloperGameLikeButton: () => null,
  useDeveloperPublishedGame: () => null,
}));
vi.mock('../components/DeveloperRightsNotice', () => ({ DeveloperRightsNotice: () => null }));

import { MobileGameDetailPage } from './MobileGameDetailPage';

const game = {
  id: 'beamrun',
  slug: 'beamrun',
  title: 'BeamRun (3D)',
  developer: 'CoderGenius72',
  mode: 'mobile_web' as const,
  platforms: ['mobile_web'] as const,
  genre: 'arcade_io' as const,
  orientation: 'both' as const,
  pricing: 'free' as const,
  offlinePlayable: false,
  multiplayer: false,
  sizeLabel: 'Browser',
  summary_ar: 'وصف اللعبة',
  summary_en: 'A fast game.',
  coverUrl: '',
  officialLinks: { webPlay: 'https://studio.example.com/beamrun' },
};

describe('MobileGameDetailPage mobile parity', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.getMobileGameCatalog.mockResolvedValue([game]);
    mocks.toggleSavedGame.mockClear();
    mocks.toggleFavorite.mockClear();
  });

  it('renders bidi-isolated title, readable summary, and separate favorite/save touch actions', async () => {
    render(<MemoryRouter initialEntries={['/mobile-games/beamrun']}><Routes><Route path="/mobile-games/:slug" element={<MobileGameDetailPage />} /></Routes></MemoryRouter>);

    const title = await screen.findByRole('heading', { name: 'BeamRun (3D)' });
    expect(title.querySelector('bdi')?.getAttribute('dir')).toBe('auto');
    expect(screen.getByText('A fast game.').getAttribute('dir')).toBe('auto');

    const favorite = screen.getByRole('button', { name: 'Add to favorites' });
    const save = screen.getByRole('button', { name: 'Save game' });
    expect(favorite.className).toContain('h-11 w-11');
    expect(save.className).toContain('h-11 w-11');
    fireEvent.click(favorite);
    expect(mocks.toggleFavorite).toHaveBeenCalledWith('mobile:beamrun');
    fireEvent.click(save);
    expect(mocks.toggleSavedGame).toHaveBeenCalledWith(expect.objectContaining({ catalog: 'mobile_official', slug: 'beamrun' }));

    const officialPlay = screen.getByRole('link', { name: /Play on official site/ });
    expect(officialPlay.getAttribute('target')).toBe('_blank');
    expect(officialPlay.getAttribute('rel')).toBe('noopener noreferrer');
    expect(within(officialPlay).getByText('Play on official site')).toBeTruthy();
  });
});