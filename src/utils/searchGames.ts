import { getPlatformLabel } from '../config/platforms';
import { ar } from '../i18n/ar';
import type { CommunityGame, ExternalGame } from '../types';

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
  | { kind: 'community'; score: number; game: CommunityGame };

export interface SmartSearchResult {
  external: ExternalGame[];
  community: CommunityGame[];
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

export function searchAllGames(
  rawQuery: string,
  externalGames: ExternalGame[],
  communityGames: CommunityGame[]
): SmartSearchResult {
  const query = normalizeSearchText(rawQuery);
  if (!query) {
    return {
      external: externalGames,
      community: communityGames,
      all: [
        ...externalGames.map((game) => ({ kind: 'external' as const, score: 0, game })),
        ...communityGames.map((game) => ({ kind: 'community' as const, score: 0, game })),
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

  const all: SearchMatchItem[] = [
    ...scoredExternal.map((x) => ({ kind: 'external' as const, score: x.score, game: x.game })),
    ...scoredCommunity.map((x) => ({ kind: 'community' as const, score: x.score, game: x.game })),
  ].sort((a, b) => b.score - a.score);

  return {
    external: scoredExternal.map((x) => x.game),
    community: scoredCommunity.map((x) => x.game),
    all,
  };
}
