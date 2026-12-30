// The field: its halves, its hedges, and where everything starts. Both the rules
// and the page need it.
import { gridOf, type Grid } from '../../kit/rules/grid.ts';

/** 0 plays from the lower half, 1 from the upper. */
export type Side = 0 | 1;
export type Pair<T> = [T, T];
export const other = (side: Side): Side => (side ? 0 : 1);

/** Cells of the upper half with a hedge; each has another on the opposite side of the middle. */
const HEDGES: Record<string, Record<string, readonly (readonly [number, number])[]>> = {
  small: { none: [], few: [[2, 2]], many: [[2, 2], [0, 2]] },
  big: { none: [], few: [[3, 3]], many: [[3, 3], [1, 2], [5, 2]] },
};

export interface Field {
  grid: Grid;
  hedges: number[];
  /** Where each side's flag stands. */
  flag: Pair<number>;
  /** Where each side's runners start. */
  start: Pair<number[]>;
  /** Whose half a cell is on. */
  half: Side[];
  /** Whether a cell is in the box round a side's flag, the flag's own cell with it. */
  box: Pair<boolean[]>;
}

export function fieldOf({ field, hedges, runners }: { field: string; hedges: string; runners: number }): Field {
  const grid = field === 'big' ? gridOf(7, 8) : gridOf(5, 6);
  const { cols, rows, size } = grid;
  const mid = (cols - 1) / 2;
  const across = (cell: number) => size - 1 - cell;
  const upper = HEDGES[field]![hedges]!.map(([col, row]) => grid.at(col, row));
  const all = [...upper, ...upper.map(across)];
  const front = grid.at(mid, rows - 3);
  const start = [grid.at(mid - 2, rows - 2), grid.at(mid + 2, rows - 2), all.includes(front) ? front - 1 : front].slice(0, runners);
  const flag: Pair<number> = [grid.at(mid, rows - 1), grid.at(mid, 0)];
  const cells = Array.from({ length: size }, (_, cell) => cell);
  const round = (side: Side) => cells.map((cell) => cell === flag[side] || grid.near(flag[side], true).includes(cell));
  return { grid, hedges: all, flag, start: [start, start.map(across)], half: cells.map((cell) => (grid.row(cell) * 2 >= rows ? 0 : 1)), box: [round(0), round(1)] };
}
