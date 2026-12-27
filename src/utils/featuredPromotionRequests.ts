import { CANONICAL_ORIGIN } from './seo';

export type FeaturedPromotionRequestType = 'sponsored' | 'cross_promo' | 'community_feature';
export type FeaturedPromotionContactChannel = 'email' | 'discord' | 'telegram';
export type FeaturedPromotionDuration = 7 | 14 | 30;
export type FeaturedPromotionStatus = 'new' | 'reviewing' | 'accepted' | 'declined';
export type FeaturedSlotBadgeType = 'editorial' | 'sponsored' | 'featured';

export interface FeaturedPromotionRequestInput {
  gameTitle: string;
  gameUrl: string;
  requestType: FeaturedPromotionRequestType;
  durationDays: FeaturedPromotionDuration;
  budgetOffer: string;
  contactChannel: FeaturedPromotionContactChannel;
  contactValue: string;
  notes: string;
  language: 'ar' | 'en';
  submissionId: string | null;
}

export type FeaturedPromotionField = keyof FeaturedPromotionRequestInput;
export type FeaturedPromotionValidationErrors = Partial<Record<FeaturedPromotionField, 'required' | 'length' | 'url' | 'email' | 'option'>>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidFeaturedPromotionUrl(value: string): boolean {
  if (value.length > 500 || !/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateFeaturedPromotionRequest(input: FeaturedPromotionRequestInput): FeaturedPromotionValidationErrors {
  const errors: FeaturedPromotionValidationErrors = {};
  const title = input.gameTitle.trim();
  const gameUrl = input.gameUrl.trim();
  const contactValue = input.contactValue.trim();
  const budgetOffer = input.budgetOffer.trim();
  const notes = input.notes.trim();

  if (title.length < 2) errors.gameTitle = title ? 'length' : 'required';
  else if (title.length > 120) errors.gameTitle = 'length';
  if (!gameUrl) errors.gameUrl = 'required';
  else if (!isValidFeaturedPromotionUrl(gameUrl)) errors.gameUrl = 'url';
  if (!['sponsored', 'cross_promo', 'community_feature'].includes(input.requestType)) errors.requestType = 'option';
  if (![7, 14, 30].includes(input.durationDays)) errors.durationDays = 'option';
  if (budgetOffer.length > 120) errors.budgetOffer = 'length';
  if (!['email', 'discord', 'telegram'].includes(input.contactChannel)) errors.contactChannel = 'option';
  if (contactValue.length < 3) errors.contactValue = contactValue ? 'length' : 'required';
  else if (contactValue.length > 160) errors.contactValue = 'length';
  else if (input.contactChannel === 'email' && !EMAIL_PATTERN.test(contactValue)) errors.contactValue = 'email';
  if (notes.length > 500) errors.notes = 'length';
  if (input.submissionId && !UUID_PATTERN.test(input.submissionId)) errors.submissionId = 'option';
  if (input.language !== 'ar' && input.language !== 'en') errors.language = 'option';
  return errors;
}

export function getFeaturedPromotionPrefill(search: string): Pick<FeaturedPromotionRequestInput, 'submissionId' | 'gameTitle' | 'gameUrl'> {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawId = params.get('submissionId')?.trim() ?? '';
  const rawTitle = params.get('title')?.trim() ?? '';
  const rawUrl = params.get('url')?.trim() ?? '';
  return {
    submissionId: UUID_PATTERN.test(rawId) ? rawId : null,
    gameTitle: rawTitle.length <= 120 ? rawTitle : '',
    gameUrl: isValidFeaturedPromotionUrl(rawUrl) ? rawUrl : '',
  };
}

export function buildFeaturedPromotionProfileLink(game: {
  id: string;
  title: string;
  published_route: string | null;
}): string {
  const params = new URLSearchParams();
  if (UUID_PATTERN.test(game.id)) params.set('submissionId', game.id);
  params.set('title', game.title.slice(0, 120));
  const safeRoute = game.published_route && /^\/(?:game|pc-game|mobile-games)\/[A-Za-z0-9_%.-]+$/.test(game.published_route)
    ? game.published_route
    : '/developer-games';
  params.set('url', new URL(safeRoute, `${CANONICAL_ORIGIN}/`).href);
  return `/promote?${params.toString()}`;
}

export function getSuggestedPromotionBadge(requestType: FeaturedPromotionRequestType): FeaturedSlotBadgeType {
  if (requestType === 'sponsored') return 'sponsored';
  if (requestType === 'cross_promo') return 'featured';
  return 'editorial';
}