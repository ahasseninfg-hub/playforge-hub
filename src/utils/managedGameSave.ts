import type { ManagedGame } from '../types';
import { isSupportedManagedGameCatalog, validateOfficialStoreLinks } from './pcGameCatalog';
import { normalizeScreenshotUrls } from './screenshotUrls';

function validateGameUrl(label: string, value: string, catalog: ManagedGame['catalog']): void {
  if (!value.trim()) return;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be a complete ${catalog === 'pc_official' ? 'HTTPS' : 'HTTPS or HTTP'} URL.`);
  }
  if (catalog === 'pc_official' ? url.protocol !== 'https:' : url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${label} must use ${catalog === 'pc_official' ? 'HTTPS' : 'HTTPS or HTTP'}.`);
  }
}

export function prepareManagedGameSave(input: ManagedGame): ManagedGame {
  if (!isSupportedManagedGameCatalog(input.catalog)) {
    throw new Error('Only Web Arcade and Official PC games can be saved.');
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
  if (input.catalog === 'web_arcade' && !input.play_url.trim()) {
    throw new Error('Web Arcade games need a play URL.');
  }

  const officialStoreLinks = input.catalog === 'pc_official'
    ? validateOfficialStoreLinks(input.payload?.officialStoreLinks)
    : [];
  validateGameUrl('Play URL', input.play_url, input.catalog);
  validateGameUrl('Cover URL', input.cover_url, input.catalog);
  const screenshots = normalizeScreenshotUrls(input.screenshots);
  for (const screenshot of screenshots) validateGameUrl('Screenshot URL', screenshot, input.catalog);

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