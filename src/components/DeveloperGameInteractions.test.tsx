// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeveloperGameAttribution, DeveloperGameLikeButton } from './DeveloperGameInteractions';

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string; display_name: string; avatar_url: string | null },
  openAuthModal: vi.fn(),
  showToast: vi.fn(),
  toggleGameLike: vi.fn(),
  likeCount: 3,
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user, openAuthModal: mocks.openAuthModal }),
}));

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ lang: 'ar' }),
}));

vi.mock('../contexts/ToastContext', () => ({
  useToast: () => ({ showToast: mocks.showToast }),
}));

vi.mock('../services/developerGameEngagementService', () => ({
  DEVELOPER_GAME_LIKES_UPDATED_EVENT: 'playforge:developer-game-likes-updated',
  getDeveloperGameEngagementSummary: vi.fn().mockImplementation(() => Promise.resolve({ likesCount: mocks.likeCount, commentsCount: 0, liked: false })),
  toggleDeveloperGameLike: (id: string) => mocks.toggleGameLike(id),
  addDeveloperGameComment: vi.fn(),
  deleteDeveloperGameComment: vi.fn(),
  listDeveloperGameComments: vi.fn(),
  reportDeveloperGameComment: vi.fn(),
  toggleDeveloperCommentLike: vi.fn(),
  updateDeveloperGameComment: vi.fn(),
}));

const developerGame = {
  id: 'submission-id',
  profile_username: 'hail',
  profile_display_name: 'Hail Studio',
  platform: 'web' as const,
};

afterEach(cleanup);

beforeEach(() => {
  mocks.user = null;
  mocks.openAuthModal.mockReset();
  mocks.showToast.mockReset();
  mocks.toggleGameLike.mockReset();
  mocks.likeCount = 3;
});

describe('DeveloperGameAttribution', () => {
  it('links to the public developer profile and preserves LTR handle ordering in Arabic', () => {
    const { container } = render(
      <MemoryRouter>
        <DeveloperGameAttribution game={developerGame} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'صفحة المطور Hail Studio' }).getAttribute('href')).toBe('/u/hail');
    expect(container.querySelector('span[dir="rtl"]')?.textContent).toContain('بواسطةHail Studio@hail');
  });

  it('uses the single catalog developer name and a localized prefix when available', () => {
    const { container } = render(
      <MemoryRouter>
        <DeveloperGameAttribution game={developerGame} developerName="Jihun Jung (Alba Defense) @hail" />
      </MemoryRouter>,
    );

    expect(container.textContent).toContain('بواسطةJihun Jung (Alba Defense)@hail');
    expect(container.textContent?.match(/Jihun Jung/g)).toHaveLength(1);
  });
});

describe('DeveloperGameLikeButton', () => {
  it('prompts unauthenticated visitors to use the existing sign-in flow', async () => {
    render(<DeveloperGameLikeButton game={developerGame} />);
    const button = await screen.findByRole('button', { name: 'أعجبني' });

    fireEvent.click(button);

    expect(mocks.openAuthModal).toHaveBeenCalledWith('default');
    expect(mocks.toggleGameLike).not.toHaveBeenCalled();
    expect(screen.queryByText('3')).toBeNull();
  });

  it('updates the count optimistically and rolls it back if the like request fails', async () => {
    mocks.user = { id: 'viewer-id', display_name: 'Player', avatar_url: null };
    mocks.toggleGameLike.mockRejectedValue(new Error('Could not save like.'));
    render(<DeveloperGameLikeButton game={developerGame} />);
    const button = await screen.findByRole('button', { name: 'أعجبني' });

    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'إزالة الإعجاب' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(screen.getByRole('button', { name: 'أعجبني' }).getAttribute('aria-pressed')).toBe('false'));
    expect(screen.queryByText('3')).toBeNull();
    expect(mocks.showToast).toHaveBeenCalledWith('Could not save like.', 'error');
  });

  it('shows a properly pluralized count only after it reaches the public threshold', async () => {
    mocks.likeCount = 12;
    render(<DeveloperGameLikeButton game={developerGame} />);

    expect(await screen.findByText('12 إعجاباً')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'أعجبني' })).toBeTruthy();
  });
});