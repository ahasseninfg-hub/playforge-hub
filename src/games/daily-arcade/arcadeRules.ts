export interface SliceResult {
  x: number;
  width: number;
  perfect: boolean;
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
  return { x: left, width, perfect: centerError <= 3 };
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