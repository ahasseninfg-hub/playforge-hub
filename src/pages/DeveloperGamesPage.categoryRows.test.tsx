// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  { id: 'old', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web', title: 'Older Action', description: 'Game', genre: 'Action', tags: [], game_url: 'https://games.example/old', cover_image_url: '', platform_meta: {}, published_game_id: 'old-row', published_route: '/game/old', created_at: '2026-01-01', updated_at: '2026-01-01', approved_at: '2026-12-28' },
  { id: 'popular', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web', title: 'Popular Adventure', description: 'Game', genre: 'Adventure', tags: [], game_url: 'https://games.example/popular', cover_image_url: '', platform_meta: {}, published_game_id: 'popular-row', published_route: '/game/popular', created_at: '2026-02-01', updated_at: '2026-02-01', approved_at: '2026-12-20' },
  { id: 'puzzle', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'pc', title: 'Brain game', description: 'Game', genre: 'Memory', tags: [], game_url: 'https://games.example/brain', cover_image_url: '', platform_meta: {}, published_game_id: 'puzzle-row', published_route: '/pc-game/brain', created_at: '2026-03-01', updated_at: '2026-03-01', approved_at: '2026-12-24' },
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
    expect(within(row.closest('section') as HTMLElement).getByText('Popular Adventure')).toBeTruthy();
    expect(within(row.closest('section') as HTMLElement).getByText('Older Action')).toBeTruthy();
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

  it('shows a five-card-capable newest shelf before category rows, independent of likes and respecting platform filters', async () => {
    render(<MemoryRouter><DeveloperGamesPage /></MemoryRouter>);
    const newestHeading = await screen.findByRole('heading', { name: 'Newest Developer Games' });
    const newestShelf = newestHeading.closest('section') as HTMLElement;
    const newestTitles = within(newestShelf).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(newestTitles.slice(1)).toEqual(['Older Action', 'Brain game', 'Popular Adventure']);
    expect(within(newestShelf).getAllByText('New')).toHaveLength(3);
    const categoryHeading = screen.getByRole('heading', { name: 'Action & Adventure' });
    expect(newestHeading.compareDocumentPosition(categoryHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    cleanup();
    render(<MemoryRouter initialEntries={['/developer-games?platform=pc']}><DeveloperGamesPage /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Newest Developer Games' })).toBeTruthy();
    expect(screen.queryByText('Older Action')).toBeNull();
    expect(await screen.findAllByText('Brain game')).toHaveLength(2);
  });

  it('hides the newest shelf for a category selection and active search', async () => {
    render(<MemoryRouter initialEntries={['/developer-games?genre=Action']}><DeveloperGamesPage /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Action & Adventure' });
    expect(screen.queryByRole('heading', { name: 'Newest Developer Games' })).toBeNull();
    const search = screen.getByPlaceholderText('Search game, developer, or genre');
    fireEvent.change(search, { target: { value: 'Popular' } });
    expect(screen.queryByRole('heading', { name: 'Newest Developer Games' })).toBeNull();
  });
});