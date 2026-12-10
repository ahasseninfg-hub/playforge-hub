import {
  SEED_COMMENTS,
  SEED_COMMUNITY_GAMES,
  SEED_DEMO_PROFILES,
} from '../data/seedCommunityGames';
import { SEED_EXTERNAL_GAMES } from '../data/seedExternalGames';
import { SEED_PC_VAULT_GAMES } from '../data/seedPcVaultGames';
import type {
  CommunityGame,
  ExternalGame,
  GameComment,
  AdminCatalogGame,
  AdminAccess,
  AdminPermissions,
  AdminUser,
  ManagedGame,
  PcVaultGame,
  Profile,
  PcVaultSystemRequirements,
  SiteSetting,
  SupportTicket,
  SupportTicketStatus,
  SupportTicketType,
} from '../types';
import { generateTitleCover } from '../utils/coverPresets';
import { sanitizeGameHtml } from '../utils/sanitizeGameHtml';
import { compressImageToWebP } from '../utils/imageCompressor';
import { normalizeScreenshotUrls } from '../utils/screenshotUrls';
import { normalizeAdminPermissions, resolveAdminAccess } from '../utils/adminAccess';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { listSiteSettings } from './siteSettings';

const DEMO_STORE_KEY = 'playforge_demo_store_v1';
const DEMO_AUTH_USER_KEY = 'playforge_demo_auth_uid';
const MANAGED_GAMES_CACHE_KEY = 'playforge_managed_games_v1';
const EMPTY_PC_REQUIREMENTS: PcVaultSystemRequirements = {
  os: '',
  cpu: '',
  ram: '',
  gpu: '',
  storage: '',
};
type ManagedGameRecord = ManagedGame & { id: string };

function readManagedGamesCache(): ManagedGameRecord[] | null {
  try {
    const raw = localStorage.getItem(MANAGED_GAMES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt?: number; games?: ManagedGameRecord[] };
    if (typeof parsed.expiresAt !== 'number' || parsed.expiresAt < Date.now()) return null;
    return Array.isArray(parsed.games) ? parsed.games : null;
  } catch {
    return null;
  }
}

function writeManagedGamesCache(games: ManagedGameRecord[]): void {
  try {
    localStorage.setItem(
      MANAGED_GAMES_CACHE_KEY,
      JSON.stringify({ expiresAt: Date.now() + 5 * 60 * 1000, games })
    );
  } catch {
    // Cached admin data is optional; the database remains authoritative.
  }
}

function getGameAssetPath(publicUrl: string): string | null {
  const projectUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!projectUrl) return null;
  try {
    const url = new URL(publicUrl);
    if (url.origin !== new URL(projectUrl).origin) return null;
    const prefix = '/storage/v1/object/public/game-assets/';
    if (!url.pathname.startsWith(prefix)) return null;
    const path = decodeURIComponent(url.pathname.slice(prefix.length));
    if (!path || path.split('/').some((part) => part === '.' || part === '..')) return null;
    return path;
  } catch {
    return null;
  }
}

function mergeExternalManagedGame(row: ManagedGameRecord): ExternalGame {
  const payload = (row.payload ?? {}) as Partial<ExternalGame>;
  const allowIframe = row.allow_iframe ?? payload.allow_iframe ?? payload.embeddable ?? false;
  return {
    ...payload,
    id: row.id,
    slug: row.slug,
    title_en: row.title_en,
    title_ar: row.title_ar,
    summary_en: row.summary_en,
    summary_ar: row.summary_ar,
    guide_en: payload.guide_en ?? '',
    guide_ar: payload.guide_ar ?? '',
    tips_en: payload.tips_en ?? [],
    tips_ar: payload.tips_ar ?? [],
    controls_json: payload.controls_json ?? [],
    external_url: row.play_url,
    platform: payload.platform ?? 'Web',
    genre: row.genre,
    genres: payload.genres ?? [row.genre],
    difficulty: payload.difficulty ?? 'Medium',
    playtime_label: payload.playtime_label ?? '10-20 min',
    cover_url: row.cover_url,
    screenshots: row.screenshots ?? payload.screenshots ?? [],
    tags: row.tags,
    created_at: row.created_at ?? new Date().toISOString(),
    playMode: 'external',
    category: 'browser',
    allow_iframe: allowIframe,
    embeddable: allowIframe,
    rating: row.rating,
    featured: row.featured_hero,
  };
}

function mergePcManagedGame(row: ManagedGameRecord): PcVaultGame {
  const payload = (row.payload ?? {}) as Partial<PcVaultGame>;
  const isFitgirl = payload.primarySource === 'fitgirl';
  return {
    ...payload,
    id: row.id,
    slug: row.slug,
    title_en: row.title_en,
    title_ar: row.title_ar,
    summary_en: row.summary_en,
    summary_ar: row.summary_ar,
    genre: row.genre,
    genres: payload.genres ?? [row.genre],
    releaseYear: payload.releaseYear ?? '2026',
    tags: row.tags,
    rating: row.rating,
    featured: row.featured_hero,
    primarySource: payload.primarySource ?? (isFitgirl ? 'fitgirl' : 'ankergames'),
    primary_url: row.primary_url ?? payload.primary_url ?? '',
    secondary_url: row.secondary_url ?? payload.secondary_url ?? '',
    minimum_requirements: {
      ...EMPTY_PC_REQUIREMENTS,
      ...(payload.minimum_requirements ?? {}),
      ...(row.minimum_requirements ?? {}),
    },
    ankerUrl: isFitgirl ? payload.ankerUrl ?? '' : row.download_url || payload.ankerUrl || '',
    fitgirlUrl: isFitgirl ? row.download_url || payload.fitgirlUrl || '' : payload.fitgirlUrl ?? '',
    ankerSearchFallback: payload.ankerSearchFallback ?? '',
    fitgirlSearchFallback: payload.fitgirlSearchFallback ?? '',
    coverTheme: payload.coverTheme ?? {
      bg1: '#0B0D10',
      bg2: '#24133D',
      accent1: '#8B5CF6',
      accent2: '#22D3EE',
      motif: 'grid',
    },
    heroUrl: row.cover_url || payload.heroUrl,
    posterUrl: row.cover_url,
    fallbackPosterUrl: payload.fallbackPosterUrl ?? row.cover_url,
  };
}

function toManagedWebGame(game: ExternalGame): ManagedGame {
  return {
    catalog: 'web_arcade',
    slug: game.slug,
    title_en: game.title_en,
    title_ar: game.title_ar,
    summary_en: game.summary_en,
    summary_ar: game.summary_ar,
    genre: game.genre,
    tags: [...(game.tags ?? [])],
    screenshots: [...(game.screenshots ?? [])],
    rating: game.rating ?? 4.5,
    play_url: game.external_url,
    download_url: '',
    cover_url: game.cover_url,
    featured_hero: Boolean(game.featured),
    hidden: false,
    allow_iframe: game.allow_iframe ?? game.embeddable ?? false,
    primary_url: '',
    secondary_url: '',
    minimum_requirements: { ...EMPTY_PC_REQUIREMENTS },
    payload: Object.fromEntries([
      ...Object.entries(game),
      ['allow_iframe', game.allow_iframe ?? game.embeddable ?? false],
    ]),
    created_at: game.created_at,
  };
}

