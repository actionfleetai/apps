// Lines of stones: what a stone completes, and what the limits bar the dark
// side from. The rules and the computer player both read lines this way.

export type Stone = 0 | 1 | 2;
export const DARK = 1, LIGHT = 2;

/** Across, down, and both ways aslant. */
export const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;
/** As far as a stone matters: a line of six reaches five cells, and so does the cell that would make five too long. */
export const REACH = 5;

/** Eleven cells about the one in the middle: 0 empty, 1 one's own, 2 in the way. The middle is one's own. */
export type Line = number[];

export function lineAt(cells: readonly number[], size: number, at: number, way: number, stone: number): Line {
  const [dx, dy] = WAYS[way]!;
  const col = at % size, row = (at / size) | 0;
  const line: Line = [];
  for (let k = -REACH; k <= REACH; k++) {
    const x = col + dx * k, y = row + dy * k;
    const here = x < 0 || y < 0 || x >= size || y >= size ? 3 : cells[y * size + x]!;
    line.push(k === 0 || here === stone ? 1 : here ? 2 : 0);
  }
  return line;
}

/** How many of one's own stand together with the one in the middle. */
export function runOf(line: Line): number {
  let from = REACH, to = REACH;
  while (from > 0 && line[from - 1] === 1) from--;
  while (to < 2 * REACH && line[to + 1] === 1) to++;
  return to - from + 1;
}
/** `exact`: a longer line is worth nothing. */
export const makes = (line: Line, need: number, exact: boolean): boolean => (exact ? runOf(line) === need : runOf(line) >= need);

/** The places of a line that would complete it. */
export function ends(line: Line, need: number, exact: boolean): number[] {
  const found: number[] = [];
  for (let k = 0; k <= 2 * REACH; k++) {
    if (line[k] !== 0) continue;
    line[k] = 1;
    if (makes(line, need, exact)) found.push(k);
    line[k] = 0;
  }
  return found;
}
/** Four together that can be completed at both ends: nothing stops it. */
export const straight = (line: Line): boolean => runOf(line) === 4 && ends(line, 5, true).length === 2;

export type Verdict = 'five' | 'long' | 'fours' | 'threes' | null;

/**
 * What a dark stone at an empty point would be under the limits: a five, which
 * wins whatever else it makes; one of the three things that are barred; or null.
 * `cells` is changed while it looks, and put back.
 */
export function judge(cells: number[], size: number, at: number): Verdict {
  const lines = WAYS.map((_, way) => lineAt(cells, size, at, way, DARK));
  if (lines.some((line) => runOf(line) === 5)) return 'five';
  if (lines.some((line) => runOf(line) > 5)) return 'long';
  let fours = 0;
  const others: number[] = [];
  lines.forEach((line, way) => {
    const count = ends(line, 5, true).length;
    // Two ends of one straight four are one four; else each end belongs to a four of its own.
    fours += count === 2 && runOf(line) === 4 ? 1 : count;
    if (!count && line.filter((one) => one === 1).length >= 3) others.push(way);
  });
  if (fours > 1) return 'fours';
  if (others.length < 2) return null;
  cells[at] = DARK;
  const threes = others.filter((way) => isThree(cells, size, at, way, lines[way]!)).length;
  cells[at] = 0;
  return threes > 1 ? 'threes' : null;
}

/** Whether one more stone makes a straight four of it, and that stone may itself be played. */
function isThree(cells: number[], size: number, at: number, way: number, line: Line): boolean {
  const [dx, dy] = WAYS[way]!;
  for (let k = 0; k <= 2 * REACH; k++) {
    if (line[k] !== 0) continue;
    line[k] = 1;
    const good = straight(line);
    line[k] = 0;
    if (good && judge(cells, size, at + (dx + dy * size) * (k - REACH)) === null) return true;
  }
  return false;
}

/** The stones that one at `at` shuts in, two at a time. */
export function takenBy(cells: readonly number[], size: number, at: number, stone: number): number[] {
  const col = at % size, row = (at / size) | 0;
  const taken: number[] = [];
  for (const [dx, dy] of WAYS) {
    for (const dir of [1, -1]) {
      const x = col + 3 * dx * dir, y = row + 3 * dy * dir;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const step = (dx + dy * size) * dir;
      const other = 3 - stone;
      if (cells[at + step] === other && cells[at + 2 * step] === other && cells[at + 3 * step] === stone) taken.push(at + step, at + 2 * step);
    }
  }
  return taken;
}
