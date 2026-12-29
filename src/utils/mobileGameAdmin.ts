import type { ManagedGame } from '../types';
import type { MobileGame, MobileGameGenre, MobileGameMode, MobileOrientation, MobilePlatform, MobilePricing } from '../types/mobileGame';
import { normalizeUnifiedCategory, preserveLegacyGenreAsTag } from './unifiedCategories';

const NON_OFFICIAL_HOSTS = ['crazygames.com', 'poki.com', 'gamepix.com', 'y8.com', 'kizi.com', 'miniclip.com', 'now.gg', 'apkpure.com', 'apkmirror.com'];

function parseHttps(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (/iframe|embed/i.test(`${url.hostname}${url.pathname}`)) return null;
    return url;
  } catch {
    return null;
  }
}

export function validateMobileGameLinks(links: MobileGame['officialLinks'], platforms: readonly MobilePlatform[], mode: MobileGameMode): string | null {
  const valid: Array<keyof MobileGame['officialLinks']> = [];
  for (const [key, value] of Object.entries(links) as Array<[keyof MobileGame['officialLinks'], string | undefined]>) {
    if (!value?.trim()) continue;
    const url = parseHttps(value);
    if (!url) return `${key}:invalid_https`;
    if (key === 'googlePlay' && (url.hostname !== 'play.google.com' || url.pathname !== '/store/apps/details' || !url.searchParams.get('id') || !platforms.includes('android'))) return 'googlePlay:invalid_store';
    if (key === 'appStore' && (url.hostname !== 'apps.apple.com' || !/\/[a-z]{2}\/app\/[^/]+\/id\d+\/?$/i.test(url.pathname) || !platforms.includes('ios'))) return 'appStore:invalid_store';
    if (key === 'webPlay' && (!platforms.includes('mobile_web') || NON_OFFICIAL_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)))) return 'webPlay:unverified_domain';
    if (key === 'officialSite' && NON_OFFICIAL_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return 'officialSite:unverified_domain';
    valid.push(key);
  }
  if (valid.length === 0) return 'link:required';
  const hasStore = valid.includes('googlePlay') || valid.includes('appStore');
  const hasWeb = valid.includes('webPlay');
  if (mode === 'store' && !hasStore) return 'link:mode_mismatch';
  if (mode === 'mobile_web' && !hasWeb) return 'link:mode_mismatch';
  if (mode === 'hybrid' && !(hasStore || hasWeb)) return 'link:mode_mismatch';
  return null;
}

export interface MobileAdminForm {
  developer: string;
  mode: MobileGameMode;
  platforms: MobilePlatform[];
  genre: MobileGameGenre;
  orientation: MobileOrientation;
  pricing: MobilePricing;
  offlinePlayable: boolean;
  multiplayer: boolean;
  sizeLabel: string;
  googlePlay: string;
  appStore: string;
  webPlay: string;
  officialSite: string;
}

export function mobileFormToMetadata(form: MobileAdminForm, common: Pick<MobileGame, 'id' | 'slug' | 'title' | 'rating' | 'summary_ar' | 'summary_en' | 'coverUrl'>): MobileGame | null {
  const links = {
    ...(form.googlePlay.trim() ? { googlePlay: form.googlePlay.trim() } : {}),
    ...(form.appStore.trim() ? { appStore: form.appStore.trim() } : {}),
    ...(form.webPlay.trim() ? { webPlay: form.webPlay.trim() } : {}),
    ...(form.officialSite.trim() ? { officialSite: form.officialSite.trim() } : {}),
  };
  if (validateMobileGameLinks(links, form.platforms, form.mode)) return null;
  return {
    ...common,
    developer: form.developer.trim(),
    mode: form.mode,
    platforms: [...new Set(form.platforms)],
    genre: form.genre,
    orientation: form.orientation,
    pricing: form.pricing,
    offlinePlayable: form.offlinePlayable,
    multiplayer: form.multiplayer,
    sizeLabel: form.sizeLabel.trim(),
    officialLinks: links,
  };
}

export function mobileGameToManagedGame(game: MobileGame, existing?: ManagedGame, screenshots?: string[]): ManagedGame {
  const playUrl = game.officialLinks.webPlay || game.officialLinks.googlePlay || game.officialLinks.appStore || game.officialLinks.officialSite || '';
  const genreAliases = preserveLegacyGenreAsTag(game.genre, game.genreAliases ?? []);
  const mobileGame = { ...game, genreAliases };
  return {
    ...(existing?.id ? { id: existing.id } : {}),
    catalog: 'mobile_official',
    slug: game.slug,
    title_en: game.title,
    title_ar: game.title,
    summary_en: game.summary_en,
    summary_ar: game.summary_ar,
    genre: normalizeUnifiedCategory(game.genre),
    tags: [...new Set([...game.platforms, ...genreAliases])],
    screenshots: screenshots ?? existing?.screenshots ?? [],
    rating: game.rating ?? 4.5,
    play_url: playUrl,
    cover_url: game.coverUrl,
    featured_hero: game.featured === true,
    hidden: game.hidden === true,
    allow_iframe: false,
    payload: { mobileGame, allow_iframe: false, embeddable: false },
  };
}

export function managedMobileGameToMetadata(record: ManagedGame): MobileGame | null {
  const payload = record.payload?.mobileGame;
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
  const mobile = payload as MobileGame;
  if (mobile.slug !== record.slug || mobile.title !== record.title_en) return null;
  return {
    ...mobile,
    id: record.id ?? `mobile-db-${record.slug}`,
    slug: record.slug,
    title: record.title_en,
    summary_en: record.summary_en,
    summary_ar: record.summary_ar,
    coverUrl: record.cover_url,
    featured: record.featured_hero,
    hidden: record.hidden,
    developerSubmitted: typeof record.payload?.developerSubmissionId === 'string'
      || (typeof mobile.id === 'string' && mobile.id.startsWith('submission-')),
  };
}