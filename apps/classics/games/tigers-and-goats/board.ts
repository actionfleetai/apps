// The two boards: where their points are, which lines join them, and where a
// tiger can jump. The rules, the computer player and the view all use this.

export type BoardName = 'square' | 'hill';

export interface Layout {
  /** How many points it has. */
  size: number;
  /** Where each point is, across and down from the top left one, in cells. */
  spots: readonly (readonly [number, number])[];
  /** What each point is called. */
  names: readonly string[];
  /** The points one step away along a line. */
  near: readonly (readonly number[])[];
  /** From each point: over which one, and to where, a tiger can jump. */
  jumps: readonly (readonly (readonly [over: number, to: number])[])[];
  /** Where the tigers start. */
  tigers: readonly number[];
  goats: number;
  /** How wide a piece stands here, and what a finger can hit, in cells. */
  piece: number;
}

/** A board from its straight lines: whatever is next on a line is a step away, and the one after it a jump. */
function layout(spots: [number, number][], names: string[], lines: number[][], more: Pick<Layout, 'tigers' | 'goats' | 'piece'>): Layout {
  const near: number[][] = spots.map(() => []);
  const jumps: [number, number][][] = spots.map(() => []);
  for (const forward of lines) {
    for (const line of [forward, [...forward].reverse()]) {
      line.forEach((from, k) => {
        if (k + 1 < line.length) near[from]!.push(line[k + 1]!);
        if (k + 2 < line.length) jumps[from]!.push([line[k + 1]!, line[k + 2]!]);
      });
    }
  }
  return { size: spots.length, spots, names, near, jumps, ...more };
}

function square(): Layout {
  const n = 5;
  const at = (col: number, row: number) => row * n + col;
  const five = Array.from({ length: n }, (_, k) => k);
  const lines = five.flatMap((k) => [five.map((col) => at(col, k)), five.map((row) => at(k, row))]);
  // Slanting lines join every second point: those whose column and row add up to an even number.
  for (const start of [0, 2, -2]) {
    const slant = five.filter((col) => col - start >= 0 && col - start < n).map((col) => at(col, col - start));
    lines.push(slant, slant.map((point) => at(n - 1 - (point % n), (point - (point % n)) / n)));
  }
  const spots = Array.from({ length: n * n }, (_, k): [number, number] => [k % n, (k - (k % n)) / n]);
  return layout(spots, spots.map(([col, row]) => `${'abcde'[col]}${n - row}`), lines, { tigers: [0, 4, 20, 24], goats: 20, piece: 1 });
}

/** How far down the rows of the hill are, and how far apart its four slopes are there, in hundredths of a cell. */
const HILL = [[260, 79], [370, 113], [480, 146], [590, 180]] as const;

function hill(): Layout {
  const spots: [number, number][] = [[300, 0]];
  const names = ['a1'];
  const slopes: number[][] = [[0], [0], [0], [0]];
  const lines: number[][] = [...slopes];
  const sides: number[][] = [[], []];
  HILL.forEach(([y, gap], r) => {
    const last = r === HILL.length - 1;
    const row: number[] = [];
    const put = (x: number) => {
      row.push(spots.length);
      spots.push([x, y]);
      names.push(`${'bcde'[r]}${row.length}`);
    };
    if (!last) put(0);
    for (const k of [-3, -1, 1, 3]) put(300 + (k * gap) / 2);
    if (!last) put(600);
    slopes.forEach((slope, k) => slope.push(row[last ? k : k + 1]!));
    if (!last) sides.forEach((side, k) => side.push(row[k * 5]!));
    lines.push(row);
  });
  return layout(spots.map(([x, y]) => [x / 100, y / 100]), names, [...lines, ...sides], { tigers: [0, 3, 4], goats: 15, piece: 0.79 });
}

export const BOARDS: Record<BoardName, Layout> = { square: square(), hill: hill() };

/** What stands on a point: nothing, a goat or a tiger. */
export type Cell = 0 | 1 | 2;
export const GOAT = 1;
export const TIGER = 2;

export interface Move {
  /** Where it comes from. Left out when a goat is put down. */
  from?: number;
  to: number;
}

/** Where the tiger on a point can go: steps, and jumps over a goat. */
export function prowl(board: Layout, cells: readonly Cell[], from: number): Move[] {
  const steps = board.near[from]!.filter((to) => !cells[to]).map((to) => ({ from, to }));
  const jumps = board.jumps[from]!.filter(([over, to]) => cells[over] === GOAT && !cells[to]).map(([, to]) => ({ from, to }));
  return [...jumps, ...steps];
}

/** The goat a tiger takes on its way, or -1 for a plain step. */
export const between = (board: Layout, { from, to }: Move): number =>
  from === undefined || board.near[from]!.includes(to) ? -1 : (board.jumps[from]!.find((jump) => jump[1] === to)?.[0] ?? -1);

/** The tigers that cannot move. */
export const shutIn = (board: Layout, cells: readonly Cell[]): number[] =>
  cells.flatMap((cell, at) => (cell === TIGER && !prowl(board, cells, at).length ? [at] : []));
