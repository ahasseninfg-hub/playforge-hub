import React, { useMemo, useState } from 'react';
import { createSeededRandom, seededInteger } from './arcadeSeed';
import { playArcadeTone } from './arcadeSound';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';

export type Direction = 'N' | 'E' | 'S' | 'W';
export interface CircuitTile { row: number; col: number; solution: Direction[]; rotation: number; }
const BASE_TILES: Array<{ row: number; col: number; connectors: Direction[] }> = [
  { row: 2, col: 0, connectors: ['W', 'E'] },
  { row: 2, col: 1, connectors: ['W', 'E', 'N'] },
  { row: 2, col: 2, connectors: ['W', 'E'] },
  { row: 2, col: 3, connectors: ['W', 'E', 'S'] },
  { row: 2, col: 4, connectors: ['W', 'E'] },
  { row: 1, col: 1, connectors: ['N', 'S'] },
  { row: 0, col: 1, connectors: ['S'] },
  { row: 3, col: 3, connectors: ['N', 'S'] },
  { row: 4, col: 3, connectors: ['N'] },
];
const CLOCKWISE: Record<Direction, Direction> = { N: 'E', E: 'S', S: 'W', W: 'N' };
const OPPOSITE: Record<Direction, Direction> = { N: 'S', E: 'W', S: 'N', W: 'E' };

export function rotateDirections(directions: Direction[], quarterTurns: number): Direction[] {
  let result = [...directions];
  for (let turn = 0; turn < ((quarterTurns % 4) + 4) % 4; turn += 1) result = result.map((direction) => CLOCKWISE[direction]);
  return result;
}

export function buildCircuitPuzzle(seed: string): CircuitTile[] {
  const random = createSeededRandom(seed);
  const puzzle = BASE_TILES.map((tile) => ({
    row: tile.row,
    col: tile.col,
    solution: tile.connectors,
    rotation: seededInteger(random, 0, 1),
  }));
  if (puzzle.every((tile) => tile.rotation === 0)) puzzle[0].rotation = 1;
  return puzzle;
}

export function isCircuitSolved(tiles: CircuitTile[]): boolean {
  const map = new Map(tiles.map((tile) => [`${tile.row}:${tile.col}`, tile]));
  const offsets: Record<Direction, [number, number]> = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
  const start = map.get('2:0');
  if (!start || !rotateDirections(start.solution, start.rotation).includes('W')) return false;
  const visited = new Set<string>(['2:0']);
  const queue: CircuitTile[] = [start];
  while (queue.length) {
    const tile = queue.shift()!;
    const connectors = rotateDirections(tile.solution, tile.rotation);
    for (const direction of connectors) {
      const [dr, dc] = offsets[direction];
      const neighbor = map.get(`${tile.row + dr}:${tile.col + dc}`);
      if (!neighbor || !rotateDirections(neighbor.solution, neighbor.rotation).includes(OPPOSITE[direction])) continue;
      const key = `${neighbor.row}:${neighbor.col}`;
      if (!visited.has(key)) { visited.add(key); queue.push(neighbor); }
    }
  }
  return ['0:1', '4:3', '2:4'].every((key) => visited.has(key));
}

function tileGlyph(connectors: Direction[]): string {
  if (connectors.length === 4) return '✚';
  if (connectors.length === 3) return connectors.includes('N') && connectors.includes('S') ? '┣' : connectors.includes('E') && connectors.includes('W') ? '┻' : '┳';
  if (connectors.length === 1) return '●';
  if (connectors.length === 2) return connectors.includes('E') && connectors.includes('W') ? '━' : connectors.includes('N') && connectors.includes('S') ? '┃' : '╰';
  return '·';
}

