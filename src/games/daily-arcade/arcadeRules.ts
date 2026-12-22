export interface SliceResult {
  x: number;
  width: number;
  perfect: boolean;
}

export type HexaCell = readonly [number, number];

export interface HexaPlacementPreview {
  valid: boolean;
  placedCells: string[];
  clearingCells: string[];
}

export function circleIntersectsRect(
  x: number,
  y: number,
  radius: number,
  rect: { x: number; y: number; width: number; height: number },
): boolean {
  const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.width));
  const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.height));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy <= radius * radius;
}

export function getPaddleBounce(ballX: number, paddleX: number, paddleWidth: number, speed: number): { vx: number; vy: number } {
  const normalizedHit = Math.max(-1, Math.min(1, (ballX - (paddleX + paddleWidth / 2)) / (paddleWidth / 2)));
  const angle = normalizedHit * 1.05;
  return { vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed };
}

export function sliceStack(movingX: number, movingWidth: number, baseX: number, baseWidth: number): SliceResult | null {
  const left = Math.max(movingX, baseX);
  const right = Math.min(movingX + movingWidth, baseX + baseWidth);
  const width = right - left;
  if (width <= 0) return null;
  const centerError = Math.abs((movingX + movingWidth / 2) - (baseX + baseWidth / 2));
  const perfectTolerance = Math.max(3, Math.min(8, baseWidth * 0.035));
  return { x: left, width, perfect: centerError <= perfectTolerance };
}

export function clearHexaLines(board: boolean[][]): { board: boolean[][]; cleared: number; clearedCells: string[] } {
  const next = board.map((row) => [...row]);
  const rows = next.map((row, index) => row.every(Boolean) ? index : -1).filter((index) => index >= 0);
  const size = next.length;
  const columns = Array.from({ length: size }, (_, col) => col).filter((col) => next.every((row) => row[col]));
  const cellsToClear = new Set<string>();
  rows.forEach((row) => { for (let col = 0; col < size; col += 1) cellsToClear.add(`${row}:${col}`); });
  columns.forEach((col) => { for (let row = 0; row < size; row += 1) cellsToClear.add(`${row}:${col}`); });
  cellsToClear.forEach((key) => {
    const [row, col] = key.split(':').map(Number);
    next[row][col] = false;
  });
  return { board: next, cleared: rows.length + columns.length, clearedCells: [...cellsToClear] };
}

export function getHexaPlacementPreview(
  board: boolean[][],
  shape: readonly HexaCell[],
  row: number,
  col: number,
): HexaPlacementPreview {
  const size = board.length;
  const placedCells = shape.map(([x, y]) => `${row + y}:${col + x}`);
  const valid = shape.every(([x, y]) =>
    row + y >= 0 && row + y < size && col + x >= 0 && col + x < size && !board[row + y]?.[col + x],
  );
  if (!valid) return { valid: false, placedCells, clearingCells: [] };
  const simulated = board.map((line) => [...line]);
  shape.forEach(([x, y]) => { simulated[row + y][col + x] = true; });
  return { valid: true, placedCells, clearingCells: clearHexaLines(simulated).clearedCells };
}

export function getHexaComboBonus(streak: number, clearedLines: number): number {
  if (clearedLines <= 0) return 0;
  const safeStreak = Math.max(1, Math.floor(streak));
  return (clearedLines > 1 ? 75 * (clearedLines - 1) : 0) + (safeStreak > 1 ? Math.min(300, (safeStreak - 1) * 50) : 0);
}

export function getCircuitStarRating(moves: number, par: number): 0 | 1 | 2 | 3 {
  if (moves <= 0 || par <= 0) return 0;
  if (moves <= Math.floor(par * 0.45)) return 3;
  if (moves <= Math.floor(par * 0.7)) return 2;
  if (moves <= par) return 1;
  return 0;
}

export function getNeonCipherRank(won: boolean, attempts: number, maxAttempts: number): 'S' | 'A' | 'B' | '—' {
  if (!won || !Number.isFinite(attempts) || !Number.isFinite(maxAttempts) || attempts < 1 || maxAttempts < 1 || attempts > maxAttempts) return '—';
  const efficiency = attempts / maxAttempts;
  if (efficiency <= 0.34) return 'S';
  if (efficiency <= 0.67) return 'A';
  return 'B';
}

export function getStackComboMultiplier(perfectStreak: number): number {
  return Math.max(1, Math.min(8, 1 + Math.floor(Math.max(0, perfectStreak) / 2)));
}