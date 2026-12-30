export type Language = 'en' | 'ar';
export type ThemeMode = 'dark' | 'light';

export type ExternalPlatform = string;
export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard' | 'Variable';

export interface GameControl {
  key: string;
  action: string;
  actionAr?: string;
}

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
  controls?: GameControl[];
  external_url: string;
  platform: ExternalPlatform;
  genre: string;
  genres?: string[];
  difficulty?: DifficultyLevel;
  playtime_label?: string;
  estimated_duration?: string;
  cover_url: string;
  screenshots: string[];
  tags: string[];
  created_at: string;
  playMode?: 'external' | 'sandbox';
  category?: 'browser';
  allow_iframe?: boolean;
  embeddable?: boolean;
  rating?: number;
  releaseYear?: string;
  featured?: boolean;
  hidden?: boolean;
}

export type ManagedGameCatalog = 'web_arcade' | 'pc_official' | 'mobile_official';

export interface PcSystemRequirements {
  os?: string;
  cpu?: string;
  ram?: string;
  gpu?: string;
  storage?: string;
}

export type OfficialStorePlatform =
  | 'Steam'
  | 'Epic Games'
  | 'GOG'
  | 'Battle.net'
  | 'Riot Games'
  | 'EA App'
  | 'Ubisoft Connect'
  | 'Microsoft Store'
  | 'Xbox / Microsoft Store'
  | 'itch.io'
  | 'Official Site';

export interface OfficialStoreLink {
  platform: OfficialStorePlatform;
  url: string;
}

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
  cover_url: string;
  featured_hero: boolean;
  hidden: boolean;
  allow_iframe: boolean;
  payload?: Record<string, unknown>;
  minimum_requirements?: PcSystemRequirements;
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
export const ADMIN_SCOPE_KEYS = [
  'manage_web_games',
  'manage_pc_games',
  'manage_mobile_games',
  'manage_game_submissions',
  'manage_featured_games',
  'manage_hero_placements',
  'send_developer_emails',
  'manage_complaints',
  'manage_announcements',
  'manage_settings',
] as const;
export type AdminScopeKey = typeof ADMIN_SCOPE_KEYS[number];
export type AdminScopes = Record<AdminScopeKey, boolean>;
export type AdminRole = 'owner' | 'moderator';

export interface AdminUser {
  email: string;
  created_at: string;
  role: AdminRole;
  permissions: AdminPermissions;
  scopes: AdminScopes;
}

export interface AdminAccess {
  email: string;
  ownerEmail: string;
  isOwner: boolean;
  isModerator: boolean;
  isSupportInbox: boolean;
  authorized: boolean;
  permissions: AdminPermissions;
  scopes: AdminScopes;
}

export type SupportTicketType = 'complaint' | 'game_issue' | 'maintenance';
export type SupportTicketStatus = 'new' | 'processed' | 'resolved' | 'rejected';

export interface SupportTicket {
  id: string;
  name: string | null;
  email: string;
  type: SupportTicketType;
  details: string;
  status: SupportTicketStatus;
  created_at: string;
  proof_image_path?: string | null;
  proof_image_url?: string | null;
  resolution_action?: 'claim' | 'remove' | 'reject' | null;
  resolution_game_title?: string | null;
  resolution_game_url?: string | null;
  resolution_target_username?: string | null;
  resolution_note?: string | null;
  resolution_language?: 'ar' | 'en' | null;
  resolution_email_status?: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped_not_configured' | null;
  resolved_at?: string | null;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  created_at: string;
}

export type GameSubmissionPlatform = 'pc' | 'mobile' | 'web';
export type GameSubmissionStatus = 'pending' | 'approved' | 'rejected';
export type GameSubmissionReferralSource = 'reddit' | 'discord' | 'itch_io' | 'other';

export interface GameSubmission {
  id: string;
  user_id: string;
  developer_name: string;
  contact_email: string;
  platform: GameSubmissionPlatform;
  title: string;
  description: string;
  genre: string;
  tags: string[];
  game_url: string;
  cover_image_url: string;
  platform_meta: Record<string, unknown>;
  status: GameSubmissionStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_game_id: string | null;
  published_route: string | null;
  email_notification_status: string;
  created_at: string;
  updated_at: string;
  referral_source?: GameSubmissionReferralSource | null;
  referral_source_other?: string | null;
}

export type DeveloperEmailSourceType = 'submission' | 'promotion_request' | 'manual';
export type DeveloperEmailTemplateKey = 'spotlight_invite' | 'promotion_followup' | 'developer_update' | 'custom';
export type DeveloperEmailStatus = 'sent' | 'failed';
export type DeveloperEmailLanguage = 'ar' | 'en';

export interface DeveloperEmailRecipient {
  source_type: Exclude<DeveloperEmailSourceType, 'manual'>;
  source_id: string;
  recipient_email: string;
  recipient_name: string | null;
  game_title: string | null;
  source_url: string | null;
  source_status: string;
  language: DeveloperEmailLanguage;
  source_created_at: string;
}

export interface DeveloperEmailLog {
  id: string;
  sender_user_id: string | null;
  sender_email: string | null;
  recipient_email: string;
  recipient_name: string | null;
  game_title: string | null;
  template_key: DeveloperEmailTemplateKey;
  language: DeveloperEmailLanguage;
  subject: string;
  body_text: string;
  status: DeveloperEmailStatus;
  provider_message_id: string | null;
  error_summary: string | null;
  created_at: string;
}

export interface DeveloperPublishedGame extends Omit<GameSubmission, 'user_id' | 'contact_email' | 'review_note' | 'reviewed_by' | 'reviewed_at' | 'email_notification_status' | 'status' | 'referral_source' | 'referral_source_other'> {
  profile_username: string;
  profile_display_name: string;
  approved_at?: string | null;
}

export interface AdminDeveloperGame {
  submission: DeveloperPublishedGame;
  game: ManagedGame;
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
  player_mode?: 'single' | 'local_2p';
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

export interface SanitizeResult {
  ok: boolean;
  sanitizedHtml: string;
  byteSize: number;
  errors: string[];
  warnings: string[];
}

export type AuthModalTriggerReason = 'default' | 'publish' | 'like' | 'bookmark' | 'comment' | 'follow';
