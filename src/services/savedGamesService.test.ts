import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('./supabaseClient', () => ({ supabase: { from }, isSupabaseConfigured: true }));

import { listSavedGames, setSavedGame } from './savedGamesService';

describe('savedGamesService', () => {
  let result: { data?: unknown; error: { code?: string } | null };
  let query: {
    select: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    eq: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    then: (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) => unknown;
  };

  beforeEach(() => {
    result = { data: null, error: null };
    query = {
      select: vi.fn(),
      insert: vi.fn(),
      delete: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    for (const method of [query.select, query.insert, query.delete, query.eq, query.order]) {
      method.mockReturnValue(query);
    }
    from.mockReset().mockReturnValue(query);
  });

  it('saves and removes all three catalogs, including web slugs with dots', async () => {
    const inputs = [
      { catalog: 'web_arcade' as const, slug: 'narrow.one', title: 'Narrow One', coverUrl: '/web.webp' },
      { catalog: 'pc_official' as const, slug: 'pc_game_2', title: 'PC Game', coverUrl: '/pc.webp' },
      { catalog: 'mobile_official' as const, slug: 'mobile-123', title: 'Mobile Game', coverUrl: '/mobile.webp' },
    ];

    for (const input of inputs) await setSavedGame('owner-1', input, true);
    expect(query.insert.mock.calls.map(([row]) => [row.catalog, row.game_slug])).toEqual([
      ['web_arcade', 'narrow.one'],
      ['pc_official', 'pc_game_2'],
      ['mobile_official', 'mobile-123'],
    ]);
    expect(query.insert.mock.calls[0][0].game_route).toBe('/game/narrow.one');

    for (const input of inputs) await setSavedGame('owner-1', input, false);
    expect(query.delete).toHaveBeenCalledTimes(3);
    expect(query.eq).toHaveBeenCalledWith('game_slug', 'narrow.one');
  });

  it('loads records through an owner-scoped query and reports Supabase failures', async () => {
    result = { data: [{ id: 'save-1', user_id: 'owner-1', catalog: 'web_arcade', game_slug: 'narrow.one' }], error: null };
    await expect(listSavedGames('owner-1')).resolves.toHaveLength(1);
    expect(from).toHaveBeenCalledWith('saved_games');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner-1');

    result = { data: null, error: { code: '42501' } };
    await expect(listSavedGames('owner-1')).rejects.toMatchObject({ code: '42501' });
  });
});