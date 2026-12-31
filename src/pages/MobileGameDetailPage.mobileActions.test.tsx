// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  lang: 'en' as 'ar' | 'en',
  getMobileGameCatalog: vi.fn(),
  getAdminAccess: vi.fn(),
  user: null as { id: string } | null,
  developerGame: null as { id: string } | null,
  toggleSavedGame: vi.fn(),
  toggleFavorite: vi.fn(),
  isFavorite: vi.fn(() => false),
}));

vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: mocks.lang, t: {
  profile: { saveGame: 'Save game', removeSavedGame: 'Remove saved game' },
  explore: { addToFavorite: 'Add to favorites', removeFavorite: 'Remove from favorites' },
} }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../services/dataProvider', () => ({ dataProvider: { getAdminAccess: mocks.getAdminAccess } }));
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
  useDeveloperPublishedGame: () => mocks.developerGame,
}));
vi.mock('../components/DeveloperRightsNotice', () => ({ DeveloperRightsNotice: () => null }));

import { MobileGameDetailPage } from './MobileGameDetailPage';
import { updatePageMetadata } from '../utils/seo';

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
  sizeLabel: 'See official store',
  summary_ar: 'وصف اللعبة',
  summary_en: 'A fast game.\nAndroid: https://play.google.com/store/apps/details?id=beamrun | iPhone: https://apps.apple.com/app/beamrun',
  coverUrl: 'https://cdn.example.com/beamrun-icon.webp',
  officialLinks: { webPlay: 'https://studio.example.com/beamrun' },
};

describe('MobileGameDetailPage mobile parity', () => {
  beforeEach(() => {
    mocks.lang = 'en';
    mocks.user = null;
    mocks.developerGame = null;
    localStorage.clear();
    mocks.getMobileGameCatalog.mockResolvedValue([game]);
    mocks.getAdminAccess.mockResolvedValue({ isOwner: true, scopes: { manage_mobile_games: true } });
    mocks.toggleSavedGame.mockClear();
    mocks.toggleFavorite.mockClear();
  });

  it('renders bidi-isolated title, readable summary, and separate favorite/save touch actions', async () => {
    const { container } = render(<MemoryRouter initialEntries={['/mobile-games/beamrun']}><Routes><Route path="/mobile-games/:slug" element={<MobileGameDetailPage />} /></Routes></MemoryRouter>);

    const title = await screen.findByRole('heading', { name: 'BeamRun (3D)' });
    expect(title.getAttribute('dir')).toBe('ltr');
    expect(title.className).toContain('text-start');
    expect(title.querySelector('bdi')?.getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('A fast game.').getAttribute('dir')).toBe('auto');
    expect(container.textContent).not.toContain('play.google.com');
    expect(container.textContent).not.toContain('apps.apple.com');
    expect(container.textContent).toContain('Per store');
    expect(container.textContent).toContain('By CoderGenius72');
    expect(container.querySelector('.aspect-video')).not.toBeNull();
    expect(container.querySelector('img')?.className).toContain('absolute inset-0 block h-full w-full max-w-none object-cover object-center');
    expect(container.querySelector('img')?.getAttribute('loading')).toBe('eager');
    expect(container.querySelector('img')?.className).not.toContain('object-contain');
    expect(container.querySelector('main section')?.className).toContain('border-violet-500/25');
    expect(container.querySelector('main section')?.className).toContain('from-[#1b1236]');
    expect(screen.getByRole('link', { name: 'All Mobile Games' }).getAttribute('href')).toBe('/mobile-games');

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
    expect(screen.getByRole('button', { name: 'Share game' })).toBeTruthy();
  });

  it('localizes the size fallback and origin label in Arabic', async () => {
    mocks.lang = 'ar';
    const { container } = render(<MemoryRouter initialEntries={['/mobile-games/beamrun']}><Routes><Route path="/mobile-games/:slug" element={<MobileGameDetailPage />} /></Routes></MemoryRouter>);

    await screen.findByRole('heading', { name: 'BeamRun (3D)' });
    expect(container.textContent).toContain('حسب المتجر');
    expect(container.textContent).toContain('متصفح فوري');
    expect(container.textContent).not.toContain('See official store');
    expect(screen.getByText('وصف اللعبة').getAttribute('dir')).toBe('auto');
    const title = container.querySelector('h1')!;
    expect(title.getAttribute('dir')).toBe('rtl');
    expect(title.className).toContain('text-start');
  });

  it('links developer-origin mobile games directly to the new catalog editor', async () => {
    mocks.user = { id: 'admin-user' };
    mocks.developerGame = { id: 'submission-mobile-1' };
    render(<MemoryRouter initialEntries={['/mobile-games/beamrun']}><Routes><Route path="/mobile-games/:slug" element={<MobileGameDetailPage />} /></Routes></MemoryRouter>);

    const editLink = await screen.findByRole('link', { name: 'Edit in Admin' });
    expect(editLink.getAttribute('href')).toBe('/forge-admin?tab=developer-games&edit=submission-mobile-1');
  });

  it('marks a missing Mobile game detail route noindex after loading completes', async () => {
    mocks.getMobileGameCatalog.mockResolvedValue([]);
    vi.mocked(updatePageMetadata).mockClear();
    render(<MemoryRouter initialEntries={['/mobile-games/missing-game']}><Routes><Route path="/mobile-games/:slug" element={<MobileGameDetailPage />} /></Routes></MemoryRouter>);

    await screen.findByRole('heading', { name: 'Game not found' });
    await waitFor(() => expect(updatePageMetadata).toHaveBeenLastCalledWith(expect.objectContaining({
      path: '/mobile-games/missing-game',
      robots: 'noindex, nofollow',
    })));
  });
});