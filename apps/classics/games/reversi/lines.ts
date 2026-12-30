// What a disc traps. The rules turn it over, and the page shows it beforehand.

/** 1 is dark, which goes first; 2 is light; 3 is a blocked square. */
export type Cell = 0 | 1 | 2 | 3;

/** What turns over if a seat plays there, the nearest first. None: it may not. */
export function turnsAt(cells: readonly Cell[], size: number, seat: number, at: number): number[] {
  if (cells[at] !== 0) return [];
  const all: { cell: number; far: number }[] = [];
  for (let way = 0; way < 9; way++) {
    const dx = (way % 3) - 1, dy = Math.floor(way / 3) - 1;
    if (!dx && !dy) continue;
    const line: number[] = [];
    let x = (at % size) + dx, y = Math.floor(at / size) + dy;
    const inside = () => x >= 0 && y >= 0 && x < size && y < size;
    for (; inside() && cells[y * size + x] === 2 - seat; x += dx, y += dy) line.push(y * size + x);
    if (inside() && cells[y * size + x] === seat + 1) all.push(...line.map((cell, far) => ({ cell, far })));
  }
  return all.sort((a, b) => a.far - b.far || a.cell - b.cell).map((one) => one.cell);
}

/** The four squares in the middle. */
export const middle = (size: number): number[] => {
  const from = (size / 2 - 1) * (size + 1);
  return [from, from + 1, from + size, from + size + 1];
};

/** "f5": letters from the left, and numbers from the top, as this game writes them. */
export const nameOf = (size: number, at: number): string => `${'abcdefghij'[at % size]}${Math.floor(at / size) + 1}`;
