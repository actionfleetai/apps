// The reasoning of sudoku: which cells belong together, and how a person finds
// the next digit without guessing. Puzzles are made, graded, played by the
// computer and explained by this one piece of reasoning. A puzzle that gives
// way to it has one answer, so nothing here ever tries a digit to see.
import type { Rng } from '../../kit/rules/index.ts';
import { BANK } from './bank.ts';

export type AreaKind = 'row' | 'column' | 'box' | 'diagonal' | 'window';
export type Extra = 'none' | 'diagonals' | 'windows';
export type Level = 'easy' | 'medium' | 'hard' | 'expert';
/** Where the clues are: a pattern that is the same turned half round, or anywhere. */
export type Clues = 'even' | 'any';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard', 'expert'];

export interface Area {
  kind: AreaKind;
  cells: number[];
}
export interface Shape {
  size: number;
  /** Everything that holds each digit once. */
  areas: Area[];
  /** Which box each cell is in. */
  boxes: number[];
  /** Areas besides rows, columns and boxes. */
  extras: number[][];
  /** By cell: every other cell that may not hold the same digit. */
  peers: number[][];
  /** The same, to look up: `sees[one][other]`. */
  sees: boolean[][];
}
/** How many cells a box is across and down. */
const BOX: Record<number, [number, number]> = { 4: [2, 2], 6: [3, 2], 9: [3, 3] };

const shapes = new Map<string, Shape>();
export function shapeOf(size: number, extra: Extra): Shape {
  const known = shapes.get(`${size} ${extra}`);
  if (known) return known;
  const [wide, high] = BOX[size]!;
  const upTo = (n: number) => Array.from({ length: n }, (_, k) => k);
  const all = upTo(size * size);
  const row = (at: number) => (at / size) | 0;
  const boxes = all.map((at) => ((row(at) / high) | 0) * (size / wide) + (((at % size) / wide) | 0));
  const more: Area[] =
    extra === 'diagonals' ? [{ kind: 'diagonal', cells: upTo(size).map((n) => n * (size + 1)) }, { kind: 'diagonal', cells: upTo(size).map((n) => (n + 1) * (size - 1)) }]
    : extra === 'windows' ? [10, 14, 46, 50].map((from): Area => ({ kind: 'window', cells: upTo(9).map((n) => from + ((n / 3) | 0) * 9 + (n % 3)) }))
    : [];
  const areas: Area[] = [
    ...upTo(size).map((n): Area => ({ kind: 'box', cells: all.filter((at) => boxes[at] === n) })),
    ...more,
    ...upTo(size).map((n): Area => ({ kind: 'row', cells: all.filter((at) => row(at) === n) })),
    ...upTo(size).map((n): Area => ({ kind: 'column', cells: all.filter((at) => at % size === n) })),
  ];
  const peers = all.map((at) => [...new Set(areas.filter((area) => area.cells.includes(at)).flatMap((area) => area.cells))].filter((other) => other !== at).sort((a, b) => a - b));
  const shape = { size, areas, boxes, extras: more.map((area) => area.cells), peers, sees: peers.map((near) => all.map((at) => near.includes(at))) };
  shapes.set(`${size} ${extra}`, shape);
  return shape;
}

// ---------- digits as bits: 1 is bit 0 ----------

export const bit = (digit: number): number => 1 << (digit - 1);
const digitOf = (one: number): number => 32 - Math.clz32(one);
const count = (bits: number): number => {
  let n = 0;
  for (let left = bits; left; left &= left - 1) n++;
  return n;
};

/** The digits that no other cell in the same row, column or box holds yet, by cell; 0 where one stands. */
export function openIn(shape: Shape, cells: readonly number[]): number[] {
  const every = (1 << shape.size) - 1;
  return cells.map((digit, at) => {
    if (digit) return 0;
    let taken = 0;
    for (const peer of shape.peers[at]!) if (cells[peer]) taken |= bit(cells[peer]!);
    return every & ~taken;
  });
}

