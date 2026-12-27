export type FeaturedDurationChoice = '3-days' | '7-days' | '14-days' | '30-days' | 'never' | 'custom-days' | 'custom-date';

export interface FeaturedDeveloperGameCandidate {
  submission_id: string;
  title: string;
  description: string;
  developer_name: string;
  genre: string;
  platform: string;
  cover_image_url: string;
  published_route: string;
}

export interface FeaturedDeveloperGameSlot {
  slot_number: number;
  submission_id: string;
  title: string;
  description: string;
  developer_name: string;
  genre: string;
  platform: string;
  cover_image_url: string;
  published_route: string;
  starts_at: string;
  expires_at: string | null;
  badge_type?: 'editorial' | 'sponsored' | 'featured';
}

export interface FeaturedDeveloperGameAdminSlot extends Omit<FeaturedDeveloperGameSlot, 'submission_id' | 'title' | 'description' | 'developer_name' | 'genre' | 'platform' | 'cover_image_url' | 'published_route' | 'starts_at'> {
  submission_id: string | null;
  title: string | null;
  description: string | null;
  developer_name: string | null;
  genre: string | null;
  platform: string | null;
  cover_image_url: string | null;
  published_route: string | null;
  starts_at: string | null;
}

export type FeaturedEmailLanguage = 'ar' | 'en';

export interface FeaturedDeveloperEmailPreview {
  subject: string;
  body: string;
  bodyBeforeNote: string;
  bodyAfterNote: string;
  editableNote: string;
  aiPolished: boolean;
  fallbackUsed: boolean;
}

export interface FeaturedDeveloperEmailResult {
  emailSent: boolean;
  emailStatus: string;
  emailError?: string;
  providerStatus?: number;
  aiPolished: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PRESET_DAYS: Partial<Record<FeaturedDurationChoice, number>> = {
  '3-days': 3,
  '7-days': 7,
  '14-days': 14,
  '30-days': 30,
};

export function calculateFeaturedExpiry(
  choice: FeaturedDurationChoice,
  now = new Date(),
  customDays = '',
  customDate = '',
): { valid: boolean; expiresAt: string | null } {
  if (choice === 'never') return { valid: true, expiresAt: null };

  const presetDays = PRESET_DAYS[choice];
  if (presetDays) return { valid: true, expiresAt: new Date(now.getTime() + presetDays * DAY_MS).toISOString() };

  if (choice === 'custom-days') {
    const days = Number(customDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) return { valid: false, expiresAt: null };
    return { valid: true, expiresAt: new Date(now.getTime() + days * DAY_MS).toISOString() };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(customDate)) return { valid: false, expiresAt: null };
  const expires = new Date(`${customDate}T23:59:59.999Z`);
  if (Number.isNaN(expires.getTime()) || expires.toISOString().slice(0, 10) !== customDate || expires <= now) {
    return { valid: false, expiresAt: null };
  }
  return { valid: true, expiresAt: expires.toISOString() };
}

export function isSafeFeaturedGameRoute(route: string | null | undefined): route is string {
  return Boolean(route && /^\/(?:game|pc-game|mobile-games)\/[A-Za-z0-9_%.-]+$/.test(route));
}

export function getActiveFeaturedGames<T extends Pick<FeaturedDeveloperGameSlot, 'slot_number' | 'starts_at' | 'expires_at' | 'published_route'>>(
  games: readonly T[],
  now = new Date(),
): T[] {
  return games
    .filter((game) => new Date(game.starts_at).getTime() <= now.getTime())
    .filter((game) => !game.expires_at || new Date(game.expires_at).getTime() > now.getTime())
    .filter((game) => isSafeFeaturedGameRoute(game.published_route))
    .sort((left, right) => left.slot_number - right.slot_number);
}

export function filterFeaturedGameCandidates<T extends Pick<FeaturedDeveloperGameCandidate, 'submission_id' | 'title' | 'developer_name' | 'genre' | 'platform'>>(
  games: readonly T[],
  query: string,
): T[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return [...games];
  return games.filter((game) => [game.title, game.developer_name, game.genre, game.platform]
    .some((value) => value.toLocaleLowerCase().includes(normalizedQuery)));
}

export function getFeaturedEmailLanguage(title: string, description = ''): FeaturedEmailLanguage {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(`${title} ${description}`) ? 'ar' : 'en';
}

export function getFeaturedDurationLabel(
  slot: Pick<FeaturedDeveloperGameSlot, 'starts_at' | 'expires_at'>,
  lang: 'ar' | 'en',
  now = new Date(),
): string {
  if (new Date(slot.starts_at).getTime() > now.getTime()) {
    const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' })
      .format(new Date(slot.starts_at));
    return lang === 'ar' ? `يبدأ في ${date}` : `Starts ${date}`;
  }
  if (!slot.expires_at) return lang === 'ar' ? 'دائم — بدون انتهاء' : 'Permanent — no expiry';

  const difference = new Date(slot.expires_at).getTime() - now.getTime();
  const days = Math.max(1, Math.ceil(Math.abs(difference) / DAY_MS));
  const formattedDays = new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US').format(days);
  if (difference > 0) return lang === 'ar' ? `متبقٍ ${formattedDays} أيام` : `Expires in ${formattedDays} ${days === 1 ? 'day' : 'days'}`;
  return lang === 'ar' ? `انتهى منذ ${formattedDays} أيام` : `Expired ${formattedDays} ${days === 1 ? 'day' : 'days'} ago`;
}

export function isFeaturedSlotActive(
  slot: Pick<FeaturedDeveloperGameSlot, 'starts_at' | 'expires_at'>,
  now = new Date(),
): boolean {
  return new Date(slot.starts_at).getTime() <= now.getTime()
    && (!slot.expires_at || new Date(slot.expires_at).getTime() > now.getTime());
}