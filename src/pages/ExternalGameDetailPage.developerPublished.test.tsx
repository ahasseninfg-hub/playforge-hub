// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const { listExternalGames, getDeveloperPublishedGameByRoute, getAdminAccess, developerGame } = vi.hoisted(() => ({
  listExternalGames: vi.fn(),
  getDeveloperPublishedGameByRoute: vi.fn(),
  getAdminAccess: vi.fn(),
  developerGame: { id: 'submission-1', platform: 'web', published_route: '/game/beamrun' },
}));

vi.mock('../services/dataProvider', () => ({
  dataProvider: { listExternalGames, getAdminAccess },
}));

vi.mock('../services/gameSubmissionService', () => ({
  getDeveloperPublishedGameByRoute,
}));

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({
    lang: 'en',
    t: {
      explore: { emptyTitle: 'Not found', emptySubtitle: 'Try again', removeFavorite: 'Remove favorite', addToFavorite: 'Add favorite' },
      guide: {
        backToExplore: 'Back to games', playOfficial: 'Play now', externalPortalNote: 'Leaving PlayForge Hub',
        tabs: { overview: 'Overview' }, walkthroughHeading: 'How to play', similarYouMightLike: 'Similar games',
        similarYouMightLikeSub: 'More games',
      },
      nav: { explore: 'Explore' },
      genres: {},
    },
  }),
}));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'admin-user' } }) }));

vi.mock('../utils/favorites', () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn() }),
}));

vi.mock('../hooks/useSavedGames', () => ({
  useSavedGames: () => ({ isSaved: () => false, isPending: () => false, toggleSavedGame: vi.fn() }),
}));

vi.mock('../components/DeveloperGameInteractions', () => ({
  DeveloperGameAttribution: () => null,
  DeveloperGameCommentsSection: () => null,
  DeveloperGameLikeButton: () => null,
  useDeveloperPublishedGame: () => developerGame,
}));

vi.mock('../components/GameCoverImage', () => ({ GameCoverImage: () => <div data-testid="game-cover" /> }));
vi.mock('../components/GameDetailsCard', () => ({ GameDetailsCard: () => null }));
vi.mock('../components/SavedGameButton', () => ({ SavedGameButton: () => null }));
vi.mock('../components/DeveloperRightsNotice', () => ({ DeveloperRightsNotice: () => null }));

import { ExternalGameDetailPage } from './ExternalGameDetailPage';

describe('ExternalGameDetailPage developer-published game fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'scrollTo', { value: vi.fn(), configurable: true });
    listExternalGames.mockResolvedValue([]);
    getAdminAccess.mockResolvedValue({ isOwner: true, scopes: { manage_web_games: true } });
    getDeveloperPublishedGameByRoute.mockResolvedValue({
      id: 'submission-1',
      developer_name: 'Studio',
      platform: 'web',
      title: 'BeamRun',
      description: 'A fast arcade game.',
      genre: 'Arcade',
      tags: ['arcade'],
      game_url: 'https://studio.example.com/beamrun',
      cover_image_url: 'https://images.example.com/beamrun.png',
      platform_meta: { title_ar: 'بيم ران', summary_en: 'A fast arcade game.' },
      published_game_id: 'managed-1',
      published_route: '/game/beamrun',
      created_at: '2026-12-29T00:00:00.000Z',
      updated_at: '2026-12-29T00:00:00.000Z',
      profile_username: 'studio',
      profile_display_name: 'Studio',
    });
  });

  it('loads an approved developer game by its published route when it is absent from the web catalog list', async () => {
    render(
      <MemoryRouter initialEntries={['/game/beamrun']}>
        <Routes>
          <Route path="/game/:slug" element={<ExternalGameDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'BeamRun' })).toBeTruthy();
    expect(getDeveloperPublishedGameByRoute).toHaveBeenCalledWith('/game/beamrun');
    const editLink = await screen.findByRole('link', { name: 'Edit in Admin' });
    expect(editLink.getAttribute('href')).toBe('/forge-admin?tab=developer-games&edit=submission-1');
  });
});