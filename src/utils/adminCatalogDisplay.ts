import type { ManagedGame } from '../types';

export interface AdminCatalogCardDetails {
  title: string;
  secondaryTitle: string;
  titleDirection: 'ltr' | 'rtl';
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
  const englishTitle = game.title_en?.trim() || '';
  const arabicTitle = game.title_ar?.trim() || '';
  const primaryTitle = englishTitle || arabicTitle || game.slug?.trim() || game.id?.trim() || 'Untitled game';
  const distinctArabicTitle = arabicTitle && arabicTitle.toLocaleLowerCase() !== primaryTitle.toLocaleLowerCase()
    ? arabicTitle
    : '';

  return {
    title: primaryTitle,
    secondaryTitle: distinctArabicTitle,
    titleDirection: englishTitle ? 'ltr' : 'rtl',
    genre: game.genre?.trim() || 'Uncategorized',
    slug: game.slug?.trim() || game.id?.trim() || '',
    domain,
  };
}

export function getAdminCatalogCounts<T extends { game: Pick<ManagedGame, 'hidden'> }>(entries: readonly T[]) {
  const hidden = entries.reduce((count, entry) => count + (entry.game.hidden ? 1 : 0), 0);
  const total = entries.length;
  return { visible: total - hidden, hidden, total };
}