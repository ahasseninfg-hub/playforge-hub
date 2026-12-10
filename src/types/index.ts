export type Language = 'en' | 'ar';
export type ThemeMode = 'dark' | 'light';

export type ExternalPlatform = string;
export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export interface ControlBinding {
  keys: string[];
  actionEn: string;
  actionAr: string;
}

export interface ExternalGame {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  summary_ar: string;
  summary_en: string;
  guide_ar: string;
  guide_en: string;
  tips_ar: string[];
  tips_en: string[];
  controls_json: ControlBinding[];
  external_url: string;
  platform: ExternalPlatform;
  genre: string;
  genres?: string[];
  difficulty: DifficultyLevel;
  playtime_label: string;
  cover_url: string;
  screenshots: string[];
  tags: string[];
  created_at: string;
  playMode?: 'external' | 'sandbox';
  category?: 'browser' | 'pc-vault';
  allow_iframe?: boolean;
  embeddable?: boolean;
  rating?: number;
  releaseYear?: string;
  featured?: boolean;
}

export type PcVaultSource = 'ankergames' | 'fitgirl';

export interface PcVaultCoverTheme {
  bg1: string;
  bg2: string;
  accent1: string;
  accent2: string;
  motif: 'grid' | 'orbit' | 'prism' | 'dunes' | 'circuit' | 'rune';
}

export interface PcVaultSystemRequirements {
  os: string;
  cpu: string;
  ram: string;
  gpu: string;
  storage: string;
}

export interface PcVaultGame {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string;
  summary_en: string;
  summary_ar: string;
  genre: string;
  genres?: string[];
  releaseYear: string;
  tags: string[];
  sizePreinstalled?: string;
  sizeRepack?: string;
  sizeGb?: number;
  rating?: number;
  featured?: boolean;
  steamAppId?: number;
  primarySource: PcVaultSource;
  primary_url: string;
  secondary_url: string;
  minimum_requirements: PcVaultSystemRequirements;
  ankerUrl: string;
  fitgirlUrl: string;
  ankerSearchFallback: string;
  fitgirlSearchFallback: string;
  coverTheme: PcVaultCoverTheme;
  heroUrl?: string;
  posterUrl: string;
  fallbackPosterUrl: string;
}

export type ManagedGameCatalog = 'web_arcade' | 'pc_vault';

export interface ManagedGame {
  id?: string;
  catalog: ManagedGameCatalog;
  slug: string;
  title_en: string;
  title_ar: string;
  summary_en: string;
  summary_ar: string;
  genre: string;
  tags: string[];
  screenshots?: string[];
  rating: number;
  play_url: string;
  download_url: string;
  cover_url: string;
  featured_hero: boolean;
  hidden: boolean;
  allow_iframe: boolean;
  primary_url: string;
  secondary_url: string;
  minimum_requirements: PcVaultSystemRequirements;
  payload?: Record<string, unknown>;
  created_at?: string;
}

export interface AdminCatalogGame {
  game: ManagedGame;
  source: 'built-in' | 'db';
  isBuiltin: boolean;
}

export interface SiteSetting {
  key: string;
  value: string;
}

export interface AdminPermissions {
  can_add_games: boolean;
  can_edit_games: boolean;
  can_delete_games: boolean;
  can_manage_settings: boolean;
  can_manage_tickets: boolean;
}

export type AdminPermissionKey = keyof AdminPermissions;
export type AdminRole = 'owner' | 'moderator';

export interface AdminUser {
  email: string;
  created_at: string;
  role: AdminRole;
  permissions: AdminPermissions;
}

export interface AdminAccess {
  email: string;
  ownerEmail: string;
  isOwner: boolean;
  isModerator: boolean;
  isSupportInbox: boolean;
  authorized: boolean;
  permissions: AdminPermissions;
}

export type SupportTicketType = 'complaint' | 'game_issue' | 'maintenance';
export type SupportTicketStatus = 'new' | 'processed';

export interface SupportTicket {
  id: string;
  name: string | null;
  email: string;
  type: SupportTicketType;
  details: string;
  status: SupportTicketStatus;
  created_at: string;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  created_at: string;
}

export interface CommunityGame {
  id: string;
  slug: string;
  creator_id: string;
  creator?: Profile;
  title: string;
  description: string;
  genre: string;
  art_style: string;
  game_language: 'en' | 'ar';
  html_code: string;
  cover_image: string;
  tags: string[];
  plays_count: number;
  likes_count: number;
  status: 'published' | 'flagged' | 'hidden';
  created_at: string;
  updated_at: string;
}

export interface GameComment {
  id: string;
  game_id: string;
  user_id: string;
  user?: Profile;
  content: string;
  created_at: string;
}

export interface GameReport {
  id: string;
  game_id: string;
  reporter_id: string | null;
  reason: string;
  created_at: string;
}

export interface GameBlueprint {
  genre: string;
  visualStyle: string;
  difficulty: string;
  controls: string;
  inGameLanguage: 'en' | 'ar';
  customConcept: string;
}

export interface StudioBridgePrefill {
  blueprint?: Partial<GameBlueprint>;
  suggestedTitle?: string;
  suggestedTags?: string[];
}

export interface SanitizeResult {
  ok: boolean;
  sanitizedHtml: string;
  byteSize: number;
  errors: string[];
  warnings: string[];
}

export type AuthModalTriggerReason = 'default' | 'publish' | 'like' | 'bookmark' | 'comment' | 'follow';
