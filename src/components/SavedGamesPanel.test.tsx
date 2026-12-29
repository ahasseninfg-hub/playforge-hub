// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SavedGamesPanel } from './SavedGamesPanel';
import { resolveSavedGameRows, type SavedGameRecord } from '../utils/savedGames';

vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: {
  profile: {
    savedGamesHeading: 'Saved Games',
    savedGameFilters: { all: 'All', web: 'Web', pc: 'PC', mobile: 'Mobile' },
    savedGameCatalogs: { web: 'Web Arcade', pc: 'PC', mobile: 'Mobile' },
    savedLoadFailed: 'Could not load saved games.', retrySavedGames: 'Retry',
    savedGamesEmpty: 'No saved games yet', savedGamesEmptyHint: 'Save a game to see it here.',
    unavailableSavedGame: 'This game is unavailable.', removeSavedGame: 'Remove from saved games',
  },
  nav: { explore: 'Explore games' },
} }) }));
vi.mock('./GameCoverImage', () => ({ GameCoverImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));

const records: SavedGameRecord[] = [
  { id: '1', user_id: 'owner-1', catalog: 'web_arcade', game_slug: 'narrow.one', game_title: 'Old web title', game_cover_url: '/old.webp', game_route: null, created_at: '2026-12-28' },
  { id: '2', user_id: 'owner-1', catalog: 'pc_official', game_slug: 'pc-game', game_title: 'PC title', game_cover_url: '/pc.webp', game_route: null, created_at: '2026-12-27' },
  { id: '3', user_id: 'owner-1', catalog: 'mobile_official', game_slug: 'hidden-mobile', game_title: 'Old mobile title', game_cover_url: '/mobile.webp', game_route: null, created_at: '2026-12-26' },
];

describe('SavedGamesPanel', () => {
  it('shows live catalog values, filters catalogs, removes promptly, and preserves unavailable snapshots', () => {
    const onRemove = vi.fn();
    const games = resolveSavedGameRows(records, [
      { catalog: 'web_arcade', slug: 'narrow.one', title: 'Live Narrow One', titleAr: 'نارو ون', titleEn: 'Live Narrow One', coverUrl: '/live.webp', route: '/game/narrow.one' },
      { catalog: 'pc_official', slug: 'pc-game', title: 'Live PC', coverUrl: '/live-pc.webp', route: '/pc-game/pc-game' },
    ]);
    const view = render(<MemoryRouter><SavedGamesPanel games={games} loading={false} error={false} onRetry={vi.fn()} onRemove={onRemove} /></MemoryRouter>);

    expect(screen.getByText('Live Narrow One')).toBeTruthy();
    expect(screen.getByText('Live PC')).toBeTruthy();
    expect(screen.getByText('Old mobile title')).toBeTruthy();
    expect(screen.getByText('This game is unavailable.')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();

    const pcFilter = screen.getByRole('button', { name: 'PC' });
    expect(pcFilter.className).toContain('min-h-11');
    fireEvent.click(pcFilter);
    expect(screen.getByText('Live PC')).toBeTruthy();
    expect(screen.queryByText('Live Narrow One')).toBeNull();

    const removeButton = screen.getByRole('button', { name: 'Remove from saved games: Live PC' });
    expect(removeButton.className).toContain('min-h-11');
    fireEvent.click(removeButton);
    expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ game_slug: 'pc-game', catalog: 'pc_official' }));
    view.unmount();
  });

  it('renders retry and explore empty states', () => {
    const onRetry = vi.fn();
    const view = render(<MemoryRouter><SavedGamesPanel games={[]} loading={false} error onRetry={onRetry} onRemove={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
    view.rerender(<MemoryRouter><SavedGamesPanel games={[]} loading={false} error={false} onRetry={onRetry} onRemove={vi.fn()} /></MemoryRouter>);
    expect(screen.getByText('No saved games yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore games' })).toBeTruthy();
  });
});