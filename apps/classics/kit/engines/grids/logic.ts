// The reasoning of number grids: which digits a cell can still hold, and how a
// person finds the next one without guessing. Puzzles are made, graded, played
// by the computer and explained by this one piece of reasoning. A puzzle that
// gives way to it has exactly one answer.
import type { Rng } from '../../rules/random.ts';

/** 1 easy, 2 medium, 3 hard: how much there is to see in a step. */
export type Hard = 1 | 2 | 3;
/** A place that holds no digit, such as a clue in the middle of the board. */
export const WALL = -1;

/** Cells that hold no digit twice. If there are as many cells as digits, each digit is in one of them. */
export interface Area {
  /** What players call it: "row". */
  kind: string;
  cells: number[];
}
/** What a clue says about its cells: a sum, a sign, a cage. */
export interface Law {
  /** Its name, by which the view explains a hint. */
  rule: string;
  hard: Hard;
  cells: number[];
  /** The cells of the clue itself, where the law speaks of others too: by them a hint knows two laws of one clue. */
  own?: number[];
  /** The digits each of its cells can still hold, as bits; a digit that stands is one bit. Never more than it was given. */
  narrow(open: readonly number[]): readonly number[];
}
export interface Field {
  /** Digits are 1 to `top`. */
  top: number;
  size: number;
  areas: Area[];
  laws: Law[];
  /** By cell: every other cell that may not hold the same digit. */
  peers: number[][];
}
export function fieldOf(top: number, size: number, areas: Area[], laws: Law[]): Field {
  const peers = Array.from({ length: size }, () => new Set<number>());
  for (const { cells } of areas) for (const at of cells) for (const other of cells) if (other !== at) peers[at]!.add(other);
  return { top, size, areas, laws, peers: peers.map((near) => [...near]) };
}
/** The rows and the columns of a square board. */
export function lines(size: number): Area[] {
  const upTo = Array.from({ length: size }, (_, n) => n);
  return [
    ...upTo.map((row) => ({ kind: 'row', cells: upTo.map((col) => row * size + col) })),
    ...upTo.map((col) => ({ kind: 'column', cells: upTo.map((row) => row * size + col) })),
  ];
}

/** A cell in words: "row 4, column 3". Rows and columns of walls before the first cell do not count. */
export function placeName(givens: readonly number[], cols: number, at: number): string {
  const row = (cell: number) => (cell / cols) | 0, col = (cell: number) => cell % cols;
  const real = givens.flatMap((digit, cell) => (digit === WALL ? [] : [cell]));
  return `row ${row(at) - Math.min(...real.map(row)) + 1}, column ${col(at) - Math.min(...real.map(col)) + 1}`;
}

// ---------- digits as bits: 1 is bit 0 ----------

export const bit = (digit: number): number => 1 << (digit - 1);
/** The highest digit of these, 0 for none. */
export const highest = (bits: number): number => 32 - Math.clz32(bits);
export const lowest = (bits: number): number => highest(bits & -bits);
export const single = (bits: number): boolean => bits !== 0 && (bits & (bits - 1)) === 0;
export const count = (bits: number): number => {
  let n = 0;
  for (let left = bits; left; left &= left - 1) n++;
  return n;
};
export const digitsOf = (bits: number): number[] => {
  const digits: number[] = [];
  for (let left = bits; left; left &= left - 1) digits.push(lowest(left));
  return digits;
};

/** By how many cells are filled and by the digits in them: the counts there can be, as bits. */
const ways = Array.from({ length: 11 }, () => new Int32Array(1024));
const right = Array.from({ length: 11 }, () => new Int32Array(1024));
/**
 * For a law over cells that hold no digit twice: the digits of every way to
 * fill them. `step` counts something along the way, such as towers seen, up to
 * 30, or -1 where a digit cannot come next; `ends` says whether a full line is right, by the digits in it and that count.
 */
