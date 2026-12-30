// The reasoning of Shikaku, and the making of its puzzles. A solver starts from
// every rectangle that each number could still be, and strikes out what cannot
// be. It never guesses: a puzzle it finishes has exactly one answer.
import { div, type Rng } from '../../kit/rules/index.ts';

/** A rectangle of cells: its left column, its top row, how many across and down. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Clue {
  at: number;
  area: number;
}
export interface Puzzle {
  cols: number;
  rows: number;
  clues: Clue[];
}

/** Why a rectangle must be where it is. */
export interface Why {
  /**
   * 'only': one rectangle is left for this number. 'cell': one rectangle is left
   * that covers this cell. 'reach': only this number reaches some cells. 'taken':
   * a neighbour needs some cells however it lies. 'room': any other way, a cell
   * or a number is left without a rectangle. 'steps': several of these together,
   * or one after the other.
   */
  kind: 'only' | 'cell' | 'reach' | 'taken' | 'room' | 'steps';
  /** The cells to look at. */
  cells: number[];
}
export interface Step {
  clue: number;
  rect: Rect;
  why: Why;
}
export const LEVELS = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof LEVELS)[number];

export const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const same = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
export const holds = ({ x, y, w, h }: Rect, cols: number, at: number): boolean => at % cols >= x && at % cols < x + w && div(at, cols) >= y && div(at, cols) < y + h;
export function cellsOf({ x, y, w, h }: Rect, cols: number): number[] {
  const cells: number[] = [];
  for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) cells.push(row * cols + col);
  return cells;
}

/** Every rectangle of a number's size that holds it and no other number. */
export function fits({ cols, rows, clues }: Puzzle, clue: number): Rect[] {
  const { at, area } = clues[clue]!;
  const [col, row] = [at % cols, div(at, cols)];
  const others = clues.flatMap((other, n) => (n === clue ? [] : { x: other.at % cols, y: div(other.at, cols) }));
  const out: Rect[] = [];
  for (let w = 1; w <= Math.min(area, cols); w++) {
    if (area % w) continue;
    const h = area / w;
    if (h > rows) continue;
    for (let y = Math.max(0, row - h + 1); y <= Math.min(row, rows - h); y++) {
      for (let x = Math.max(0, col - w + 1); x <= Math.min(col, cols - w); x++) {
        if (!others.some((one) => one.x >= x && one.x < x + w && one.y >= y && one.y < y + h)) out.push({ x, y, w, h });
      }
    }
  }
  return out;
}

interface Way {
  clue: number;
  rect: Rect;
  cells: number[];
  open: boolean;
  /** What struck it out, if that took more than a rectangle laid over it. */
  by?: Strike;
}
/** Why one is struck out. `deep` is 1 if that can be seen on the board, and more if it follows from others struck out before. */
interface Strike {
  kind: 'reach' | 'taken' | 'room';
  cells: number[];
  deep: number;
}
/** The one that is still open, if it is the only one. */
function lone(ways: readonly Way[]): Way | null {
  let one: Way | null = null;
  for (const way of ways) {
    if (!way.open) continue;
    if (one) return null;
    one = way;
  }
  return one;
}
const deepest = (ways: readonly Way[]): number => Math.max(0, ...ways.map(({ by }) => by?.deep ?? 0));

/**
 * Solves as far as reasoning up to `most` goes: 1 sees that one rectangle is
 * left, 2 also sees cells that only one number reaches and cells that a number
 * must take, 3 also tries a rectangle and sees that something is left over.
 * `laid` are the rectangles there already, `first` stops at the first new one.
 */