// ---------- one step ----------

/** What rules out digits: `locked` is a digit that must be in the marked cells, wherever it goes. */
export type Rule = 'locked' | 'pair' | 'triple' | 'cross' | 'wing' | 'chain';
export interface Step {
  at: number;
  digit: number;
  /** The area with one place left for the digit, or 'cell' for a cell with one digit left. */
  kind: AreaKind | 'cell';
  /** The cells of that area; for a cell, none. */
  area: number[];
  /** The last empty cell of its area. */
  last: boolean;
  /** What had to be ruled out first, and the cells that show it. */
  rule: Rule | null;
  by: number[];
  /** 1 to 4: the hardest thing to see on the way to it. */
  hard: number;
}

/** Areas whose cells lie together, so that one look takes them in. */
const near = (kind: AreaKind): boolean => kind === 'box' || kind === 'window';
/** A digit with one place left in some area: in a box if there is one, for that is seen first. */
function place({ areas }: Shape, open: number[], most: number): Step | null {
  let best: Step | null = null;
  for (const { kind, cells } of areas) {
    let once = 0, twice = 0, left = 0;
    for (const at of cells) {
      if (open[at]) left++;
      twice |= once & open[at]!;
      once |= open[at]!;
    }
    const only = once & ~twice;
    const hard = near(kind) || left === 1 ? 1 : 2;
    if (!only || hard > most || (best && hard >= best.hard)) continue;
    const one = only & -only;
    best = { at: cells.find((at) => open[at]! & one)!, digit: digitOf(one), kind, area: cells, last: left === 1, rule: null, by: [], hard };
    if (hard === 1) return best;
  }
  return best;
}
/** A cell with one digit left. */
function lone(open: number[]): Step | null {
  const at = open.findIndex((bits) => bits && !(bits & (bits - 1)));
  return at < 0 ? null : { at, digit: digitOf(open[at]!), kind: 'cell', area: [], last: false, rule: null, by: [], hard: 2 };
}

interface Found {
  rule: Rule;
  by: number[];
}
/** Takes digits out of cells; false if none was there. */
function strike(open: number[], cells: readonly number[], bits: number): boolean {
  let any = false;
  for (const at of cells) {
    if (!(open[at]! & bits)) continue;
    open[at]! &= ~bits;
    any = true;
  }
  return any;
}
/** What to do with digits that are ruled out in these cells. False if that was of no use: then the looking goes on. */
type Out = (cells: readonly number[], bits: number) => boolean;
/** The cells open to this digit that see all of these. */
const seenBy = ({ peers, sees }: Shape, open: number[], by: readonly number[], one: number): number[] => peers[by[0]!]!.filter((at) => open[at]! & one && by.every((cell, k) => !k || sees[cell]![at]));

/** `n` of these sets that between them have only `n` members: calls `found` until it says yes. */
function closed(sets: readonly number[], n: number, found: (picked: number[], union: number) => boolean): boolean {
  const small: number[] = [];
  for (let k = 0; k < sets.length; k++) if (sets[k] && count(sets[k]!) <= n) small.push(k);
  const go = (from: number, picked: number[], union: number): boolean => {
    if (picked.length === n) return found(picked, union);
    for (let k = from; k <= small.length - n + picked.length; k++) {
      const next = union | sets[small[k]!]!;
      if (count(next) <= n && go(k + 1, [...picked, small[k]!], next)) return true;
    }
    return false;
  };
  return small.length >= n && go(0, [], 0);
}
/** Where each digit can still go, as bits of the place in `cells`. */
function places(open: number[], cells: readonly number[]): number[] {
  const where: number[] = Array(cells.length).fill(0);
  for (let k = 0; k < cells.length; k++) for (let left = open[cells[k]!]!; left; left &= left - 1) where[digitOf(left & -left) - 1]! |= 1 << k;
  return where;
}

