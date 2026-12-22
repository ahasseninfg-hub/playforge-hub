import React, { useMemo, useState } from 'react';
import { createSeededRandom, seededInteger } from './arcadeSeed';
import { getCircuitStarRating } from './arcadeRules';
import { playArcadeTone, playArcadeVictory } from './arcadeSound';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';

export type Direction = 'N' | 'E' | 'S' | 'W';
export interface CircuitTile { row: number; col: number; solution: Direction[]; rotation: number; }
const CLOCKWISE: Record<Direction, Direction> = { N: 'E', E: 'S', S: 'W', W: 'N' };
const OPPOSITE: Record<Direction, Direction> = { N: 'S', E: 'W', S: 'N', W: 'E' };

export function getCircuitSizeForLevel(level: number): number {
  return Math.min(7, 5 + Math.floor(Math.max(0, level - 1) / 2));
}

export function rotateDirections(directions: Direction[], quarterTurns: number): Direction[] {
  let result = [...directions];
  for (let turn = 0; turn < ((quarterTurns % 4) + 4) % 4; turn += 1) result = result.map((direction) => CLOCKWISE[direction]);
  return result;
}

export function buildCircuitPuzzle(seed: string, requestedSize = 5): CircuitTile[] {
  const size = Math.max(5, Math.min(7, Math.floor(requestedSize)));
  const centerRow = Math.floor(size / 2);
  const upperBranch = 1;
  const lowerBranch = size - 2;
  const specs: Array<{ row: number; col: number; connectors: Direction[] }> = [];
  for (let col = 0; col < size; col += 1) {
    const connectors: Direction[] = ['W', 'E'];
    if (col === upperBranch) connectors.push('N');
    if (col === lowerBranch) connectors.push('S');
    specs.push({ row: centerRow, col, connectors });
  }
  for (let row = 0; row < centerRow; row += 1) {
    specs.push({ row, col: upperBranch, connectors: row === 0 ? ['S'] : ['N', 'S'] });
  }
  for (let row = centerRow + 1; row < size; row += 1) {
    specs.push({ row, col: lowerBranch, connectors: row === size - 1 ? ['N'] : ['N', 'S'] });
  }
  const random = createSeededRandom(seed);
  const puzzle = specs.map((tile) => ({
    row: tile.row,
    col: tile.col,
    solution: tile.connectors,
    rotation: seededInteger(random, 1, 3),
  }));
  if (isCircuitSolved(puzzle)) puzzle.find((tile) => tile.row === centerRow && tile.col === 0)!.rotation = 1;
  return puzzle;
}

