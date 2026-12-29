// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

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

import { DeveloperGameRankNotice } from './DeveloperGameRankNotice';

describe('DeveloperGameRankNotice', () => {
  afterEach(() => cleanup());

  it('hides public rank notices while public rank badges are disabled', async () => {
    render(<DeveloperGameRankNotice submissionId="target" />);
    expect(screen.queryByText(/Current rank|الترتيب الحالي/)).toBeNull();
    expect(mocks.listDeveloperPublishedGames).not.toHaveBeenCalled();
    expect(mocks.getDeveloperGameLikeCounts).not.toHaveBeenCalled();
  });
});