/** The digits with two places in an area, and those with two or three. */
function few(open: number[], cells: readonly number[]): [number, number] {
  let one = 0, two = 0, three = 0, four = 0;
  for (const at of cells) {
    const bits = open[at]!;
    four |= three & bits;
    three |= two & bits;
    two |= one & bits;
    one |= bits;
  }
  return [two & ~three, two & ~four];
}
/** Every place for a digit in one area sees the same other cell: it cannot go there. */
function locked(shape: Shape, open: number[], out: Out): Found | null {
  for (const { cells } of shape.areas) {
    for (let left = few(open, cells)[1]; left; left &= left - 1) {
      const one = left & -left;
      const by = cells.filter((at) => open[at]! & one);
      if (out(seenBy(shape, open, by, one), one)) return { rule: 'locked', by };
    }
  }
  return null;
}
/** Two or three cells that share as many digits, or digits that share as many cells. */
function group(shape: Shape, open: number[], out: Out, n: 2 | 3): Found | null {
  const rule = n === 2 ? 'pair' : 'triple';
  let by: number[] = [];
  for (const { cells } of shape.areas) {
    const plain = closed(cells.map((at) => open[at]!), n, (picked, digits) => {
      by = picked.map((k) => cells[k]!);
      return out(cells.filter((at) => !by.includes(at)), digits);
    });
    if (plain) return { rule, by };
    const hidden = closed(places(open, cells), n, (picked, where) => {
      by = cells.filter((_, k) => where & (1 << k));
      return out(by, ~picked.reduce((bits, d) => bits | (1 << d), 0));
    });
    if (hidden) return { rule, by };
  }
  return null;
}
/** A digit whose two places in one row are in the same columns as in another, or the other way round. */
function cross({ size }: Shape, open: number[], out: Out): Found | null {
  for (const [down, across] of [[size, 1], [1, size]] as const) {
    for (let one = 1; one < 1 << size; one <<= 1) {
      const lines: number[] = Array(size).fill(0);
      for (let line = 0; line < size; line++) for (let k = 0; k < size; k++) if (open[line * down + k * across]! & one) lines[line]! |= 1 << k;
      for (let line = 1; line < size; line++) {
        const twin = lines.indexOf(lines[line]!);
        if (twin === line || count(lines[line]!) !== 2) continue;
        const [left, right] = [digitOf(lines[line]! & -lines[line]!) - 1, digitOf(lines[line]!) - 1];
        const rest = lines.flatMap((_, k) => (k === line || k === twin ? [] : [k * down + left * across, k * down + right * across]));
        if (out(rest, one)) return { rule: 'cross', by: [twin, line].flatMap((k) => [k * down + left * across, k * down + right * across]) };
      }
    }
  }
  return null;
}
/** A cell of two digits sees two more of two: whichever it is, one of them holds the third digit. */
function wing(shape: Shape, open: number[], out: Out): Found | null {
  for (let hub = 0; hub < open.length; hub++) {
    if (count(open[hub]!) !== 2) continue;
    const near = shape.peers[hub]!.filter((at) => count(open[at]!) === 2 && count(open[at]! & open[hub]!) === 1);
    for (const one of near) {
      for (const two of near) {
        const third = open[one]! & open[two]!;
        if (two > one && third === (open[one]! | open[two]!) - open[hub]! && out(seenBy(shape, open, [one, two], third), third)) return { rule: 'wing', by: [hub, one, two] };
      }
    }
  }
  return null;
}