function toManagedPcGame(game: PcVaultGame): ManagedGame {
  return {
    catalog: 'pc_vault',
    slug: game.slug,
    title_en: game.title_en,
    title_ar: game.title_ar,
    summary_en: game.summary_en,
    summary_ar: game.summary_ar,
    genre: game.genre,
    tags: [...(game.tags ?? [])],
    screenshots: [],
    rating: game.rating ?? 4.5,
    play_url: '',
    download_url: '',
    cover_url: game.posterUrl || game.heroUrl || '',
    featured_hero: Boolean(game.featured),
    hidden: false,
    allow_iframe: false,
    primary_url: game.primary_url ?? '',
    secondary_url: game.secondary_url ?? '',
    minimum_requirements: {
      ...EMPTY_PC_REQUIREMENTS,
      ...(game.minimum_requirements ?? {}),
    },
    payload: Object.fromEntries(Object.entries(game)),
  };
}

function mergeWebCatalog(
  baseGames: ExternalGame[],
  managedRows: ManagedGameRecord[],
  hiddenSlugs: Set<string>
): ExternalGame[] {
  const managedBySlug = new Map(
    managedRows
      .filter((game) => game.catalog === 'web_arcade')
      .map((game) => [game.slug, game])
  );
  const baseSlugs = new Set(baseGames.map((game) => game.slug));
  const base = baseGames
    .filter((game) => !hiddenSlugs.has(game.slug))
    .map((game) => {
      const managed = managedBySlug.get(game.slug);
      if (!managed) return game;
      return {
        ...game,
        ...mergeExternalManagedGame(managed),
        id: game.id,
        slug: game.slug,
        created_at: game.created_at,
      };
    });
  const custom = managedRows
    .filter(
      (game) =>
        game.catalog === 'web_arcade' &&
        !baseSlugs.has(game.slug) &&
        !hiddenSlugs.has(game.slug)
    )
    .map(mergeExternalManagedGame);
  return [...base, ...custom].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function mergePcCatalog(
  managedRows: ManagedGameRecord[],
  hiddenSlugs: Set<string>
): PcVaultGame[] {
  const managedBySlug = new Map(
    managedRows
      .filter((game) => game.catalog === 'pc_vault')
      .map((game) => [game.slug, game])
  );
  const baseSlugs = new Set(SEED_PC_VAULT_GAMES.map((game) => game.slug));
  const base = SEED_PC_VAULT_GAMES
    .filter((game) => !hiddenSlugs.has(game.slug))
    .map((game) => {
      const managed = managedBySlug.get(game.slug);
      if (!managed) return game;
      return {
        ...game,
        ...mergePcManagedGame(managed),
        id: game.id,
        slug: game.slug,
      };
    });
  const custom = managedRows
    .filter(
      (game) =>
        game.catalog === 'pc_vault' &&
        !baseSlugs.has(game.slug) &&
        !hiddenSlugs.has(game.slug)
    )
    .map(mergePcManagedGame);
  return [...base, ...custom];
}

async function loadManagedGames(includeHidden = false): Promise<ManagedGameRecord[]> {
  const cached = readManagedGamesCache();
  if (!supabase) return [];
  let query = supabase.from('managed_games').select('*');
  if (!includeHidden) query = query.eq('hidden', false);
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) {
    if (includeHidden) throw error;
    return cached?.filter((game) => !game.hidden) ?? [];
  }
  const games = (data ?? []) as ManagedGameRecord[];
  writeManagedGamesCache(games.filter((game) => !game.hidden));
  return includeHidden ? games : games.filter((game) => !game.hidden);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the compressed image.'));
    reader.readAsDataURL(blob);
  });
}

interface DemoStore {
  profiles: Profile[];
  externalGames: ExternalGame[];
  communityGames: CommunityGame[];
  likes: Array<{ user_id: string; game_id: string }>;
  bookmarks: Array<{ user_id: string; external_game_id: string }>;
  comments: GameComment[];
  follows: Array<{ follower_id: string; following_id: string }>;
  reports: Array<{ id: string; game_id: string; reporter_id: string | null; reason: string; created_at: string }>;
}

const REMOVED_PAID_SLUGS = new Set([
  'baba-is-you-guide',
  'into-the-breach-tactics',
  'cross-code-demo',
  'alto-odyssey-zen',
  'rocket-league',
]);

function isPaidExternalGame(g: Pick<ExternalGame, 'slug' | 'external_url' | 'platform'>): boolean {
  const url = (g.external_url || '').toLowerCase();
  const plat = (g.platform || '').toLowerCase();
  return (
    REMOVED_PAID_SLUGS.has(g.slug) ||
    url.includes('store.steampowered.com') ||
    url.includes('store.epicgames.com') ||
    url.includes('gog.com') ||
    plat === 'steam' ||
    plat === 'epic games'
  );
}

function createInitialDemoStore(): DemoStore {
  return {
    profiles: [...SEED_DEMO_PROFILES],
    externalGames: [...SEED_EXTERNAL_GAMES],
    communityGames: [...SEED_COMMUNITY_GAMES],
    likes: [{ user_id: 'demo-user-1', game_id: 'comm-prism-brick-breaker' }],
    bookmarks: [
      { user_id: 'demo-user-1', external_game_id: 'ext-celeste-classic' },
      { user_id: 'demo-user-1', external_game_id: 'ext-krunker' },
    ],
    comments: [...SEED_COMMENTS],
    follows: [{ follower_id: 'demo-user-1', following_id: 'demo-user-2' }],
    reports: [],
  };
}

function readDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) {
      const init = createInitialDemoStore();
      localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(init));
      return init;
    }
    const parsed = JSON.parse(raw) as Partial<DemoStore>;
    const parsedProfiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
    const parsedCommunity = Array.isArray(parsed.communityGames) ? parsed.communityGames : [];
    const parsedLikes = Array.isArray(parsed.likes) ? parsed.likes : [];
    const parsedBookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [];
    const parsedComments = Array.isArray(parsed.comments) ? parsed.comments : [];
    const parsedFollows = Array.isArray(parsed.follows) ? parsed.follows : [];
    const parsedReports = Array.isArray(parsed.reports) ? parsed.reports : [];
    const cachedCommunity = parsedCommunity;
    const cachedCommIds = new Set(cachedCommunity.map((g) => g.id));
    const syncedCommunity = [
      ...cachedCommunity.map((g) => {
        const seedMatch = SEED_COMMUNITY_GAMES.find((s) => s.id === g.id);
        return seedMatch ? { ...g, html_code: seedMatch.html_code } : g;
      }),
      ...SEED_COMMUNITY_GAMES.filter((s) => !cachedCommIds.has(s.id)),
    ];

    const validBookmarkIds = new Set(SEED_EXTERNAL_GAMES.map((g) => g.id));

    return {
      profiles: parsedProfiles.length ? parsedProfiles : [...SEED_DEMO_PROFILES],
      externalGames: [...SEED_EXTERNAL_GAMES],
      communityGames: syncedCommunity.length ? syncedCommunity : [...SEED_COMMUNITY_GAMES],
      likes: parsedLikes,
      bookmarks: parsedBookmarks.filter((b) => validBookmarkIds.has(b.external_game_id)),
      comments: parsedComments,
      follows: parsedFollows,
      reports: parsedReports,
    };
  } catch {
    return createInitialDemoStore();
  }
}

