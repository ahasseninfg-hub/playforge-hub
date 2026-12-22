import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playArcadeTone } from './arcadeSound';
import { createSeededRandom, seededInteger } from './arcadeSeed';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';
import { clearHexaLines } from './arcadeRules';

type Cell = readonly [number, number];
type Shape = Cell[];
const GRID_SIZE = 8;
const SHAPES: Shape[] = [
  [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]],
  [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 2]], [[0, 0], [1, 0], [2, 0], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
];

export function getHexaPieceSequence(seed: string, count = 36): Shape[] {
  const random = createSeededRandom(seed);
  return Array.from({ length: count }, () => SHAPES[seededInteger(random, 0, SHAPES.length - 1)].map(([x, y]) => [x, y] as const));
}

export function canPlaceHexaPiece(board: boolean[][], shape: Shape, row: number, col: number): boolean {
  return shape.every(([x, y]) => row + y >= 0 && row + y < GRID_SIZE && col + x >= 0 && col + x < GRID_SIZE && !board[row + y][col + x]);
}

function hasMove(board: boolean[][], shape: Shape): boolean {
  for (let row = 0; row < GRID_SIZE; row += 1) for (let col = 0; col < GRID_SIZE; col += 1) if (canPlaceHexaPiece(board, shape, row, col)) return true;
  return false;
}

