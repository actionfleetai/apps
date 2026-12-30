// Making the puzzles: a winding hedge first, then as few of its numbers as give
// it away to the reasoning of the level.
import { div, type Rng } from '../../kit/rules/index.ts';
import { thin, until, type Level } from '../../kit/engines/grids/rules.ts';
import { BANK } from './bank.ts';
import { answerOf, LINE, plotOf, solve, type Plot, type Rank } from './logic.ts';

export type Size = '5x5' | '7x7' | '7x10' | '10x10';
export const shapeOf = (size: Size): [cols: number, rows: number] => size.split('x').map(Number) as [number, number];
const MOST: Record<Level, Rank> = { easy: 1, medium: 2, hard: 4 };

/** The eight cells round one, in a ring that begins at the top left. */
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
/** A lawn with one hedge round it, long and winding: which cells are inside. */
function lawn({ cols, rows, cells }: Plot, rng: Rng): boolean[] {
  const inside = Array<boolean>(cells).fill(false);
  inside[div(rows, 2) * cols + div(cols, 2)] = true;
  const order = [...inside.keys()];
  for (let round = 0; round < 4; round++) {
    for (const cell of rng.shuffle(order)) {
      const x = cell % cols;
      const y = div(cell, cols);
      const ring = RING.map(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < cols && y + dy < rows && inside[(y + dy) * cols + x + dx]!);
      // Changing a cell keeps the inside in one piece, and the outside too, if its ring is cut in
      // two just once. A corner alone would only touch.
      const turns = ring.filter((one, k) => one !== ring[(k + 7) % 8]).length;
      const beside = [1, 3, 5, 7].filter((k) => ring[k]).length;
      if (turns !== 2 || beside === 0 || beside === 4) continue;
      const longer = inside[cell] ? beside - 2 : 2 - beside;
      if (longer > 0 || (longer === 0 && rng.chance(1, 5)) || rng.chance(1, 9)) inside[cell] = !inside[cell];
    }
  }
  return inside;
}

export interface Made {
  /** -1 where there is no number. */
  clues: number[];
  /** Of every edge: a line or not. */
  lines: number[];
}
/** A new puzzle. Its numbers stand evenly, the same when the board is turned half round. */
export function dig(size: Size, level: Level, rng: Rng, tries: number): Made {
  const plot = plotOf(...shapeOf(size));
  const rank = MOST[level];
  const make = (): Made | null => {
    const inside = lawn(plot, rng);
    const lines = plot.beside.map((cells) => (cells.filter((cell) => inside[cell]).length === 1 ? LINE : 0));
    // A short hedge leaves half of the board with nothing to do.
    if (lines.filter(Boolean).length < plot.cells) return null;
    const all = plot.sides.map((sides) => sides.filter((edge) => lines[edge]).length);
    if (!solve(plot, all, rank).solved) return null;
    const keep = (pairs: number[]) => all.map((clue, cell) => (pairs.includes(Math.min(cell, plot.cells - 1 - cell)) ? clue : -1));
    const pairs = rng.shuffle(Array.from({ length: div(plot.cells + 1, 2) }, (_, cell) => cell));
    return { clues: keep(thin(pairs, (left) => solve(plot, keep(left), rank).solved)), lines };
  };
  return until(tries, make, ({ clues }) => {
    const { need } = solve(plot, clues, rank);
    return level === 'easy' ? 0 : level === 'medium' ? Math.max(0, 2 - need[2]!) : Math.max(0, 3 - need[3]! - need[4]!) + (need[4] ? 0 : 1);
  });
}

/** The same puzzle turned or seen in a mirror: `way` is 0 to 7, for a board that is not square 0 to 3. */
function turned(clues: number[], cols: number, rows: number, way: number): number[] {
  return clues.map((_, cell) => {
    let x = cell % cols;
    let y = div(cell, cols);
    if (way & 1) x = cols - 1 - x;
    if (way & 2) y = rows - 1 - y;
    return clues[way & 4 ? x * cols + y : y * cols + x]!;
  });
}

export function make(size: Size, level: Level, rng: Rng): Made {
  const kept = level === 'hard' ? BANK[size] : undefined;
  if (!kept) return dig(size, level, rng, 4);
  const [cols, rows] = shapeOf(size);
  const clues = turned([...rng.pick(kept)].map((one) => (one === '.' ? -1 : Number(one))), cols, rows, rng.below(cols === rows ? 8 : 4));
  return { clues, lines: answerOf(plotOf(cols, rows), clues).map((mark) => (mark === LINE ? LINE : 0)) };
}
