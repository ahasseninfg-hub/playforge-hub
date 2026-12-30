import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminAccess, AdminScopes, DeveloperPublishedGame, ManagedGame } from '../types';
import { resolveAdminAccess } from '../utils/adminAccess';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: true,
  supabase: { from: mocks.from },
}));

import { dataProvider } from './dataProvider';

const publicWebSubmission = {
  id: 'submission-web-1',
  developer_name: 'Studio One',
  platform: 'web',
  title: 'Developer Web Game',
  description: 'Public summary',
  genre: 'Action',
  tags: ['action'],
  game_url: 'https://game.example/',
  cover_image_url: 'https://cdn.example/game.webp',
  platform_meta: { title_ar: 'لعبة ويب' },
  profile_username: 'devone',
  profile_display_name: 'Developer One',
  published_game_id: 'managed-dev-1',
  published_route: '/game/developer.web',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
} as DeveloperPublishedGame;

const developerManagedGame: ManagedGame & { id: string } = {
  id: 'managed-dev-1',
  catalog: 'web_arcade',
  slug: 'developer.web',
  title_en: 'Live Admin Override',
  title_ar: 'تعديل مباشر',
  summary_en: 'Updated public details',
  summary_ar: 'وصف محدث',
  genre: 'puzzle_brain',
  tags: ['edited'],
  screenshots: [],
  rating: 4.7,
  play_url: 'https://game.example/',
  cover_url: 'https://cdn.example/updated.webp',
  featured_hero: false,
  hidden: true,
  allow_iframe: false,
  payload: { developerSubmissionId: publicWebSubmission.id, developer: 'Studio One', customField: 'preserved' },
};

const curatedManagedGame: ManagedGame & { id: string } = {
  ...developerManagedGame,
  id: 'managed-curated-1',
  slug: 'curated-game',
  title_en: 'Curated Browser Game',
  payload: { developer: 'PlayForge' },
};

function makeQuery(table: string, submissions: DeveloperPublishedGame[], games: Array<ManagedGame & { id: string }>) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(async () => ({
      data: table === 'developer_published_game_cards' ? submissions : games,
      error: null,
    })),
  };
  return query;
}

describe('Admin Developer Games data provider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(dataProvider, 'getAdminAccess').mockResolvedValue(
      resolveAdminAccess({ email: 'owner@example.test', configuredOwnerEmail: 'owner@example.test' }) as AdminAccess
    );
    mocks.from.mockImplementation((table: string) => makeQuery(table, [publicWebSubmission], [developerManagedGame, curatedManagedGame]));
  });

  afterEach(() => vi.restoreAllMocks());

  it('reads only published developer submissions and retains hidden managed overrides for admin control', async () => {
    const entries = await dataProvider.listDeveloperGamesForAdmin();

    expect(mocks.from).toHaveBeenCalledWith('developer_published_game_cards');
    expect(entries).toHaveLength(1);
    expect(entries[0].submission.id).toBe('submission-web-1');
    expect(entries[0].game).toMatchObject({
      id: 'managed-dev-1',
      slug: 'developer.web',
      title_en: 'Live Admin Override',
      hidden: true,
      payload: { developerSubmissionId: 'submission-web-1', customField: 'preserved' },
    });
    expect(entries.some(({ game }) => game.title_en === 'Curated Browser Game')).toBe(false);
  });

  it('limits the admin result to platforms granted to the caller', async () => {
    const scopes = { manage_web_games: true } as AdminScopes;
    vi.spyOn(dataProvider, 'getAdminAccess').mockResolvedValue(resolveAdminAccess({
      email: 'web-editor@example.test',
      configuredOwnerEmail: 'owner@example.test',
      adminRow: { role: 'moderator', permissions: { can_add_games: true, can_edit_games: true } },
      adminScopes: scopes,
    }));
    mocks.from.mockImplementation((table: string) => makeQuery(table, [publicWebSubmission], [developerManagedGame, curatedManagedGame]));

    const entries = await dataProvider.listDeveloperGamesForAdmin();

    expect(entries.map(({ submission }) => submission.platform)).toEqual(['web']);
  });
});