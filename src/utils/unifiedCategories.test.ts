import { describe, expect, it } from 'vitest';
import {
  getUnifiedCategoryLabel,
  legacyCategoryParam,
  normalizeUnifiedCategory,
  preserveLegacyGenreAsTag,
  UNIFIED_CATEGORIES,
} from './unifiedCategories';

describe('unified categories', () => {
  it('exposes five bilingual canonical category keys', () => {
    expect(UNIFIED_CATEGORIES.map(({ key }) => key)).toEqual([
      'action_adventure', 'arcade_casual', 'puzzle_brain', 'strategy_rpg', 'sports_racing',
    ]);
    expect(getUnifiedCategoryLabel('Action', 'ar')).toBe('أكشن ومغامرات');
    expect(getUnifiedCategoryLabel('rpg', 'en')).toBe('Strategy & RPG');
  });

  it.each([
    ['Adventure', 'action_adventure'], ['FPS', 'action_adventure'], ['Stealth', 'action_adventure'],
    ['Platformer', 'action_adventure'], ['Sci-Fi', 'action_adventure'], ['Battle Royale', 'action_adventure'],
    ['Arcade', 'arcade_casual'], ['arcade_io', 'arcade_casual'], ['Rhythm', 'arcade_casual'], ['Social', 'arcade_casual'],
    ['Memory', 'puzzle_brain'], ['Card', 'puzzle_brain'], ['Card Game', 'puzzle_brain'], ['Education', 'puzzle_brain'],
    ['ARPG', 'action_adventure'], ['MMORPG', 'strategy_rpg'], ['MMO', 'strategy_rpg'], ['MOBA', 'strategy_rpg'],
    ['3D & RPG', 'strategy_rpg'], ['Magic & Fantasy', 'strategy_rpg'], ['Fantasy', 'strategy_rpg'], ['PC Game', 'arcade_casual'],
    ['RPG', 'strategy_rpg'], ['Sports', 'sports_racing'], ['Flight', 'sports_racing'], ['racing', 'sports_racing'],
    ['تصويب', 'action_adventure'], ['ألغاز', 'puzzle_brain'], ['قوت غير معروفة', 'arcade_casual'],
  ] as const)('maps legacy genre %s without dropping it', (legacy, expected) => {
    expect(normalizeUnifiedCategory(legacy)).toBe(expected);
  });

  it('maps legacy category URLs and preserves a legacy genre as a secondary tag', () => {
    expect(legacyCategoryParam('Action')).toBe('action_adventure');
    expect(legacyCategoryParam('rpg')).toBe('strategy_rpg');
    expect(legacyCategoryParam(null)).toBe('all');
    expect(preserveLegacyGenreAsTag('MMORPG', ['multiplayer'])).toEqual(['multiplayer', 'MMORPG']);
    expect(preserveLegacyGenreAsTag('MMORPG', ['mmorpg'])).toEqual(['mmorpg']);
    expect(preserveLegacyGenreAsTag('strategy_rpg', [])).toEqual([]);
  });

  it('covers every distinct genre currently present in the three bundled catalogs', () => {
    const repositoryGenres = [
      '3D & RPG', 'Action', 'Arcade', 'Card Game', 'Fantasy', 'Magic & Fantasy', 'MMORPG', 'Platformer', 'Puzzle', 'Sci-Fi', 'Strategy',
      'ARPG', 'Battle Royale', 'Card', 'Fighting', 'MMO', 'MOBA', 'PC Game', 'RPG', 'Shooter', 'Social', 'Sports',
      'action', 'arcade_io', 'battle_royale', 'puzzle', 'racing', 'rpg', 'sports', 'strategy',
    ];
    expect(new Set(repositoryGenres.map((value) => value.toLocaleLowerCase().replace(/[\s_&.-]+/g, ' '))).size).toBe(24);
    expect(new Set(repositoryGenres.map(normalizeUnifiedCategory))).toEqual(new Set(UNIFIED_CATEGORIES.map(({ key }) => key)));
  });
});