export function solve(puzzle: Puzzle, { most = 3, laid = [], first = false }: { most?: number; laid?: readonly Rect[]; first?: boolean } = {}): { steps: Step[]; done: boolean; unsure: number[] } {
  const { cols, rows, clues } = puzzle;
  const size = cols * rows;
  const ways: Way[] = clues.flatMap((_, clue) => fits(puzzle, clue).map((rect) => ({ clue, rect, cells: cellsOf(rect, cols), open: true })));
  const of = clues.map((_, clue) => ways.filter((way) => way.clue === clue));
  const over: Way[][] = Array.from({ length: size }, () => []);
  for (const way of ways) for (const cell of way.cells) over[cell]!.push(way);
  const settled = clues.map(() => false);
  const covered = Array<boolean>(size).fill(false);
  const steps: Step[] = [];

  /** All at once, so that each is struck out for what was there before, and the simplest reasons are told. */
  const strike = (list: { way: Way; by: Strike }[]): boolean => {
    for (const { way, by } of list) {
      if (!way.open) continue;
      way.open = false;
      way.by = by;
    }
    return list.length > 0;
  };
  const lay = (way: Way): void => {
    settled[way.clue] = true;
    for (const cell of way.cells) {
      covered[cell] = true;
      for (const other of over[cell]!) if (other !== way) other.open = false;
    }
    for (const other of of[way.clue]!) if (other !== way) other.open = false;
  };
  /** What struck out the others says why this one is left. */
  const reason = (others: Way[], plain: Why): Why => {
    const struck = others.flatMap(({ by }) => by ?? []);
    if (!struck.length) return plain;
    const cells = [...new Set([...plain.cells, ...struck.flatMap((one) => one.cells)])].sort((a, b) => a - b);
    const { kind } = struck[0]!;
    // The simple reasons speak of the other ways of one number, not of the other numbers for one cell.
    const several = plain.kind === 'cell' || deepest(others) > 1 || struck.some((one) => one.kind !== kind);
    return { kind: several ? 'steps' : kind, cells };
  };
  const found = (way: Way, why: Why): void => {
    lay(way);
    steps.push({ clue: way.clue, rect: way.rect, why });
  };

  for (const rect of laid) {
    const way = ways.find((one) => same(one.rect, rect));
    if (way?.open) lay(way);
  }

  const lookForOne = (): boolean => {
    for (const [clue, list] of of.entries()) {
      if (settled[clue]) continue;
      const way = lone(list);
      if (!way) continue;
      found(way, reason(list, { kind: 'only', cells: [] }));
      return true;
    }
    for (let cell = 0; cell < size; cell++) {
      if (covered[cell]) continue;
      const way = lone(over[cell]!);
      if (!way) continue;
      found(way, reason(over[cell]!, { kind: 'cell', cells: [cell] }));
      return true;
    }
    return false;
  };
  const compare = (): boolean => {
    const out: { way: Way; by: Strike }[] = [];
    for (let cell = 0; cell < size; cell++) {
      if (covered[cell]) continue;
      const open = over[cell]!.filter((way) => way.open);
      if (!open.length || open.some((way) => way.clue !== open[0]!.clue)) continue;
      const deep = 1 + deepest(over[cell]!.filter((way) => way.clue !== open[0]!.clue));
      for (const way of of[open[0]!.clue]!) {
        if (way.open && !way.cells.includes(cell)) out.push({ way, by: { kind: 'reach', cells: [cell], deep } });
      }
    }
    for (const [clue, list] of of.entries()) {
      if (settled[clue]) continue;
      const open = list.filter((way) => way.open);
      if (!open.length) continue;
      const must = open[0]!.cells.filter((cell) => open.every((way) => way.cells.includes(cell)));
      for (const cell of must) {
        for (const way of over[cell]!) {
          if (way.open && way.clue !== clue) out.push({ way, by: { kind: 'taken', cells: must, deep: 1 + deepest(list) } });
        }
      }
    }
    return strike(out);
  };
  /** The number or the cell that is left over if this one is laid; null if all goes well. */
  const leaves = (way: Way): Strike | null => {
    const reached = [...covered];
    for (const cell of way.cells) reached[cell] = true;
    for (const [clue, list] of of.entries()) {
      if (settled[clue] || clue === way.clue) continue;
      let any = false;
      for (const other of list) {
        if (!other.open || overlap(other.rect, way.rect)) continue;
        any = true;
        for (const cell of other.cells) reached[cell] = true;
      }
      if (!any) return { kind: 'room', cells: [clues[clue]!.at], deep: 1 + deepest(list) };
    }
    const cell = reached.indexOf(false);
    return cell < 0 ? null : { kind: 'room', cells: [cell], deep: 1 + deepest(over[cell]!) };
  };
  const tryEach = (): boolean =>
    strike(
      ways.flatMap((way) => {
        const by = way.open && !settled[way.clue] ? leaves(way) : null;
        return by ? [{ way, by }] : [];
      }),
    );

  while (settled.includes(false) && !(first && steps.length)) {
    if (lookForOne()) continue;
    if (most >= 2 && compare()) continue;
    if (most >= 3 && tryEach()) continue;
    break;
  }
  return { steps, done: !settled.includes(false) && !covered.includes(false), unsure: settled.flatMap((sure, clue) => (sure ? [] : [clue])) };
}