function writeDemoStore(store: DemoStore): void {
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors in constrained environments
  }
}

function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0600-\u06FF\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);
  const clean = base.replace(/[^\x20-\x7E]/g, '') || 'ai-game';
  return `${clean}-${Math.random().toString(36).slice(2, 7)}`;
}

function hydrateCommunityGame(game: CommunityGame, profiles: Profile[]): CommunityGame {
  const creator = game.creator ?? profiles.find((p) => p.id === game.creator_id);
  return { ...game, creator };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function getHydratedSeedCommunityGames(): CommunityGame[] {
  return SEED_COMMUNITY_GAMES.filter((g) => g.status === 'published').map((g) =>
    hydrateCommunityGame(g, SEED_DEMO_PROFILES)
  );
}

export const isDemoMode = !isSupabaseConfigured;

export interface CreateCommunityGameInput {
  creator_id: string;
  title: string;
  description: string;
  genre: string;
  art_style: string;
  game_language: 'en' | 'ar';
  html_code: string;
  cover_image: string;
  tags: string[];
}

export const dataProvider = {
  isDemoMode,

  // --------------------------------------------------------------------------
  // AUTHENTICATION & CURRENT USER
  // --------------------------------------------------------------------------
  async getCurrentProfile(): Promise<Profile | null> {
    if (!supabase) {
      const uid = localStorage.getItem(DEMO_AUTH_USER_KEY);
      if (!uid) return null;
      const store = readDemoStore();
      return store.profiles.find((p) => p.id === uid) ?? null;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return null;

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (profile) {
      const metaAvatar =
        (user.user_metadata?.avatar_url as string | undefined) ||
        (user.user_metadata?.picture as string | undefined) ||
        '';
      if (!profile.avatar_url && metaAvatar) {
        const { data: synced } = await supabase
          .from('profiles')
          .update({ avatar_url: metaAvatar })
          .eq('id', user.id)
          .select()
          .maybeSingle();
        if (synced) return synced as Profile;
      }
      return profile as Profile;
    }

    // Fallback creation if trigger hasn't settled yet
    const fallbackUsername =
      (user.email?.split('@')[0] ?? 'player').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase() +
      '_' +
      user.id.slice(0, 4);
    const { data: created } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        username: fallbackUsername,
        display_name:
          (user.user_metadata?.full_name as string | undefined) ||
          (user.user_metadata?.name as string | undefined) ||
          fallbackUsername,
        avatar_url:
          (user.user_metadata?.avatar_url as string | undefined) ||
          (user.user_metadata?.picture as string | undefined) ||
          '',
      })
      .select()
      .single();

    return (created as Profile) ?? null;
  },

  async signInWithEmail(email: string, password: string): Promise<Profile> {
    if (!supabase) {
      const store = readDemoStore();
      const normalized = email.trim().toLowerCase();
      let existing = store.profiles.find(
        (p) => p.username === normalized.split('@')[0]
      );
      if (!existing) {
        existing = store.profiles[0];
      }
      localStorage.setItem(DEMO_AUTH_USER_KEY, existing.id);
      return existing;
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const profile = await this.getCurrentProfile();
    if (!profile && data.user) {
      throw new Error('Signed in, but profile record could not be loaded.');
    }
    return profile!;
  },

  async signUpWithEmail(params: {
    email: string;
    password: string;
    username?: string;
    displayName?: string;
  }): Promise<Profile | null> {
    if (!supabase) {
      const store = readDemoStore();
      const base = (params.username || params.email.split('@')[0] || 'creator')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_');
      const uniqueUsername = store.profiles.some((p) => p.username === base)
        ? `${base}_${Math.random().toString(36).slice(2, 5)}`
        : base;

      const newProfile: Profile = {
        id: `demo-user-${Date.now()}`,
        username: uniqueUsername,
        display_name: params.displayName?.trim() || uniqueUsername,
        bio: 'Forging new browser games with Google AI Studio.',
        avatar_url: '',
        created_at: new Date().toISOString(),
      };
      store.profiles.push(newProfile);
      writeDemoStore(store);
      localStorage.setItem(DEMO_AUTH_USER_KEY, newProfile.id);
      return newProfile;
    }

    const username = params.username?.trim();
    const displayName = params.displayName?.trim();
    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: {
          ...(username ? { username } : {}),
          ...(displayName ? { display_name: displayName } : {}),
        },
      },
    });
    if (error) throw error;
    if (!data.session) {
      if (data.user) return null;
      throw new Error('Sign-up completed without a user record.');
    }
    const profile = await this.getCurrentProfile();
    if (!profile) throw new Error('Account created, please try signing in.');
    return profile;
  },

  async signInWithGoogle(): Promise<void> {
    if (!supabase) {
      throw new Error('Google OAuth requires Supabase configuration. Use Demo Creator Login in Demo Mode.');
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error) throw error;
    if (data?.url) {
      window.location.assign(data.url);
    }
  },

  async signInDemoQuick(): Promise<Profile> {
    const store = readDemoStore();
    const demoUser = store.profiles[0] ?? SEED_DEMO_PROFILES[0];
    localStorage.setItem(DEMO_AUTH_USER_KEY, demoUser.id);
    return demoUser;
  },

  async signOut(): Promise<void> {
    if (!supabase) {
      localStorage.removeItem(DEMO_AUTH_USER_KEY);
      return;
    }
    await supabase.auth.signOut();
  },

  // --------------------------------------------------------------------------
  // EXTERNAL GAMES & BOOKMARKS (SIDE 1)
  // --------------------------------------------------------------------------
  async listExternalGames(): Promise<ExternalGame[]> {
    const [managedRows, hiddenRows] = await Promise.all([
      loadManagedGames(),
      this.listHiddenManagedGameSlugs(),
    ]);
    const hiddenSlugs = new Set(
      hiddenRows.filter((row) => row.catalog === 'web_arcade').map((row) => row.slug)
    );
    if (!supabase) {
      return mergeWebCatalog(readDemoStore().externalGames, managedRows, hiddenSlugs);
    }
    const { data, error } = await supabase
      .from('external_games')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data || data.length === 0) {
      return mergeWebCatalog(SEED_EXTERNAL_GAMES, managedRows, hiddenSlugs);
    }
    const dbGames = (data as ExternalGame[])
      .filter((g) => !isPaidExternalGame(g))
      .map((g) => {
        const fallback = SEED_EXTERNAL_GAMES.find((s) => s.slug === g.slug);
        const allowIframe =
          fallback?.allow_iframe ??
          fallback?.embeddable ??
          g.allow_iframe ??
          g.embeddable ??
          false;
        return {
          ...g,
          external_url: fallback ? fallback.external_url : g.external_url,
          platform: fallback ? fallback.platform : g.platform,
          genres: fallback?.genres ?? g.genres ?? [g.genre],
          allow_iframe: allowIframe,
          embeddable: allowIframe,
          rating: fallback?.rating ?? g.rating ?? 4.7,
          releaseYear: fallback?.releaseYear ?? g.releaseYear ?? '2025',
          featured: fallback?.featured ?? g.featured ?? false,
          cover_url: fallback?.cover_url || g.cover_url || generateTitleCover(g.title_en, g.genre),
          screenshots: g.screenshots?.length ? g.screenshots : fallback?.screenshots ?? [],
          playMode: 'external' as const,
          category: 'browser' as const,
        };
      });
    const dbSlugs = new Set(dbGames.map((g) => g.slug));
    const missingSeeds = SEED_EXTERNAL_GAMES.filter((s) => !dbSlugs.has(s.slug));
    return mergeWebCatalog([...missingSeeds, ...dbGames], managedRows, hiddenSlugs);
  },

  async getExternalGameBySlug(slug: string): Promise<ExternalGame | null> {
    return (await this.listExternalGames()).find((game) => game.slug === slug) ?? null;
  },

  async listPcVaultGames(): Promise<PcVaultGame[]> {
    const [managedRows, hiddenRows] = await Promise.all([
      loadManagedGames(),
      this.listHiddenManagedGameSlugs(),
    ]);
    const hiddenSlugs = new Set(
      hiddenRows.filter((row) => row.catalog === 'pc_vault').map((row) => row.slug)
    );
    return mergePcCatalog(managedRows, hiddenSlugs);
  },

  async getBookmarkedExternalIds(userId: string): Promise<string[]> {
    if (!supabase) {
      return readDemoStore()
        .bookmarks.filter((b) => b.user_id === userId)
        .map((b) => b.external_game_id);
    }
    const { data } = await supabase
      .from('game_bookmarks')
      .select('external_game_id')
      .eq('user_id', userId);
    return (data ?? []).map((row) => row.external_game_id as string);
  },

  async getBookmarkedExternalGames(userId: string): Promise<ExternalGame[]> {
    const ids = await this.getBookmarkedExternalIds(userId);
    if (ids.length === 0) return [];
    const all = await this.listExternalGames();
    return all.filter((g) => ids.includes(g.id));
  },

  async toggleBookmark(userId: string, externalGameId: string): Promise<boolean> {
    if (!supabase) {
      const store = readDemoStore();
      const idx = store.bookmarks.findIndex(
        (b) => b.user_id === userId && b.external_game_id === externalGameId
      );
      if (idx >= 0) {
        store.bookmarks.splice(idx, 1);
        writeDemoStore(store);
        return false;
      }
      store.bookmarks.push({ user_id: userId, external_game_id: externalGameId });
      writeDemoStore(store);
      return true;
    }

    const { data: existing } = await supabase
      .from('game_bookmarks')
      .select('external_game_id')
      .eq('user_id', userId)
      .eq('external_game_id', externalGameId)
      .maybeSingle();

    if (existing) {
      await supabase
        .from('game_bookmarks')
        .delete()
        .eq('user_id', userId)
        .eq('external_game_id', externalGameId);
      return false;
    }
    const { error } = await supabase
      .from('game_bookmarks')
      .insert({ user_id: userId, external_game_id: externalGameId });
    if (error) throw error;
    return true;
  },

  // --------------------------------------------------------------------------
  // COMMUNITY GAMES (SIDE 2 & ARCADE)
  // --------------------------------------------------------------------------
  async listCommunityGames(): Promise<CommunityGame[]> {
    if (!supabase) {
      const store = readDemoStore();
      return store.communityGames
        .filter((g) => g.status === 'published')
        .map((g) => hydrateCommunityGame(g, store.profiles));
    }

    const { data, error } = await supabase
      .from('community_games')
      .select('*, creator:profiles(*)')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    const seedGames = getHydratedSeedCommunityGames();
    if (error || !data) {
      return seedGames;
    }

    const dbGames = data as CommunityGame[];
    const dbSlugs = new Set(dbGames.map((g) => g.slug));
    const missingSeeds = seedGames.filter((s) => !dbSlugs.has(s.slug));
    return [...dbGames, ...missingSeeds];
  },

  async getCommunityGameBySlug(slug: string): Promise<CommunityGame | null> {
    if (!supabase) {
      const store = readDemoStore();
      const found = store.communityGames.find((g) => g.slug === slug);
      return found ? hydrateCommunityGame(found, store.profiles) : null;
    }
    const { data, error } = await supabase
      .from('community_games')
      .select('*, creator:profiles(*)')
      .eq('slug', slug)
      .maybeSingle();
    if (!error && data) {
      return data as CommunityGame;
    }
    return getHydratedSeedCommunityGames().find((g) => g.slug === slug) ?? null;
  },

  async getCommunityGameById(id: string): Promise<CommunityGame | null> {
    if (!supabase) {
      const store = readDemoStore();
      const found = store.communityGames.find((g) => g.id === id);
      return found ? hydrateCommunityGame(found, store.profiles) : null;
    }
    const { data } = await supabase
      .from('community_games')
      .select('*, creator:profiles(*)')
      .eq('id', id)
      .maybeSingle();
    return (data as CommunityGame) ?? null;
  },

  async listGamesByCreator(creatorId: string): Promise<CommunityGame[]> {
    if (!supabase || !isUuid(creatorId)) {
      const store = readDemoStore();
      return store.communityGames
        .filter((g) => g.creator_id === creatorId && g.status === 'published')
        .map((g) => hydrateCommunityGame(g, store.profiles))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    const { data } = await supabase
      .from('community_games')
      .select('*, creator:profiles(*)')
      .eq('creator_id', creatorId)
      .eq('status', 'published')
      .order('created_at', { ascending: false });
    return (data ?? []) as CommunityGame[];
  },

  async createCommunityGame(input: CreateCommunityGameInput): Promise<CommunityGame> {
    const check = sanitizeGameHtml(input.html_code);
    if (!check.ok) {
      throw new Error(check.errors.join(' '));
    }
    const slug = slugify(input.title);
    const cover = input.cover_image || generateTitleCover(input.title, input.genre);

    if (!supabase) {
      const store = readDemoStore();
      const now = new Date().toISOString();
      const created: CommunityGame = {
        id: `comm-${Date.now()}`,
        slug,
        creator_id: input.creator_id,
        title: input.title.trim(),
        description: input.description.trim(),
        genre: input.genre,
        art_style: input.art_style,
        game_language: input.game_language,
        html_code: check.sanitizedHtml,
        cover_image: cover,
        tags: input.tags,
        plays_count: 1,
        likes_count: 0,
        status: 'published',
        created_at: now,
        updated_at: now,
      };
      store.communityGames.unshift(created);
      writeDemoStore(store);
      return hydrateCommunityGame(created, store.profiles);
    }

    const { data, error } = await supabase
      .from('community_games')
      .insert({
        slug,
        creator_id: input.creator_id,
        title: input.title.trim(),
        description: input.description.trim(),
        genre: input.genre,
        art_style: input.art_style,
        game_language: input.game_language,
        html_code: check.sanitizedHtml,
        cover_image: cover,
        tags: input.tags,
      })
      .select('*, creator:profiles(*)')
      .single();

    if (error) throw error;
    return data as CommunityGame;
  },

  async updateCommunityGame(
    id: string,
    creatorId: string,
    patch: Partial<Omit<CreateCommunityGameInput, 'creator_id'>>
  ): Promise<CommunityGame> {
    let nextHtml = patch.html_code;
    if (nextHtml !== undefined) {
      const check = sanitizeGameHtml(nextHtml);
      if (!check.ok) throw new Error(check.errors.join(' '));
      nextHtml = check.sanitizedHtml;
    }

    if (!supabase) {
      const store = readDemoStore();
      const idx = store.communityGames.findIndex((g) => g.id === id && g.creator_id === creatorId);
      if (idx === -1) throw new Error('Game not found or permission denied.');
      store.communityGames[idx] = {
        ...store.communityGames[idx],
        ...patch,
        ...(nextHtml !== undefined ? { html_code: nextHtml } : {}),
        updated_at: new Date().toISOString(),
      };
      writeDemoStore(store);
      return hydrateCommunityGame(store.communityGames[idx], store.profiles);
    }

    const { data, error } = await supabase
      .from('community_games')
      .update({
        ...patch,
        ...(nextHtml !== undefined ? { html_code: nextHtml } : {}),
      })
      .eq('id', id)
      .eq('creator_id', creatorId)
      .select('*, creator:profiles(*)')
      .single();

    if (error) throw error;
    return data as CommunityGame;
  },

  async deleteCommunityGame(id: string, creatorId: string): Promise<void> {
    if (!supabase) {
      const store = readDemoStore();
      store.communityGames = store.communityGames.filter(
        (g) => !(g.id === id && g.creator_id === creatorId)
      );
      writeDemoStore(store);
      return;
    }
    const { error } = await supabase
      .from('community_games')
      .delete()
      .eq('id', id)
      .eq('creator_id', creatorId);
    if (error) throw error;
  },

  async incrementGamePlays(gameId: string, sessionKey = ''): Promise<number> {
    if (!supabase || !isUuid(gameId)) {
      const store = readDemoStore();
      const found = store.communityGames.find((g) => g.id === gameId);
      if (!found) return 0;
      found.plays_count += 1;
      writeDemoStore(store);
      return found.plays_count;
    }
    const { data, error } = await supabase.rpc('increment_game_plays', {
      target_game_id: gameId,
      session_key: sessionKey.slice(0, 128),
    });
    if (error) return 0;
    return (data as number) ?? 0;
  },

  // --------------------------------------------------------------------------
  // LIKES, COMMENTS, FOLLOWS, PROFILES & REPORTS
  // --------------------------------------------------------------------------
  async hasLikedGame(userId: string, gameId: string): Promise<boolean> {
    if (!supabase || !isUuid(gameId) || !isUuid(userId)) {
      return readDemoStore().likes.some((l) => l.user_id === userId && l.game_id === gameId);
    }
    const { data } = await supabase
      .from('game_likes')
      .select('game_id')
      .eq('user_id', userId)
      .eq('game_id', gameId)
      .maybeSingle();
    return Boolean(data);
  },

  async toggleGameLike(userId: string, gameId: string): Promise<{ liked: boolean; likesCount: number }> {
    if (!supabase || !isUuid(gameId) || !isUuid(userId)) {
      const store = readDemoStore();
      const idx = store.likes.findIndex((l) => l.user_id === userId && l.game_id === gameId);
      const game = store.communityGames.find((g) => g.id === gameId);
      if (!game) throw new Error('Game not found');
      if (idx >= 0) {
        store.likes.splice(idx, 1);
        game.likes_count = Math.max(0, game.likes_count - 1);
        writeDemoStore(store);
        return { liked: false, likesCount: game.likes_count };
      }
      store.likes.push({ user_id: userId, game_id: gameId });
      game.likes_count += 1;
      writeDemoStore(store);
      return { liked: true, likesCount: game.likes_count };
    }

    const already = await this.hasLikedGame(userId, gameId);
    if (already) {
      await supabase.from('game_likes').delete().eq('user_id', userId).eq('game_id', gameId);
    } else {
      const { error } = await supabase.from('game_likes').insert({ user_id: userId, game_id: gameId });
      if (error) throw error;
    }
    const { data: updated } = await supabase
      .from('community_games')
      .select('likes_count')
      .eq('id', gameId)
      .single();
    return { liked: !already, likesCount: (updated?.likes_count as number) ?? 0 };
  },

  async listGameComments(gameId: string): Promise<GameComment[]> {
    if (!supabase || !isUuid(gameId)) {
      const store = readDemoStore();
      return store.comments
        .filter((c) => c.game_id === gameId)
        .map((c) => ({ ...c, user: store.profiles.find((p) => p.id === c.user_id) }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    const { data } = await supabase
      .from('game_comments')
      .select('*, user:profiles(*)')
      .eq('game_id', gameId)
      .order('created_at', { ascending: false });
    return (data ?? []) as GameComment[];
  },

  async addGameComment(gameId: string, userId: string, content: string): Promise<GameComment> {
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > 500) {
      throw new Error('Comment must be between 1 and 500 characters.');
    }
    if (!supabase) {
      const store = readDemoStore();
      const comment: GameComment = {
        id: `cmt-${Date.now()}`,
        game_id: gameId,
        user_id: userId,
        user: store.profiles.find((p) => p.id === userId),
        content: trimmed,
        created_at: new Date().toISOString(),
      };
      store.comments.unshift(comment);
      writeDemoStore(store);
      return comment;
    }

    const { data, error } = await supabase
      .from('game_comments')
      .insert({ game_id: gameId, user_id: userId, content: trimmed })
      .select('*, user:profiles(*)')
      .single();
    if (error) throw error;
    return data as GameComment;
  },

  async deleteGameComment(commentId: string, userId: string): Promise<void> {
    if (!supabase) {
      const store = readDemoStore();
      store.comments = store.comments.filter((c) => !(c.id === commentId && c.user_id === userId));
      writeDemoStore(store);
      return;
    }
    await supabase.from('game_comments').delete().eq('id', commentId).eq('user_id', userId);
  },

  async getProfileByUsername(username: string): Promise<Profile | null> {
    if (!supabase) {
      return readDemoStore().profiles.find((p) => p.username === username) ?? null;
    }
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', username)
      .maybeSingle();
    return (
      (data as Profile) ??
      SEED_DEMO_PROFILES.find((p) => p.username === username) ??
      null
    );
  },

  async updateProfile(
    userId: string,
    patch: { display_name: string; username: string; bio: string; avatar_url?: string }
  ): Promise<Profile> {
    const cleanUsername = patch.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 characters (letters, numbers, underscores).');
    }

    if (!supabase) {
      const store = readDemoStore();
      if (store.profiles.some((p) => p.username === cleanUsername && p.id !== userId)) {
        throw new Error('Username is already taken.');
      }
      const idx = store.profiles.findIndex((p) => p.id === userId);
      if (idx === -1) throw new Error('Profile not found.');
      store.profiles[idx] = {
        ...store.profiles[idx],
        display_name: patch.display_name.trim() || cleanUsername,
        username: cleanUsername,
        bio: patch.bio.trim(),
        ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
      };
      writeDemoStore(store);
      return store.profiles[idx];
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: patch.display_name.trim() || cleanUsername,
        username: cleanUsername,
        bio: patch.bio.trim(),
        ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
      })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    return data as Profile;
  },

  async isFollowingCreator(followerId: string, followingId: string): Promise<boolean> {
    if (!supabase || !isUuid(followerId) || !isUuid(followingId)) {
      return readDemoStore().follows.some(
        (f) => f.follower_id === followerId && f.following_id === followingId
      );
    }
    const { data } = await supabase
      .from('creator_follows')
      .select('following_id')
      .eq('follower_id', followerId)
      .eq('following_id', followingId)
      .maybeSingle();
    return Boolean(data);
  },

  async toggleFollowCreator(followerId: string, followingId: string): Promise<boolean> {
    if (followerId === followingId) return false;
    if (!supabase) {
      const store = readDemoStore();
      const idx = store.follows.findIndex(
        (f) => f.follower_id === followerId && f.following_id === followingId
      );
      if (idx >= 0) {
        store.follows.splice(idx, 1);
        writeDemoStore(store);
        return false;
      }
      store.follows.push({ follower_id: followerId, following_id: followingId });
      writeDemoStore(store);
      return true;
    }

    const currentlyFollowing = await this.isFollowingCreator(followerId, followingId);
    if (currentlyFollowing) {
      await supabase
        .from('creator_follows')
        .delete()
        .eq('follower_id', followerId)
        .eq('following_id', followingId);
      return false;
    }
    const { error } = await supabase
      .from('creator_follows')
      .insert({ follower_id: followerId, following_id: followingId });
    if (error) throw error;
    return true;
  },

  async getFollowCounts(profileId: string): Promise<{ followers: number; following: number }> {
    if (!supabase || !isUuid(profileId)) {
      const store = readDemoStore();
      return {
        followers: store.follows.filter((f) => f.following_id === profileId).length,
        following: store.follows.filter((f) => f.follower_id === profileId).length,
      };
    }
    const [{ count: followers }, { count: following }] = await Promise.all([
      supabase
        .from('creator_follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', profileId),
      supabase
        .from('creator_follows')
        .select('*', { count: 'exact', head: true })
        .eq('follower_id', profileId),
    ]);
    return { followers: followers ?? 0, following: following ?? 0 };
  },

  async submitGameReport(gameId: string, reporterId: string | null, reason: string): Promise<void> {
    const trimmed = reason.trim();
    if (!trimmed) throw new Error('Report reason is required.');

    if (!supabase) {
      const store = readDemoStore();
      store.reports.push({
        id: `rep-${Date.now()}`,
        game_id: gameId,
        reporter_id: reporterId,
        reason: trimmed,
        created_at: new Date().toISOString(),
      });
      writeDemoStore(store);
      return;
    }

    const { error } = await supabase.from('game_reports').insert({
      game_id: gameId,
      reporter_id: reporterId,
      reason: trimmed,
    });
    if (error) throw error;
  },

  async getCurrentAdminEmail(): Promise<string | null> {
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return data.user?.email?.trim().toLowerCase() ?? null;
  },

  async getAdminAccess(): Promise<AdminAccess> {
    if (!supabase) {
      return resolveAdminAccess({ email: '' });
    }
    const email = await this.getCurrentAdminEmail();
    if (!email) return resolveAdminAccess({ email: '' });
    const [settings, adminResult] = await Promise.all([
      listSiteSettings(),
      supabase
      .from('admin_users')
      .select('*')
      .eq('email', email)
      .maybeSingle(),
    ]);
    if (adminResult.error) throw adminResult.error;
    const settingsMap = Object.fromEntries(settings.map(({ key, value }) => [key, value]));
    return resolveAdminAccess({
      email,
      configuredOwnerEmail: settingsMap.owner_email,
      environmentOwnerEmail: import.meta.env.VITE_ADMIN_EMAIL,
      supportEmail: settingsMap.support_email,
      adminRow: adminResult.data as
        | { role?: string; permissions?: unknown }
        | null,
    });
  },

  async isAdmin(): Promise<boolean> {
    return (await this.getAdminAccess()).authorized;
  },

  async listHiddenManagedGameSlugs(): Promise<Array<{ catalog: string; slug: string }>> {
    if (!supabase) return [];
    const { data, error } = await supabase.rpc('list_hidden_managed_game_slugs');
    if (error) throw error;
    return (data ?? []) as Array<{ catalog: string; slug: string }>;
  },

  async listCatalogGamesForAdmin(): Promise<AdminCatalogGame[]> {
    const access = await this.getAdminAccess();
    if (
      !access.isOwner &&
      !access.permissions.can_add_games &&
      !access.permissions.can_edit_games &&
      !access.permissions.can_delete_games
    ) {
      throw new Error('Game management permission is required.');
    }
    const managedRows = await loadManagedGames(true);
    const managedByKey = new Map(
      managedRows.map((game) => [`${game.catalog}:${game.slug}`, game])
    );
    const builtIns = [
      ...SEED_EXTERNAL_GAMES.map((game) => ({
        catalogGame: toManagedWebGame(game),
        key: `web_arcade:${game.slug}`,
      })),
      ...SEED_PC_VAULT_GAMES.map((game) => ({
        catalogGame: toManagedPcGame(game),
        key: `pc_vault:${game.slug}`,
      })),
    ];
    const builtInKeys = new Set(builtIns.map((entry) => entry.key));
    return [
      ...builtIns.map(({ catalogGame, key }) => {
        const override = managedByKey.get(key);
        return {
          game: override ?? catalogGame,
          source: override ? 'db' as const : 'built-in' as const,
          isBuiltin: true,
        };
      }),
      ...managedRows
        .filter((game) => !builtInKeys.has(`${game.catalog}:${game.slug}`))
        .map((game) => ({ game, source: 'db' as const, isBuiltin: false })),
    ];
  },

  async saveManagedGame(input: ManagedGame, mode: 'add' | 'edit' = 'add'): Promise<ManagedGame> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.permissions[mode === 'add' ? 'can_add_games' : 'can_edit_games'])) {
      throw new Error(`Permission to ${mode} games is required.`);
    }
    const slug = input.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    if (!slug || !input.title_en.trim() || !input.title_ar.trim()) {
      throw new Error('A slug and both English and Arabic titles are required.');
    }
    if (
      mode === 'add' &&
      ((input.catalog === 'web_arcade' &&
        SEED_EXTERNAL_GAMES.some((game) => game.slug === slug)) ||
        (input.catalog === 'pc_vault' && SEED_PC_VAULT_GAMES.some((game) => game.slug === slug)))
    ) {
      throw new Error('Built-in games require edit permission.');
    }
    if (input.catalog === 'web_arcade' && !input.play_url.trim()) {
      throw new Error('Web Arcade games need a play URL.');
    }
    for (const [label, raw] of [
      ['Play URL', input.play_url],
      ['Download URL', input.download_url],
      ['Cover URL', input.cover_url],
      ['Primary Link', input.catalog === 'pc_vault' ? input.primary_url : ''],
      ['Secondary Link', input.catalog === 'pc_vault' ? input.secondary_url : ''],
    ]) {
      if (!raw.trim()) continue;
      let parsed: URL;
      try {
        parsed = new URL(raw);
      } catch {
        throw new Error(`${label} must be a complete HTTPS or HTTP URL.`);
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error(`${label} must use HTTPS or HTTP.`);
      }
    }
    const screenshots = normalizeScreenshotUrls(input.screenshots);
    for (const screenshot of screenshots) {
      let parsed: URL;
      try {
        parsed = new URL(screenshot);
      } catch {
        throw new Error('Screenshot URLs must be complete HTTPS or HTTP URLs.');
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Screenshot URLs must use HTTPS or HTTP.');
      }
    }
    const record = {
      ...input,
      cover_url: input.cover_url.trim(),
      screenshots,
      allow_iframe: input.catalog === 'web_arcade' && Boolean(input.allow_iframe),
      play_url: input.catalog === 'web_arcade' ? input.play_url.trim() : '',
      download_url: input.catalog === 'web_arcade' ? input.download_url.trim() : '',
      primary_url: input.catalog === 'pc_vault' ? input.primary_url.trim() : '',
      secondary_url: input.catalog === 'pc_vault' ? input.secondary_url.trim() : '',
      minimum_requirements:
        input.catalog === 'pc_vault'
          ? Object.fromEntries(
              Object.entries({
                ...EMPTY_PC_REQUIREMENTS,
                ...input.minimum_requirements,
              }).map(([key, value]) => [key, value.trim()])
            )
          : { ...EMPTY_PC_REQUIREMENTS },
      slug,
      title_en: input.title_en.trim(),
      title_ar: input.title_ar.trim(),
      summary_en: input.summary_en.trim(),
      summary_ar: input.summary_ar.trim(),
      genre: input.genre.trim() || 'Arcade',
      tags: input.tags.map((tag) => tag.trim()).filter(Boolean).slice(0, 12),
      rating: Math.min(5, Math.max(0, Number(input.rating) || 0)),
      payload: {
        ...(input.payload ?? {}),
        allow_iframe: input.catalog === 'web_arcade' && Boolean(input.allow_iframe),
        embeddable: input.catalog === 'web_arcade' && Boolean(input.allow_iframe),
        primary_url: input.catalog === 'pc_vault' ? input.primary_url.trim() : '',
        secondary_url: input.catalog === 'pc_vault' ? input.secondary_url.trim() : '',
        minimum_requirements:
          input.catalog === 'pc_vault'
            ? {
                ...EMPTY_PC_REQUIREMENTS,
                ...input.minimum_requirements,
              }
            : { ...EMPTY_PC_REQUIREMENTS },
      },
    };
    const { data, error } = await supabase.rpc('save_managed_game', {
      p_game: record,
      p_mode: mode,
    });
    if (error) throw error;
    if (!data) throw new Error('The saved game record was not returned.');
    const games = await loadManagedGames(true);
    writeManagedGamesCache(games.filter((game) => !game.hidden));
    return data as ManagedGame;
  },

  async deleteManagedGame(game: ManagedGame): Promise<{ cleanupError?: string }> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.permissions.can_delete_games)) {
      throw new Error('Permission to delete games is required.');
    }
    if (!game.id) throw new Error('A database game ID is required for deletion.');
    const { data: removedGame, error: fetchError } = await supabase
      .from('managed_games')
      .select('cover_url, screenshots')
      .eq('id', game.id)
      .single();
    if (fetchError) throw fetchError;
    const { error } = await supabase.from('managed_games').delete().eq('id', game.id);
    if (error) throw error;
    writeManagedGamesCache((await loadManagedGames(true)).filter((game) => !game.hidden));

    const candidates = [
      removedGame.cover_url,
      ...((removedGame.screenshots as string[] | null) ?? []),
    ]
      .map((url) => getGameAssetPath(url))
      .filter((path): path is string => Boolean(path));
    const candidatePaths = [...new Set(candidates)];
    if (candidatePaths.length === 0) return {};

    const { data: remainingGames, error: referenceError } = await supabase
      .from('managed_games')
      .select('cover_url, screenshots');
    if (referenceError) return { cleanupError: referenceError.message };

    const referencedPaths = new Set(
      (remainingGames ?? []).flatMap((remaining) => [
        remaining.cover_url,
        ...((remaining.screenshots as string[] | null) ?? []),
      ]).map((url) => getGameAssetPath(url)).filter((path): path is string => Boolean(path))
    );
    const unusedPaths = candidatePaths.filter((path) => !referencedPaths.has(path));
    if (unusedPaths.length === 0) return {};

    const { error: storageError } = await supabase.storage.from('game-assets').remove(unusedPaths);
    return storageError ? { cleanupError: storageError.message } : {};
  },

  async listSiteSettings(): Promise<SiteSetting[]> {
    return listSiteSettings();
  },

  async saveSiteSettings(settings: SiteSetting[]): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.permissions.can_manage_settings)) {
      throw new Error('Permission to manage site settings is required.');
    }
    if (settings.some(({ key }) => key === 'owner_email')) {
      throw new Error('Ownership can only be changed using the ownership transfer action.');
    }
    const { error } = await supabase.from('site_settings').upsert(settings, { onConflict: 'key' });
    if (error) throw error;
  },

  async listAdminUsers(): Promise<AdminUser[]> {
    const access = await this.getAdminAccess();
    if (!supabase || !access.isOwner) {
      throw new Error('Only the primary owner can manage moderators.');
    }
    const { data, error } = await supabase
      .from('admin_users')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row) => {
      const record = row as {
        email: string;
        created_at: string;
        role?: string;
        permissions?: unknown;
      };
      return {
        email: record.email,
        created_at: record.created_at,
        role: record.role === 'owner' ? 'owner' : 'moderator',
        permissions: normalizeAdminPermissions(record.permissions, record.permissions == null),
      };
    });
  },

  async addAdminUser(email: string, permissions: AdminPermissions): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || !access.isOwner) {
      throw new Error('Only the primary owner can add moderators.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (normalizedEmail === access.ownerEmail) throw new Error('The owner cannot be added as a moderator.');
    const { error } = await supabase.from('admin_users').insert({
      email: normalizedEmail,
      role: 'moderator',
      permissions: normalizeAdminPermissions(permissions),
    });
    if (error) throw error;
  },

  async updateAdminPermissions(email: string, permissions: AdminPermissions): Promise<void> {
    const access = await this.getAdminAccess();
    const normalizedEmail = email.trim().toLowerCase();
    if (!supabase || !access.isOwner || normalizedEmail === access.ownerEmail) {
      throw new Error('Only the primary owner can edit moderator permissions.');
    }
    const { error } = await supabase
      .from('admin_users')
      .update({ role: 'moderator', permissions: normalizeAdminPermissions(permissions) })
      .eq('email', normalizedEmail);
    if (error) throw error;
  },

  async removeAdminUser(email: string): Promise<void> {
    const access = await this.getAdminAccess();
    const normalizedEmail = email.trim().toLowerCase();
    if (!supabase || !access.isOwner || normalizedEmail === access.ownerEmail) {
      throw new Error('Only the primary owner can remove moderators.');
    }
    const { error } = await supabase.from('admin_users').delete().eq('email', normalizedEmail);
    if (error) throw error;
  },

  async transferOwnership(email: string): Promise<void> {
    const access = await this.getAdminAccess();
    const normalizedEmail = email.trim().toLowerCase();
    if (!supabase || !access.isOwner) throw new Error('Only the primary owner can transfer ownership.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Enter a valid buyer email address.');
    }
    if (normalizedEmail === access.ownerEmail) throw new Error('That email is already the owner.');
    const { error } = await supabase.rpc('transfer_site_ownership', {
      p_new_owner_email: normalizedEmail,
    });
    if (error) throw error;
  },

  async submitSupportTicket(ticket: {
    name: string;
    email: string;
    type: SupportTicketType;
    details: string;
  }): Promise<void> {
    if (!supabase) throw new Error('Support submissions are unavailable until Supabase is configured.');
    const email = ticket.email.trim().toLowerCase();
    const details = ticket.details.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    if (!details) throw new Error('Details are required.');
    const { error } = await supabase.from('support_tickets').insert({
      name: ticket.name.trim() || null,
      email,
      ticket_type: ticket.type,
      details,
    });
    if (error) throw error;
  },

  async listSupportTickets(): Promise<SupportTicket[]> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.isSupportInbox)) {
      throw new Error('Support inbox access is restricted to the owner and configured support email.');
    }
    const { data, error } = await supabase
      .from('support_tickets')
      .select('id, name, email, ticket_type, details, status, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      type: row.ticket_type as SupportTicketType,
      details: row.details,
      status: row.status as SupportTicketStatus,
      created_at: row.created_at,
    }));
  },

  async updateSupportTicketStatus(id: string, status: SupportTicketStatus): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.isSupportInbox)) {
      throw new Error('Support inbox access is restricted to the owner and configured support email.');
    }
    const { error } = await supabase.from('support_tickets').update({ status }).eq('id', id);
    if (error) throw error;
  },

  async uploadAdminGameAsset(file: File): Promise<{ url: string; compression: Omit<Awaited<ReturnType<typeof compressImageToWebP>>, 'file'> }> {
    const access = await this.getAdminAccess();
    if (
      !supabase ||
      (!access.isOwner && !access.permissions.can_add_games && !access.permissions.can_edit_games)
    ) {
      throw new Error('Permission to upload game assets is required.');
    }
    const compressed = await compressImageToWebP(file, 'cover');
    const extension = compressed.file.type === 'image/webp' ? 'webp' : 'jpg';
    const filePath = `${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage
      .from('game-assets')
      .upload(filePath, compressed.file, { contentType: compressed.file.type, upsert: false });
    if (error) throw error;
    const { data } = supabase.storage.from('game-assets').getPublicUrl(filePath);
    if (!data.publicUrl) throw new Error('Supabase did not return a public game asset URL.');
    let publicUrl: URL;
    try {
      publicUrl = new URL(data.publicUrl);
    } catch {
      throw new Error('Supabase returned an invalid public game asset URL.');
    }
    if (publicUrl.protocol !== 'https:' && publicUrl.protocol !== 'http:') {
      throw new Error('Supabase returned a game asset URL that is not HTTP or HTTPS.');
    }
    return {
      url: data.publicUrl,
      compression: {
        originalSize: compressed.originalSize,
        compressedSize: compressed.compressedSize,
        savingsPercent: compressed.savingsPercent,
      },
    };
  },

  async uploadProfileAvatar(userId: string, file: File): Promise<{ url: string; compression: Omit<Awaited<ReturnType<typeof compressImageToWebP>>, 'file'> }> {
    const compressed = await compressImageToWebP(file, 'avatar');
    const compression = {
      originalSize: compressed.originalSize,
      compressedSize: compressed.compressedSize,
      savingsPercent: compressed.savingsPercent,
    };
    if (!supabase || !isUuid(userId)) {
      return { url: await blobToDataUrl(compressed.file), compression };
    }
    const filePath = `${userId}/${crypto.randomUUID()}.${compressed.file.name.split('.').pop() || 'webp'}`;
    const { error } = await supabase.storage
      .from('profile-avatars')
      .upload(filePath, compressed.file, { contentType: compressed.file.type, upsert: false });
    if (error) throw error;
    const { data } = supabase.storage.from('profile-avatars').getPublicUrl(filePath);
    return { url: data.publicUrl, compression };
  },

  /**
   * Compress and upload a user-selected cover image to Supabase Storage (`game-covers`),
   * falling back cleanly to a compact inline WebP/JPEG data URL when running in Local Demo
   * mode or when the storage bucket migration has not been executed yet.
   */
  async uploadCommunityCover(
    userId: string,
    gameTitle: string,
    file: File
  ): Promise<{ url: string; usedFallback: boolean }> {
    const compressed = await compressImageToWebP(file, 'cover');
    const blob = compressed.file;
    const dataUrl = await blobToDataUrl(blob);
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';

    if (!supabase || !isUuid(userId)) {
      return { url: dataUrl, usedFallback: true };
    }

    const safeSlug =
      gameTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'custom-game';
    const filePath = `${userId}/${safeSlug}-${Date.now()}.${ext}`;
    const contentType = blob.type;

    const { error } = await supabase.storage
      .from('game-covers')
      .upload(filePath, blob, { contentType, upsert: true });

    if (error) {
      console.warn(
        '[PlayForge] Supabase Storage bucket "game-covers" unavailable; using compact inline WebP cover fallback. Run supabase/migrations/setup_game_covers_storage.sql to enable bucket uploads:',
        error.message
      );
      return { url: dataUrl, usedFallback: true };
    }

    const { data: pub } = supabase.storage.from('game-covers').getPublicUrl(filePath);
    if (!pub?.publicUrl) {
      return { url: dataUrl, usedFallback: true };
    }
    return { url: pub.publicUrl, usedFallback: false };
  },
};
