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
  PcVaultGame,
  Profile,
} from '../types';
import { generateTitleCover } from '../utils/coverPresets';
import { sanitizeGameHtml } from '../utils/sanitizeGameHtml';
import { compressCoverFile } from '../utils/smartGameCoverGenerator';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const DEMO_STORE_KEY = 'playforge_demo_store_v1';
const DEMO_AUTH_USER_KEY = 'playforge_demo_auth_uid';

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
  }): Promise<Profile> {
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

    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        data: {
          username: params.username?.trim() || undefined,
          display_name: params.displayName?.trim() || undefined,
        },
      },
    });
    if (error) throw error;
    if (!data.session) {
      throw new Error('Check your email to confirm your account before signing in.');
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
    if (!supabase) {
      return readDemoStore().externalGames;
    }
    const { data, error } = await supabase
      .from('external_games')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data || data.length === 0) {
      return SEED_EXTERNAL_GAMES;
    }
    const dbGames = (data as ExternalGame[])
      .filter((g) => !isPaidExternalGame(g))
      .map((g) => {
        const fallback = SEED_EXTERNAL_GAMES.find((s) => s.slug === g.slug);
        return {
          ...g,
          external_url: fallback ? fallback.external_url : g.external_url,
          platform: fallback ? fallback.platform : g.platform,
          genres: fallback?.genres ?? g.genres ?? [g.genre],
          embeddable: fallback?.embeddable ?? g.embeddable ?? false,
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
    return [...missingSeeds, ...dbGames].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async getExternalGameBySlug(slug: string): Promise<ExternalGame | null> {
    if (!supabase) {
      return readDemoStore().externalGames.find((g) => g.slug === slug) ?? null;
    }
    const { data } = await supabase
      .from('external_games')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    if (!data) {
      return SEED_EXTERNAL_GAMES.find((g) => g.slug === slug) ?? null;
    }
    const g = data as ExternalGame;
    if (isPaidExternalGame(g)) {
      return null;
    }
    const fallback = SEED_EXTERNAL_GAMES.find((s) => s.slug === g.slug);
    return {
      ...g,
      external_url: fallback ? fallback.external_url : g.external_url,
      platform: fallback ? fallback.platform : g.platform,
      genres: fallback?.genres ?? g.genres ?? [g.genre],
      embeddable: fallback?.embeddable ?? g.embeddable ?? false,
      rating: fallback?.rating ?? g.rating ?? 4.7,
      releaseYear: fallback?.releaseYear ?? g.releaseYear ?? '2025',
      featured: fallback?.featured ?? g.featured ?? false,
      cover_url: fallback?.cover_url || g.cover_url || generateTitleCover(g.title_en, g.genre),
      screenshots: g.screenshots?.length ? g.screenshots : fallback?.screenshots ?? [],
      playMode: 'external' as const,
      category: 'browser' as const,
    };
  },

  async listPcVaultGames(): Promise<PcVaultGame[]> {
    return SEED_PC_VAULT_GAMES;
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
    patch: { display_name: string; username: string; bio: string }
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
    const { blob, dataUrl, ext } = await compressCoverFile(file);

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
    const contentType = ext === 'webp' ? 'image/webp' : 'image/jpeg';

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