/** Cuts the whole grid into rectangles of 2 to `most` cells, none longer than `long`. */
function slice(cols: number, rows: number, most: number, long: number, rng: Rng): Rect[] {
  const taken = Array<boolean>(cols * rows).fill(false);
  const out: Rect[] = [];
  let budget = 0;
  const go = (from: number): boolean => {
    let at = from;
    while (taken[at]) at++;
    if (at >= taken.length) return true;
    if (++budget > 400) return false;
    const [x, y] = [at % cols, div(at, cols)];
    let free = 0;
    while (x + free < cols && !taken[at + free] && free < long) free++;
    const ways: { rect: Rect; order: number }[] = [];
    for (let w = 1; w <= free; w++) {
      for (let h = 1; h <= Math.min(long, rows - y) && w * h <= most; h++) {
        // Pairs and long thin strips turn up less often than broad ones.
        if (w * h > 1) ways.push({ rect: { x, y, w, h }, order: rng.below(1000) * (w * h === 2 ? 3 : w === 1 || h === 1 ? 2 : 1) });
      }
    }
    for (const { rect } of ways.sort((a, b) => a.order - b.order)) {
      const cells = cellsOf(rect, cols);
      for (const cell of cells) taken[cell] = true;
      out.push(rect);
      if (go(at + 1)) return true;
      out.pop();
      for (const cell of cells) taken[cell] = false;
    }
    return false;
  };
  while (!go(0)) {
    budget = 0;
    out.length = 0;
    taken.fill(false);
  }
  return out;
}

export interface Made extends Puzzle {
  answer: Rect[];
}

/** Rounds of looking before an easier puzzle will do. A puzzle comes out long before. */
const PATIENCE = 70;

/** A puzzle with one answer that takes just the reasoning its level says. */
export function make(cols: number, rows: number, level: Level, rng: Rng): Made {
  const hard = LEVELS.indexOf(level) + 1;
  const small = cols * rows <= 25;
  let spare: Made | null = null;
  for (let round = 0; !spare || round < PATIENCE; round++) {
    // Turned on its side now and then, so that no corner is always filled the same way.
    const onSide = rng.chance(1, 2);
    const cut = onSide ? slice(rows, cols, small ? 6 : 12, small ? 4 : 6, rng).map(({ x, y, w, h }) => ({ x: y, y: x, w: h, h: w })) : slice(cols, rows, small ? 6 : 12, small ? 4 : 6, rng);
    const answer = rng.shuffle(cut);
    const somewhere = (rect: Rect) => rng.pick(cellsOf(rect, cols));
    const clues = answer.map((rect) => ({ at: somewhere(rect), area: rect.w * rect.h }));
    const puzzle = { cols, rows, clues };
    // Numbers are moved about inside their own rectangles until reasoning gets through.
    let now = solve(puzzle, { most: hard });
    for (let k = 0; k < 60 && !now.done; k++) {
      const clue = rng.pick(now.unsure.length ? now.unsure : clues.map((_, n) => n));
      const was = clues[clue]!;
      clues[clue] = { ...was, at: somewhere(answer[clue]!) };
      const next = solve(puzzle, { most: hard });
      if (next.done || next.unsure.length <= now.unsure.length) now = next;
      else clues[clue] = was;
    }
    if (!now.done) continue;
    const lessWillDo = () => solve(puzzle, { most: hard - 1 }).done;
    if (hard === 1 || !lessWillDo()) return { ...puzzle, answer };
    // Then on, for as long as less would do. That is asked first: it is the quicker question.
    for (let k = 0; k < 40; k++) {
      const clue = rng.below(clues.length);
      const was = clues[clue]!;
      clues[clue] = { ...was, at: somewhere(answer[clue]!) };
      if (lessWillDo()) continue;
      if (solve(puzzle, { most: hard }).done) return { ...puzzle, answer };
      clues[clue] = was;
    }
    spare = { ...puzzle, answer };
  }
  return spare;
}
