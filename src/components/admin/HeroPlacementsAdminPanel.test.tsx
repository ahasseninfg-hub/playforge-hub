// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HeroPlacementsAdminPanel } from './HeroPlacementsAdminPanel';

const mocks = vi.hoisted(() => ({
  listLiveHeroCatalogGames: vi.fn(),
  setGameHeroPlacement: vi.fn(),
  listGameHeroPlacements: vi.fn(),
}));

afterEach(() => cleanup());

vi.mock('../../services/heroCatalogService', () => ({ listLiveHeroCatalogGames: mocks.listLiveHeroCatalogGames }));
vi.mock('../../services/gameHeroPlacementService', () => ({ setGameHeroPlacement: mocks.setGameHeroPlacement, listGameHeroPlacements: mocks.listGameHeroPlacements }));

const emptyScopes = {
  manage_web_games: false,
  manage_pc_games: false,
  manage_mobile_games: false,
  manage_game_submissions: false,
  manage_featured_games: false,
  manage_hero_placements: false,
  send_developer_emails: false,
  manage_complaints: false,
  manage_announcements: false,
  manage_settings: false,
};

const games = Array.from({ length: 8 }, (_, index) => ({
  catalog: index % 2 === 0 ? 'web_arcade' as const : 'pc_official' as const,
  slug: `hero-game-${index + 1}`,
  titleEn: `Hero Game ${index + 1}`,
  titleAr: `لعبة هيرو ${index + 1}`,
  summaryEn: 'Game summary',
  summaryAr: 'وصف اللعبة',
  coverUrl: `https://example.com/${index + 1}.png`,
  genre: 'Arcade',
  tags: [],
  rating: 4.5,
  route: `/game/hero-game-${index + 1}`,
}));

describe('HeroPlacementsAdminPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listLiveHeroCatalogGames.mockResolvedValue(games);
    mocks.listGameHeroPlacements.mockResolvedValue([]);
    mocks.setGameHeroPlacement.mockResolvedValue(undefined);
  });

  it('shows all four independent views and explains the capped fallback', async () => {
    render(<HeroPlacementsAdminPanel isArabic={false} isOwner scopes={emptyScopes} />);

    expect(await screen.findByText('Fallback mode: 5 of 5 visible games. Add an explicit pick to replace it.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Homepage Hero' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Browser Arcade Hero' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'PC Games Hero' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mobile Games Hero' })).toBeTruthy();
  });

  it('only exposes views covered by the current admin scopes', async () => {
    render(<HeroPlacementsAdminPanel isArabic={false} scopes={{ ...emptyScopes, manage_mobile_games: true }} isOwner={false} />);

    expect(await screen.findByRole('tab', { name: 'Mobile Games Hero' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Homepage Hero' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Browser Arcade Hero' })).toBeNull();
  });

  it('lets the dedicated Hero scope manage all four placement views without catalog scopes', async () => {
    render(<HeroPlacementsAdminPanel isArabic={false} scopes={{ ...emptyScopes, manage_hero_placements: true }} isOwner={false} />);

    expect(await screen.findByRole('tab', { name: 'Homepage Hero' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Browser Arcade Hero' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'PC Games Hero' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mobile Games Hero' })).toBeTruthy();
  });

  it('saves a section assignment independently from the homepage placement', async () => {
    render(<HeroPlacementsAdminPanel isArabic={false} isOwner={false} scopes={{ ...emptyScopes, manage_web_games: true }} />);
    await screen.findByText('Hero Game 1');
    fireEvent.click(screen.getAllByRole('button', { name: 'Add to Hero' })[0]);

    await waitFor(() => expect(mocks.setGameHeroPlacement).toHaveBeenCalledWith(expect.objectContaining({
      catalog: 'web_arcade',
      slug: 'hero-game-1',
      placement: 'section',
      enabled: true,
    })));
  });
});