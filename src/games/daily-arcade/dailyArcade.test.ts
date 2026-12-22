import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearHexaLines, circleIntersectsRect, getCircuitStarRating, getHexaComboBonus, getHexaPlacementPreview, getNeonCipherRank, getPaddleBounce, getStackComboMultiplier, sliceStack } from './arcadeRules';
import { createSeededRandom, getUtcDaySeed } from './arcadeSeed';
import { buildCircuitPuzzle, getCircuitSizeForLevel, isCircuitSolved } from './CircuitPulse';
import { canPlaceHexaPiece, getHexaPieceSequence } from './HexaForge';
import { createNeonCipherCode, getNeonCipherEmojiGrid, scoreNeonCipherGuess } from './NeonCipher';
import { getActiveDailyArcadeStreak, getDailyArcadeShareText, hasCompletedDailyArcade, loadDailyArcadeStats, recordDailyArcadeResult } from './dailyArcadeStorage';
import { getArcadeComboFrequency, loadArcadeMutedPreference, saveArcadeMutedPreference } from './arcadeSound';

describe('Daily Arcade seeded game rules', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the UTC date and repeatable deterministic seeds', () => {
    expect(getUtcDaySeed(new Date('2026-12-22T01:00:00+05:00'))).toBe('2026-12-21');
    expect(Array.from({ length: 5 }, createSeededRandom('daily'))).toEqual(Array.from({ length: 5 }, createSeededRandom('daily')));
    expect(getHexaPieceSequence('2026-12-21')).toEqual(getHexaPieceSequence('2026-12-21'));
    expect(getHexaPieceSequence('2026-12-21')).not.toEqual(getHexaPieceSequence('2026-12-22'));
  });

  it('clears full Hexa rows and columns together without mutating the input', () => {
    const board = Array.from({ length: 8 }, () => Array(8).fill(false));
    board[0] = Array(8).fill(true);
    for (let row = 0; row < 8; row += 1) board[row][2] = true;
    const result = clearHexaLines(board);
    expect(result.cleared).toBe(2);
    expect(result.board[0].every((cell) => !cell)).toBe(true);
    expect(result.board.every((row) => !row[2])).toBe(true);
    expect(board[0].every(Boolean)).toBe(true);
    expect(canPlaceHexaPiece(result.board, [[0, 0], [1, 0]], 7, 7)).toBe(false);
    expect(canPlaceHexaPiece(result.board, [[0, 0], [1, 0]], 1, 1)).toBe(true);
  });

  it('previews cross clears and awards escalating combo bonuses before placement', () => {
    const board = Array.from({ length: 8 }, () => Array(8).fill(false));
    board[0] = Array.from({ length: 8 }, (_, col) => col !== 2);
    for (let row = 1; row < 8; row += 1) board[row][2] = true;
    const preview = getHexaPlacementPreview(board, [[0, 0]], 0, 2);
    expect(preview.valid).toBe(true);
    expect(preview.clearingCells).toHaveLength(15);
    expect(board[0][2]).toBe(false);
    expect(getHexaComboBonus(1, 2)).toBe(75);
    expect(getHexaComboBonus(4, 1)).toBe(150);
    expect(new Set(getHexaPieceSequence('bag').slice(0, 8).map((piece) => JSON.stringify(piece))).size).toBe(8);
  });

  it('scores Neon Cipher duplicate symbols as exact and misplaced without double-counting', () => {
    expect(createNeonCipherCode('utc-puzzle')).toEqual(createNeonCipherCode('utc-puzzle'));
    expect(createNeonCipherCode('utc-puzzle')).toHaveLength(5);
    expect(scoreNeonCipherGuess([1, 1, 2, 3], [1, 2, 1, 4])).toEqual({ exact: 1, misplaced: 2 });
    expect(getNeonCipherEmojiGrid([1, 1, 2, 3], [[1, 2, 1, 4], [1, 1, 2, 3]])).toBe('🟪🟨🟨⬛\n🟪🟪🟪🟪');
    expect(getNeonCipherRank(true, 2, 6)).toBe('S');
    expect(getNeonCipherRank(true, 4, 6)).toBe('A');
    expect(getNeonCipherRank(false, 6, 6)).toBe('—');
  });

  it('calculates Orbit Stack overlap, perfect placement, and misses', () => {
    expect(sliceStack(2, 100, 0, 100)).toEqual({ x: 2, width: 98, perfect: true });
    expect(sliceStack(85, 100, 0, 100)).toEqual({ x: 85, width: 15, perfect: false });
    expect(sliceStack(101, 100, 0, 100)).toBeNull();
    expect(getStackComboMultiplier(1)).toBe(1);
    expect(getStackComboMultiplier(14)).toBe(8);
    expect(getCircuitStarRating(12, 30)).toBe(3);
    expect(getCircuitStarRating(20, 30)).toBe(2);
    expect(getCircuitStarRating(29, 30)).toBe(1);
  });

  it('checks Forge Prism circle collisions and clamps bounce angle at paddle bounds', () => {
    const brick = { x: 10, y: 10, width: 20, height: 12 };
    expect(circleIntersectsRect(8, 16, 2, brick)).toBe(true);
    expect(circleIntersectsRect(5, 16, 2, brick)).toBe(false);
    const left = getPaddleBounce(0, 100, 80, 200);
    const right = getPaddleBounce(500, 100, 80, 200);
    expect(left.vx).toBeLessThan(0);
    expect(right.vx).toBeGreaterThan(0);
    expect(Math.hypot(left.vx, left.vy)).toBeCloseTo(200);
  });

  it('builds a repeatable, solvable Circuit Pulse puzzle', () => {
    const puzzle = buildCircuitPuzzle('2026-12-21');
    expect(puzzle).toEqual(buildCircuitPuzzle('2026-12-21'));
    expect(isCircuitSolved(puzzle.map((tile) => ({ ...tile, rotation: 0 })))).toBe(true);
    expect(puzzle).toHaveLength(9);
    for (let index = 0; index < 100; index += 1) {
      const generated = buildCircuitPuzzle(`seed-${index}`);
      expect(isCircuitSolved(generated)).toBe(false);
      expect(isCircuitSolved(generated.map((tile) => ({ ...tile, rotation: 0 })))).toBe(true);
      expect(generated.every((tile) => tile.rotation >= 1 && tile.rotation <= 3)).toBe(true);
    }
    expect([1, 2, 3, 5, 7].map(getCircuitSizeForLevel)).toEqual([5, 5, 6, 7, 7]);
    for (const size of [5, 6, 7]) {
      const generated = buildCircuitPuzzle(`size-${size}`, size);
      expect(isCircuitSolved(generated)).toBe(false);
      expect(isCircuitSolved(generated.map((tile) => ({ ...tile, rotation: 0 })))).toBe(true);
      expect(Math.max(...generated.map((tile) => Math.max(tile.row, tile.col))) + 1).toBe(size);
    }
  });

  it('persists daily completion and streaks idempotently per UTC puzzle date', () => {
    const values = new Map<string, string>();
    const today = getUtcDaySeed();
    const previousDay = new Date(`${today}T00:00:00.000Z`);
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const yesterday = previousDay.toISOString().slice(0, 10);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    recordDailyArcadeResult('forge-prism', yesterday, 400, true);
    expect(hasCompletedDailyArcade('forge-prism', yesterday)).toBe(true);
    recordDailyArcadeResult('forge-prism', today, 300, true);
    expect(loadDailyArcadeStats('forge-prism')).toMatchObject({ currentStreak: 2, bestScore: 400 });
    recordDailyArcadeResult('forge-prism', today, 900, true);
    expect(loadDailyArcadeStats('forge-prism').bestScore).toBe(400);
  });

  it('creates localized daily and endless share text with the game route', () => {
    expect(getDailyArcadeShareText('orbit-stack', 200, true, 'ar', '2026-12-22')).toContain('🟪🟪🟪');
    expect(getDailyArcadeShareText('orbit-stack', 200, false, 'en', '2026-12-22', 'endless')).toContain('Endless Arcade');
    expect(getDailyArcadeShareText('orbit-stack', 200, false, 'en', '2026-12-22')).toContain('/play/orbit-stack');
    expect(getDailyArcadeShareText('neon-cipher', 200, true, 'en', '2026-12-22', 'daily', '🟪🟨⬛\n🟪🟪🟪')).toContain('🟪🟨⬛\n🟪🟪🟪');
  });

  it('only shows a stored streak while the last win is today or yesterday in UTC', () => {
    expect(getActiveDailyArcadeStreak(4, '2026-12-21', '2026-12-22')).toBe(4);
    expect(getActiveDailyArcadeStreak(4, '2026-12-20', '2026-12-22')).toBe(0);
    expect(getActiveDailyArcadeStreak(4, '2026-12-22', '2026-12-22')).toBe(4);
    expect(getActiveDailyArcadeStreak(4, '2026-12-21', '2026-99-99')).toBe(0);
    expect(getActiveDailyArcadeStreak(Number.NaN, '2026-12-21', '2026-12-22')).toBe(0);
    expect(getNeonCipherRank(true, 7, 6)).toBe('—');
  });

  it('persists mute preference safely and escalates combo pitch on a pentatonic scale', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    expect(loadArcadeMutedPreference()).toBe(false);
    saveArcadeMutedPreference(true);
    expect(loadArcadeMutedPreference()).toBe(true);
    expect(getArcadeComboFrequency(1)).toBeGreaterThan(getArcadeComboFrequency(0));
    expect(getArcadeComboFrequency(4)).toBeGreaterThan(getArcadeComboFrequency(3));
  });
});