export const HexaForge: React.FC<DailyArcadeGameProps> = ({ mode, seed, lang, muted, paused, onScore, onComplete }) => {
  const sequence = useMemo(() => getHexaPieceSequence(seed), [seed]);
  const [board, setBoard] = useState<boolean[][]>(() => Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false)));
  const [placed, setPlaced] = useState(0);
  const [batchStart, setBatchStart] = useState(0);
  const [usedPieces, setUsedPieces] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState<{ row: number; col: number } | null>(null);
  const [ended, setEnded] = useState(false);
  const [flashingCells, setFlashingCells] = useState<string[]>([]);
  const clearFlashTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (clearFlashTimer.current !== null) window.clearTimeout(clearFlashTimer.current);
  }, []);

  const currentPieces = [0, 1, 2].map((offset) => sequence[(batchStart + offset) % sequence.length]);

  const placeAt = (row: number, col: number) => {
    if (paused || ended || usedPieces.includes(selected)) return;
    const shape = currentPieces[selected];
    if (!canPlaceHexaPiece(board, shape, row, col)) return;
    const next = board.map((line) => [...line]);
    shape.forEach(([x, y]) => { next[row + y][col + x] = true; });
    const result = clearHexaLines(next);
    const nextScore = score + shape.length * 10 + result.cleared * 100 + (result.cleared > 1 ? 75 : 0);
    const nextPlaced = placed + 1;
    setBoard(result.board);
    setPlaced(nextPlaced);
    setScore(nextScore);
    setLines((value) => value + result.cleared);
    if (result.clearedCells.length) {
      setFlashingCells(result.clearedCells);
      if (clearFlashTimer.current !== null) window.clearTimeout(clearFlashTimer.current);
      clearFlashTimer.current = window.setTimeout(() => setFlashingCells([]), 280);
    }
    setPreview(null);
    onScore(nextScore);
    playArcadeTone(muted, result.cleared ? 840 : 460, 0.1);
    if (mode === 'daily' && nextPlaced >= 9) {
      const won = nextScore >= 180 || lines + result.cleared >= 2;
      setEnded(true);
      onComplete(nextScore, won);
      return;
    }
    const nextUsedPieces = [...usedPieces, selected];
    if (nextUsedPieces.length < 3) {
      const nextSelectable = [0, 1, 2].filter((index) => !nextUsedPieces.includes(index));
      const remainingCanMove = nextSelectable.some((index) => hasMove(next, currentPieces[index]));
      if (!remainingCanMove) {
        setEnded(true);
        onComplete(nextScore, false);
        return;
      }
      setUsedPieces(nextUsedPieces);
      setSelected(nextSelectable[0]);
      return;
    }

    const nextBatchStart = batchStart + 3;
    const nextBatch = [0, 1, 2].map((offset) => sequence[(nextBatchStart + offset) % sequence.length]);
    if (!nextBatch.some((nextShape) => hasMove(next, nextShape))) {
      setEnded(true);
      onComplete(nextScore, false);
      return;
    }
    setBatchStart(nextBatchStart);
    setUsedPieces([]);
    setSelected(0);
  };

  const selectedShape = currentPieces[selected];
  const previewValid = preview ? canPlaceHexaPiece(board, selectedShape, preview.row, preview.col) : false;

  return (
    <div className="mx-auto max-w-2xl space-y-3 p-3 sm:p-5" aria-label="Hexa Forge block puzzle">
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-violet-100"><span>{lang === 'ar' ? `النقاط ${score}` : `SCORE ${score}`}</span><span>{lang === 'ar' ? `الصفوف ${lines}` : `LINES ${lines}`}</span><span>{mode === 'daily' ? (lang === 'ar' ? 'تحدي ٨×٨' : 'DAILY 8×8') : (lang === 'ar' ? 'حر ٨×٨' : 'ENDLESS 8×8')}</span></div>
      <div className="mx-auto grid aspect-square w-full max-w-[500px] grid-cols-8 gap-1 rounded-xl border border-violet-400/20 bg-[#0b0920] p-2" role="grid" aria-label={lang === 'ar' ? 'لوحة مكعبات ٨ في ٨' : '8 by 8 block board'}>
        {board.flatMap((row, rowIndex) => row.map((filled, colIndex) => {
          const ghost = preview && selectedShape.some(([x, y]) => rowIndex === preview.row + y && colIndex === preview.col + x);
          const flashing = flashingCells.includes(`${rowIndex}:${colIndex}`);
          return <button key={`${rowIndex}:${colIndex}`} type="button" role="gridcell" aria-label={lang === 'ar' ? `الصف ${rowIndex + 1}، العمود ${colIndex + 1}${filled ? '، ممتلئ' : ''}` : `Row ${rowIndex + 1}, column ${colIndex + 1}${filled ? ', filled' : ''}`} onClick={() => placeAt(rowIndex, colIndex)} onPointerEnter={() => setPreview({ row: rowIndex, col: colIndex })} onPointerLeave={() => setPreview(null)} onDragOver={(event) => { event.preventDefault(); setPreview({ row: rowIndex, col: colIndex }); }} onDrop={(event) => { event.preventDefault(); placeAt(rowIndex, colIndex); }} className={`aspect-square min-h-0 rounded-sm border transition-colors ${flashing ? 'animate-ping border-amber-200 bg-amber-300/80' : filled ? 'border-violet-300 bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,.55)]' : ghost ? previewValid ? 'border-amber-300 bg-amber-400/60' : 'border-rose-400 bg-rose-500/45' : 'border-white/[0.045] bg-white/[0.035] hover:bg-violet-500/20'}`} />;
        }))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {currentPieces.map((piece, index) => <button key={`${batchStart}:${index}`} type="button" disabled={usedPieces.includes(index) || ended || paused} draggable onDragStart={() => setSelected(index)} onClick={() => setSelected(index)} aria-pressed={selected === index} className={`flex min-h-16 items-center justify-center rounded-xl border p-2 ${usedPieces.includes(index) ? 'opacity-30' : selected === index ? 'border-violet-400 bg-violet-500/15' : 'border-white/10 bg-white/[0.03]'}`}>
          <span className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(...piece.map(([x]) => x)) + 1}, 10px)` }}>{piece.map(([x, y], cellIndex) => <span key={cellIndex} style={{ gridColumn: x + 1, gridRow: y + 1 }} className="h-2.5 w-2.5 rounded-[2px] bg-violet-300 shadow-[0_0_6px_rgba(167,139,250,.8)]" />)}</span>
        </button>)}
      </div>
      <p className="text-center text-[11px] text-violet-200/75">{ended ? (mode === 'daily' ? (lang === 'ar' ? 'اكتمل تحدي اليوم' : 'DAILY CHALLENGE COMPLETE') : (lang === 'ar' ? 'لا توجد حركات أخرى' : 'NO MORE MOVES')) : paused ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : lang === 'ar' ? 'اختر قطعة ثم اضغط على اللوحة · اسحب القطع على الكمبيوتر' : 'Select a piece, then tap the board · Drag pieces on desktop'}</p>
    </div>
  );
};