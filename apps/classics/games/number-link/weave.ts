// Makes the puzzles. A board is covered with lines at random, their ends become
// the marks, and the reasoning in logic.ts must find that answer and no other.
// Everything is counted, never timed, so that the same day gives the same puzzle.
import { gridOf, div, type Rng } from '../../kit/rules/index.ts';
import { answers, type Answers, type Marks } from './logic.ts';

export type Level = 'easy' | 'medium' | 'hard';

/** A pair whose marks touch, or nearly, is no puzzle. */
const LEAST = 3;
/** Boards looked at to settle one puzzle: beyond it, a puzzle is left alone. It keeps a hint quick too. */
export const BUDGET = 200;
/** A skin has pictures for so many pairs. */
const MOST = 16;
/** About how many cells one line has, for each level: long lines are harder to see. */
const LONG: Record<Level, number> = { easy: 74, medium: 82, hard: 96 };

/** Covers the board with lines, none of which touches itself, and joins them up until few are left. */
function weave(cols: number, rows: number, few: number, rng: Rng): number[][] | null {
  const { size, near } = gridOf(cols, rows);
  const beside = Array.from({ length: size }, (_, at) => near(at));
  const lines = beside.map((_, at) => [at]);
  const owner = beside.map((_, at) => at);
  let count = size;

  /** Whether the cells `more`, which go on from `head` at `more[0]`, touch line `n` anywhere else. */
  const touches = (n: number, head: number, more: number[]) => more.some((at, k) => beside[at].some((next) => owner[next] === n && (k > 0 || next !== head)));
  /** One line grows at an end into the cell beside it, and takes the end of the line it finds there. */
  const grow = (n: number, last: boolean, into: number, least: number): void => {
    const line = lines[n];
    const head = last ? line[line.length - 1] : line[0];
    const other = owner[into];
    if (other === n) return;
    const from = lines[other];
    const k = from.indexOf(into);
    const tail = k === 0 || (k < from.length - 1 && rng.below(2) === 0);
    const more = tail ? from.slice(k) : from.slice(0, k + 1).reverse();
    const rest = tail ? from.slice(0, k) : from.slice(k + 1);
    if ((rest.length > 0 && rest.length < least) || (!rest.length && count <= few) || touches(n, head, more)) return;
    for (const at of more) owner[at] = n;
    lines[n] = last ? [...line, ...more] : [...more.reverse(), ...line];
    lines[other] = rest;
    if (!rest.length) count--;
  };

  // Cells alone find company first; then ends move about until the lines are few and none is short.
  for (const at of rng.shuffle(beside.map((_, n) => n))) if (lines[owner[at]].length === 1) grow(owner[at], true, rng.pick(beside[at]), 1);
  for (let n = 0; n < size * 40; n++) {
    if (n % 32 === 0 && n > size * 5 && count <= few && lines.every(({ length }) => !length || length >= LEAST)) break;
    const one = owner[rng.below(size)];
    const last = rng.below(2) === 0;
    const line = lines[one];
    grow(one, last, rng.pick(beside[last ? line[line.length - 1] : line[0]]), n < size * 4 ? 1 : LEAST);
  }
  const made = lines.filter(({ length }) => length);
  return made.every(({ length }) => length >= LEAST) ? made : null;
}

interface Made {
  marks: Marks;
  answer: number[][];
  far: number;
}

/** How far a puzzle is from its level: 0 when it is as it should be. */
function off(level: Level, cells: number, { tried, guessed }: Answers): number {
  if (level === 'easy') return tried;
  if (level === 'medium') return (tried ? 0 : 4) + Math.max(0, tried - div(cells, 9));
  return guessed ? Math.max(0, guessed - 3) : Math.max(0, div(cells, 12) - tried);
}

export function make(cols: number, rows: number, fill: boolean, level: Level, rng: Rng): { marks: Marks; answer: number[][] } {
  const cells = cols * rows;
  // With cells left empty there are more ways round, and it takes shorter lines to have one answer.
  const few = Math.max(3, div(cells * 10 + div(LONG[level], 2), LONG[level])) + (fill ? 0 : div(cells, 50));
  /** The marks at the ends of these lines, if they have one answer. Only a hard puzzle may need a guess. */
  const judge = (lines: number[][]): Made | null => {
    const marks: Marks = { cols, rows, fill, ends: lines.map((line) => [line[0], line[line.length - 1]]) };
    const all = answers(marks, 2, level === 'hard' ? BUDGET : 0);
    return all.spent || all.found.length !== 1 ? null : { marks, answer: all.found[0], far: off(level, cells, all) };
  };
  /** Cuts lines shorter at their ends while one answer is left and the level stays. Null when no cell comes free. */
  const loosen = (made: Made): Made | null => {
    let spare = div(cells, 14);
    let now = made;
    for (const n of rng.shuffle(Array.from({ length: made.answer.length * 2 }, (_, end) => end))) {
      if (!spare) break;
      const pair = div(n, 2);
      if (now.answer[pair].length <= LEAST) continue;
      const next = judge(now.answer.map((line, k) => (k !== pair ? line : n % 2 ? line.slice(1) : line.slice(0, -1))));
      if (!next || next.far > now.far) continue;
      now = next;
      spare--;
    }
    return now === made ? null : now;
  };

  let best: Made | null = null;
  const enough = fill ? 26 : 14;
  const patience = fill ? 12 : 3;
  for (let n = 0; ; n++) {
    if (best && (best.far === 0 || n >= enough)) return best;
    // Some boards cannot be had with so few lines, so it asks for less as it goes on.
    const lines = weave(cols, rows, Math.min(MOST, few + div(n, patience)), rng);
    const whole = lines && judge(rng.shuffle(lines));
    const made = whole && !fill ? loosen(whole) : whole;
    if (made && (!best || made.far < best.far)) best = made;
  }
}
