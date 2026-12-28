// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listSavedGames, setSavedGame, auth, showToast } = vi.hoisted(() => ({
  listSavedGames: vi.fn(),
  setSavedGame: vi.fn(),
  auth: { user: { id: 'owner-1' } as { id: string } | null, openAuthModal: vi.fn() },
  showToast: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ t: { profile: {
  signInToSave: 'Sign in to save games to your profile',
  savedToast: 'Saved to your profile',
  removedToast: 'Removed from saved games',
  saveFailed: 'Could not save this game. Try again.',
} } }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast }) }));
vi.mock('../services/savedGamesService', () => ({ listSavedGames, setSavedGame }));

import { useSavedGames } from './useSavedGames';

describe('useSavedGames', () => {
  beforeEach(() => {
    auth.user = { id: 'owner-1' };
    auth.openAuthModal.mockReset();
    showToast.mockReset();
    listSavedGames.mockReset().mockResolvedValue([]);
    setSavedGame.mockReset().mockResolvedValue(undefined);
  });

  it('loads saved state and optimistically toggles with success feedback', async () => {
    const { result } = renderHook(() => useSavedGames());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.toggleSavedGame({ catalog: 'web_arcade', slug: 'narrow.one', title: 'Narrow One' });
    });

    expect(result.current.isSaved('web_arcade', 'narrow.one')).toBe(true);
    expect(setSavedGame).toHaveBeenCalledWith('owner-1', expect.objectContaining({ slug: 'narrow.one' }), true);
    expect(showToast).toHaveBeenCalledWith('Saved to your profile', 'success');
  });

  it('restores persisted saves on load and removes them optimistically', async () => {
    listSavedGames.mockResolvedValue([{
      id: 'persisted-save', user_id: 'owner-1', catalog: 'mobile_official', game_slug: 'mobile-game',
      game_title: 'Mobile Game', game_cover_url: null, game_route: '/mobile-games/mobile-game', created_at: '2026-12-28',
    }]);
    const { result } = renderHook(() => useSavedGames());
    await waitFor(() => expect(result.current.isSaved('mobile_official', 'mobile-game')).toBe(true));

    await act(async () => {
      await result.current.toggleSavedGame({ catalog: 'mobile_official', slug: 'mobile-game', title: 'Mobile Game' });
    });

    expect(result.current.isSaved('mobile_official', 'mobile-game')).toBe(false);
    expect(setSavedGame).toHaveBeenCalledWith('owner-1', expect.objectContaining({ slug: 'mobile-game' }), false);
    expect(showToast).toHaveBeenCalledWith('Removed from saved games', 'success');
  });

  it('blocks duplicate rapid clicks while a save request is still in flight', async () => {
    let finishSave!: () => void;
    setSavedGame.mockReturnValue(new Promise<void>((resolve) => { finishSave = resolve; }));
    const { result } = renderHook(() => useSavedGames());
    await waitFor(() => expect(result.current.loading).toBe(false));
    let firstRequest!: Promise<void>;

    act(() => {
      firstRequest = result.current.toggleSavedGame({ catalog: 'web_arcade', slug: 'narrow.one', title: 'Narrow One' });
    });
    expect(result.current.isPending('web_arcade', 'narrow.one')).toBe(true);
    await act(async () => {
      await result.current.toggleSavedGame({ catalog: 'web_arcade', slug: 'narrow.one', title: 'Narrow One' });
    });
    expect(setSavedGame).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishSave();
      await firstRequest;
    });
  });

  it('rolls back optimistic state and reports a safe diagnostic on persistence failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setSavedGame.mockRejectedValue(Object.assign(new Error('SAVE_FAILED'), { code: '42501' }));
    const { result } = renderHook(() => useSavedGames());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.toggleSavedGame({ catalog: 'pc_official', slug: 'pc_game', title: 'PC Game' });
    });

    expect(result.current.isSaved('pc_official', 'pc_game')).toBe(false);
    expect(showToast).toHaveBeenCalledWith('Could not save this game. Try again.', 'error');
    expect(warn).toHaveBeenCalledWith('[saved-games] toggle failed', { code: '42501' });
    warn.mockRestore();
  });

  it('prompts signed-out visitors to authenticate instead of saving silently', async () => {
    auth.user = null;
    const { result } = renderHook(() => useSavedGames());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.toggleSavedGame({ catalog: 'mobile_official', slug: 'mobile-game', title: 'Mobile Game' });
    });

    expect(auth.openAuthModal).toHaveBeenCalledWith('bookmark');
    expect(showToast).toHaveBeenCalledWith('Sign in to save games to your profile', 'info');
    expect(setSavedGame).not.toHaveBeenCalled();
  });

  it('hides the previous account records immediately when the signed-in user changes', async () => {
    listSavedGames.mockResolvedValueOnce([{
      id: 'private-save', user_id: 'owner-1', catalog: 'web_arcade', game_slug: 'narrow.one',
      game_title: 'Narrow One', game_cover_url: null, game_route: '/game/narrow.one', created_at: '2026-12-28',
    }]).mockResolvedValueOnce([]);
    const { result, rerender } = renderHook(() => useSavedGames());
    await waitFor(() => expect(result.current.isSaved('web_arcade', 'narrow.one')).toBe(true));

    auth.user = { id: 'owner-2' };
    rerender();

    expect(result.current.savedGames).toEqual([]);
    await waitFor(() => expect(listSavedGames).toHaveBeenCalledWith('owner-2'));
  });
});