// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../types';

const {
  getProfileByUsername,
  getFollowCounts,
  listDeveloperPublishedGames,
  getDeveloperTotalGameLikes,
  listMyGameSubmissions,
  listLiveHeroCatalogGames,
  useSavedGames,
  authState,
  savedState,
  languageState,
} = vi.hoisted(() => ({
  getProfileByUsername: vi.fn(),
  getFollowCounts: vi.fn(),
  listDeveloperPublishedGames: vi.fn(),
  getDeveloperTotalGameLikes: vi.fn(),
  listMyGameSubmissions: vi.fn(),
  listLiveHeroCatalogGames: vi.fn(),
  useSavedGames: vi.fn(),
  authState: { user: { id: 'owner-1', display_name: 'Owner' } as { id: string; display_name: string } | null, openAuthModal: vi.fn(), setUserProfile: vi.fn() },
  languageState: { lang: 'en' as 'ar' | 'en' },
  savedState: {
    savedGames: [{ id: 'saved-1', user_id: 'owner-1', catalog: 'web_arcade' as const, game_slug: 'narrow.one', game_title: 'Narrow One', game_cover_url: '/cover.webp', game_route: '/game/narrow.one', created_at: '2026-12-28' }],
    loading: false,
    loadError: false,
    refresh: vi.fn(),
    isSaved: vi.fn(),
    isPending: vi.fn(),
    toggleSavedGame: vi.fn(),
  },
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => authState }));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: languageState.lang, t: {
  profile: {
    tabs: { bookmarks: 'Saved Games' },
    stats: { bookmarks: 'Saved Games' },
    savedGamesHeading: 'Saved Games',
    requestSpotlight: 'Request Spotlight',
    savedGameFilters: { all: 'All', web: 'Web', pc: 'PC', mobile: 'Mobile' },
    savedGameCatalogs: { web: 'Web', pc: 'PC', mobile: 'Mobile' },
    savedLoadFailed: 'Could not load saved games.', retrySavedGames: 'Retry',
    savedGamesEmpty: 'No saved games yet', savedGamesEmptyHint: 'Save a game to see it here.',
    unavailableSavedGame: 'This game is unavailable.', removeSavedGame: 'Remove from saved games',
    followers: 'Followers', followingCount: 'Following', editProfile: 'Edit Profile', editModalTitle: 'Edit Creator Profile',
    displayName: 'Display Name', username: 'Username', bio: 'Bio', saveProfile: 'Save profile',
  },
  common: { cancel: 'Cancel', close: 'Close' },
  auth: { signInTitle: 'Sign in', subtitleDefault: 'Sign in' },
  nav: { signIn: 'Sign in', explore: 'Explore' },
} }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../hooks/useSavedGames', () => ({ useSavedGames }));
vi.mock('../services/savedGamesService', () => ({ resolveSavedGameCatalog: vi.fn().mockResolvedValue([
  { catalog: 'web_arcade', slug: 'narrow.one', title: 'Narrow One live', titleEn: 'Narrow One live', coverUrl: '/live.webp', route: '/game/narrow.one' },
]) }));
vi.mock('../services/dataProvider', () => ({ dataProvider: {
  getProfileByUsername,
  getFollowCounts,
  isFollowingCreator: vi.fn().mockResolvedValue(false),
} }));
vi.mock('../services/gameSubmissionService', () => ({
  getDeveloperTotalGameLikes,
  listDeveloperPublishedGames,
  listMyGameSubmissions,
}));
vi.mock('../services/heroCatalogService', () => ({ listLiveHeroCatalogGames }));

import { UserProfilePage } from './UserProfilePage';

const profile = {
  id: 'owner-1', username: 'owner', display_name: 'Owner', avatar_url: '', bio: '', created_at: '2026-12-28T00:00:00.000Z',
} as Profile;

function renderProfile() {
  return render(<MemoryRouter initialEntries={['/u/owner']}><Routes>
    <Route path="/u/:username" element={<><UserProfilePage /><LocationProbe /></>} />
    <Route path="/game/:slug" element={<LocationProbe />} />
    <Route path="/pc-game/:slug" element={<LocationProbe />} />
    <Route path="/mobile-games/:slug" element={<LocationProbe />} />
  </Routes></MemoryRouter>);
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="profile-location">{location.pathname}</output>;
}

function developerGame(platform: 'web' | 'pc' | 'mobile', route: string | null, id = 'managed-1') {
  return {
    id: `submission-${platform}`,
    developer_name: 'Studio', profile_username: 'owner', profile_display_name: 'Owner', platform,
    title: 'Deep Signal', description: 'A game.', genre: 'Puzzle', tags: [],
    game_url: 'https://games.example.com/deep-signal', cover_image_url: '', platform_meta: {},
    published_game_id: id, published_route: route, created_at: '', updated_at: '',
  };
}

