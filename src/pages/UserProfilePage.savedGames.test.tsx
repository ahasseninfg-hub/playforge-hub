// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../types';

const {
  getProfileByUsername,
  getFollowCounts,
  listDeveloperPublishedGames,
  getDeveloperTotalGameLikes,
  listMyGameSubmissions,
  useSavedGames,
  authState,
  savedState,
} = vi.hoisted(() => ({
  getProfileByUsername: vi.fn(),
  getFollowCounts: vi.fn(),
  listDeveloperPublishedGames: vi.fn(),
  getDeveloperTotalGameLikes: vi.fn(),
  listMyGameSubmissions: vi.fn(),
  useSavedGames: vi.fn(),
  authState: { user: { id: 'owner-1', display_name: 'Owner' } as { id: string; display_name: string } | null, openAuthModal: vi.fn(), setUserProfile: vi.fn() },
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
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: {
  profile: {
    tabs: { bookmarks: 'Saved Games' },
    stats: { bookmarks: 'Saved Games' },
    savedGamesHeading: 'Saved Games',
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

import { UserProfilePage } from './UserProfilePage';

const profile = {
  id: 'owner-1', username: 'owner', display_name: 'Owner', avatar_url: '', bio: '', created_at: '2026-12-28T00:00:00.000Z',
} as Profile;

function renderProfile() {
  return render(<MemoryRouter initialEntries={['/u/owner']}><Routes><Route path="/u/:username" element={<UserProfilePage />} /></Routes></MemoryRouter>);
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