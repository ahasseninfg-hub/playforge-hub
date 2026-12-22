import type { ManagedGame } from '../types';

export interface AdminCatalogCardDetails {
  title: string;
  secondaryTitle: string;
  genre: string;
  slug: string;
  domain: string;
}

function readUrlHost(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return url.hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

export function getAdminCatalogCardDetails(game: ManagedGame): AdminCatalogCardDetails {
  const payload = game.payload && typeof game.payload === 'object' ? game.payload as Record<string, unknown> : {};
  const storeLinks = Array.isArray(payload.officialStoreLinks) ? payload.officialStoreLinks : [];
  const storeUrls = storeLinks.flatMap((link) =>
    link && typeof link === 'object' && typeof (link as { url?: unknown }).url === 'string'
      ? [(link as { url: string }).url]
      : [],
  );
  const urls = [game.play_url, ...storeUrls];
  const domain = urls.map(readUrlHost).find(Boolean) ?? '';

  return {
    title: game.title_en?.trim() || game.title_ar?.trim() || game.slug || 'Untitled game',
    secondaryTitle: game.title_ar?.trim() || '',
    genre: game.genre?.trim() || 'Uncategorized',
    slug: game.slug?.trim() || '',
    domain,
  };
}