/** Two areas with two places each for a digit, joined where one place sees the other: it is at one of the far ends. */
function chain(shape: Shape, open: number[], out: Out): Found | null {
  const all: number[][][] = Array.from({ length: shape.size }, () => []);
  for (const { cells } of shape.areas) {
    for (let left = few(open, cells)[0]; left; left &= left - 1) {
      const [from, to] = cells.filter((at) => open[at]! & left & -left);
      all[digitOf(left & -left) - 1]!.push([from!, to!], [to!, from!]);
    }
  }
  for (const [d, links] of all.entries()) {
    for (const [end, near] of links) {
      for (const [joint, far] of links) {
        if (far! > end! && near !== joint && near !== far && joint !== end && shape.sees[near!]![joint!] && out(seenBy(shape, open, [end!, far!], 1 << d), 1 << d)) return { rule: 'chain', by: [end!, near!, joint!, far!] };
      }
    }
  }
  return null;
}

const HARDER: readonly (readonly [number, (shape: Shape, open: number[], out: Out) => Found | null])[] = [
  [3, locked], [3, (shape, open, out) => group(shape, open, out, 2)], [3, (shape, open, out) => group(shape, open, out, 3)],
  [4, cross], [4, wing], [4, chain],
];

/** The next digit that reasoning finds, the easiest first. Rules digits out of `open` on the way. */
export function step(shape: Shape, open: number[], most = 4): Step | null {
  let by: Found | null = null;
  let hard = 0;
  for (;;) {
    const found = place(shape, open, most) ?? (most > 1 ? lone(open) : null);
    if (found) return by ? { ...found, ...by, hard } : found;
    by = null;
    for (const [level, look] of HARDER) {
      if (level > most) return null;
      by = look(shape, open, (cells, bits) => strike(open, cells, bits));
      if (!by) continue;
      hard = Math.max(hard, level);
      break;
    }
    if (!by) return null;
  }
}

/**
 * A next digit to show someone. `step` may rule out one thing after another
 * before it gets there; this looks for the one thing that is enough by itself,
 * no harder than that. `more` when there is none.
 */
export function show(shape: Shape, cells: readonly number[]): Step & { more?: true } | null {
  const open = openIn(shape, cells);
  const next = step(shape, [...open]);
  if (!next?.rule) return next;
  for (const [hard, look] of HARDER) {
    if (hard > next.hard) break;
    let left: Step | null = null;
    const by = look(shape, open, (at, bits) => {
      const now = [...open];
      left = strike(now, at, bits) ? (place(shape, now, 4) ?? lone(now)) : null;
      return left !== null;
    });
    if (by) return { ...left!, ...by, hard };
  }
  return { ...next, more: true };
}
function put(shape: Shape, cells: number[], open: number[], { at, digit }: { at: number; digit: number }): void {
  cells[at] = digit;
  open[at] = 0;
  strike(open, shape.peers[at]!, bit(digit));
}

/**
 * Fills the board by reasoning no harder than `most`. `hard` is the hardest it
 * took, 0 if that was not enough. With `until`, it stops once those are filled.
 */
export function solve(shape: Shape, from: readonly number[], most = 4, until: readonly number[] | null = null): { cells: number[]; hard: number } {
  const cells = [...from];
  const open = openIn(shape, cells);
  let hard = 1;
  for (let left = cells.filter((digit) => !digit).length; left; left--) {
    const next = step(shape, open, most);
    if (!next) return { cells, hard: 0 };
    hard = Math.max(hard, next.hard);
    put(shape, cells, open, next);
    if (until?.every((at) => cells[at])) break;
  }
  return { cells, hard };
}

// ---------- making one ----------

/** A full board. A start that leads into a thicket is given up for another. */
function fill(shape: Shape, rng: Rng): number[] {
  const none: number[] = Array(shape.size ** 2).fill(0);
  const every = openIn(shape, none);
  let budget = 0;
  const go = (cells: number[], open: number[]): number[] | null => {
    for (let next = step(shape, open, 2); next; next = step(shape, open, 2)) put(shape, cells, open, next);
    let at = -1, least = 99;
    for (let k = 0; k < cells.length; k++) {
      if (!cells[k] && count(open[k]!) < least) [at, least] = [k, count(open[k]!)];
    }
    if (at < 0) return cells;
    for (const digit of rng.shuffle(Array.from({ length: shape.size }, (_, d) => d + 1).filter((d) => open[at]! & bit(d)))) {
      if (--budget < 0) return null;
      const now = [...cells], left = [...open];
      put(shape, now, left, { at, digit });
      const full = go(now, left);
      if (full) return full;
    }
    return null;
  };
  for (;;) {
    budget = 60;
    const full = go([...none], [...every]);
    if (full) return full;
  }
}

