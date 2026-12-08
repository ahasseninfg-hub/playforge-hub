import { getPlatformLabel } from '../config/platforms';
import { ar } from '../i18n/ar';
import type { CommunityGame, ExternalGame, PcVaultGame } from '../types';

/**
 * Normalizes Arabic and English text for forgiving, instant search:
 * - Strips Arabic diacritics (tashkeel) and tatweel
 * - Normalizes أ / إ / آ / ٱ -> ا, ى -> ي, ة -> ه
 * - Lowercases English and collapses extra whitespace
 */
export function normalizeSearchText(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export type SearchMatchItem =
  | { kind: 'external'; score: number; game: ExternalGame }
  | { kind: 'community'; score: number; game: CommunityGame }
  | { kind: 'pc-vault'; score: number; game: PcVaultGame };

export interface SmartSearchResult {
  external: ExternalGame[];
  community: CommunityGame[];
  pcVault: PcVaultGame[];
  all: SearchMatchItem[];
}

function scoreFields(
  query: string,
  tokens: string[],
  titles: string[],
  metaFields: string[],
  summaryFields: string[]
): number {
  const normTitles = titles.map(normalizeSearchText).filter(Boolean);
  const normMeta = metaFields.map(normalizeSearchText).filter(Boolean);
  const normSummary = summaryFields.map(normalizeSearchText).filter(Boolean);
  const combinedHaystack = [...normTitles, ...normMeta, ...normSummary].join(' ');

  let best = 0;

  for (const title of normTitles) {
    if (title === query) {
      best = Math.max(best, 120);
    } else if (title.startsWith(query)) {
      best = Math.max(best, 95);
    } else if (title.includes(query)) {
      best = Math.max(best, 75);
    }
  }

  for (const m of normMeta) {
    if (m === query) {
      best = Math.max(best, 55);
    } else if (m.includes(query)) {
      best = Math.max(best, 40);
    }
  }

  for (const s of normSummary) {
    if (s.includes(query)) {
      best = Math.max(best, 20);
    }
  }

  // Multi-word token matching fallback when words appear across fields
  if (best === 0 && tokens.length > 1) {
    const allTokensPresent = tokens.every((tok) => combinedHaystack.includes(tok));
    if (allTokensPresent) {
      const allInTitle = tokens.every((tok) => normTitles.some((t) => t.includes(tok)));
      best = allInTitle ? 65 : 25;
    }
  }

  return best;
}

export function searchPcVaultGames(
  rawQuery: string,
  pcVaultGames: PcVaultGame[]
): PcVaultGame[] {
  const query = normalizeSearchText(rawQuery);
  if (!query) return pcVaultGames;
  const tokens = query.split(' ').filter(Boolean);

  const scored: Array<{ game: PcVaultGame; score: number }> = [];
  for (const v of pcVaultGames) {
    const genreAr = ar.pcVault.genres[v.genre] ?? '';
    const genresList = (v.genres ?? []).flatMap((gr) => [gr, ar.pcVault.genres[gr] ?? '']);
    const score = scoreFields(
      query,
      tokens,
      [v.title_en, v.title_ar, v.slug.replace(/-/g, ' ')],
      [
        v.genre,
        genreAr,
        ...genresList,
        v.primarySource,
        'ankergames',
        'fitgirl',
        v.releaseYear,
        ...(v.tags ?? []),
      ],
      [v.summary_en, v.summary_ar]
    );
    if (score > 0) scored.push({ game: v, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.game);
}

export function searchAllGames(
  rawQuery: string,
  externalGames: ExternalGame[],
  communityGames: CommunityGame[],
  pcVaultGames: PcVaultGame[] = []
): SmartSearchResult {
  const query = normalizeSearchText(rawQuery);
  if (!query) {
    return {
      external: externalGames,
      community: communityGames,
      pcVault: pcVaultGames,
      all: [
        ...externalGames.map((game) => ({ kind: 'external' as const, score: 0, game })),
        ...communityGames.map((game) => ({ kind: 'community' as const, score: 0, game })),
        ...pcVaultGames.map((game) => ({ kind: 'pc-vault' as const, score: 0, game })),
      ],
    };
  }

  const tokens = query.split(' ').filter(Boolean);

  const scoredExternal: Array<{ game: ExternalGame; score: number }> = [];
  for (const g of externalGames) {
    const genreAr = ar.genres[g.genre] ?? '';
    const genresList = (g.genres ?? []).flatMap((gr) => [gr, ar.genres[gr] ?? '']);
    const platformAr = getPlatformLabel(g.platform, 'ar');
    const score = scoreFields(
      query,
      tokens,
      [g.title_en, g.title_ar, g.slug.replace(/-/g, ' ')],
      [g.genre, genreAr, ...genresList, g.platform, platformAr, ...(g.tags ?? [])],
      [g.summary_en, g.summary_ar]
    );
    if (score > 0) {
      scoredExternal.push({ game: g, score });
    }
  }
  scoredExternal.sort((a, b) => b.score - a.score);

  const scoredCommunity: Array<{ game: CommunityGame; score: number }> = [];
  for (const g of communityGames) {
    const genreAr = ar.genres[g.genre] ?? '';
    const styleAr = ar.styles[g.art_style] ?? '';
    const score = scoreFields(
      query,
      tokens,
      [g.title, g.slug.replace(/-/g, ' ')],
      [
        g.genre,
        genreAr,
        g.art_style,
        styleAr,
        'Web',
        'الويب',
        ...(g.tags ?? []),
        g.creator?.username ?? '',
        g.creator?.display_name ?? '',
      ],
      [g.description]
    );
    if (score > 0) {
      scoredCommunity.push({ game: g, score });
    }
  }
  scoredCommunity.sort((a, b) => b.score - a.score);

  const scoredVault: Array<{ game: PcVaultGame; score: number }> = [];
  for (const v of pcVaultGames) {
    const genreAr = ar.pcVault.genres[v.genre] ?? '';
    const score = scoreFields(
      query,
      tokens,
      [v.title_en, v.title_ar, v.slug.replace(/-/g, ' ')],
      [v.genre, genreAr, v.primarySource, 'ankergames', 'fitgirl', ...(v.tags ?? [])],
      [v.summary_en, v.summary_ar]
    );
    if (score > 0) {
      scoredVault.push({ game: v, score });
    }
  }
  scoredVault.sort((a, b) => b.score - a.score);

  const all: SearchMatchItem[] = [
    ...scoredExternal.map((x) => ({ kind: 'external' as const, score: x.score, game: x.game })),
    ...scoredCommunity.map((x) => ({ kind: 'community' as const, score: x.score, game: x.game })),
    ...scoredVault.map((x) => ({ kind: 'pc-vault' as const, score: x.score, game: x.game })),
  ].sort((a, b) => b.score - a.score);

  return {
    external: scoredExternal.map((x) => x.game),
    community: scoredCommunity.map((x) => x.game),
    pcVault: scoredVault.map((x) => x.game),
    all,
  };
}