export function isCircuitSolved(tiles: CircuitTile[]): boolean {
  const map = new Map(tiles.map((tile) => [`${tile.row}:${tile.col}`, tile]));
  const offsets: Record<Direction, [number, number]> = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
  if (!tiles.length) return false;
  const size = Math.max(...tiles.map((tile) => Math.max(tile.row, tile.col))) + 1;
  const centerRow = Math.floor(size / 2);
  const start = map.get(`${centerRow}:0`);
  if (!start || !rotateDirections(start.solution, start.rotation).includes('W')) return false;
  const visited = new Set<string>([`${centerRow}:0`]);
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
  return tiles.filter((tile) => tile.solution.length === 1).every((tile) => visited.has(`${tile.row}:${tile.col}`));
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
  const [hintUsed, setHintUsed] = useState(false);
  const [hintedTile, setHintedTile] = useState<string | null>(null);
  const gridSize = mode === 'daily' ? 5 : getCircuitSizeForLevel(level);
  const movePar = mode === 'daily' ? 30 : gridSize * (gridSize + 1);
  const solved = isCircuitSolved(tiles);
  const stars = solved ? getCircuitStarRating(moves, movePar) : 0;
  const tileMap = new Map(tiles.map((tile) => [`${tile.row}:${tile.col}`, tile]));
  const powered = useMemo(() => {
    const map = new Map(tiles.map((tile) => [`${tile.row}:${tile.col}`, tile]));
    const offsets: Record<Direction, [number, number]> = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
    const start = map.get(`${Math.floor(gridSize / 2)}:0`);
    if (!start || !rotateDirections(start.solution, start.rotation).includes('W')) return new Set<string>();
    const found = new Set([`${Math.floor(gridSize / 2)}:0`]);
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
  }, [gridSize, tiles]);

  const rotate = (row: number, col: number) => {
    if (paused || ended) return;
    const nextMoves = moves + 1;
    const next = tiles.map((tile) => tile.row === row && tile.col === col ? { ...tile, rotation: (tile.rotation + 1) % 4 } : tile);
    const nextSolved = isCircuitSolved(next);
    const nextStars = nextSolved ? getCircuitStarRating(nextMoves, movePar) : 0;
    const nextScore = nextSolved ? score + Math.max(100, (movePar - nextMoves + 1) * 40) + nextStars * 100 : score;
    setTiles(next); setMoves(nextMoves); setScore(nextScore); setHintedTile(null);
    onScore(nextScore);
    if (nextSolved) playArcadeVictory(muted);
    else playArcadeTone(muted, 430 + Math.min(nextMoves, 18) * 24, 0.075);
    if (nextSolved) {
      if (mode === 'daily') { setEnded(true); onComplete(nextScore, true); }
      else { const nextLevel = level + 1; const nextSize = getCircuitSizeForLevel(nextLevel); setLevel(nextLevel); setMoves(0); setHintUsed(false); setHintedTile(null); setTiles(buildCircuitPuzzle(`${seed}:circuit:${nextLevel}`, nextSize)); }
    } else if (nextMoves >= movePar) {
      setEnded(true); onComplete(nextScore, false);
    }
  };

  const revealHint = () => {
    if (paused || ended || hintUsed) return;
    const tile = tiles.find((item) => item.rotation !== 0);
    if (!tile) return;
    setHintedTile(`${tile.row}:${tile.col}`);
    setHintUsed(true);
    playArcadeTone(muted, 740, 0.12);
  };

  return (
    <div className="mx-auto max-w-xl space-y-3 p-3 text-violet-50 sm:p-5" aria-label={lang === 'ar' ? 'نبض الدائرة — لغز توصيل الأنابيب' : 'Circuit Pulse pipe routing puzzle'}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold"><span>{mode === 'daily' ? (lang === 'ar' ? 'دائرة اليوم' : 'DAILY CIRCUIT') : lang === 'ar' ? `الدائرة ${level}` : `CIRCUIT ${level}`}</span><span>{powered.size}/{tiles.length} {lang === 'ar' ? 'موصول' : 'POWERED'}</span><span>{moves}/{movePar} {lang === 'ar' ? 'حركة' : 'MOVES'}</span><span>{score} {lang === 'ar' ? 'نقطة' : 'PTS'}</span></div>
      <div className="relative mx-auto grid aspect-square w-full max-w-[500px] touch-none gap-1 rounded-xl border border-violet-400/20 bg-[#090817] p-2" style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}>
        {Array.from({ length: gridSize * gridSize }, (_, index) => {
          const row = Math.floor(index / gridSize); const col = index % gridSize;
          const tile = tileMap.get(`${row}:${col}`);
          const isTerminal = Boolean(tile && tile.solution.length === 1);
          const isCore = row === Math.floor(gridSize / 2) && col === 0;
          if (!tile) return <span key={index} aria-hidden="true" className="aspect-square rounded-md bg-white/[0.015]" />;
          const active = powered.has(`${row}:${col}`);
          return <button key={index} type="button" onClick={() => rotate(row, col)} disabled={paused || ended || (isTerminal && active)} aria-label={lang === 'ar' ? `تدوير الأنبوب، الصف ${row + 1}، العمود ${col + 1}${isTerminal && active ? '، محطة مقفلة' : ''}` : `Rotate pipe, row ${row + 1}, column ${col + 1}${isTerminal && active ? ', terminal locked' : ''}`} className={`relative grid aspect-square place-items-center rounded-lg border text-3xl transition duration-300 ease-out disabled:cursor-not-allowed ${active ? 'animate-pulse border-violet-300 bg-violet-500/15 text-violet-100 shadow-[0_0_13px_rgba(139,92,246,.35)]' : 'border-white/10 bg-white/[0.035] text-violet-400/70'} ${isTerminal ? active ? 'ring-2 ring-amber-300/80 shadow-[0_0_18px_rgba(251,191,36,.48)]' : 'ring-1 ring-amber-400/40' : ''} ${hintedTile === `${row}:${col}` ? 'z-10 ring-2 ring-amber-200' : ''}`}>
            <span className="transition-transform duration-300 ease-out" style={{ transform: `rotate(${tile.rotation * 90}deg)` }}>{tileGlyph(tile.solution)}</span>
            {isCore && <span className="absolute -start-2 top-1/2 -translate-y-1/2 text-[9px] font-black text-amber-300">{lang === 'ar' ? 'النواة' : 'CORE'}</span>}
            {isTerminal && <span className="absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_9px_#fbbf24]" />}
          </button>;
        })}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2"><button type="button" onClick={revealHint} disabled={paused || ended || hintUsed} className="min-h-11 rounded-lg border border-violet-300/25 px-3 text-xs font-bold text-violet-200 disabled:opacity-40">{hintUsed ? (lang === 'ar' ? 'استخدمت التلميح' : 'HINT USED') : lang === 'ar' ? 'تلميح مجاني' : 'Free hint'}</button>{ended && solved && <span className="rounded-lg border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-xs font-black text-amber-200">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)} · {lang === 'ar' ? 'الكفاءة' : 'EFFICIENCY'}</span>}</div>
      <p className="text-center text-[11px] text-violet-200/75">{ended ? (solved ? (lang === 'ar' ? `تم تشغيل جميع المحطات! · ${stars} نجوم` : `ALL TERMINALS POWERED! · ${stars} STARS`) : (lang === 'ar' ? 'انتهت الحركات' : 'CIRCUIT TIMEOUT')) : paused ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : lang === 'ar' ? 'اضغط الأنابيب لتدويرها · أوصل النواة بجميع المحطات الذهبية' : 'Tap conduits to rotate · Power every amber terminal from the Forge Core'}</p>
    </div>
  );
};