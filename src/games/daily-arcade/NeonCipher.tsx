import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createSeededRandom, seededInteger } from './arcadeSeed';
import { getNeonCipherRank } from './arcadeRules';
import { playArcadeTone, playArcadeVictory } from './arcadeSound';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';

const SYMBOLS = [
  { glyph: '◆', color: '#a78bfa' }, { glyph: '●', color: '#fbbf24' }, { glyph: '▲', color: '#fb7185' },
  { glyph: '■', color: '#818cf8' }, { glyph: '✦', color: '#e879f9' }, { glyph: '⬟', color: '#f97316' },
  { glyph: '✚', color: '#c4b5fd' }, { glyph: '◉', color: '#fde047' },
];

export function createNeonCipherCode(seed: string, slots = 5, colors = 6): number[] {
  const random = createSeededRandom(seed);
  return Array.from({ length: slots }, () => seededInteger(random, 0, colors - 1));
}

export function scoreNeonCipherGuess(secret: number[], guess: number[]): { exact: number; misplaced: number } {
  let exact = 0;
  const secretRemainder: number[] = [];
  const guessRemainder: number[] = [];
  secret.forEach((value, index) => {
    if (value === guess[index]) exact += 1;
    else { secretRemainder.push(value); guessRemainder.push(guess[index]); }
  });
  const counts = new Map<number, number>();
  secretRemainder.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  let misplaced = 0;
  guessRemainder.forEach((value) => {
    const remaining = counts.get(value) ?? 0;
    if (remaining > 0) { misplaced += 1; counts.set(value, remaining - 1); }
  });
  return { exact, misplaced };
}

export function getNeonCipherEmojiGrid(secret: number[], guesses: number[][]): string {
  return guesses.map((guess) => {
    const result = scoreNeonCipherGuess(secret, guess);
    return `${'🟪'.repeat(result.exact)}${'🟨'.repeat(result.misplaced)}${'⬛'.repeat(Math.max(0, secret.length - result.exact - result.misplaced))}`;
  }).join('\n');
}

