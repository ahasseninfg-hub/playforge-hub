import { describe, expect, it } from 'vitest';
import { heroGamesToSlides, reorderHeroPlacements, selectHeroGames, type GameHeroPlacement, type HeroCatalogGame } from './gameHeroPlacements';

const games: HeroCatalogGame[] = Array.from({ length: 8 }, (_, index) => ({
  catalog: index % 2 === 0 ? 'web_arcade' : 'pc_official',
  slug: `game-${index + 1}`,
  titleEn: `Game ${index + 1}`,
  titleAr: `لعبة ${index + 1}`,
  summaryEn: 'Summary',
  summaryAr: 'وصف',
  coverUrl: `https://example.com/${index + 1}.jpg`,
  genre: 'Arcade',
  tags: [],
  rating: 5 - index / 10,
  route: `/game/game-${index + 1}`,
}));

describe('game hero placement selection', () => {
  it('uses only explicit assignments in their saved order and keeps homepage and section assignments independent', () => {
    const placements: GameHeroPlacement[] = [
      { catalog: 'web_arcade', slug: 'game-1', placement: 'section', display_order: 10 },
      { catalog: 'pc_official', slug: 'game-2', placement: 'homepage', display_order: 20 },
      { catalog: 'web_arcade', slug: 'game-3', placement: 'homepage', display_order: 10 },
    ];

    expect(selectHeroGames(games, placements, 'homepage').games.map((game) => game.slug)).toEqual(['game-3', 'game-2']);
    expect(selectHeroGames(games, placements, 'section', 'web_arcade').games.map((game) => game.slug)).toEqual(['game-1']);
  });

  it('uses a deterministic maximum-five fallback only when no active game is assigned', () => {
    const hiddenGame = { ...games[0], hidden: true };
    const result = selectHeroGames([hiddenGame, ...games.slice(1)], [], 'homepage');

    expect(result.fallback).toBe(true);
    expect(result.games).toHaveLength(5);
    expect(result.games.some((game) => game.hidden)).toBe(false);
    expect(selectHeroGames(games, [], 'section', 'mobile_official').games).toEqual([]);
  });

  it('does not silently fill explicit selections with more catalog entries', () => {
    const result = selectHeroGames(games, [
      { catalog: 'web_arcade', slug: 'game-1', placement: 'section', display_order: 10 },
    ], 'section', 'web_arcade');

    expect(result.fallback).toBe(false);
    expect(result.games.map((game) => game.slug)).toEqual(['game-1']);
  });

  it('excludes developer games from automatic fallback but allows explicit admin placement', () => {
    const developerGame = { ...games[0], developerSubmitted: true };
    const fallback = selectHeroGames([developerGame, ...games.slice(1)], [], 'homepage');
    expect(fallback.games.some((game) => game.developerSubmitted)).toBe(false);

    const explicit = selectHeroGames([developerGame], [
      { catalog: developerGame.catalog, slug: developerGame.slug, placement: 'homepage', display_order: 1 },
    ], 'homepage');
    expect(explicit.fallback).toBe(false);
    expect(explicit.games.map((game) => game.slug)).toEqual([developerGame.slug]);
  });

  it('reorders only the matching catalog placement', () => {
    const placements: GameHeroPlacement[] = [
      { catalog: 'web_arcade', slug: 'game-1', placement: 'section', display_order: 10 },
      { catalog: 'web_arcade', slug: 'game-3', placement: 'section', display_order: 20 },
      { catalog: 'web_arcade', slug: 'game-1', placement: 'homepage', display_order: 10 },
    ];
    expect(reorderHeroPlacements(placements, 'web_arcade', 'section', 0, 1).map(({ slug }) => slug)).toEqual(['game-3', 'game-1']);
  });

  it('uses the live official play URL and metadata while keeping an internal detail link', () => {
    const game = { ...games[0], playUrl: 'https://official.example/play', duration: '20 min' };
    const [slide] = heroGamesToSlides([game], 'en', 'Homepage', 'Play now', 'Details');

    expect(slide.primaryHref).toBe('https://official.example/play');
    expect(slide.secondaryHref).toBe(game.route);
    expect(slide.secondaryLabel).toBe('Details');
    expect(slide.metaSegments).toContain('20 min');
  });
});