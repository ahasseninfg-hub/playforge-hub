/** @vitest-environment jsdom */
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PcGameDetail } from '../types/pcGame';

const mocks = vi.hoisted(() => ({
  getPcGameCatalog: vi.fn(),
  getFreeGamesData: vi.fn(),
  getFreeToGamePcDetails: vi.fn(),
  getAdminAccess: vi.fn(),
  user: null as { id: string } | null,
  developerGame: null as { id: string } | null,
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en' }) }));
vi.mock('../services/dataProvider', () => ({ dataProvider: {
  getAdminAccess: mocks.getAdminAccess,
  listVisibleOfficialPcGames: vi.fn().mockResolvedValue([]),
  listHiddenManagedGameSlugs: vi.fn().mockResolvedValue([]),
} }));
vi.mock('../services/catalogService', () => ({ getPcGameCatalog: mocks.getPcGameCatalog }));
vi.mock('../services/freeGamesService', () => ({ getFreeGamesData: mocks.getFreeGamesData }));
vi.mock('../services/pcGameService', () => ({ getFreeToGamePcDetails: mocks.getFreeToGamePcDetails }));
vi.mock('../hooks/useSavedGames', () => ({ useSavedGames: () => ({ isSaved: () => false, isPending: () => false, toggleSavedGame: vi.fn() }) }));
vi.mock('../components/DeveloperGameInteractions', () => ({
  DeveloperGameAttribution: () => null,
  DeveloperGameCommentsSection: () => null,
  DeveloperGameLikeButton: () => null,
  useDeveloperPublishedGame: () => mocks.developerGame,
}));
vi.mock('../components/GameCoverImage', () => ({ GameCoverImage: () => null }));
vi.mock('../components/GameDetailsCard', () => ({ GameDetailsCard: () => null }));
vi.mock('../components/SavedGameButton', () => ({ SavedGameButton: () => null }));
vi.mock('../components/GameFavoriteButton', () => ({ GameFavoriteButton: () => null }));
vi.mock('../components/PcSpecChecker', () => ({ PcSpecChecker: () => null }));
vi.mock('../components/PcPulsePanels', () => ({ SteamUpdatesWidget: () => null }));
vi.mock('../components/DeveloperRightsNotice', () => ({ DeveloperRightsNotice: () => null }));
vi.mock('../components/DeveloperGameRankNotice', () => ({ DeveloperGameRankNotice: () => null }));
vi.mock('../utils/seo', () => ({ getDefaultSeoMetadata: () => ({ title: 'PC', description: 'PC game' }), updatePageMetadata: vi.fn() }));

import { PcGameDetailPage } from './PcGameDetailPage';
import { updatePageMetadata } from '../utils/seo';

const pcGame: PcGameDetail = {
  id: 'submission-pc-1',
  slug: 'pc-developer-game',
  source: 'managed',
  titleEn: 'PC Developer Game',
  titleAr: 'لعبة PC',
  summaryEn: 'PC description',
  summaryAr: 'وصف PC',
  genre: 'strategy_rpg',
  tags: [],
  pricing: 'paid',
  coverUrl: 'https://cdn.example/pc.webp',
  screenshots: [],
  publisher: 'Developer Studio',
  developer: 'Developer Studio',
  releaseDate: '',
  storeLinks: [],
  minimumRequirements: {},
  recommendedRequirements: {},
};

describe('PcGameDetailPage developer editor link', () => {
  beforeEach(() => {
    mocks.getPcGameCatalog.mockResolvedValue([pcGame]);
    mocks.getFreeGamesData.mockResolvedValue({ freeToPlayPc: [] });
    mocks.getFreeToGamePcDetails.mockResolvedValue(null);
    mocks.getAdminAccess.mockResolvedValue({ isOwner: true, scopes: { manage_pc_games: true } });
    mocks.user = null;
    mocks.developerGame = null;
  });

  it('routes published developer PC games to the editor with their submission ID', async () => {
    mocks.user = { id: 'admin-user' };
    mocks.developerGame = { id: 'submission-pc-1' };
    render(<MemoryRouter initialEntries={['/pc-game/pc-developer-game']}><Routes><Route path="/pc-game/:slug" element={<PcGameDetailPage />} /></Routes></MemoryRouter>);

    const editLink = await screen.findByRole('link', { name: 'Edit in Admin' });
    expect(editLink.getAttribute('href')).toBe('/forge-admin?tab=developer-games&edit=submission-pc-1');
  });

  it('marks a missing PC game detail route noindex after loading completes', async () => {
    mocks.getPcGameCatalog.mockResolvedValue([]);
    vi.mocked(updatePageMetadata).mockClear();
    render(<MemoryRouter initialEntries={['/pc-game/missing-game']}><Routes><Route path="/pc-game/:slug" element={<PcGameDetailPage />} /></Routes></MemoryRouter>);

    await screen.findByRole('heading', { name: 'PC game not found' });
    await waitFor(() => expect(updatePageMetadata).toHaveBeenLastCalledWith(expect.objectContaining({
      path: '/pc-game/missing-game',
      robots: 'noindex, nofollow',
    })));
  });
});