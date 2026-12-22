import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playArcadeCombo, playArcadeTone, playArcadeVictory } from './arcadeSound';
import { createSeededRandom, seededInteger } from './arcadeSeed';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';
import { clearHexaLines, getHexaComboBonus, getHexaPlacementPreview } from './arcadeRules';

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
  const sequence: Shape[] = [];
  while (sequence.length < count) {
    const bag = SHAPES.map((shape) => shape.map(([x, y]) => [x, y] as const));
    for (let index = bag.length - 1; index > 0; index -= 1) {
      const swapIndex = seededInteger(random, 0, index);
      [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]];
    }
    sequence.push(...bag);
  }
  return sequence.slice(0, count);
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
  const [comboStreak, setComboStreak] = useState(0);
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState<{ row: number; col: number } | null>(null);
  const [ended, setEnded] = useState(false);
  const [flashingCells, setFlashingCells] = useState<string[]>([]);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    board: boolean[][]; placed: number; score: number; lines: number; batchStart: number;
    usedPieces: number[]; selected: number; comboStreak: number;
  } | null>(null);
  const clearFlashTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (clearFlashTimer.current !== null) window.clearTimeout(clearFlashTimer.current);
  }, []);

  const currentPieces = [0, 1, 2].map((offset) => sequence[(batchStart + offset) % sequence.length]);

  const placeAt = (row: number, col: number, pieceIndex = selected) => {
    if (paused || ended || !Number.isInteger(pieceIndex) || pieceIndex < 0 || pieceIndex >= currentPieces.length || usedPieces.includes(pieceIndex)) return;
    const shape = currentPieces[pieceIndex];
    if (!shape) return;
    if (!getHexaPlacementPreview(board, shape, row, col).valid) return;
    const next = board.map((line) => [...line]);
    shape.forEach(([x, y]) => { next[row + y][col + x] = true; });
    const result = clearHexaLines(next);
    const nextComboStreak = result.cleared ? comboStreak + 1 : 0;
    const nextScore = score + shape.length * 10 + result.cleared * 100 + getHexaComboBonus(nextComboStreak, result.cleared);
    const nextPlaced = placed + 1;
    setUndoSnapshot(result.cleared > 1 && !(mode === 'daily' && nextPlaced >= 9)
      ? { board: board.map((line) => [...line]), placed, score, lines, batchStart, usedPieces: [...usedPieces], selected, comboStreak }
      : null);
    setBoard(result.board);
    setPlaced(nextPlaced);
    setScore(nextScore);
    setLines((value) => value + result.cleared);
    setComboStreak(nextComboStreak);
    if (result.clearedCells.length) {
      setFlashingCells(result.clearedCells);
      if (clearFlashTimer.current !== null) window.clearTimeout(clearFlashTimer.current);
      clearFlashTimer.current = window.setTimeout(() => setFlashingCells([]), 280);
    }
    setPreview(null);
    onScore(nextScore);
    if (result.cleared) playArcadeCombo(muted, nextComboStreak);
    else playArcadeTone(muted, 460, 0.075);
    if (mode === 'daily' && nextPlaced >= 9) {
      const won = nextScore >= 180 || lines + result.cleared >= 2;
      setEnded(true);
      setUndoSnapshot(null);
      onComplete(nextScore, won);
      if (won) playArcadeVictory(muted);
      return;
    }
    const nextUsedPieces = [...usedPieces, pieceIndex];
    if (nextUsedPieces.length < 3) {
      const nextSelectable = [0, 1, 2].filter((index) => !nextUsedPieces.includes(index));
      const remainingCanMove = nextSelectable.some((index) => hasMove(next, currentPieces[index]));
      if (!remainingCanMove) {
        setUndoSnapshot(null);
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
      setUndoSnapshot(null);
      setEnded(true);
      onComplete(nextScore, false);
      return;
    }
    setBatchStart(nextBatchStart);
    setUsedPieces([]);
    setSelected(0);
  };

  const undoBigClear = () => {
    if (!undoSnapshot || paused) return;
    setBoard(undoSnapshot.board.map((line) => [...line]));
    setPlaced(undoSnapshot.placed);
    setScore(undoSnapshot.score);
    setLines(undoSnapshot.lines);
    setBatchStart(undoSnapshot.batchStart);
    setUsedPieces(undoSnapshot.usedPieces);
    setSelected(undoSnapshot.selected);
    setComboStreak(undoSnapshot.comboStreak);
    setUndoSnapshot(null);
    setEnded(false);
    setFlashingCells([]);
    onScore(undoSnapshot.score);
    playArcadeTone(muted, 360, 0.09);
  };

  const selectedShape = currentPieces[selected];
  const placementPreview = preview ? getHexaPlacementPreview(board, selectedShape, preview.row, preview.col) : null;
  const clearingCells = new Set(placementPreview?.clearingCells ?? []);
  const ghostCells = new Set(placementPreview?.placedCells ?? []);

  return (
    <div className="mx-auto max-w-2xl space-y-3 p-3 sm:p-5" aria-label={lang === 'ar' ? 'سداسية فورج — لغز المكعبات' : 'Hexa Forge block puzzle'}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-violet-100"><span>{lang === 'ar' ? `النقاط ${score}` : `SCORE ${score}`}</span><span>{lang === 'ar' ? `الصفوف ${lines}` : `LINES ${lines}`}</span><span>{comboStreak > 1 ? `${lang === 'ar' ? 'سلسلة' : 'STREAK'} ×${comboStreak}` : ''}</span><span>{mode === 'daily' ? (lang === 'ar' ? `تحدي ٨×٨ · ${Math.max(0, 9 - placed)}` : `DAILY 8×8 · ${Math.max(0, 9 - placed)} LEFT`) : (lang === 'ar' ? 'حر ٨×٨' : 'ENDLESS 8×8')}</span></div>
      <div className="mx-auto grid aspect-square w-full max-w-[500px] grid-cols-8 touch-none gap-1 rounded-xl border border-violet-400/20 bg-[#0b0920] p-2" role="grid" aria-label={lang === 'ar' ? 'لوحة مكعبات ٨ في ٨' : '8 by 8 block board'}>
        {board.flatMap((row, rowIndex) => row.map((filled, colIndex) => {
          const cellKey = `${rowIndex}:${colIndex}`;
          const ghost = ghostCells.has(cellKey);
          const flashing = flashingCells.includes(`${rowIndex}:${colIndex}`);
          return <button key={cellKey} type="button" role="gridcell" aria-label={lang === 'ar' ? `الصف ${rowIndex + 1}، العمود ${colIndex + 1}${filled ? '، ممتلئ' : ''}` : `Row ${rowIndex + 1}, column ${colIndex + 1}${filled ? ', filled' : ''}`} onClick={() => placeAt(rowIndex, colIndex)} onPointerEnter={() => setPreview({ row: rowIndex, col: colIndex })} onPointerLeave={() => setPreview(null)} onDragOver={(event) => { event.preventDefault(); setPreview({ row: rowIndex, col: colIndex }); }} onDrop={(event) => { event.preventDefault(); const dragData = event.dataTransfer.getData('text/plain'); placeAt(rowIndex, colIndex, dragData === '' ? selected : Number(dragData)); }} className={`aspect-square min-h-0 rounded-sm border transition-colors duration-150 ${flashing ? 'animate-ping border-amber-200 bg-amber-300/80' : clearingCells.has(cellKey) ? 'animate-pulse border-amber-200 bg-amber-300/70 shadow-[0_0_10px_rgba(251,191,36,.55)]' : filled ? 'border-violet-300 bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,.55)]' : ghost ? placementPreview?.valid ? 'border-amber-300 bg-amber-400/50' : 'border-rose-400 bg-rose-500/45' : 'border-white/[0.045] bg-white/[0.035] hover:bg-violet-500/20'}`} />;
        }))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {currentPieces.map((piece, index) => <button key={`${batchStart}:${index}`} type="button" disabled={usedPieces.includes(index) || ended || paused} draggable onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(index)); event.dataTransfer.effectAllowed = 'move'; setSelected(index); }} onClick={() => setSelected(index)} aria-pressed={selected === index} className={`flex min-h-16 items-center justify-center rounded-xl border p-2 transition ${usedPieces.includes(index) ? 'opacity-30' : selected === index ? 'border-violet-400 bg-violet-500/15 shadow-[0_0_12px_rgba(139,92,246,.2)]' : 'border-white/10 bg-white/[0.03]'}`}>
          <span className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(...piece.map(([x]) => x)) + 1}, 10px)` }}>{piece.map(([x, y], cellIndex) => <span key={cellIndex} style={{ gridColumn: x + 1, gridRow: y + 1 }} className="h-2.5 w-2.5 rounded-[2px] bg-violet-300 shadow-[0_0_6px_rgba(167,139,250,.8)]" />)}</span>
        </button>)}
      </div>
      {undoSnapshot && <button type="button" onClick={undoBigClear} disabled={paused} className="mx-auto flex min-h-11 items-center justify-center rounded-lg border border-amber-400/40 px-4 text-xs font-bold text-amber-200 disabled:opacity-40">{lang === 'ar' ? 'استعادة الحركة — رصيد سلسلة كبيرة' : 'Undo big combo clear'}</button>}
      <p className="text-center text-[11px] text-violet-200/75">{ended ? (mode === 'daily' ? (lang === 'ar' ? 'اكتمل تحدي اليوم' : 'DAILY CHALLENGE COMPLETE') : (lang === 'ar' ? 'لا توجد حركات أخرى' : 'NO MORE MOVES')) : paused ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : lang === 'ar' ? 'اختر قطعة ثم اضغط على اللوحة · اسحب القطع على الكمبيوتر' : 'Select a piece, then tap the board · Drag pieces on desktop'}</p>
    </div>
  );
};