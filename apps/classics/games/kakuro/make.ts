// What a sum says, and how a stored board becomes a puzzle.
import { gridOf, type Rng } from '../../kit/rules/index.ts';
import { across, count, digitsOf, fieldOf, single, WALL, type Area, type Field, type Hard, type Law } from '../../kit/engines/grids/rules.ts';
import { BANK } from './bank.ts';

/** The sums, by the wall that they stand on: of the run to its right, and of the run below. 0 where there is none. */
export interface Sums {
  cols: number;
  rows: number;
  right: number[];
  down: number[];
}

// ---------- sums ----------

/** By how many digits and by their sum: every set of digits that makes it, as bits. */
const SETS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
for (let bits = 0; bits < 512; bits++) SETS[count(bits)]![digitsOf(bits).reduce((sum, digit) => sum + digit, 0)]!.push(bits);
export const setsFor = (sum: number, cells: number): readonly number[] => SETS[cells]![sum]!;

const every = (sets: readonly number[]): number => sets.reduce((all, set) => all | set, 0);
/** What a run's sum says: by the digits that stand in it; by what all its cells can hold; by every way to fill it. */
function laws(cells: number[], sum: number): Law[] {
  const sets = setsFor(sum, cells.length);
  return [
    {
      rule: 'sum', hard: 1, cells,
      narrow(open) {
        const stand = every(open.filter((bits) => single(bits)));
        const left = every(sets.filter((set) => (set & stand) === stand));
        return open.map((bits) => bits & left & (single(bits) ? ~0 : ~stand));
      },
    },
    {
      rule: 'fit', hard: 2, cells,
      narrow(open) {
        const all = every(open);
        const left = every(sets.filter((set) => (set & all) === set && open.every((bits) => bits & set)));
        return open.map((bits) => bits & left);
      },
    },
    { rule: 'ways', hard: 3, cells, narrow: (open) => across(open, (used) => sets.includes(used)) },
  ];
}

/** Every run of two cells or more, and the wall before it. */
export function runsOf(cols: number, rows: number, walls: readonly boolean[]): (Area & { wall: number })[] {
  const grid = gridOf(cols, rows);
  return ([['across', 1, 0], ['down', 0, 1]] as const).flatMap(([kind, dx, dy]) =>
    walls.flatMap((wall, at) => {
      if (!wall) return [];
      const ray = grid.ray(at, dx, dy);
      const end = ray.findIndex((one) => walls[one]);
      const cells = end < 0 ? ray : ray.slice(0, end);
      return cells.length ? [{ kind, wall: at, cells }] : [];
    }),
  );
}
export const lawsFor = ({ right, down }: Sums, runs: ReturnType<typeof runsOf>): Law[] => runs.flatMap(({ kind, wall, cells }) => laws(cells, (kind === 'across' ? right : down)[wall]!));
export function fieldFor(sums: Sums, givens: readonly number[]): Field {
  const { cols, rows } = sums;
  const runs = runsOf(cols, rows, givens.map((digit) => digit === WALL));
  return fieldOf(9, cols * rows, runs, lawsFor(sums, runs));
}

/** The sums that these digits make. */
export function sumsOf(cols: number, rows: number, runs: ReturnType<typeof runsOf>, answer: readonly number[]): Sums {
  const sums: Sums = { cols, rows, right: Array(cols * rows).fill(0), down: Array(cols * rows).fill(0) };
  for (const { kind, wall, cells } of runs) (kind === 'across' ? sums.right : sums.down)[wall] = cells.reduce((sum, at) => sum + answer[at]!, 0);
  return sums;
}

// ---------- a puzzle ----------

export interface Made {
  puzzle: Sums;
  givens: number[];
  answer: number[];
}
export type Size = 'small' | 'medium' | 'large';
/** With the first row and column, which hold clues alone. */
export const SIZES: Record<Size, readonly [cols: number, rows: number]> = { small: [6, 6], medium: [9, 9], large: [9, 12] };

/**
 * One of the bank, mirrored, turned if it is square, and maybe with every digit
 * taken from 10: each has one answer still, by the same reasoning.
 */
export function make(size: Size, hard: Hard, rng: Rng): Made {
  const [cols, rows] = SIZES[size];
  const [across, down] = [cols - 1, rows - 1];
  const board = rng.pick(BANK[size][hard]);
  const [flipX, flipY, turn, swap] = [rng.chance(1, 2), rng.chance(1, 2), across === down && rng.chance(1, 2), rng.chance(1, 2)];
  const answer = Array.from({ length: cols * rows }, (_, at) => {
    if (at < cols || at % cols === 0) return WALL;
    let [x, y] = [(at % cols) - 1, ((at / cols) | 0) - 1];
    if (flipX) x = across - 1 - x;
    if (flipY) y = down - 1 - y;
    const one = board[turn ? x * across + y : y * across + x]!;
    return one === '.' ? WALL : swap ? 10 - Number(one) : Number(one);
  });
  const runs = runsOf(cols, rows, answer.map((digit) => digit === WALL));
  return { puzzle: sumsOf(cols, rows, runs, answer), givens: answer.map((digit) => (digit === WALL ? WALL : 0)), answer };
}
