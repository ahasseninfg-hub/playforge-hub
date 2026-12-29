export const UNIFIED_CATEGORIES = [
  { key: 'action_adventure', ar: 'أكشن ومغامرات', en: 'Action & Adventure' },
  { key: 'arcade_casual', ar: 'أركيد وسرعة', en: 'Arcade & Casual' },
  { key: 'puzzle_brain', ar: 'ألغاز وذكاء', en: 'Puzzle & Brain' },
  { key: 'strategy_rpg', ar: 'استراتيجية وتقمص أدوار', en: 'Strategy & RPG' },
  { key: 'sports_racing', ar: 'رياضة وسباقات', en: 'Sports & Racing' },
] as const;

export type UnifiedCategoryKey = (typeof UNIFIED_CATEGORIES)[number]['key'];
export type UnifiedCategoryLanguage = 'ar' | 'en';

const aliases: Record<UnifiedCategoryKey, readonly string[]> = {
  action_adventure: [
    'action', 'adventure', 'shooter', 'fps', 'survival', 'horror', 'platformer', 'fighting',
    'stealth', 'battle royale', 'arpg', 'sci-fi', 'sci fi', 'science fiction', 'action adventure',
    'أكشن', 'اكشن', 'مغامرات', 'مغامرة', 'تصويب', 'تصويب منظور أول', 'بقاء', 'رعب', 'منصات', 'قتال',
  ],
  arcade_casual: [
    'arcade', 'arcade_io', 'casual', 'rhythm', 'io', '.io', 'clicker', 'idle', 'party', 'social', 'retro arcade',
    'endless runner', 'pc game', 'music', 'أركيد', 'العاب سريعة', 'ألعاب سريعة', 'كاجوال', 'إيقاع', 'موسيقى', 'اجتماعية',
  ],
  puzzle_brain: [
    'puzzle', 'memory', 'quiz', 'trivia', 'word', 'logic', 'board', 'card', 'card game', 'education',
    'ألغاز', 'لغز', 'ذاكرة', 'اختبار', 'معلومات عامة', 'كلمات', 'منطق', 'لوحية', 'بطاقات', 'تعليم',
  ],
  strategy_rpg: [
    'rpg', 'strategy', 'tower defense', 'moba', 'simulation', 'management', 'sandbox', 'fantasy',
    'mmorpg', 'mmo', 'visual novel', '3d rpg', '3d & rpg', 'magic & fantasy', 'fantasy', 'استراتيجية', 'تقمص أدوار', 'محاكاة', 'إدارة', 'عالم مفتوح', 'فانتازيا',
  ],
  sports_racing: [
    'sports', 'football', 'soccer', 'racing', 'driving', 'drift', 'bike', 'flight',
    'رياضة', 'كرة قدم', 'سباقات', 'قيادة', 'درفت', 'دراجات', 'طيران',
  ],
};

function categoryToken(value: string): string {
  return value.normalize('NFKC').trim().toLocaleLowerCase().replace(/[\s_&.-]+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '').trim();
}

const categoryByAlias = new Map<string, UnifiedCategoryKey>();
for (const category of UNIFIED_CATEGORIES) {
  categoryByAlias.set(categoryToken(category.key), category.key);
  categoryByAlias.set(categoryToken(category.ar), category.key);
  categoryByAlias.set(categoryToken(category.en), category.key);
  for (const alias of aliases[category.key]) categoryByAlias.set(categoryToken(alias), category.key);
}

export function normalizeUnifiedCategory(value: unknown): UnifiedCategoryKey {
  if (typeof value !== 'string') return 'arcade_casual';
  return categoryByAlias.get(categoryToken(value)) ?? 'arcade_casual';
}

export function getUnifiedCategoryLabel(value: unknown, language: UnifiedCategoryLanguage): string {
  const key = normalizeUnifiedCategory(value);
  const category = UNIFIED_CATEGORIES.find((item) => item.key === key)!;
  return language === 'ar' ? category.ar : category.en;
}

export function isUnifiedCategory(value: string): value is UnifiedCategoryKey {
  return UNIFIED_CATEGORIES.some((category) => category.key === value);
}

export function preserveLegacyGenreAsTag(genre: string, tags: readonly string[] = []): string[] {
  const trimmed = genre.trim();
  if (!trimmed || isUnifiedCategory(trimmed) || categoryToken(trimmed) === categoryToken(getUnifiedCategoryLabel(trimmed, 'en'))
    || categoryToken(trimmed) === categoryToken(getUnifiedCategoryLabel(trimmed, 'ar'))) return [...tags];
  const normalized = categoryToken(trimmed);
  const canonicalEnglish = UNIFIED_CATEGORIES.find((category) => category.key === normalizeUnifiedCategory(trimmed))?.en;
  if (canonicalEnglish && normalized === categoryToken(canonicalEnglish)) return [...tags];
  return tags.some((tag) => categoryToken(tag) === normalized) ? [...tags] : [...tags, trimmed];
}

export function legacyGenreMatchesCategory(genre: string, category: string): boolean {
  return normalizeUnifiedCategory(genre) === normalizeUnifiedCategory(category);
}

export function legacyCategoryParam(value: string | null | undefined): UnifiedCategoryKey | 'all' {
  if (!value || value.toLowerCase() === 'all' || value.toUpperCase() === 'ALL') return 'all';
  return normalizeUnifiedCategory(value);
}

export function toMobileLegacyGenre(category: UnifiedCategoryKey): string {
  return {
    action_adventure: 'action',
    arcade_casual: 'arcade_io',
    puzzle_brain: 'puzzle',
    strategy_rpg: 'strategy',
    sports_racing: 'racing',
  }[category];
}