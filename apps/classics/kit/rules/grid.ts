// Squares on a board, numbered row by row from the top left: `row * cols + col`.

export const ORTHO = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export const DIAGONAL = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
export const ALL8 = [...ORTHO, ...DIAGONAL] as const;

export interface Grid {
  cols: number;
  rows: number;
  size: number;
  col(cell: number): number;
  row(cell: number): number;
  /** The cell there, or -1 off the board. */
  at(col: number, row: number): number;
  /** The cell one step on, or -1. */
  step(cell: number, dx: number, dy: number, times?: number): number;
  /** Every cell from here to the edge, this one left out. */
  ray(cell: number, dx: number, dy: number): number[];
  /** The cells beside it, up, down, left and right; with corners if asked. */
  near(cell: number, corners?: boolean): number[];
  /** "e4": letters from the left, numbers from the bottom. */
  name(cell: number): string;
  /** Every line of `length` cells, in all four directions. */
  lines(length: number): number[][];
}

const letters = 'abcdefghijklmnopqrstuvwxyz';

export function gridOf(cols: number, rows = cols): Grid {
  const at = (col: number, row: number) => (col < 0 || row < 0 || col >= cols || row >= rows ? -1 : row * cols + col);
  const col = (cell: number) => cell % cols;
  const row = (cell: number) => (cell / cols) | 0;
  const step = (cell: number, dx: number, dy: number, times = 1) => at(col(cell) + dx * times, row(cell) + dy * times);
  return {
    cols, rows, size: cols * rows, at, col, row, step,
    ray(cell, dx, dy) {
      const cells: number[] = [];
      for (let next = step(cell, dx, dy); next >= 0; next = step(next, dx, dy)) cells.push(next);
      return cells;
    },
    near: (cell, corners = false) => (corners ? ALL8 : ORTHO).map(([dx, dy]) => step(cell, dx, dy)).filter((next) => next >= 0),
    name: (cell) => `${letters[col(cell)] ?? col(cell) + 1}${rows - row(cell)}`,
    lines(length) {
      const lines: number[][] = [];
      for (let cell = 0; cell < cols * rows; cell++) {
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
          if (step(cell, dx, dy, length - 1) >= 0) lines.push(Array.from({ length }, (_, k) => step(cell, dx, dy, k)));
        }
      }
      return lines;
    },
  };
}
