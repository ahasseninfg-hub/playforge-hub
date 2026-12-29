// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listDeveloperPublishedGames: vi.fn(),
  getDeveloperGameLikeCounts: vi.fn(),
}));

vi.mock('../services/gameSubmissionService', () => ({ listDeveloperPublishedGames: mocks.listDeveloperPublishedGames }));
vi.mock('../services/developerGameEngagementService', () => ({
  getDeveloperGameLikeCounts: mocks.getDeveloperGameLikeCounts,
  DEVELOPER_GAME_LIKES_UPDATED_EVENT: 'playforge:developer-game-likes-updated',
}));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en' }) }));

import { MemoryRouter } from 'react-router-dom';
import { DeveloperGamesPage } from './DeveloperGamesPage';

const games = [
  { id: 'old', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web', title: 'Older Action', description: 'Game', genre: 'Action', tags: [], game_url: 'https://games.example/old', cover_image_url: '', platform_meta: {}, published_game_id: 'old-row', published_route: '/game/old', created_at: '2026-01-01', updated_at: '2026-01-01' },
  { id: 'popular', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web', title: 'Popular Adventure', description: 'Game', genre: 'Adventure', tags: [], game_url: 'https://games.example/popular', cover_image_url: '', platform_meta: {}, published_game_id: 'popular-row', published_route: '/game/popular', created_at: '2026-02-01', updated_at: '2026-02-01' },
  { id: 'puzzle', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'pc', title: 'Brain game', description: 'Game', genre: 'Memory', tags: [], game_url: 'https://games.example/brain', cover_image_url: '', platform_meta: {}, published_game_id: 'puzzle-row', published_route: '/pc-game/brain', created_at: '2026-03-01', updated_at: '2026-03-01' },
];

describe('Developer Games category rows', () => {
  beforeEach(() => {
    mocks.listDeveloperPublishedGames.mockReset().mockResolvedValue(games);
    mocks.getDeveloperGameLikeCounts.mockReset().mockResolvedValue({ old: 1, popular: 5, puzzle: 0 });
  });
  afterEach(() => cleanup());

  it('uses the unchanged hero and platform tabs, maps legacy URL filters, and hides empty rows', async () => {
    render(<MemoryRouter initialEntries={['/developer-games?genre=Action']}><DeveloperGamesPage /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Developer Games' })).toBeTruthy();
    const tabs = screen.getByRole('tablist', { name: 'Platform filters' });
    expect(within(tabs).getAllByRole('tab')).toHaveLength(4);
    const row = await screen.findByRole('heading', { name: 'Action & Adventure' });
    expect(row).toBeTruthy();
    expect(screen.getByText('Popular Adventure')).toBeTruthy();
    expect(screen.getByText('Older Action')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Puzzle & Brain' })).toBeNull();
  });

  it('shows like counts and keeps cards in descending-like order within a category row', async () => {
    render(<MemoryRouter><DeveloperGamesPage /></MemoryRouter>);

    const row = await screen.findByRole('heading', { name: 'Action & Adventure' });
    const shelf = row.closest('section');
    expect(shelf).not.toBeNull();
    const popular = within(shelf as HTMLElement).getByRole('heading', { name: 'Popular Adventure' });
    const older = within(shelf as HTMLElement).getByRole('heading', { name: 'Older Action' });
    await waitFor(() => expect(popular.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
    expect(within(popular.closest('article') as HTMLElement).getByText('5')).toBeTruthy();
  });
});