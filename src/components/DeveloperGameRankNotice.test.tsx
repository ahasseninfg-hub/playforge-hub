// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listDeveloperPublishedGames: vi.fn(),
  getDeveloperGameLikeCounts: vi.fn(),
  language: { lang: 'en' as 'ar' | 'en' },
}));

vi.mock('../services/gameSubmissionService', () => ({ listDeveloperPublishedGames: mocks.listDeveloperPublishedGames }));
vi.mock('../services/developerGameEngagementService', () => ({
  getDeveloperGameLikeCounts: mocks.getDeveloperGameLikeCounts,
  DEVELOPER_GAME_LIKES_UPDATED_EVENT: 'playforge:developer-game-likes-updated',
}));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: mocks.language.lang }) }));

import { DeveloperGameRankNotice } from './DeveloperGameRankNotice';

const games = [
  { id: 'target', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web', title: 'Target', description: '', genre: 'Action', tags: [], game_url: '', cover_image_url: '', platform_meta: {}, published_game_id: 'target-row', published_route: '/game/target', created_at: '2026-01-01', updated_at: '2026-01-01' },
  { id: 'other', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web', title: 'Other', description: '', genre: 'Adventure', tags: [], game_url: '', cover_image_url: '', platform_meta: {}, published_game_id: 'other-row', published_route: '/game/other', created_at: '2026-02-01', updated_at: '2026-02-01' },
];

describe('DeveloperGameRankNotice', () => {
  beforeEach(() => {
    mocks.language.lang = 'en';
    mocks.listDeveloperPublishedGames.mockReset().mockResolvedValue(games);
    mocks.getDeveloperGameLikeCounts.mockReset().mockResolvedValue({ target: 2, other: 1 });
  });
  afterEach(() => cleanup());

  it('waits for public counts and updates rank immediately when another game gains likes', async () => {
    render(<DeveloperGameRankNotice submissionId="target" />);
    expect(screen.queryByText(/Current rank/)).toBeNull();
    await screen.findByText(/Current rank:/);
    expect(screen.getByText('#1')).toBeTruthy();

    act(() => {
      window.dispatchEvent(new CustomEvent('playforge:developer-game-likes-updated', {
        detail: { submissionId: 'other', likesCount: 3 },
      }));
    });

    await waitFor(() => expect(screen.getByText('#2')).toBeTruthy());
  });

  it('renders the localized Arabic category and isolates the rank number', async () => {
    mocks.language.lang = 'ar';
    render(<DeveloperGameRankNotice submissionId="target" />);
    await screen.findByText(/الترتيب الحالي/);
    expect(screen.getByText('#1').getAttribute('dir')).toBe('ltr');
    expect(screen.getByText(/أكشن ومغامرات/)).toBeTruthy();
  });
});