/** Clues left on the board at most, by size and level: fewer makes it longer, not harder. */
const CLUES: Record<number, readonly number[]> = { 4: [7, 6, 5, 5], 6: [16, 14, 12, 12], 9: [38, 32, 28, 27] };

export interface Made {
  givens: number[];
  answer: number[];
  level: Level;
}
/**
 * Lifts clues from full boards, in pairs if the pattern is to be even, for as
 * long as what is left gives way to reasoning of just this level.
 */
export function dig(shape: Shape, level: Level, clues: Clues, rng: Rng): Made {
  const cells = shape.size ** 2;
  const most = LEVELS.indexOf(level) + 1;
  let best: Made & { hard: number } | null = null;
  // A few boards never come to need this level. After so many, the hardest will do.
  for (let n = 0; n < 60 && best?.hard !== most; n++) {
    const answer = fill(shape, rng);
    const givens = [...answer];
    let left = cells;
    for (const at of rng.shuffle(answer.map((_, k) => k).filter((k) => clues === 'any' || k * 2 < cells))) {
      const twin = cells - 1 - at;
      const lift = clues === 'any' || twin === at ? [at] : [at, twin];
      for (const one of lift) givens[one] = 0;
      // Once these are back, it is the board before, which gave way.
      if (solve(shape, givens, most, lift).hard) left -= lift.length;
      else for (const one of lift) givens[one] = answer[one]!;
      if (left <= CLUES[shape.size]![most - 1]! && solve(shape, givens, most).hard === most) break;
    }
    const { hard } = solve(shape, givens, most);
    if (!best || hard > best.hard) best = { givens, answer, level: LEVELS[hard - 1]!, hard };
  }
  return { givens: best!.givens, answer: best!.answer, level: best!.level };
}

/** The same puzzle to look at it in another way: no line leaves its band, so every step still works. */
export function stir(givens: readonly number[], extra: Extra, clues: Clues, rng: Rng): number[] {
  const digits = [0, ...rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])];
  const lines = (): number[] => {
    const band = (from: number) => rng.shuffle([from, from + 1, from + 2]);
    if (clues === 'any' && extra === 'none') return rng.shuffle([band(0), band(3), band(6)]).flat();
    // What is done at one end is done at the other, or an even pattern would not stay even, nor a diagonal straight.
    const first = band(0);
    const middle = rng.chance(1, 2) ? [3, 4, 5] : [5, 4, 3];
    const all = [...first, ...middle, ...first.map((line) => 8 - line).reverse()];
    return rng.chance(1, 2) ? all : all.reverse();
  };
  const rows = lines();
  const columns = extra === 'none' ? lines() : rows;
  const turned = rng.chance(1, 2);
  return givens.map((_, at) => {
    const [row, column] = [rows[(at / 9) | 0]!, columns[at % 9]!];
    return digits[givens[turned ? column * 9 + row : row * 9 + column]!]!;
  });
}

/** A puzzle that takes reasoning of just this level. */
export function make(size: number, extra: Extra, level: Level, clues: Clues, rng: Rng): Made {
  const shape = shapeOf(size, extra);
  const kept = size === 9 && (BANK[`${extra} ${level}`] ?? BANK[`${extra} ${level} ${clues}`]);
  if (!kept) return dig(shape, level, clues, rng);
  const givens = stir([...rng.pick(kept)].map((one) => Number(one) || 0), extra, clues, rng);
  return { givens, answer: solve(shape, givens).cells, level };
}
