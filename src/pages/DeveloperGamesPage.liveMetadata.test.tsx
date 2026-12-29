// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { en } from '../i18n/en';
import type { DeveloperPublishedGame } from '../types';
import { DeveloperGamesPage } from './DeveloperGamesPage';

const serviceMocks = vi.hoisted(() => ({
  listDeveloperPublishedGames: vi.fn(),
  getDeveloperGameLikeCounts: vi.fn().mockResolvedValue({ 'submission-id': 0 }),
}));

vi.mock('../services/gameSubmissionService', () => serviceMocks);
vi.mock('../services/developerGameEngagementService', () => ({
  getDeveloperGameLikeCounts: serviceMocks.getDeveloperGameLikeCounts,
  DEVELOPER_GAME_LIKES_UPDATED_EVENT: 'playforge:developer-game-likes-updated',
}));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: en }) }));

function makeGame(overrides: Partial<DeveloperPublishedGame> = {}): DeveloperPublishedGame {
  return {
    id: 'submission-id',
    developer_name: 'Updated Studio',
    profile_username: 'updated-studio',
    profile_display_name: 'Updated Studio',
    platform: 'web',
    title: 'Updated Live Game',
    description: 'Updated live description from the published catalog.',
    genre: 'Puzzle',
    tags: ['puzzle'],
    game_url: 'https://games.example.com/play',
    cover_image_url: 'https://images.example.com/new-cover.webp',
    platform_meta: {},
    published_game_id: 'managed-game-id',
    published_route: '/game/updated-live-game',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-26T14:00:00.123456Z',
    ...overrides,
  };
}

describe('DeveloperGamesPage live metadata refresh', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders refreshed metadata and cache-busts the latest cover on focus', async () => {
    serviceMocks.listDeveloperPublishedGames
      .mockResolvedValueOnce([makeGame()])
      .mockResolvedValueOnce([makeGame({
        title: 'Freshly Edited Title',
        description: 'Freshly edited description.',
        developer_name: 'Fresh Studio',
        profile_display_name: 'Fresh Studio',
        genre: 'Adventure',
        cover_image_url: 'https://images.example.com/fresh-cover.webp',
        updated_at: '2026-12-26T14:01:02.654321Z',
      })]);
    const { container } = render(<MemoryRouter><DeveloperGamesPage /></MemoryRouter>);

    expect(await screen.findAllByRole('heading', { name: 'Updated Live Game' })).toHaveLength(2);
    act(() => window.dispatchEvent(new Event('focus')));

    expect(await screen.findAllByRole('heading', { name: 'Freshly Edited Title' })).toHaveLength(2);
    expect(screen.getAllByText('Freshly edited description.')).toHaveLength(2);
    expect(screen.getAllByText('Fresh Studio')).toHaveLength(2);
    const cover = container.querySelector('img');
    expect(cover?.getAttribute('src')).toContain('fresh-cover.webp');
    expect(cover?.getAttribute('src')).toContain('pfh=2026-12-26T14%3A01%3A02.654321Z');
  });
});