export function across(open: readonly number[], ends: (used: number, seen: number) => boolean, step?: (seen: number, used: number, digit: number) => number): number[] {
  const next = (used: number, seen: number, one: number): number => {
    const then = step ? step(lowest(seen) - 1, used, highest(one)) : 0;
    return then < 0 ? 0 : 1 << then;
  };
  const kept: number[] = Array(open.length).fill(0);
  const met: number[][] = [[0]];
  ways[0]![0] = 1;
  open.forEach((bits, k) => {
    const [from, to, list]: [Int32Array, Int32Array, number[]] = [ways[k]!, ways[k + 1]!, []];
    for (const used of met[k]!) {
      for (let left = bits & ~used; left; left &= left - 1) {
        const one = left & -left;
        const known = to[used | one]!;
        for (let seen = from[used]!; seen; seen &= seen - 1) to[used | one]! |= next(used, seen, one);
        if (!known && to[used | one]) list.push(used | one);
      }
    }
    met.push(list);
  });
  const last = open.length;
  for (const used of met[last]!) for (let seen = ways[last]![used]!; seen; seen &= seen - 1) if (ends(used, lowest(seen) - 1)) right[last]![used]! |= seen & -seen;
  for (let k = last - 1; k >= 0; k--) {
    for (const used of met[k]!) {
      for (let left = open[k]! & ~used; left; left &= left - 1) {
        const one = left & -left;
        if (!right[k + 1]![used | one]) continue;
        for (let seen = ways[k]![used]!; seen; seen &= seen - 1) {
          if (!(right[k + 1]![used | one]! & next(used, seen, one))) continue;
          kept[k]! |= one;
          right[k]![used]! |= seen & -seen;
        }
      }
    }
  }
  met.forEach((list, k) => {
    for (const used of list) ways[k]![used] = right[k]![used] = 0;
  });
  return kept;
}

// ---------- what can be seen ----------

/** The digits each cell can hold beside those that stand already. A digit that stands is itself; a wall is 0. */
export function openIn({ top, peers }: Field, cells: readonly number[]): number[] {
  const every = (1 << top) - 1;
  return cells.map((digit, at) => {
    if (digit) return digit === WALL ? 0 : bit(digit);
    let taken = 0;
    for (const peer of peers[at]!) if (cells[peer]! > 0) taken |= bit(cells[peer]!);
    return every & ~taken;
  });
}
/** Those that each clue leaves too, taken by itself: what a player would note down. */
export function notesIn(field: Field, cells: readonly number[]): number[] {
  const open = openIn(field, cells);
  const notes = [...open];
  for (const { hard, cells: own, narrow } of field.laws) {
    if (hard === 1) narrow(own.map((at) => open[at]!)).forEach((bits, k) => (notes[own[k]!]! &= bits));
  }
  return notes.map((bits, at) => (cells[at] ? 0 : bits));
}

/** What ruled digits out, and the cells that show it. */
interface Seen {
  rule: string;
  by: number[];
}
function strike(open: number[], cells: readonly number[], bits: number): boolean {
  let any = false;
  for (const at of cells) {
    if (!(open[at]! & bits)) continue;
    open[at]! &= ~bits;
    any = true;
  }
  return any;
}
function use({ rule, cells, narrow }: Law, open: number[]): Seen | null {
  const left = narrow(cells.map((at) => open[at]!));
  let any = false;
  cells.forEach((at, k) => {
    any ||= left[k] !== open[at];
    open[at] = left[k]!;
  });
  return any ? { rule, by: cells } : null;
}
/** `n` cells that share `n` digits, or, where every digit has its place, `n` digits that share `n` cells. */
function group({ top, areas }: Field, open: number[], n: 2 | 3): Seen | null {
  const rule = n === 2 ? 'pair' : 'triple';
  for (const { cells } of areas) {
    const free = cells.filter((at) => !single(open[at]!));
    if (free.length <= n) continue;
    const few = free.filter((at) => count(open[at]!) <= n);
    for (const picked of picks(few, n)) {
      const digits = picked.reduce((bits, at) => bits | open[at]!, 0);
      if (count(digits) === n && strike(open, free.filter((at) => !picked.includes(at)), digits)) return { rule, by: picked };
    }
    if (cells.length < top) continue;
    const homes = Array.from({ length: top }, (_, d) => free.filter((at) => open[at]! & (1 << d)));
    const rare = homes.flatMap((home, d) => (home.length && home.length <= n ? [d] : []));
    for (const picked of picks(rare, n)) {
      const by = [...new Set(picked.flatMap((d) => homes[d]!))];
      if (by.length === n && strike(open, by, ~picked.reduce((bits, d) => bits | (1 << d), 0))) return { rule, by };
    }
  }
  return null;
}
function* picks(list: readonly number[], n: number, from = 0): Generator<number[]> {
  if (!n) return yield [];
  for (let k = from; k <= list.length - n; k++) for (const rest of picks(list, n - 1, k + 1)) yield [list[k]!, ...rest];
}

