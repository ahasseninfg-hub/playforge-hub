import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminAccess, ManagedGame } from '../types';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  getPcGameCatalog: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: true,
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));

vi.mock('./catalogService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./catalogService')>()),
  getPcGameCatalog: mocks.getPcGameCatalog,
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

function mockManagedRows(rows: ManagedGame[]) {
  const query = {
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: rows, error: null }),
  };
  mocks.from.mockReturnValue(query);
}

describe('Admin PC catalog data provider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(dataProvider, 'getAdminAccess').mockResolvedValue(
      resolveAdminAccess({ email: 'owner@example.test', configuredOwnerEmail: 'owner@example.test' }) as AdminAccess
    );
    vi.mocked(getPcGameCatalog).mockResolvedValue([staticPcGame]);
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
});