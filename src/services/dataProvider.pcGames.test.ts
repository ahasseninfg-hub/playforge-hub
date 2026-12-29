import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminAccess, ExternalGame, ManagedGame } from '../types';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  getPcGameCatalog: vi.fn(),
  getWebArcadeCatalog: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: true,
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));

vi.mock('./catalogService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./catalogService')>()),
  getPcGameCatalog: mocks.getPcGameCatalog,
  getWebArcadeCatalog: mocks.getWebArcadeCatalog,
}));

import { dataProvider } from './dataProvider';
import { getPcGameCatalog } from './catalogService';
import { resolveAdminAccess } from '../utils/adminAccess';
import { mapStaticPcGameToManagedGame } from '../utils/pcGameCatalog';
import type { PcCatalogEntry } from '../types/catalogs';

const staticPcGame: PcCatalogEntry = {
  id: 'pc-steam-632470',
  slug: 'disco-elysium-the-final-cut',
  title_en: 'Disco Elysium - The Final Cut',
  title_ar: 'Disco Elysium - The Final Cut',
  summary_en: 'Static English summary',
  summary_ar: 'Static Arabic summary',
  genre: 'RPG',
  tags: ['PC'],
  pricing: 'paid',
  publisher: 'Static publisher',
  developer: 'Static developer',
  releaseYear: '2019',
  steamAppId: '632470',
  officialUrl: 'https://store.steampowered.com/app/632470/',
  coverUrl: 'https://cdn.example/disco.webp',
  rating: 4.8,
  source: 'steam',
};

const managedPcGame: ManagedGame = {
  id: 'managed-pc-1',
  catalog: 'pc_official',
  slug: staticPcGame.slug,
  title_en: 'Admin title',
  title_ar: 'عنوان المشرف',
  summary_en: 'Admin English summary',
  summary_ar: 'وصف المشرف',
  genre: 'Adventure',
  tags: ['Edited'],
  screenshots: [],
  rating: 4.2,
  play_url: '',
  cover_url: 'https://cdn.example/admin.webp',
  featured_hero: true,
  hidden: true,
  allow_iframe: false,
  payload: { officialStoreLinks: [{ platform: 'Steam', url: staticPcGame.officialUrl }] },
};

function mockManagedRows(rows: ManagedGame[], externalRows: ExternalGame[] = []) {
  mocks.from.mockImplementation((table: string) => ({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: table === 'external_games' ? externalRows : table === 'managed_games' ? rows : [], error: null }),
  }));
}