/** A digit that stands is in no other cell of its areas. */
function settle({ peers }: Field, open: number[]): boolean {
  let any = false;
  open.forEach((bits, at) => {
    if (single(bits) && strike(open, peers[at]!, bits)) any = true;
  });
  return any;
}
/** One thing that rules a digit out, the easiest first. */
function look(field: Field, open: number[], most: number): (Seen & { hard: Hard }) | null {
  for (let hard = 1 as Hard; hard <= most; hard++) {
    for (const law of field.laws) {
      const seen = law.hard === hard ? use(law, open) : null;
      if (seen) return { ...seen, hard };
    }
    const seen = hard > 1 ? group(field, open, hard as 2 | 3) : null;
    if (seen) return { ...seen, hard };
  }
  return null;
}
/** An empty cell that is the only place for a digit in an area where each has one. */
function place({ top, areas }: Field, open: readonly number[]): { at: number; digit: number; area: Area } | null {
  for (const area of areas) {
    if (area.cells.length < top) continue;
    let once = 0, twice = 0, stand = 0;
    for (const at of area.cells) {
      twice |= once & open[at]!;
      once |= open[at]!;
      if (single(open[at]!)) stand |= open[at]!;
    }
    const only = once & ~twice & ~stand;
    if (only) return { at: area.cells.find((at) => open[at]! & only & -only)!, digit: lowest(only), area };
  }
  return null;
}

/** Why a digit can be written now, for the page to show. */
export interface Why {
  /** The kind of area with one place left for the digit; 'cell' for a cell with one digit left; 'wrong' for one to clear. */
  kind: string;
  /** The cells of that area. */
  area: number[];
  /** What had to be ruled out first: the name of a law, 'pair' or 'triple'; and the cells that show it. */
  rule: string | null;
  by: number[];
  /** Another clue, where it takes the two together. From `because`, as is `after`. */
  also?: { rule: string; by: number[] };
  /** What else it takes, where clues by themselves are not enough: every note filled in, or a few steps more. */
  after?: 'notes' | 'steps';
}
export interface Step extends Why {
  at: number;
  digit: number;
  /** The hardest thing to see on the way. */
  hard: Hard;
}
/** The next digit that reasoning finds. */
export function step(field: Field, cells: readonly number[], most: Hard = 3): Step | null {
  const open = openIn(field, cells);
  let seen: Seen | null = null;
  let hard: Hard = 1;
  for (;;) {
    const at = open.findIndex((bits, k) => !cells[k] && single(bits));
    const found = at >= 0 ? { at, digit: lowest(open[at]!), kind: 'cell', area: [] } : place(field, open);
    if (found) {
      const { at, digit } = found;
      const area = 'kind' in found ? { kind: found.kind, area: found.area as number[] } : { kind: found.area.kind, area: found.area.cells };
      return { at, digit, ...area, rule: seen?.rule ?? null, by: seen?.by ?? [], hard };
    }
    const next = look(field, open, most);
    if (!next) return null;
    seen = next;
    if (next.hard > hard) hard = next.hard;
  }
}

/**
 * Why a step holds on the board as it stands. `step` names only what it saw
 * last; this names one clue that is enough, or two, or says what else it takes.
 */
export function because(field: Field, cells: readonly number[], { at, digit, kind, area, rule, by }: Step): Why {
  const why: Why = { kind, area, rule, by };
  if (!rule) return why;
  const open = openIn(field, cells);
  const bits = bit(digit);
  const places = kind === 'cell' ? [at] : area;
  /** What a clue rules out, taken by itself. */
  const out = ({ cells: own, narrow }: Law, from: readonly number[]): number[] => {
    const gone = from.map(() => 0);
    narrow(own.map((one) => from[one]!)).forEach((left, k) => (gone[own[k]!] = from[own[k]!]! & ~left));
    return gone;
  };
  const enough = (from: readonly number[], ...gone: number[][]): boolean => {
    const left = (one: number) => gone.reduce((bits, some) => bits & ~some[one]!, from[one]!);
    return kind === 'cell' ? left(at) === bits : area.every((one) => one === at || !(left(one) & bits));
  };
  const clues = field.laws
    .filter((law) => law.cells.some((one) => places.includes(one)))
    .sort((a, b) => a.hard - b.hard)
    .map((law) => ({ law, gone: out(law, open) }));
  const one = clues.find(({ gone }) => enough(open, gone));
  if (one) return { ...why, rule: one.law.rule, by: one.law.cells };
  // The same clue read in two ways is still one clue, and one comes before two.
  const clue = ({ own, cells }: Law) => (own ?? cells).join();
  for (const same of [true, false]) {
    for (const [k, { law, gone }] of clues.entries()) {
      const other = clues.slice(0, k).find((other) => (clue(other.law) === clue(law)) === same && enough(open, gone, other.gone))?.law;
      if (other && same) return { ...why, rule: law.rule, by: [...new Set([...other.cells, ...law.cells])] };
      if (other) return { ...why, rule: other.rule, by: other.cells, also: { rule: law.rule, by: law.cells } };
    }
  }
  const notes = notesIn(field, cells).map((bits, one) => (cells[one] ? open[one]! : bits));
  const noted = clues.find(({ law }) => enough(notes, out(law, notes)));
  return noted ? { ...why, rule: noted.law.rule, by: noted.law.cells, after: 'notes' } : { ...why, after: 'steps' };
}