export const NeonCipher: React.FC<DailyArcadeGameProps> = ({ mode, seed, lang, muted, paused, onScore, onComplete, onSharePattern }) => {
  const [difficulty, setDifficulty] = useState<'quick' | 'hard'>('quick');
  const slots = mode === 'daily' ? 5 : difficulty === 'quick' ? 4 : 5;
  const colorCount = mode === 'daily' ? 6 : difficulty === 'quick' ? 5 : 8;
  const maxAttempts = mode === 'daily' ? 6 : difficulty === 'quick' ? 5 : 8;
  const secret = useMemo(() => createNeonCipherCode(`${seed}:${mode}:${difficulty}`, slots, colorCount), [seed, mode, difficulty, slots, colorCount]);
  const [guesses, setGuesses] = useState<number[][]>([]);
  const [current, setCurrent] = useState<number[]>(Array(slots).fill(-1));
  const [activeSlot, setActiveSlot] = useState(0);
  const [score, setScore] = useState(0);
  const [ended, setEnded] = useState(false);
  const [eliminated, setEliminated] = useState<number[]>([]);
  const currentRef = useRef(current);
  const activeSlotRef = useRef(activeSlot);
  const chooseRef = useRef<(symbol: number) => void>(() => undefined);
  const submitRef = useRef<() => void>(() => undefined);
  const clearRef = useRef<() => void>(() => undefined);
  currentRef.current = current;
  activeSlotRef.current = activeSlot;

  const choose = (symbol: number) => {
    if (paused || ended || eliminated.includes(symbol)) return;
    const next = [...current];
    next[activeSlot] = symbol;
    setCurrent(next);
    setActiveSlot((activeSlot + 1) % slots);
    playArcadeTone(muted, 480 + symbol * 62, 0.06);
  };

  const submit = () => {
    if (paused || ended || current.some((value) => value < 0)) return;
    const result = scoreNeonCipherGuess(secret, current);
    const nextGuesses = [...guesses, current];
    setGuesses(nextGuesses);
    const won = result.exact === slots;
    const nextScore = won ? 100 + (maxAttempts - nextGuesses.length) * 25 + slots * 20 : score + result.exact * 10 + result.misplaced * 5;
    setScore(nextScore);
    onScore(nextScore);
    onSharePattern?.(getNeonCipherEmojiGrid(secret, nextGuesses));
    if (won) playArcadeVictory(muted);
    else playArcadeTone(muted, 520 + result.exact * 90 + result.misplaced * 45, 0.1);
    if (won || nextGuesses.length >= maxAttempts) {
      setEnded(true);
      onComplete(nextScore, won);
    } else {
      setCurrent(Array(slots).fill(-1));
      setActiveSlot(0);
    }
  };

  const clearActiveSlot = () => {
    if (paused || ended) return;
    const slot = activeSlotRef.current;
    const next = [...currentRef.current];
    next[slot] = -1;
    setCurrent(next);
  };
  chooseRef.current = choose;
  submitRef.current = submit;
  clearRef.current = clearActiveSlot;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]') || paused || ended) return;
      if (/^[1-8]$/.test(event.key) && Number(event.key) <= colorCount) {
        event.preventDefault();
        chooseRef.current(Number(event.key) - 1);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        clearRef.current();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        submitRef.current();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        setActiveSlot((slot) => Math.max(0, Math.min(slots - 1, slot + (event.key === 'ArrowRight' ? 1 : -1))));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [colorCount, ended, paused, slots]);

  const won = guesses.length > 0 && scoreNeonCipherGuess(secret, guesses[guesses.length - 1]).exact === slots;
  const rank = ended && won ? getNeonCipherRank(true, guesses.length, maxAttempts) : '—';

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4 text-violet-50 sm:p-6" aria-label={lang === 'ar' ? 'شفرة النيون — لعبة فك الشفرة' : 'Neon Cipher codebreaker'}>
      <div className="flex items-center justify-between text-xs font-bold"><span>{lang === 'ar' ? 'فك الشفرة' : 'CODEBREAKER'}</span><span>{score} {lang === 'ar' ? 'نقطة' : 'PTS'}</span><span>{guesses.length}/{maxAttempts}</span></div>
      {mode === 'endless' && <div className="flex justify-center gap-2">{(['quick', 'hard'] as const).map((value) => <button key={value} type="button" disabled={paused} onClick={() => { setDifficulty(value); setGuesses([]); setCurrent(Array(value === 'quick' ? 4 : 5).fill(-1)); setActiveSlot(0); setScore(0); setEnded(false); setEliminated([]); onSharePattern?.(''); }} aria-pressed={difficulty === value} className={`min-h-11 rounded-lg border px-3 text-xs font-bold disabled:opacity-40 ${difficulty === value ? 'border-violet-400 bg-violet-500/20' : 'border-white/10'}`}>{value === 'quick' ? (lang === 'ar' ? 'سريع · ٤' : 'QUICK 4') : (lang === 'ar' ? 'صعب · ٥' : 'HARD 5')}</button>)}</div>}
      <div className="space-y-2 rounded-xl border border-violet-400/20 bg-black/20 p-3">
        {Array.from({ length: maxAttempts }, (_, row) => {
          const guess = guesses[row];
          const result = guess ? scoreNeonCipherGuess(secret, guess) : null;
          const isCurrent = !guess && row === guesses.length && !ended;
          return <div key={row} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${isCurrent ? 'bg-violet-500/10 ring-1 ring-violet-400/50' : 'bg-white/[0.025]'}`}>
            <span className="w-5 text-xs text-violet-300">{row + 1}</span>
            <div className="flex flex-1 justify-center gap-2">{Array.from({ length: slots }, (_, slot) => {
              const value = guess?.[slot] ?? (isCurrent ? current[slot] : -1);
              return <button key={slot} type="button" disabled={!isCurrent || paused} onClick={() => { setActiveSlot(slot); }} aria-label={lang === 'ar' ? `الخانة ${slot + 1}` : `Slot ${slot + 1}`} className={`grid h-10 w-10 place-items-center rounded-lg border text-xl font-black transition duration-150 ${isCurrent && activeSlot === slot ? 'scale-105 border-amber-300 ring-2 ring-amber-400/50' : 'border-white/10'} ${value >= 0 ? 'bg-white/[0.06]' : 'bg-black/20'}`} style={{ color: value >= 0 ? SYMBOLS[value].color : '#615a7c' }}>{value >= 0 ? SYMBOLS[value].glyph : '·'}</button>;
            })}</div>
            <div className="flex w-12 flex-wrap justify-center gap-1" aria-label="Clue result">{Array.from({ length: (result?.exact ?? 0) + (result?.misplaced ?? 0) }, (_, index) => <span key={index} className={`h-2.5 w-2.5 rounded-full ${index < (result?.exact ?? 0) ? 'bg-amber-300' : 'bg-violet-300'}`} />)}</div>
            {result && <span className="sr-only">{lang === 'ar' ? `${result.exact} صحيح في موضعه، ${result.misplaced} في موضع مختلف` : `${result.exact} exact, ${result.misplaced} misplaced`}</span>}
          </div>;
        })}
      </div>
      <div className="flex flex-wrap justify-center gap-2" aria-label={lang === 'ar' ? 'اختر رمزاً للشفرة' : 'Choose a code symbol'}>
        {SYMBOLS.slice(0, colorCount).map((symbol, index) => <button key={symbol.glyph} type="button" disabled={ended || paused || eliminated.includes(index)} onClick={() => choose(index)} aria-label={lang === 'ar' ? `اختيار الرمز ${symbol.glyph}` : `Choose symbol ${symbol.glyph}`} className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.045] text-2xl transition hover:-translate-y-0.5 hover:border-violet-300 disabled:opacity-30" style={{ color: symbol.color }}>{symbol.glyph}</button>)}
      </div>
      <div className="space-y-2"><p className="text-center text-[10px] font-bold text-violet-200/75">{lang === 'ar' ? 'ملاحظات الاستبعاد — اضغط رمزاً لاستبعاده من خياراتك' : 'ELIMINATION NOTES — tap a symbol to rule it out'}</p><div className="flex flex-wrap justify-center gap-2">{SYMBOLS.slice(0, colorCount).map((symbol, index) => <button key={symbol.glyph} type="button" disabled={ended || paused} onClick={() => setEliminated((values) => values.includes(index) ? values.filter((value) => value !== index) : [...values, index])} aria-pressed={eliminated.includes(index)} aria-label={lang === 'ar' ? `ملاحظة الرمز ${symbol.glyph}` : `Toggle note for symbol ${symbol.glyph}`} className={`grid h-11 w-11 place-items-center rounded-xl border bg-white/[0.045] text-2xl transition hover:-translate-y-0.5 hover:border-violet-300 ${eliminated.includes(index) ? 'border-rose-400/50 opacity-40 line-through' : 'border-white/10'}`} style={{ color: symbol.color }}>{symbol.glyph}</button>)}</div></div>
      <div className="flex justify-center gap-2"><button type="button" disabled={ended || paused || current.some((value) => value < 0)} onClick={submit} className="min-h-11 rounded-xl bg-violet-600 px-5 text-sm font-extrabold disabled:opacity-40">{ended ? (lang === 'ar' ? 'اكتملت الشفرة' : 'PUZZLE COMPLETE') : lang === 'ar' ? 'تحقق من الشفرة' : 'CHECK CODE'}</button><button type="button" disabled={ended || paused} onClick={() => { const next = [...current]; next[activeSlot] = -1; setCurrent(next); }} className="min-h-11 rounded-xl border border-white/10 px-4 text-xs font-bold">{lang === 'ar' ? 'تراجع' : 'UNDO'}</button></div>
      {ended && <div className="space-y-2 text-center"><p className="text-sm font-bold text-amber-200">{won ? (lang === 'ar' ? `تمت الشفرة — رتبة ${rank}` : `CODE CRACKED — RANK ${rank}`) : `${lang === 'ar' ? 'الشفرة:' : 'CODE:'} ${secret.map((value) => SYMBOLS[value].glyph).join(' ')}`}</p><p dir="ltr" className="whitespace-pre-line font-mono text-xs leading-5 text-violet-200">{getNeonCipherEmojiGrid(secret, guesses)}</p></div>}
      {paused && <p className="text-center text-xs text-violet-200">{lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED'}</p>}
    </div>
  );
};