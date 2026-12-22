import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearHexaLines, circleIntersectsRect, getPaddleBounce, sliceStack } from './arcadeRules';
import { createSeededRandom, getUtcDaySeed } from './arcadeSeed';
import { buildCircuitPuzzle, isCircuitSolved } from './CircuitPulse';
import { canPlaceHexaPiece, getHexaPieceSequence } from './HexaForge';
import { createNeonCipherCode, scoreNeonCipherGuess } from './NeonCipher';
import { getDailyArcadeShareText, hasCompletedDailyArcade, loadDailyArcadeStats, recordDailyArcadeResult } from './dailyArcadeStorage';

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

  it('scores Neon Cipher duplicate symbols as exact and misplaced without double-counting', () => {
    expect(createNeonCipherCode('utc-puzzle')).toEqual(createNeonCipherCode('utc-puzzle'));
    expect(createNeonCipherCode('utc-puzzle')).toHaveLength(5);
    expect(scoreNeonCipherGuess([1, 1, 2, 3], [1, 2, 1, 4])).toEqual({ exact: 1, misplaced: 2 });
  });

  it('calculates Orbit Stack overlap, perfect placement, and misses', () => {
    expect(sliceStack(2, 100, 0, 100)).toEqual({ x: 2, width: 98, perfect: true });
    expect(sliceStack(85, 100, 0, 100)).toEqual({ x: 85, width: 15, perfect: false });
    expect(sliceStack(101, 100, 0, 100)).toBeNull();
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
  });

  it('persists daily completion and streaks idempotently per UTC puzzle date', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    recordDailyArcadeResult('forge-prism', '2026-12-21', 400, true);
    expect(hasCompletedDailyArcade('forge-prism', '2026-12-21')).toBe(true);
    recordDailyArcadeResult('forge-prism', '2026-12-22', 300, true);
    expect(loadDailyArcadeStats('forge-prism')).toMatchObject({ currentStreak: 2, bestScore: 400 });
    recordDailyArcadeResult('forge-prism', '2026-12-22', 900, true);
    expect(loadDailyArcadeStats('forge-prism').bestScore).toBe(400);
  });

  it('creates localized daily and endless share text with the game route', () => {
    expect(getDailyArcadeShareText('orbit-stack', 200, true, 'ar', '2026-12-22')).toContain('🟪🟪🟪');
    expect(getDailyArcadeShareText('orbit-stack', 200, false, 'en', '2026-12-22', 'endless')).toContain('Endless Arcade');
    expect(getDailyArcadeShareText('orbit-stack', 200, false, 'en', '2026-12-22')).toContain('/play/orbit-stack');
  });
});