/** Rules out all it can. Gives the hardest it took, or 0 when some cell has nothing left. */
function wear(field: Field, open: number[], walls: readonly boolean[], most: Hard): Hard | 0 {
  const { laws } = field;
  // A clue that said nothing new says nothing until one of its cells changes.
  const quiet: number[][] = [];
  const all = (level: Hard): boolean => {
    let any = false;
    laws.forEach((law, k) => {
      if (law.hard !== level || quiet[k]?.every((bits, n) => open[law.cells[n]!] === bits)) return;
      if (use(law, open)) any = true;
      else quiet[k] = law.cells.map((at) => open[at]!);
    });
    return any;
  };
  let hard: Hard = 1;
  for (;;) {
    let any = settle(field, open);
    for (let found = place(field, open); found; found = place(field, open)) {
      open[found.at] = bit(found.digit);
      settle(field, open);
      any = true;
    }
    if (open.some((bits, at) => !bits && !walls[at])) return 0;
    if (all(1) || any) continue;
    // Full: then every clue has to be content, also those not needed so far.
    if (open.every((bits, at) => single(bits) || walls[at])) return laws.some((law) => use(law, open)) ? 0 : hard;
    // All of one kind at a time, and back to the easy ones.
    for (let level = 2 as Hard; level <= most && !any; level++) {
      any = all(level) || !!group(field, open, level as 2 | 3);
      if (any && level > hard) hard = level;
    }
    if (!any) return hard;
  }
}

/** What reasoning no harder than `most` makes of a puzzle: `left` cells stay open, and `hard` is the hardest it took. */
export interface Solved {
  cells: number[];
  left: number[];
  hard: Hard;
}
/** null when there is no answer. A puzzle with nothing `left` has exactly one. */
export function solve(field: Field, givens: readonly number[], most: Hard = 3): Solved | null {
  const open = openIn(field, givens);
  const hard = wear(field, open, givens.map((digit) => digit === WALL), most);
  if (!hard) return null;
  const cells = open.map((bits, at) => (givens[at] === WALL ? WALL : single(bits) ? lowest(bits) : 0));
  return { cells, left: cells.flatMap((digit, at) => (digit ? [] : [at])), hard };
}
/** Whether it gives way to reasoning no harder than this. */
export const gives = (field: Field, givens: readonly number[], most: Hard): boolean => solve(field, givens, most)?.left.length === 0;

/** Tries digits, too: calls `found` with each answer until it says stop. `rng` takes them in any order. */
function search(field: Field, givens: readonly number[], found: (cells: number[]) => boolean, rng?: Rng, budget = Infinity): void {
  let tries = 0;
  const go = (cells: number[]): boolean => {
    if (++tries > budget) return true;
    const now = solve(field, cells, 1);
    if (!now) return false;
    if (!now.left.length) return found(now.cells);
    const open = openIn(field, now.cells);
    const at = now.left.reduce((best, one) => (count(open[one]!) < count(open[best]!) ? one : best));
    const digits = digitsOf(open[at]!);
    return (rng ? rng.shuffle(digits) : digits).some((digit) => go(now.cells.map((one, k) => (k === at ? digit : one))));
  };
  go([...givens]);
}
/** How many answers a puzzle has, up to `most`. For tests, and for makers whose puzzles do not all give way. */
export function answers(field: Field, givens: readonly number[], most = 2): number {
  let n = 0;
  search(field, givens, () => ++n >= most);
  return n;
}
/** A full board at random. */
export function fill(field: Field, givens: readonly number[], rng: Rng): number[] {
  for (let tries = 0; tries < 200; tries++) {
    let full: number[] | null = null;
    // A start that leads into a thicket is given up for another.
    search(field, givens, (cells) => (full = cells, true), rng, 200);
    if (full) return full;
  }
  throw new Error('fill: this board cannot be filled');
}
