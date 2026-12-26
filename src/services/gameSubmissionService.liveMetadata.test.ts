import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('./supabaseClient', () => ({ supabase: { from: supabaseMocks.from } }));

import { getDeveloperPublishedGameByRoute, listDeveloperPublishedGames } from './gameSubmissionService';

describe('public developer game readers', () => {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    eq: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(),
    then: (resolve: (value: { data: unknown[]; error: null }) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    query.select.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.limit.mockReturnValue(query);
    query.maybeSingle.mockResolvedValue({ data: null, error: null });
    supabaseMocks.from.mockReturnValue(query);
  });

  it('filters profile cards by public username instead of exposing or filtering on user IDs', async () => {
    await listDeveloperPublishedGames('hail');

    expect(supabaseMocks.from).toHaveBeenCalledWith('developer_published_game_cards');
    expect(query.select).toHaveBeenCalledWith('*');
    expect(query.eq).toHaveBeenCalledWith('profile_username', 'hail');
    expect(query.eq).not.toHaveBeenCalledWith('user_id', expect.anything());
  });

  it('loads game attribution from the same curated live-metadata view', async () => {
    await getDeveloperPublishedGameByRoute('/game/valinor');

    expect(supabaseMocks.from).toHaveBeenCalledWith('developer_published_game_cards');
    expect(query.eq).toHaveBeenCalledWith('published_route', '/game/valinor');
    expect(query.limit).toHaveBeenCalledWith(1);
  });
});