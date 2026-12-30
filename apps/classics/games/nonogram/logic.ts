// Reasoning about one line at a time, as a player does. A line is two whole
// numbers of up to 20 bits: which cells are filled, and which are crossed.

/** What is on a cell. */
export const OPEN = 0, FILLED = 1, CROSSED = 2;
export type Mark = 0 | 1 | 2;

/** The lengths of the runs of filled cells. A line with none has no numbers. */
export function runsOf(line: readonly boolean[]): number[] {
  const runs: number[] = [];
  line.forEach((filled, at) => {
    if (!filled) return;
    if (at > 0 && line[at - 1]) runs[runs.length - 1]!++;
    else runs.push(1);
  });
  return runs;
}

export interface Seen {
  /** Bits: filled in every way that the runs can still lie, and empty in every way. */
  filled: number;
  crossed: number;
  /** For each run, whether it has one place left and all of its cells are filled. */
  done: boolean[];
}
const bits = (from: number, count: number): number => ((1 << count) - 1) << from;

/** All that one line gives away by itself, or null if its runs no longer fit in. */
export function look(runs: readonly number[], length: number, filled: number, crossed: number): Seen | null {
  // `ahead[k]`: the places where, with the first k runs lying before it, the rest may
  // begin. `behind[k]`: the places from which all runs but the first k still fit.
  const ahead = Array<number>(runs.length + 1).fill(0);
  const behind = Array<number>(runs.length + 1).fill(0);
  const fits = (run: number, at: number) => at + run <= length && !(crossed & bits(at, run)) && !((filled >> (at + run)) & 1);
  /** Where the line goes on after a run: past the gap, if there is one. */
  const after = (run: number, at: number) => Math.min(length, at + run + 1);
  ahead[0] = 1;
  for (let k = 0; k <= runs.length; k++) {
    for (let at = 0; at < length; at++) {
      if (!((ahead[k]! >> at) & 1)) continue;
      if (!((filled >> at) & 1)) ahead[k]! |= 1 << (at + 1);
      if (k < runs.length && fits(runs[k]!, at)) ahead[k + 1]! |= 1 << after(runs[k]!, at);
    }
  }
  behind[runs.length] = 1 << length;
  for (let k = runs.length; k >= 0; k--) {
    for (let at = length - 1; at >= 0; at--) {
      if (!((filled >> at) & 1) && (behind[k]! >> (at + 1)) & 1) behind[k]! |= 1 << at;
      else if (k < runs.length && fits(runs[k]!, at) && (behind[k + 1]! >> after(runs[k]!, at)) & 1) behind[k]! |= 1 << at;
    }
  }
  if (!(behind[0]! & 1)) return null;
  let canFill = 0;
  let canCross = 0;
  const done = runs.map((run, k) => {
    let first = -1;
    let last = -1;
    for (let at = 0; at < length; at++) {
      if (!((ahead[k]! >> at) & 1) || !fits(run, at) || !((behind[k + 1]! >> after(run, at)) & 1)) continue;
      if (first < 0) first = at;
      last = at;
      canFill |= bits(at, run);
      if (at + run < length) canCross |= 1 << (at + run);
    }
    return first === last && (filled & bits(first, run)) === bits(first, run);
  });
  for (let k = 0; k <= runs.length; k++) canCross |= ahead[k]! & (behind[k]! >> 1) & ~filled;
  const all = bits(0, length);
  return { filled: all & ~canCross, crossed: all & ~canFill, done };
}

/** The numbers of a puzzle: beside each row, from the top, and over each column, from the left. */
export interface Clues {
  rows: number[][];
  cols: number[][];
}
export function cluesOf(size: number, filled: readonly boolean[]): Clues {
  const every = Array.from({ length: size }, (_, n) => n);
  return {
    rows: every.map((row) => runsOf(every.map((col) => filled[row * size + col]!))),
    cols: every.map((col) => runsOf(every.map((row) => filled[row * size + col]!))),
  };
}

/** The cells of a line: the rows come first, then the columns. */
export const cellsOf = (size: number, line: number): number[] => Array.from({ length: size }, (_, k) => (line < size ? line * size + k : k * size + line - size));
export const runsIn = ({ rows, cols }: Clues, line: number): number[] => (line < rows.length ? rows[line]! : cols[line - rows.length]!);

export interface LineSeen extends Seen {
  /** As it was: bits. */
  was: { filled: number; crossed: number };
}
/** One line of the board as it stands. */
export function lookAt(clues: Clues, cells: readonly number[], line: number): LineSeen | null {
  const size = clues.rows.length;
  let filled = 0;
  let crossed = 0;
  cellsOf(size, line).forEach((at, k) => {
    if (cells[at] === FILLED) filled |= 1 << k;
    else if (cells[at] === CROSSED) crossed |= 1 << k;
  });
  const seen = look(runsIn(clues, line), size, filled, crossed);
  return seen && { ...seen, was: { filled, crossed } };
}

/**
 * Goes on from the marks given, one line after another, until no line gives
 * anything more. Cells still open then need a guess, or have more than one answer.
 */
export function solve(clues: Clues, marks?: readonly number[]): number[] | null {
  const size = clues.rows.length;
  const cells = marks ? [...marks] : Array<number>(size * size).fill(OPEN);
  const due = new Set(Array.from({ length: size * 2 }, (_, line) => line));
  for (const line of due) {
    due.delete(line);
    const seen = lookAt(clues, cells, line);
    if (!seen) return null;
    const fresh = (seen.filled & ~seen.was.filled) | (seen.crossed & ~seen.was.crossed);
    cellsOf(size, line).forEach((at, k) => {
      if (!((fresh >> k) & 1)) return;
      cells[at] = (seen.filled >> k) & 1 ? FILLED : CROSSED;
      due.add(line < size ? size + k : k);
    });
  }
  return cells;
}
