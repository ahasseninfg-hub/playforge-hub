import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeveloperPublishedGame } from '../types';

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));

vi.mock('./supabaseClient', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));

import { getDeveloperPublishedGameByRoute, listDeveloperPublishedGames } from './gameSubmissionService';

const visibleGame = {
  id: 'submission-visible',
  platform: 'web',
  title: 'Visible game',
  description: 'Public summary',
  developer_name: 'Studio',
  published_route: '/game/visible-game',
  profile_username: 'dev',
  profile_display_name: 'Developer',
  created_at: '2026-01-02T00:00:00.000Z',
} as DeveloperPublishedGame;
const hiddenGame = {
  ...visibleGame,
  id: 'submission-hidden',
  title: 'Hidden game',
  published_route: '/mobile-games/hidden-game',
  platform: 'mobile',
} as DeveloperPublishedGame;

function makeQuery(rows: DeveloperPublishedGame[]) {
  let matches = [...rows];
  const query = {
    select: vi.fn(() => query),
    order: vi.fn(async () => ({ data: matches, error: null })),
    eq: vi.fn((column: string, value: string) => {
      matches = matches.filter((row) => (row as unknown as Record<string, unknown>)[column] === value);
      return query;
    }),
    limit: vi.fn(() => query),
    maybeSingle: vi.fn(async () => ({ data: matches[0] ?? null, error: null })),
  };
  return query;
}

describe('public developer catalog hidden-game filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockImplementation(() => makeQuery([visibleGame, hiddenGame]));
    mocks.rpc.mockResolvedValue({ data: [{ catalog: 'mobile_official', slug: 'hidden-game' }], error: null });
  });

  it('keeps hidden published submissions manageable through admin but filters them from public readers', async () => {
    const publicGames = await listDeveloperPublishedGames();

    expect(publicGames.map(({ id }) => id)).toEqual(['submission-visible']);
    expect(mocks.rpc).toHaveBeenCalledWith('list_hidden_managed_game_slugs');
  });

  it('does not resolve a hidden published route for public detail pages', async () => {
    const result = await getDeveloperPublishedGameByRoute('/mobile-games/hidden-game');

    expect(result).toBeNull();
  });
});