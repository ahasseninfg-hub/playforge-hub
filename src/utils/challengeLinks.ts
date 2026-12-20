export interface ParsedChallenge {
  score: number | null;
  challengerName: string;
}

const MAX_CHALLENGE_SCORE = 1_000_000_000;

export function sanitizeChallengerName(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .trim()
    .slice(0, 24)
    .trim();
}

export function parseChallengeParams(search: string): ParsedChallenge {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawScore = params.get('beat') ?? '';
  const isPositiveInteger = /^[1-9]\d{0,9}$/.test(rawScore);
  const score = isPositiveInteger ? Number(rawScore) : NaN;

  return {
    score: Number.isSafeInteger(score) && score <= MAX_CHALLENGE_SCORE ? score : null,
    challengerName: sanitizeChallengerName(params.get('from')),
  };
}

export function buildChallengeUrl(
  origin: string,
  slug: string,
  score: number,
  challengerName?: string | null
): string {
  if (!Number.isSafeInteger(score) || score < 1 || score > MAX_CHALLENGE_SCORE) {
    throw new Error('INVALID_CHALLENGE_SCORE');
  }
  const cleanSlug = slug.trim();
  if (!cleanSlug || cleanSlug.length > 120 || /[\u0000-\u001f\u007f]/.test(cleanSlug)) {
    throw new Error('INVALID_GAME_SLUG');
  }

  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error('INVALID_CHALLENGE_ORIGIN');
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) {
    throw new Error('INVALID_CHALLENGE_ORIGIN');
  }

  url.pathname = `/play/${encodeURIComponent(cleanSlug)}`;
  url.search = '';
  url.hash = '';
  url.searchParams.set('beat', String(score));
  const cleanName = sanitizeChallengerName(challengerName);
  if (cleanName) url.searchParams.set('from', cleanName);
  return url.toString();
}