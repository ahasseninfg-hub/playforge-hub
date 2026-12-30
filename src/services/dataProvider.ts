import { SEED_DEMO_PROFILES } from '../data/seedProfiles';
import type {
  CommunityGame,
  ExternalGame,
  GameComment,
  AdminCatalogGame,
  AdminAccess,
  AdminPermissions,
  AdminScopeKey,
  AdminScopes,
  AdminUser,
  ManagedGame,
  Profile,
  SiteSetting,
  SupportTicket,
  SupportTicketStatus,
  SupportTicketType,
  AdminDeveloperGame,
  DeveloperPublishedGame,
} from '../types';
import { generateTitleCover } from '../utils/coverPresets';
import { compressImageToWebP } from '../utils/imageCompressor';
import { prepareManagedGameSave } from '../utils/managedGameSave';
import {
  DEFAULT_MODERATOR_PERMISSIONS,
  hasAdminScope,
  normalizeAdminScopes,
  normalizeAdminPermissions,
  resolveAdminAccess,
} from '../utils/adminAccess';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { listSiteSettings } from './siteSettings';
import { getPcGameCatalog, getWebArcadeCatalog } from './catalogService';
import type { MobileGame } from '../types/mobileGame';
import { managedMobileGameToMetadata } from '../utils/mobileGameAdmin';
import { isCatalogEntryVisible } from '../utils/catalogVisibility';
import { filterVisibleBaseWebGames } from '../utils/webCatalogVisibility';
import { mergeOfficialPcGamesForAdmin } from '../utils/pcGameCatalog';
import { optionalControlsToBindings, readOptionalGameDetails } from '../utils/gameDetails';
import { notifyCatalogUpdated } from './catalogInvalidation';
import { isDeveloperSubmittedManagedGame } from '../utils/catalogSeparation';

const DEMO_STORE_KEY = 'playforge_demo_store_v1';
const DEMO_AUTH_USER_KEY = 'playforge_demo_auth_uid';
type ManagedGameRecord = ManagedGame & { id: string };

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

function isMissingAdminScopesColumn(error: { code?: string; message?: string }): boolean {
  return error.code === '42703' || error.code === 'PGRST204';
}

