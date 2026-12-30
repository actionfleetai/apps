// The field as numbers: which squares touch which, what the open numbers tell,
// and how a field is laid that they tell all of. The rules, the computer
// player, the hints and the maker all reason with what is here.
import { gridOf, type Rng } from '../../kit/rules/index.ts';

/** What a player sees in a square, when it is not a number of mines around it. */
export const COVERED = -1;
export const FLAG = -2;
/** A mine that was touched. */
export const HIT = -3;

/** For each square, those that touch it. */
export type Near = readonly (readonly number[])[];
export interface Shape {
  cols: number;
  rows: number;
  /** Hexagons, every other row half a square to the right. */
  hex: boolean;
  /** The left edge touches the right one, and the top the bottom. */
  wrap: boolean;
}

const known = new Map<string, Near>();
export function nearOf({ cols, rows, hex, wrap }: Shape): Near {
  const name = `${cols} ${rows} ${hex} ${wrap}`;
  let near = known.get(name);
  if (!near) {
    const grid = gridOf(cols, rows);
    near = Array.from({ length: grid.size }, (_, cell) => {
      const x = grid.col(cell), y = grid.row(cell);
      const right = y % 2;
      const ways = hex ? [[-1, 0], [1, 0], [right - 1, -1], [right, -1], [right - 1, 1], [right, 1]] : [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
      return ways.map(([dx, dy]) => (wrap ? grid.at((x + dx! + cols) % cols, (y + dy! + rows) % rows) : grid.at(x + dx!, y + dy!))).filter((one) => one >= 0);
    });
    known.set(name, near);
  }
  return near;
}

// ---------- laying a field ----------

/** `count` mines anywhere but on the first square and around it. */
export function scatter(near: Near, count: number, start: number, rng: Rng): number[] {
  const free = rng.shuffle(near.map((_, cell) => cell).filter((cell) => cell !== start && !near[start]!.includes(cell)));
  const mines = near.map(() => 0);
  for (const cell of free.slice(0, count)) mines[cell] = 1;
  return mines;
}

/** A field while it is opened by reason alone: one number at a time, two together, and the count of mines. */
interface Work {
  near: Near;
  mines: number[];
  /** 0 covered, 1 open, 2 known to be a mine. */
  state: Uint8Array;
  /** Of each open number: mines not found yet, and covered squares, around it. */
  need: Int8Array;
  left: Int8Array;
  covered: number;
  unfound: number;
  waiting: number[];
}

function begin(near: Near, mines: number[], start: number): Work {
  const work: Work = { near, mines, state: new Uint8Array(near.length), need: new Int8Array(near.length), left: new Int8Array(near.length), covered: near.length, unfound: mines.reduce((sum, one) => sum + one, 0), waiting: [] };
  settle(work, start, 1);
  return work;
}

function settle(work: Work, cell: number, as: 1 | 2): void {
  const { near, mines, state, need, left, waiting } = work;
  if (state[cell]) return;
  state[cell] = as;
  work.covered--;
  if (as === 2) work.unfound--;
  let around = 0, open = 0;
  for (const one of near[cell]!) {
    if (state[one] === 1) {
      left[one]!--;
      if (as === 2) need[one]!--;
      waiting.push(one);
    } else if (state[one] === 2) around--;
    else open++;
    around += mines[one]!;
  }
  if (as === 1) {
    need[cell] = around;
    left[cell] = open;
    waiting.push(cell);
  }
}

/** What two numbers tell together: where one has as many more mines as it has squares of its own, those are mines and the other's own are safe. */
function pairs(work: Work): boolean {
  const { near, state, need, left } = work;
  for (let a = 0; a < near.length; a++) {
    if (state[a] !== 1 || !left[a]) continue;
    const mine = near[a]!.filter((cell) => !state[cell]);
    const tried = new Set<number>([a]);
    for (const shared of mine) {
      for (const b of near[shared]!) {
        if (state[b] !== 1 || tried.has(b)) continue;
        tried.add(b);
        const own = mine.filter((cell) => !near[b]!.includes(cell));
        if (need[a]! - need[b]! !== own.length) continue;
        const theirs = near[b]!.filter((cell) => !state[cell] && !mine.includes(cell));
        if (!own.length && !theirs.length) continue;
        for (const cell of own) settle(work, cell, 2);
        for (const cell of theirs) settle(work, cell, 1);
        return true;
      }
    }
  }
  return false;
}

/** Opens all that can be known. True when every safe square is open. */
function reason(work: Work): boolean {
  const { near, state, need, left, waiting } = work;
  for (;;) {
    while (waiting.length) {
      const cell = waiting.pop()!;
      if (!left[cell] || (need[cell] !== 0 && need[cell] !== left[cell])) continue;
      const as = need[cell] === 0 ? 1 : 2;
      for (const one of near[cell]!) settle(work, one, as);
    }
    if (work.covered === work.unfound) return true;
    if (work.unfound === 0) for (let cell = 0; cell < near.length; cell++) settle(work, cell, 1);
    else if (!pairs(work)) return false;
  }
}

/** Whether reason alone opens the whole field from this first square. */
export const gives = (near: Near, mines: number[], start: number): boolean => reason(begin(near, mines, start));

/** Mines moved before a field is given up for a new one. The largest takes about 40. */
const MOVES = 600;
/**
 * A field that never asks for a guess. Where reason stands still, a mine at the
 * edge of what is known goes somewhere else and the reasoning goes on; when all
 * is open the whole of it is tried again, for the numbers have changed since.
 */
export function sureField(near: Near, count: number, start: number, rng: Rng): number[] {
  const mines = scatter(near, count, start, rng);
  const safe = (cell: number) => cell === start || near[start]!.includes(cell);
  let moves = 0;
  for (;;) {
    const work = begin(near, mines, start);
    if (reason(work)) return mines;
    if (moves > MOVES) return sureField(near, count, start, rng);
    do {
      moves++;
      move(work, safe, rng);
    } while (moves <= MOVES && !reason(work));
  }
}

function move(work: Work, safe: (cell: number) => boolean, rng: Rng): void {
  const { near, mines, state, need, left, waiting } = work;
  const edge: number[] = [], inside: number[] = [], open: number[] = [];
  for (let cell = 0; cell < near.length; cell++) {
    if (state[cell] === 1) {
      if (!safe(cell)) open.push(cell);
    } else if (!state[cell]) {
      if (near[cell]!.some((one) => state[one] === 1)) {
        if (mines[cell]) edge.push(cell);
      } else if (!mines[cell]) inside.push(cell);
    }
  }
  const from = edge.length ? rng.pick(edge) : mines.findIndex((mine, cell) => mine && !state[cell]);
  const change = (cell: number, by: 1 | -1) => {
    mines[cell]! += by;
    for (const one of near[cell]!) {
      if (state[one] !== 1) continue;
      need[one]! += by;
      waiting.push(one);
    }
  };
  // Best among the squares nobody has reached. Else on an open one, which is then found already.
  const into = inside.length > 0 || open.length === 0;
  const to = into ? (inside.length ? rng.pick(inside) : from) : rng.pick(open);
  change(from, -1);
  if (into) return change(to, 1);
  mines[to] = 1;
  state[to] = 2;
  work.unfound--;
  left[to] = need[to] = 0;
  for (const one of near[to]!) if (state[one] === 1) waiting.push(one);
}

// ---------- what a player can tell ----------

/** Why a hint says so. `by` are the numbers that tell it. */
export interface Why {
  /** One number, two together, all numbers of an edge, how many mines are left, a flag that is wrong, or only a good chance. */
  kind: 'one' | 'two' | 'edge' | 'count' | 'flag' | 'chance';
  by: number[];
  /** Of 100 squares like this one, so many have a mine: with 'chance'. */
  risk?: number;
}
export interface Told {
  at: number;
  mine: boolean;
  why: Why;
  /** The mines that it takes to see this. */
  from: number[];
}

interface Sight {
  near: Near;
  cells: number[];
  /** 0 not known, 1 safe, 2 a mine. */
  state: number[];
}
const unknown = ({ near, cells, state }: Sight, of: number) => near[of]!.filter((cell) => cells[cell]! < 0 && !state[cell]);
const found = ({ near, state }: Sight, of: number) => near[of]!.filter((cell) => state[cell] === 2);

/**
 * All that can be told from the numbers in sight, the plainest first. Flags count
 * for nothing: they may be wrong. `deep` 1 takes one number at a time, 2 two
 * together and the count of mines as well.
 */
export function told(near: Near, cells: number[], count: number, deep: 1 | 2): { told: Told[]; state: number[] } {
  const sight: Sight = { near, cells, state: cells.map((cell) => (cell === HIT ? 2 : 0)) };
  const { state } = sight;
  const out: Told[] = [];
  const say = (list: number[], mine: boolean, why: Why, from: number[]) => {
    for (const at of list) {
      if (state[at]) continue;
      state[at] = mine ? 2 : 1;
      out.push({ at, mine, why, from });
    }
    return list.length > 0;
  };
  const numbers = cells.flatMap((number, cell) => (number >= 0 && unknown(sight, cell).length ? [cell] : []));
  const one = () => {
    let some = false;
    for (const cell of numbers) {
      const open = unknown(sight, cell);
      const from = found(sight, cell);
      const need = cells[cell]! - from.length;
      if (open.length && (need === 0 || need === open.length)) some = say(open, need > 0, { kind: 'one', by: [cell] }, from);
    }
    return some;
  };
  const two = () => {
    for (const a of numbers) {
      const mine = unknown(sight, a);
      if (!mine.length) continue;
      const others = new Set(mine.flatMap((cell) => near[cell]!.filter((b) => b !== a && cells[b]! >= 0)));
      for (const b of others) {
        const own = mine.filter((cell) => !near[b]!.includes(cell));
        const fa = found(sight, a), fb = found(sight, b);
        if (cells[a]! - fa.length - cells[b]! + fb.length !== own.length) continue;
        const theirs = unknown(sight, b).filter((cell) => !mine.includes(cell));
        const from = [...new Set([...fa, ...fb])];
        const why: Why = { kind: 'two', by: [a, b] };
        const more = say(theirs, false, why, from);
        if (say(own, true, why, from) || more) return true;
      }
    }
    return false;
  };
  const rest = () => {
    const mines = state.flatMap((is, cell) => (is === 2 ? [cell] : []));
    const open = cells.flatMap((cell, at) => (cell < 0 && !state[at] ? [at] : []));
    const need = count - mines.length;
    return open.length > 0 && (need === 0 || need === open.length) && say(open, need > 0, { kind: 'count', by: [] }, mines);
  };
  while (one() || (deep > 1 && (two() || rest())));
  return { told: out, state };
}

/** Squares not known that hang together through the numbers they share, and every way to lay mines in them. */
export interface Edge {
  cells: number[];
  numbers: number[];
}
export function edges(near: Near, cells: number[], state: number[]): Edge[] {
  const sight = { near, cells, state };
  const seen = new Set<number>();
  const out: Edge[] = [];
  for (let first = 0; first < cells.length; first++) {
    if (cells[first]! < 0 || seen.has(first) || !unknown(sight, first).length) continue;
    const edge: Edge = { cells: [], numbers: [first] };
    seen.add(first);
    for (let k = 0; k < edge.numbers.length; k++) {
      for (const cell of unknown(sight, edge.numbers[k]!)) {
        if (edge.cells.includes(cell)) continue;
        edge.cells.push(cell);
        for (const one of near[cell]!) {
          if (cells[one]! < 0 || seen.has(one)) continue;
          seen.add(one);
          edge.numbers.push(one);
        }
      }
    }
    out.push(edge);
  }
  return out;
}

/** Goes through every way to lay mines in an edge that fits its numbers. False when it gave up: more than `most` steps. */
export function layouts(near: Near, cells: number[], state: number[], edge: Edge, most: number, each: (mines: Uint8Array, count: number) => void): boolean {
  const place = new Map(edge.cells.map((cell, n) => [cell, n]));
  const need = edge.numbers.map((of) => cells[of]! - found({ near, cells, state }, of).length);
  const left = edge.numbers.map(() => 0);
  const touches: number[][] = edge.cells.map(() => []);
  edge.numbers.forEach((of, n) => {
    for (const cell of near[of]!) {
      const at = place.get(cell);
      if (at === undefined) continue;
      touches[at]!.push(n);
      left[n]!++;
    }
  });
  const mines = new Uint8Array(edge.cells.length);
  let steps = 0;
  const go = (at: number, count: number): boolean => {
    if (at === mines.length) {
      each(mines, count);
      return true;
    }
    if (++steps > most) return false;
    for (const mine of [0, 1]) {
      let fits = true;
      for (const n of touches[at]!) {
        need[n]! -= mine;
        left[n]!--;
        if (need[n]! < 0 || need[n]! > left[n]!) fits = false;
      }
      mines[at] = mine;
      const on = !fits || go(at + 1, count + mine);
      for (const n of touches[at]!) {
        need[n]! += mine;
        left[n]!++;
      }
      if (!on) return false;
    }
    return true;
  };
  return go(0, 0);
}

/** Steps for all the edges of one field together. */
const STEPS = 60_000;
/** The number of ways, times each other: how two groups of squares share their mines out. */
const both = (a: number[], b: number[]): number[] => {
  const out = Array<number>(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => x && b.forEach((y, j) => (out[i + j]! += x * y)));
  return out;
};

/**
 * How likely a mine is in each square that is not known, of 1; and the edges it
 * was told from. Every way to lay the mines that are left counts the same.
 */
export function chances(near: Near, cells: number[], count: number, state: number[]): { risk: Map<number, number>; edges: Edge[] } {
  const all = edges(near, cells, state).sort((a, b) => a.cells.length - b.cells.length);
  const risk = new Map<number, number>();
  let steps = STEPS;
  /** By how many mines it takes: in how many ways, and in how many of them each square has one. */
  const ways: { edge: Edge; all: number[]; with: number[][] }[] = [];
  const skipped = new Set<number>();
  for (const edge of all) {
    const one = { edge, all: Array<number>(edge.cells.length + 1).fill(0), with: edge.cells.map(() => Array<number>(edge.cells.length + 1).fill(0)) };
    const most = Math.min(steps, STEPS >> 1);
    const whole = layouts(near, cells, state, edge, most, (mines, n) => {
      one.all[n]!++;
      for (let k = 0; k < mines.length; k++) if (mines[k]) one.with[k]![n]!++;
    });
    if (whole) ways.push(one);
    else {
      steps -= most;
      for (const cell of edge.cells) skipped.add(cell);
    }
  }
  const near_ = new Set(all.flatMap((edge) => edge.cells));
  const far = cells.flatMap((cell, at) => (cell < 0 && !state[at] && (!near_.has(at) || skipped.has(at)) ? [at] : []));
  const need = count - state.filter((is) => is === 2).length;
  /** In how many ways so many mines lie in the far squares. */
  const free = [1];
  for (let n = 0; n < far.length && n < need; n++) free.push((free[n]! * (far.length - n)) / (n + 1));
  const total = (list: number[]) => list.reduce((sum, times, n) => sum + times * (free[need - n] ?? 0), 0);
  const before: number[][] = [[1]];
  for (const one of ways) before.push(both(before.at(-1)!, one.all));
  const every = total(before.at(-1)!);
  if (!every) return { risk, edges: all };
  let after = [1];
  for (let n = ways.length - 1; n >= 0; n--) {
    const others = both(before[n]!, after);
    ways[n]!.edge.cells.forEach((cell, k) => risk.set(cell, total(both(others, ways[n]!.with[k]!)) / every));
    after = both(after, ways[n]!.all);
  }
  if (far.length) {
    const mines = before.at(-1)!.reduce((sum, times, n) => sum + times * (free[need - n] ?? 0) * (need - n), 0) / every;
    for (const cell of far) risk.set(cell, mines / far.length);
  }
  return { risk, edges: all };
}