export const CircuitPulse: React.FC<DailyArcadeGameProps> = ({ mode, seed, lang, muted, paused, onScore, onComplete }) => {
  const [level, setLevel] = useState(1);
  const levelSeed = `${seed}:circuit:${mode === 'endless' ? level : 1}`;
  const initialTiles = useMemo(() => buildCircuitPuzzle(levelSeed), [levelSeed]);
  const [tiles, setTiles] = useState<CircuitTile[]>(initialTiles);
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);
  const [ended, setEnded] = useState(false);
  const movePar = mode === 'daily' ? 30 : 30 + level * 2;
  const solved = isCircuitSolved(tiles);
  const tileMap = new Map(tiles.map((tile) => [`${tile.row}:${tile.col}`, tile]));
  const powered = useMemo(() => {
    const map = new Map(tiles.map((tile) => [`${tile.row}:${tile.col}`, tile]));
    const start = map.get('2:0');
    if (!start || !rotateDirections(start.solution, start.rotation).includes('W')) return new Set<string>();
    const offsets: Record<Direction, [number, number]> = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
    const found = new Set(['2:0']);
    const queue = [start];
    while (queue.length) {
      const tile = queue.shift()!;
      for (const direction of rotateDirections(tile.solution, tile.rotation)) {
        const [dr, dc] = offsets[direction];
        const neighbor = map.get(`${tile.row + dr}:${tile.col + dc}`);
        if (neighbor && rotateDirections(neighbor.solution, neighbor.rotation).includes(OPPOSITE[direction])) {
          const key = `${neighbor.row}:${neighbor.col}`;
          if (!found.has(key)) { found.add(key); queue.push(neighbor); }
        }
      }
    }
    return found;
  }, [tiles]);

  const rotate = (row: number, col: number) => {
    if (paused || ended) return;
    const nextMoves = moves + 1;
    const next = tiles.map((tile) => tile.row === row && tile.col === col ? { ...tile, rotation: (tile.rotation + 1) % 4 } : tile);
    const nextSolved = isCircuitSolved(next);
    const nextScore = nextSolved ? score + Math.max(100, (movePar - nextMoves + 1) * 40) : score;
    setTiles(next); setMoves(nextMoves); setScore(nextScore);
    onScore(nextScore);
    playArcadeTone(muted, nextSolved ? 980 : 520, nextSolved ? 0.18 : 0.07);
    if (nextSolved) {
      if (mode === 'daily') { setEnded(true); onComplete(nextScore, true); }
      else { setLevel((value) => value + 1); setMoves(0); setTiles(buildCircuitPuzzle(`${seed}:circuit:${level + 1}`)); }
    } else if (nextMoves >= movePar) {
      setEnded(true); onComplete(nextScore, false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-3 p-3 text-violet-50 sm:p-5" aria-label="Circuit Pulse pipe routing puzzle">
      <div className="flex items-center justify-between text-xs font-bold"><span>{mode === 'daily' ? (lang === 'ar' ? 'دائرة اليوم' : 'DAILY CIRCUIT') : lang === 'ar' ? `الدائرة ${level}` : `CIRCUIT ${level}`}</span><span>{moves}/{movePar} {lang === 'ar' ? 'حركة' : 'MOVES'}</span><span>{score} {lang === 'ar' ? 'نقطة' : 'PTS'}</span></div>
      <div className="relative mx-auto grid aspect-square w-full max-w-[500px] grid-cols-5 gap-1 rounded-xl border border-violet-400/20 bg-[#090817] p-2">
        {Array.from({ length: 25 }, (_, index) => {
          const row = Math.floor(index / 5); const col = index % 5;
          const tile = tileMap.get(`${row}:${col}`);
          const isTerminal = ['0:1', '4:3', '2:4'].includes(`${row}:${col}`);
          const isCore = row === 2 && col === 0;
          if (!tile) return <span key={index} aria-hidden="true" className="aspect-square rounded-md bg-white/[0.015]" />;
          const active = powered.has(`${row}:${col}`);
          return <button key={index} type="button" onClick={() => rotate(row, col)} disabled={paused || ended} aria-label={`Rotate circuit tile at row ${row + 1}, column ${col + 1}`} className={`relative grid aspect-square place-items-center rounded-lg border text-3xl transition duration-150 ${active ? 'border-violet-300 bg-violet-500/15 text-violet-100 shadow-[0_0_13px_rgba(139,92,246,.35)]' : 'border-white/10 bg-white/[0.035] text-violet-400/70'} ${isTerminal ? 'ring-1 ring-amber-400/60' : ''}`} onPointerDown={(event) => { if (event.pointerType === 'touch') event.preventDefault(); }}>
            <span className={active ? 'text-amber-200' : ''} style={{ transform: `rotate(${tile.rotation * 90}deg)` }}>{tileGlyph(tile.solution)}</span>
            {isCore && <span className="absolute -start-2 top-1/2 -translate-y-1/2 text-[9px] font-black text-amber-300">{lang === 'ar' ? 'النواة' : 'CORE'}</span>}
            {isTerminal && <span className="absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_9px_#fbbf24]" />}
          </button>;
        })}
      </div>
      <p className="text-center text-[11px] text-violet-200/75">{ended ? (solved ? (lang === 'ar' ? 'تم تشغيل جميع المحطات!' : 'ALL TERMINALS POWERED!') : (lang === 'ar' ? 'انتهت الحركات' : 'CIRCUIT TIMEOUT')) : paused ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : lang === 'ar' ? 'اضغط الأنابيب لتدويرها · أوصل النواة بجميع المحطات الذهبية' : 'Tap conduits to rotate · Power every amber terminal from the Forge Core'}</p>
    </div>
  );
};