function mergeExternalManagedGame(row: ManagedGameRecord): ExternalGame {
  const payload = (row.payload ?? {}) as Partial<ExternalGame> & Record<string, unknown>;
  const allowIframe = row.allow_iframe ?? payload.allow_iframe ?? payload.embeddable ?? false;
  const details = readOptionalGameDetails(payload);
  const hasManagedControls = Array.isArray(payload.controls);
  const hasManagedDuration = Object.prototype.hasOwnProperty.call(payload, 'estimated_duration');
  const hasManagedDifficulty = Object.prototype.hasOwnProperty.call(payload, 'difficulty');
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
    controls_json: hasManagedControls ? optionalControlsToBindings(details.controls) : payload.controls_json ?? [],
    controls: details.controls,
    external_url: row.play_url,
    platform: payload.platform ?? 'Web',
    genre: row.genre,
    genres: payload.genres ?? [row.genre],
    ...(hasManagedDifficulty ? { difficulty: details.difficulty } : details.difficulty ? { difficulty: details.difficulty } : {}),
    ...(hasManagedDuration
      ? { estimated_duration: details.estimated_duration, playtime_label: details.estimated_duration }
      : details.estimated_duration
        ? { estimated_duration: details.estimated_duration, playtime_label: details.estimated_duration }
        : typeof payload.playtime_label === 'string' && payload.playtime_label.trim()
          ? { playtime_label: payload.playtime_label }
          : {}),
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
    cover_url: game.cover_url,
    featured_hero: Boolean(game.featured),
    hidden: game.hidden === true,
    allow_iframe: false,
    payload: Object.fromEntries([
      ...Object.entries(game),
      ['allow_iframe', false],
      ['embeddable', false],
    ]),
    created_at: game.created_at,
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
    .filter((game) => {
      const managed = managedBySlug.get(game.slug);
      return isCatalogEntryVisible(game.hidden, managed?.hidden, hiddenSlugs.has(game.slug), Boolean(managed));
    })
    .map((game) => {
      const managed = managedBySlug.get(game.slug);
      if (!managed) return game;
      const managedPayload = managed.payload ?? {};
      const hasManagedControls = Object.prototype.hasOwnProperty.call(managedPayload, 'controls')
        || Object.prototype.hasOwnProperty.call(managedPayload, 'controls_json');
      const hasManagedDifficulty = Object.prototype.hasOwnProperty.call(managedPayload, 'difficulty');
      const hasManagedDuration = Object.prototype.hasOwnProperty.call(managedPayload, 'estimated_duration')
        || Object.prototype.hasOwnProperty.call(managedPayload, 'playtime_label');
      return {
        ...game,
        ...mergeExternalManagedGame(managed),
        ...(!hasManagedControls ? { controls: game.controls, controls_json: game.controls_json } : {}),
        ...(!hasManagedDifficulty ? { difficulty: game.difficulty } : {}),
        ...(!hasManagedDuration ? { estimated_duration: game.estimated_duration, playtime_label: game.playtime_label } : {}),
        hidden: managed.hidden,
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

async function loadManagedGames(includeHidden = false): Promise<ManagedGameRecord[]> {
  if (!supabase) return [];
  let query = supabase.from('managed_games').select('*');
  if (!includeHidden) query = query.eq('hidden', false);
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;
  const games = (data ?? []) as ManagedGameRecord[];
  return includeHidden ? games : games.filter((game) => !game.hidden);
}

function developerSubmissionIdFromManagedGame(game: ManagedGame): string | null {
  const marker = game.payload?.developerSubmissionId;
  if (typeof marker === 'string' && marker) return marker;
  const mobileGame = game.payload?.mobileGame;
  if (typeof mobileGame === 'object' && mobileGame !== null && !Array.isArray(mobileGame)) {
    const mobileId = (mobileGame as Record<string, unknown>).id;
    if (typeof mobileId === 'string' && mobileId.startsWith('submission-')) return mobileId.slice('submission-'.length);
  }
  return null;
}

function managedGameFromPublishedSubmission(submission: DeveloperPublishedGame): ManagedGame {
  const platformMeta = submission.platform_meta ?? {};
  const route = /^\/(?:game|pc-game|mobile-games)\/([^/?#]+)$/.exec(submission.published_route ?? '');
  let slug = submission.id;
  try {
    if (route) slug = decodeURIComponent(route[1]);
  } catch {
    if (route) slug = route[1];
  }
  const titleAr = typeof platformMeta.title_ar === 'string' && platformMeta.title_ar.trim()
    ? platformMeta.title_ar
    : submission.title;
  const summaryAr = typeof platformMeta.summary_ar === 'string' && platformMeta.summary_ar.trim()
    ? platformMeta.summary_ar
    : submission.description;
  const common: ManagedGame = {
    catalog: submission.platform === 'pc' ? 'pc_official' : submission.platform === 'mobile' ? 'mobile_official' : 'web_arcade',
    slug,
    title_en: submission.title,
    title_ar: titleAr,
    summary_en: submission.description,
    summary_ar: summaryAr,
    genre: submission.genre,
    tags: submission.tags ?? [],
    screenshots: [],
    rating: typeof platformMeta.rating === 'number' ? platformMeta.rating : 4.5,
    play_url: submission.game_url,
    cover_url: submission.cover_image_url,
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
    payload: { developerSubmissionId: submission.id, developer: submission.developer_name },
  };

  if (submission.platform === 'pc') {
    const rawStore = typeof platformMeta.store === 'string' ? platformMeta.store : 'Official Site';
    const platform = rawStore === 'Epic' ? 'Epic Games' : rawStore;
    return {
      ...common,
      payload: {
        ...common.payload,
        publisher: submission.developer_name,
        developer: submission.developer_name,
        pricing: String(platformMeta.priceLabel ?? 'paid').toLowerCase().includes('free') ? 'free' : 'paid',
        officialStoreLinks: [{ platform, url: submission.game_url }],
        developerSubmissionId: submission.id,
      },
    };
  }

  if (submission.platform === 'mobile') {
    const validPlatforms = ['android', 'ios', 'mobile_web'] as const;
    const platforms = Array.isArray(platformMeta.platforms)
      ? platformMeta.platforms.filter((entry): entry is typeof validPlatforms[number] => validPlatforms.includes(entry as typeof validPlatforms[number]))
      : ['android' as const];
    const rawLinks = typeof platformMeta.officialLinks === 'object' && platformMeta.officialLinks !== null && !Array.isArray(platformMeta.officialLinks)
      ? platformMeta.officialLinks as Record<string, unknown>
      : {};
    const officialLinks = Object.fromEntries(
      ['googlePlay', 'appStore', 'webPlay', 'officialSite'].flatMap((key) =>
        typeof rawLinks[key] === 'string' ? [[key, rawLinks[key]]] : []
      ),
    );
    const mode = platformMeta.mode === 'mobile_web' || platformMeta.mode === 'hybrid' ? platformMeta.mode : 'store';
    return {
      ...common,
      payload: {
        ...common.payload,
        developerSubmissionId: submission.id,
        mobileGame: {
          id: `submission-${submission.id}`,
          slug,
          title: submission.title,
          developer: submission.developer_name,
          mode,
          platforms: platforms.length ? platforms : ['android'],
          genre: 'arcade_io',
          orientation: 'both',
          pricing: platformMeta.pricing === 'free' || platformMeta.pricing === 'freemium' ? platformMeta.pricing : 'paid',
          offlinePlayable: platformMeta.offlinePlayable === true,
          multiplayer: platformMeta.multiplayer === true,
          rating: common.rating,
          sizeLabel: typeof platformMeta.sizeLabel === 'string' ? platformMeta.sizeLabel : 'See official store',
          summary_ar: summaryAr,
          summary_en: submission.description,
          coverUrl: submission.cover_image_url,
          officialLinks,
          controls: Array.isArray(platformMeta.controls) ? platformMeta.controls : [],
          difficulty: typeof platformMeta.difficulty === 'string' ? platformMeta.difficulty : null,
          estimated_duration: typeof platformMeta.estimated_duration === 'string' ? platformMeta.estimated_duration : null,
        },
      },
    };
  }

  return common;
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
    externalGames: [],
    communityGames: [],
    likes: [],
    bookmarks: [
      { user_id: 'demo-user-1', external_game_id: 'ext-celeste-classic' },
      { user_id: 'demo-user-1', external_game_id: 'ext-krunker' },
    ],
    comments: [],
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
    return {
      profiles: parsedProfiles.length ? parsedProfiles : [...SEED_DEMO_PROFILES],
      externalGames: [],
      communityGames: parsedCommunity,
      likes: parsedLikes,
      bookmarks: parsedBookmarks,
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

function hydrateCommunityGame(game: CommunityGame, profiles: Profile[]): CommunityGame {
  const creator = game.creator ?? profiles.find((p) => p.id === game.creator_id);
  return { ...game, creator };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export const isDemoMode = !isSupabaseConfigured;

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
        bio: 'Discovering browser games and official storefronts.',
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
    const baseGames = await getWebArcadeCatalog();
    let managedRows: ManagedGameRecord[] = [];
    let hiddenRows: Array<{ catalog: string; slug: string }> = [];
    try {
      [managedRows, hiddenRows] = await Promise.all([
        loadManagedGames(),
        this.listHiddenManagedGameSlugs(),
      ]);
    } catch {
      return filterVisibleBaseWebGames(baseGames);
    }
    managedRows = managedRows.filter((game) => !isDeveloperSubmittedManagedGame(game));
    const hiddenSlugs = new Set(
      hiddenRows.filter((row) => row.catalog === 'web_arcade').map((row) => row.slug)
    );
    if (!supabase) {
      return mergeWebCatalog(baseGames, managedRows, hiddenSlugs);
    }
    const { data, error } = await supabase
      .from('external_games')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data || data.length === 0) {
      return mergeWebCatalog(baseGames, managedRows, hiddenSlugs);
    }
    const dbGames = (data as ExternalGame[])
      .filter((game) => typeof (game as ExternalGame & { developerSubmissionId?: unknown }).developerSubmissionId !== 'string')
      .filter((g) => !isPaidExternalGame(g))
      .map((g) => {
        const fallback = baseGames.find((s) => s.slug === g.slug);
        const allowIframe =
          fallback?.allow_iframe ??
          fallback?.embeddable ??
          g.allow_iframe ??
          g.embeddable ??
          false;
        return {
          ...g,
          title_en: g.title_en?.trim() ? g.title_en : fallback?.title_en ?? g.title_en,
          title_ar: g.title_ar?.trim() ? g.title_ar : fallback?.title_ar ?? g.title_ar,
          summary_en: g.summary_en?.trim() ? g.summary_en : fallback?.summary_en ?? g.summary_en,
          summary_ar: g.summary_ar?.trim() ? g.summary_ar : fallback?.summary_ar ?? g.summary_ar,
          external_url: g.external_url?.trim() ? g.external_url : fallback?.external_url ?? g.external_url,
          platform: g.platform?.trim() ? g.platform : fallback?.platform ?? g.platform,
          genre: g.genre?.trim() ? g.genre : fallback?.genre ?? g.genre,
          tags: g.tags?.length ? g.tags : fallback?.tags ?? [],
          genres: g.genres?.length ? g.genres : fallback?.genres ?? g.genres ?? [g.genre],
          allow_iframe: allowIframe,
          embeddable: allowIframe,
          rating: typeof g.rating === 'number' ? g.rating : fallback?.rating ?? 4.7,
          releaseYear: g.releaseYear ?? fallback?.releaseYear ?? '2025',
          featured: g.featured ?? fallback?.featured ?? false,
          cover_url: g.cover_url?.trim() ? g.cover_url : fallback?.cover_url || generateTitleCover(g.title_en, g.genre),
          screenshots: g.screenshots?.length ? g.screenshots : fallback?.screenshots ?? [],
          playMode: 'external' as const,
          category: 'browser' as const,
        };
      });
    const dbSlugs = new Set(dbGames.map((g) => g.slug));
    const missingSeeds = baseGames.filter((s) => !dbSlugs.has(s.slug));
    return mergeWebCatalog([...missingSeeds, ...dbGames], managedRows, hiddenSlugs);
  },

  async getExternalGameBySlug(slug: string): Promise<ExternalGame | null> {
    return (await this.listExternalGames()).find((game) => game.slug === slug) ?? null;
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
  // Legacy direct-play games and engagement
  // --------------------------------------------------------------------------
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
    return null;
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


  async deleteCommunityGame(id: string, creatorId: string): Promise<void> {
    if (!supabase) {
      const store = readDemoStore();
      store.communityGames = store.communityGames.filter((g) => !(g.id === id && g.creator_id === creatorId));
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
      adminScopes: (adminResult.data as { scopes?: unknown } | null)?.scopes,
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
    if (!access.isOwner && !hasAdminScope(access.scopes, 'manage_web_games')) {
      throw new Error('Game management permission is required.');
    }
    const managedRows = (await loadManagedGames(true)).filter((game) => game.catalog === 'web_arcade' && !isDeveloperSubmittedManagedGame(game));
    const managedByKey = new Map(
      managedRows.map((game) => [`${game.catalog}:${game.slug}`, game])
    );
    const builtIns = [
      ...(await getWebArcadeCatalog()).map((game) => ({
        catalogGame: toManagedWebGame(game),
        key: `web_arcade:${game.slug}`,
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

  async listVisibleOfficialPcGames(): Promise<ManagedGame[]> {
    return (await loadManagedGames()).filter((game) => game.catalog === 'pc_official');
  },

  async listVisibleMobileGames(): Promise<MobileGame[]> {
    return (await loadManagedGames())
      .filter((game) => game.catalog === 'mobile_official' && !game.hidden && !isDeveloperSubmittedManagedGame(game))
      .flatMap((game) => {
        const mobileGame = managedMobileGameToMetadata(game);
        return mobileGame ? [mobileGame] : [];
      });
  },

  async listMobileGamesForAdmin(): Promise<AdminCatalogGame[]> {
    const access = await this.getAdminAccess();
    if (!access.isOwner && !hasAdminScope(access.scopes, 'manage_mobile_games')) {
      throw new Error('Game management permission is required.');
    }
    return (await loadManagedGames(true))
      .filter((game) => game.catalog === 'mobile_official' && !isDeveloperSubmittedManagedGame(game))
      .map((game) => ({ game, source: 'db' as const, isBuiltin: false }));
  },

  async listDeveloperGamesForAdmin(): Promise<AdminDeveloperGame[]> {
    const access = await this.getAdminAccess();
    const allowedPlatforms = new Set([
      ...(access.isOwner || hasAdminScope(access.scopes, 'manage_web_games') ? ['web'] : []),
      ...(access.isOwner || hasAdminScope(access.scopes, 'manage_pc_games') ? ['pc'] : []),
      ...(access.isOwner || hasAdminScope(access.scopes, 'manage_mobile_games') ? ['mobile'] : []),
    ]);
    if (!supabase || allowedPlatforms.size === 0) {
      throw new Error('Developer-game management permission is required.');
    }

    const [publishedResult, managedRows] = await Promise.all([
      supabase.from('developer_published_game_cards').select('*').order('created_at', { ascending: false }),
      loadManagedGames(true),
    ]);
    if (publishedResult.error) throw publishedResult.error;

    const developerRows = managedRows.filter(isDeveloperSubmittedManagedGame);
    const submissions = (publishedResult.data ?? []) as DeveloperPublishedGame[];
    return submissions
      .filter((submission) => allowedPlatforms.has(submission.platform))
      .map((submission) => {
        const managed = developerRows.find((game) =>
          game.id === submission.published_game_id
          || developerSubmissionIdFromManagedGame(game) === submission.id
        );
        return {
          submission,
          game: managed ?? managedGameFromPublishedSubmission(submission),
        };
      });
  },

  async listOfficialPcGamesForAdmin(): Promise<AdminCatalogGame[]> {
    const access = await this.getAdminAccess();
    if (!access.isOwner && !hasAdminScope(access.scopes, 'manage_pc_games')) {
      throw new Error('Game management permission is required.');
    }
    const [managedRows, catalogGames] = await Promise.all([
      loadManagedGames(true),
      getPcGameCatalog().catch(() => []),
    ]);
    return mergeOfficialPcGamesForAdmin(catalogGames, managedRows.filter((game) => !isDeveloperSubmittedManagedGame(game)));
  },

  async saveManagedGame(input: ManagedGame, mode: 'add' | 'edit' = 'add'): Promise<ManagedGame> {
    const access = await this.getAdminAccess();
    const sectionScope: AdminScopeKey = input.catalog === 'web_arcade'
      ? 'manage_web_games'
      : input.catalog === 'pc_official' ? 'manage_pc_games' : 'manage_mobile_games';
    const broadPermission = mode === 'add' ? 'can_add_games' : 'can_edit_games';
    if (!supabase || (!access.isOwner && (!access.permissions[broadPermission] || !hasAdminScope(access.scopes, sectionScope)))) {
      throw new Error(`Permission to ${mode} games is required.`);
    }
    const record = prepareManagedGameSave(input);
    const slug = record.slug;
    if (mode === 'add' && input.catalog === 'web_arcade' && (await getWebArcadeCatalog()).some((game) => game.slug === slug)) {
      throw new Error('Built-in games require edit permission.');
    }
    const { data, error } = await supabase.rpc('save_managed_game', {
      p_game: record,
      p_mode: mode,
    });
    if (error) throw error;
    if (!data) throw new Error('The saved game record was not returned.');
    notifyCatalogUpdated();
    return data as ManagedGame;
  },

  async deleteManagedGame(game: ManagedGame): Promise<{ cleanupError?: string }> {
    const access = await this.getAdminAccess();
    const sectionScope: AdminScopeKey = game.catalog === 'web_arcade'
      ? 'manage_web_games'
      : game.catalog === 'pc_official' ? 'manage_pc_games' : 'manage_mobile_games';
    if (!supabase || (!access.isOwner && (!access.permissions.can_delete_games || !hasAdminScope(access.scopes, sectionScope)))) {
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
    notifyCatalogUpdated();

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
    const canManageAnnouncements = access.isOwner || hasAdminScope(access.scopes, 'manage_announcements');
    const canManageSettings = access.isOwner || hasAdminScope(access.scopes, 'manage_settings');
    if (!supabase || (!canManageAnnouncements && !canManageSettings)) {
      throw new Error('Permission to manage site settings is required.');
    }
    if (settings.some(({ key }) => key === 'owner_email')) {
      throw new Error('Ownership can only be changed using the ownership transfer action.');
    }
    const authorizedSettings = settings.filter(({ key }) => access.isOwner
      || (canManageAnnouncements && ['hero_announcement', 'maintenance_banner'].includes(key))
      || (canManageSettings && ['hero_autoplay_ms', 'support_email'].includes(key)));
    if (!authorizedSettings.length) return;
    const { error } = await supabase.from('site_settings').upsert(authorizedSettings, { onConflict: 'key' });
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
        scopes?: unknown;
      };
      const permissions = normalizeAdminPermissions(record.permissions, record.permissions == null);
      return {
        email: record.email,
        created_at: record.created_at,
        role: record.role === 'owner' ? 'owner' : 'moderator',
        permissions,
        scopes: normalizeAdminScopes(record.scopes, permissions),
      };
    });
  },

  async addAdminUser(
    email: string,
    permissions: AdminPermissions = DEFAULT_MODERATOR_PERMISSIONS,
    scopes?: AdminScopes
  ): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || !access.isOwner) {
      throw new Error('Only the primary owner can add moderators.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (normalizedEmail === access.ownerEmail) throw new Error('The owner cannot be added as a moderator.');
    const moderatorRecord = {
      email: normalizedEmail,
      role: 'moderator',
      permissions: normalizeAdminPermissions(permissions),
      ...(scopes ? { scopes } : {}),
    };
    const { error } = await supabase.from('admin_users').insert(moderatorRecord);
    if (error && scopes && isMissingAdminScopesColumn(error)) {
      const { error: legacyError } = await supabase.from('admin_users').insert({
        email: normalizedEmail, role: 'moderator', permissions: normalizeAdminPermissions(permissions),
      });
      if (legacyError) throw legacyError;
      return;
    }
    if (error) throw error;
  },

  async updateAdminPermissions(email: string, permissions: AdminPermissions, scopes?: AdminScopes): Promise<void> {
    const access = await this.getAdminAccess();
    const normalizedEmail = email.trim().toLowerCase();
    if (!supabase || !access.isOwner || normalizedEmail === access.ownerEmail) {
      throw new Error('Only the primary owner can edit moderator permissions.');
    }
    const updated = await supabase
      .from('admin_users')
      .update({ role: 'moderator', permissions: normalizeAdminPermissions(permissions), ...(scopes ? { scopes } : {}) })
      .eq('email', normalizedEmail);
    if (updated.error && scopes && isMissingAdminScopesColumn(updated.error)) {
      const { error: legacyError } = await supabase.from('admin_users')
        .update({ role: 'moderator', permissions: normalizeAdminPermissions(permissions) })
        .eq('email', normalizedEmail);
      if (legacyError) throw legacyError;
      return;
    }
    if (updated.error) throw updated.error;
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
    const { error } = await supabase.rpc('transfer_site_ownership_with_audit', {
      p_new_owner_email: normalizedEmail,
    });
    if (error?.code === 'PGRST202') {
      const { error: legacyError } = await supabase.rpc('transfer_site_ownership', { p_new_owner_email: normalizedEmail });
      if (legacyError) throw legacyError;
      return;
    }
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
    const client = supabase;
    if (!client || (!access.isOwner && !access.isSupportInbox && !hasAdminScope(access.scopes, 'manage_complaints'))) {
      throw new Error('Support inbox access is restricted to the owner and configured support email.');
    }
    const { data, error } = await client
      .from('support_tickets')
      .select('id, name, email, ticket_type, details, status, created_at, proof_image_path, resolution_action, resolution_game_title, resolution_game_url, resolution_target_username, resolution_note, resolution_language, resolution_email_status, resolved_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return Promise.all((data ?? []).map(async (row) => {
      let proofImageUrl: string | null = null;
      if (row.proof_image_path) {
        try {
          const { data: signedUrl, error: signedUrlError } = await client.storage
            .from('developer-rights-proofs')
            .createSignedUrl(row.proof_image_path, 300);
          if (!signedUrlError) proofImageUrl = signedUrl.signedUrl;
        } catch {
          proofImageUrl = null;
        }
      }
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        type: row.ticket_type as SupportTicketType,
        details: row.details,
        status: row.status as SupportTicketStatus,
        created_at: row.created_at,
        proof_image_path: row.proof_image_path,
        proof_image_url: proofImageUrl,
        resolution_action: row.resolution_action,
        resolution_game_title: row.resolution_game_title,
        resolution_game_url: row.resolution_game_url,
        resolution_target_username: row.resolution_target_username,
        resolution_note: row.resolution_note,
        resolution_language: row.resolution_language,
        resolution_email_status: row.resolution_email_status,
        resolved_at: row.resolved_at,
      };
    }));
  },

  async updateSupportTicketStatus(id: string, status: SupportTicketStatus): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.isSupportInbox && !hasAdminScope(access.scopes, 'manage_complaints'))) {
      throw new Error('Support inbox access is restricted to the owner and configured support email.');
    }
    const { error } = await supabase.from('support_tickets').update({ status }).eq('id', id);
    if (error) throw error;
  },

  async runDeveloperRightsDecisionRpc(
    functionName: 'approve_developer_rights_claim' | 'approve_developer_rights_removal' | 'reject_developer_rights_request',
    args: Record<string, string>,
  ): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.isSupportInbox && !hasAdminScope(access.scopes, 'manage_complaints'))) {
      throw new Error('Authorized complaints inbox access is required.');
    }
    const { error } = await supabase.rpc(functionName, args);
    if (error) throw error;
  },

  async approveDeveloperRightsClaim(ticketId: string, username: string, note: string): Promise<void> {
    return this.runDeveloperRightsDecisionRpc('approve_developer_rights_claim', {
      p_ticket_id: ticketId,
      p_target_username: username.trim().replace(/^@/, ''),
      p_admin_note: note.trim(),
    });
  },

  async approveDeveloperRightsRemoval(ticketId: string, note: string): Promise<void> {
    return this.runDeveloperRightsDecisionRpc('approve_developer_rights_removal', {
      p_ticket_id: ticketId,
      p_admin_note: note.trim(),
    });
  },

  async rejectDeveloperRightsRequest(ticketId: string, reason: string): Promise<void> {
    return this.runDeveloperRightsDecisionRpc('reject_developer_rights_request', {
      p_ticket_id: ticketId,
      p_rejection_reason: reason.trim(),
    });
  },

  async deleteSupportTicketProof(id: string): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.isSupportInbox && !hasAdminScope(access.scopes, 'manage_complaints'))) {
      throw new Error('Support inbox access is restricted to the owner and configured support email.');
    }
    const { data, error } = await supabase
      .from('support_tickets')
      .select('proof_image_path')
      .eq('id', id)
      .single();
    if (error) throw error;
    const proofPath = data.proof_image_path as string | null;
    if (!proofPath) return;

    const { error: storageError } = await supabase.storage
      .from('developer-rights-proofs')
      .remove([proofPath]);
    if (storageError) throw storageError;
    const { error: updateError } = await supabase
      .from('support_tickets')
      .update({ proof_image_path: null })
      .eq('id', id);
    if (updateError) throw updateError;
  },

  async deleteSupportTicket(id: string): Promise<void> {
    const access = await this.getAdminAccess();
    if (!supabase || (!access.isOwner && !access.isSupportInbox && !hasAdminScope(access.scopes, 'manage_complaints'))) {
      throw new Error('Support inbox access is restricted to the owner and configured support email.');
    }
    const { data, error } = await supabase
      .from('support_tickets')
      .select('proof_image_path')
      .eq('id', id)
      .single();
    if (error) throw error;
    const proofPath = data.proof_image_path as string | null;
    if (proofPath) {
      const { error: storageError } = await supabase.storage
        .from('developer-rights-proofs')
        .remove([proofPath]);
      if (storageError) throw storageError;
    }
    const { error: deleteError } = await supabase.from('support_tickets').delete().eq('id', id);
    if (deleteError) throw deleteError;
  },

  async uploadAdminGameAsset(
    file: File,
    kind: 'cover' | 'screenshot' = 'cover',
    scope: 'manage_web_games' | 'manage_pc_games' | 'manage_mobile_games' = 'manage_web_games'
  ): Promise<{ url: string; compression: Omit<Awaited<ReturnType<typeof compressImageToWebP>>, 'file'> }> {
    const access = await this.getAdminAccess();
    const canUpload = access.isOwner || access.scopes[scope];
    if (!supabase || !canUpload) {
      throw new Error('Permission to upload game assets is required.');
    }
    const compressed = await compressImageToWebP(file, kind);
    const extension = compressed.file.type === 'image/webp' ? 'webp' : 'jpg';
    const folder = scope === 'manage_web_games' ? 'web_arcade'
      : scope === 'manage_pc_games' ? 'pc_official'
        : 'mobile_official';
    const filePath = `${folder}/${crypto.randomUUID()}.${extension}`;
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

};