describe('UserProfilePage saved-games privacy and integration', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    authState.user = { id: 'owner-1', display_name: 'Owner' };
    savedState.savedGames = [{ id: 'saved-1', user_id: 'owner-1', catalog: 'web_arcade', game_slug: 'narrow.one', game_title: 'Narrow One', game_cover_url: '/cover.webp', game_route: '/game/narrow.one', created_at: '2026-12-28' }];
    useSavedGames.mockReset().mockReturnValue(savedState);
    getProfileByUsername.mockReset().mockResolvedValue(profile);
    getFollowCounts.mockReset().mockResolvedValue({ followers: 0, following: 0 });
    listDeveloperPublishedGames.mockReset().mockResolvedValue([]);
    getDeveloperTotalGameLikes.mockReset().mockResolvedValue(0);
    listMyGameSubmissions.mockReset().mockResolvedValue([]);
    listLiveHeroCatalogGames.mockReset().mockResolvedValue([]);
    languageState.lang = 'en';
  });

  it('shows saved games to the profile owner and resolves them against live catalog data', async () => {
    renderProfile();
    const savedTab = await screen.findByRole('tab', { name: 'Saved Games (1)' });
    fireEvent.click(savedTab);

    expect(await screen.findByText('Narrow One live')).toBeTruthy();
    expect(useSavedGames).toHaveBeenLastCalledWith({ enabled: true });
  });

  it('never renders another profile visitor’s saved-games tab or data', async () => {
    authState.user = { id: 'visitor-2', display_name: 'Visitor' };
    renderProfile();

    await screen.findByRole('heading', { name: 'Owner' });
    await waitFor(() => expect(useSavedGames).toHaveBeenLastCalledWith({ enabled: false }));
    expect(screen.queryByRole('tab', { name: /Saved Games/ })).toBeNull();
    expect(screen.queryByText('Narrow One live')).toBeNull();
  });

  it.each([
    ['web', '/game/deep-signal', 'Browser', 'متصفح'],
    ['pc', '/pc-game/deep-signal', 'PC', 'PC'],
    ['mobile', '/mobile-games/deep-signal', 'Mobile', 'هاتف'],
  ] as const)('uses a real root-relative %s link and navigates to its detail route in English and Arabic', async (platform, route, englishBadge, arabicBadge) => {
    listDeveloperPublishedGames.mockResolvedValue([developerGame(platform, route)]);
    renderProfile();

    const viewLink = await screen.findByRole('link', { name: 'View game' });
    expect(viewLink.getAttribute('href')).toBe(route);
    expect(screen.getByText(englishBadge)).toBeTruthy();
    fireEvent.click(viewLink);
    await waitFor(() => expect(screen.getByTestId('profile-location').textContent).toBe(route));

    cleanup();
    languageState.lang = 'ar';
    renderProfile();
    const arabicViewLink = await screen.findByRole('link', { name: 'عرض اللعبة' });
    expect(arabicViewLink.getAttribute('href')).toBe(route);
    expect(screen.getByText(arabicBadge)).toBeTruthy();
    fireEvent.click(arabicViewLink);
    await waitFor(() => expect(screen.getByTestId('profile-location').textContent).toBe(route));
  });

  it('keeps the prefilled promotion form link usable while marking it nofollow', async () => {
    listDeveloperPublishedGames.mockResolvedValue([developerGame('pc', '/pc-game/deep-signal')]);
    renderProfile();

    const promotionLink = await screen.findByRole('link', { name: 'Request Spotlight' });
    expect(promotionLink.getAttribute('href')).toContain('/promote?');
    expect(promotionLink.getAttribute('href')).toContain('title=Deep+Signal');
    expect(promotionLink.getAttribute('href')).toContain('url=https%3A%2F%2Fwww.playforgehub.me%2Fpc-game%2Fdeep-signal');
    expect(promotionLink.getAttribute('rel')).toBe('nofollow');
  });

  it('resolves a missing published route from the live catalog using its ID and platform', async () => {
    listDeveloperPublishedGames.mockResolvedValue([developerGame('web', null, 'live-web-id')]);
    listLiveHeroCatalogGames.mockResolvedValue([{
      id: 'live-web-id', catalog: 'web_arcade', slug: 'deep-signal', titleEn: 'Deep Signal', titleAr: 'إشارة من الأعماق',
      summaryEn: '', summaryAr: '', coverUrl: '', genre: 'Puzzle', tags: [], route: '/game/deep-signal',
    }]);
    renderProfile();

    const viewLink = await screen.findByRole('link', { name: 'View game' });
    expect(viewLink.getAttribute('href')).toBe('/game/deep-signal');
  });

  it('shows an unavailable state instead of rendering a dead or unsafe link', async () => {
    listDeveloperPublishedGames.mockResolvedValue([{
      ...developerGame('web', 'relative/path'),
      game_url: 'javascript:alert(1)',
    }]);
    renderProfile();

    expect(await screen.findByText('Game currently unavailable')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'View game' })).toBeNull();
  });

  it('keeps profile tabs scrollable and the edit dialog within a scrollable mobile viewport', async () => {
    renderProfile();

    const tabList = await screen.findByRole('tablist', { name: 'Profile sections' });
    expect(tabList.className).toContain('overflow-x-auto');
    expect(tabList.querySelector('[role="tab"]')?.className).toContain('min-h-11');

    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Creator Profile' });
    expect(dialog.className).toContain('max-h-[90dvh]');
    expect(dialog.className).toContain('overflow-y-auto');
    expect(screen.getByRole('button', { name: 'Close' }).className).toContain('h-11');
  });
});