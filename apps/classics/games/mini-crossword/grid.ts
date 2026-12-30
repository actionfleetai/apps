// Where the words of a grid lie. A grid is its squares row by row, with # for a
// black one.
export interface Slot {
  /** The number printed in its first square. */
  number: number;
  down: boolean;
  cells: number[];
}

/** The words across, then those down, each by its number. A run of one letter is no word. */
export function slotsOf(grid: string, size: number): Slot[] {
  const black = (at: number) => grid[at] === '#';
  const across: Slot[] = [];
  const down: Slot[] = [];
  let number = 0;
  for (let at = 0; at < grid.length; at++) {
    if (black(at)) continue;
    const run = (step: number, left: number): number[] => {
      const cells = [];
      for (let n = 0; n < left && !black(at + n * step); n++) cells.push(at + n * step);
      return cells;
    };
    const x = at % size;
    const right = x === 0 || black(at - 1) ? run(1, size - x) : [];
    const below = at < size || black(at - size) ? run(size, size - (at - x) / size) : [];
    if (right.length < 2 && below.length < 2) continue;
    number++;
    if (right.length > 1) across.push({ number, down: false, cells: right });
    if (below.length > 1) down.push({ number, down: true, cells: below });
  }
  return [...across, ...down];
}
