import type { ManagedGame } from '../types';
import { isSupportedManagedGameCatalog, validateOfficialStoreLinks } from './pcGameCatalog';
import { normalizeScreenshotUrls } from './screenshotUrls';
import { validateMobileGameLinks } from './mobileGameAdmin';
import type { MobileGame } from '../types/mobileGame';
import { isDeveloperSubmittedManagedGame } from './catalogSeparation';

function validateGameUrl(label: string, value: string): void {
  if (!value.trim()) return;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be a complete HTTPS URL.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${label} must use a safe HTTPS URL.`);
  }
}

export function prepareManagedGameSave(input: ManagedGame): ManagedGame {
  if (!isSupportedManagedGameCatalog(input.catalog)) {
    throw new Error('Unsupported managed game catalog.');
  }
  const rawSlug = input.slug.trim();
  const developerSubmitted = isDeveloperSubmittedManagedGame(input);
  const slug = developerSubmitted
    ? rawSlug
    : rawSlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  if (developerSubmitted && (slug.length > 200 || !/^[A-Za-z0-9._%-]+$/.test(slug))) {
    throw new Error('Developer game slugs must retain a valid published route identifier.');
  }
  if (!slug || !input.title_en.trim() || !input.title_ar.trim()) {
    throw new Error('A slug and both English and Arabic titles are required.');
  }
  if (input.catalog === 'web_arcade' && !input.play_url.trim()) {
    throw new Error('Web Arcade games need a play URL.');
  }

  const officialStoreLinks = input.catalog === 'pc_official'
    ? validateOfficialStoreLinks(input.payload?.officialStoreLinks)
    : [];
  if (input.catalog === 'mobile_official') {
    const mobileGame = input.payload?.mobileGame as MobileGame | undefined;
    if (!mobileGame || mobileGame.slug !== input.slug || mobileGame.title.trim() !== input.title_en.trim()) {
      throw new Error('Mobile game metadata is incomplete or does not match the record.');
    }
    const linkError = validateMobileGameLinks(mobileGame.officialLinks, mobileGame.platforms, mobileGame.mode);
    if (linkError) throw new Error(`Mobile game link validation failed: ${linkError}`);
    if (mobileGame.coverUrl !== input.cover_url || mobileGame.summary_en !== input.summary_en || mobileGame.summary_ar !== input.summary_ar) {
      throw new Error('Mobile game metadata must match its cover and bilingual descriptions.');
    }
  }
  validateGameUrl('Play URL', input.play_url);
  validateGameUrl('Cover URL', input.cover_url);
  const screenshots = normalizeScreenshotUrls(input.screenshots);
  for (const screenshot of screenshots) validateGameUrl('Screenshot URL', screenshot);

  return {
    ...input,
    cover_url: input.cover_url.trim(),
    screenshots,
    allow_iframe: false,
    play_url: input.play_url.trim(),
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
      ...(input.catalog === 'pc_official' ? { officialStoreLinks } : {}),
      allow_iframe: false,
      embeddable: false,
    },
  };
}