describe('Admin PC catalog data provider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(dataProvider, 'getAdminAccess').mockResolvedValue(
      resolveAdminAccess({ email: 'owner@example.test', configuredOwnerEmail: 'owner@example.test' }) as AdminAccess
    );
    vi.mocked(getPcGameCatalog).mockResolvedValue([staticPcGame]);
    vi.mocked(mocks.getWebArcadeCatalog).mockResolvedValue([]);
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    mockManagedRows([]);
  });

  afterEach(() => vi.restoreAllMocks());

  it('includes static PC catalog games in the admin list', async () => {
    const entries = await dataProvider.listOfficialPcGamesForAdmin();

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      source: 'built-in',
      isBuiltin: true,
      game: {
        catalog: 'pc_official',
        slug: staticPcGame.slug,
        title_en: staticPcGame.title_en,
        hidden: false,
        payload: {
          officialStoreLinks: [{ platform: 'Steam', url: staticPcGame.officialUrl }],
        },
      },
    });
  });

  it('prefers a database override for the matching static slug without duplicating it', async () => {
    mockManagedRows([managedPcGame]);

    const entries = await dataProvider.listOfficialPcGamesForAdmin();

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      game: managedPcGame,
      source: 'db',
      isBuiltin: true,
    });
  });

  it('keeps database-only PC rows when the static catalog cannot be loaded', async () => {
    vi.mocked(getPcGameCatalog).mockRejectedValue(new Error('Catalog unavailable'));
    mockManagedRows([managedPcGame]);

    const entries = await dataProvider.listOfficialPcGamesForAdmin();

    expect(entries).toEqual([{ game: managedPcGame, source: 'db', isBuiltin: false }]);
  });

  it('saves a visibility change for a static-only PC game through the no-ID edit path', async () => {
    const staticGame = mapStaticPcGameToManagedGame(staticPcGame);
    mocks.rpc.mockResolvedValue({ data: { ...staticGame, id: 'managed-pc-override', hidden: true }, error: null });

    await dataProvider.saveManagedGame({ ...staticGame, hidden: true }, 'edit');

    expect(mocks.rpc).toHaveBeenCalledWith('save_managed_game', {
      p_game: expect.objectContaining({ catalog: 'pc_official', slug: staticPcGame.slug, hidden: true }),
      p_mode: 'edit',
    });
    const savedRecord = mocks.rpc.mock.calls[0][1].p_game as ManagedGame;
    expect(savedRecord).not.toHaveProperty('id');
  });

  it('uses live external-game database fields instead of matching static seed values', async () => {
    const staticWebGame: ExternalGame = {
      id: 'web-static-1', slug: 'live-override-game', title_ar: 'عنوان ثابت', title_en: 'Static title',
      summary_ar: 'وصف ثابت', summary_en: 'Static description', guide_ar: '', guide_en: '', tips_ar: [], tips_en: [], controls_json: [],
      external_url: 'https://static.example/game', platform: 'web', genre: 'Puzzle', genres: ['Puzzle'],
      cover_url: 'https://static.example/cover.png', screenshots: [], tags: ['Static'], created_at: '2020-01-01T00:00:00Z', rating: 3.2,
    };
    const liveWebGame: ExternalGame = {
      ...staticWebGame,
      title_ar: 'عنوان حي', title_en: 'Live database title',
      summary_ar: 'وصف حي', summary_en: 'Live database description',
      external_url: 'https://live.example/game', genre: 'Action', genres: ['Action'], tags: ['Database'],
      cover_url: 'https://live.example/cover.png', rating: 4.9,
    };
    vi.mocked(mocks.getWebArcadeCatalog).mockResolvedValue([staticWebGame]);
    mockManagedRows([], [liveWebGame]);

    const games = await dataProvider.listExternalGames();

    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      title_en: 'Live database title',
      summary_en: 'Live database description',
      external_url: 'https://live.example/game',
      genre: 'Action',
      tags: ['Database'],
      cover_url: 'https://live.example/cover.png',
      rating: 4.9,
    });
  });

  it('keeps developer submission overrides out of the admin-curated Web catalog', async () => {
    const curatedWebGame: ExternalGame = {
      id: 'web-curated-1', slug: 'curated-game', title_ar: 'لعبة مختارة', title_en: 'Curated game',
      summary_ar: 'وصف', summary_en: 'Description', guide_ar: '', guide_en: '', tips_ar: [], tips_en: [], controls_json: [],
      external_url: 'https://curated.example/game', platform: 'web', genre: 'Arcade', genres: ['Arcade'],
      cover_url: 'https://curated.example/cover.png', screenshots: [], tags: [], created_at: '2026-01-01', rating: 4,
    };
    const developerOverride: ManagedGame = {
      ...managedPcGame, id: 'developer-managed-1', catalog: 'web_arcade', slug: 'developer-submission',
      title_en: 'Developer game', payload: { developerSubmissionId: 'submission-1' },
    };
    vi.mocked(mocks.getWebArcadeCatalog).mockResolvedValue([curatedWebGame]);
    mockManagedRows([developerOverride]);

    const games = await dataProvider.listExternalGames();

    expect(games.map((game) => game.slug)).toEqual(['curated-game']);
  });

  it('does not expose developer submissions in the admin-curated PC management list', async () => {
    const developerOverride: ManagedGame = {
      ...managedPcGame, id: 'developer-managed-pc-1', slug: 'developer-pc-game',
      payload: { developerSubmissionId: 'submission-pc-1' },
    };
    mockManagedRows([developerOverride]);

    const entries = await dataProvider.listOfficialPcGamesForAdmin();

    expect(entries.some(({ game }) => game.id === developerOverride.id)).toBe(false);
    expect(entries.map(({ game }) => game.slug)).toEqual([staticPcGame.slug]);
  });
});