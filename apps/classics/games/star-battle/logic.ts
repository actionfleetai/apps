// The reasoning of star battle: how a person finds the next star, or a cell
// that cannot hold one, without guessing. Boards are made, graded, played by
// the computer and explained by this one piece of reasoning.
import { div, gridOf, type Rng } from '../../kit/rules/index.ts';
import { BOARDS } from './boards.ts';

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

/** A board to solve. Areas are numbered: the rows, then the columns, then the regions. */
export interface Shape {
  size: number;
  /** Stars in every area. */
  stars: number;
  /** Which region each cell is in. */
  regions: readonly number[];
  areas: number[][];
  /** By cell: the cells that touch it, corners too. */
  near: number[][];
}

const nears = new Map<number, number[][]>();
function nearOf(size: number): number[][] {
  let near = nears.get(size);
  if (!near) {
    const grid = gridOf(size);
    near = Array.from({ length: size * size }, (_, at) => grid.near(at, true));
    nears.set(size, near);
  }
  return near;
}
export function shapeOf(size: number, stars: number, regions: readonly number[]): Shape {
  const areas: number[][] = Array.from({ length: size * 3 }, () => []);
  regions.forEach((region, at) => {
    areas[div(at, size)]!.push(at);
    areas[size + (at % size)]!.push(at);
    areas[size * 2 + region]!.push(at);
  });
  return { size, stars, regions, areas, near: nearOf(size) };
}
const areasOf = ({ size, regions }: Shape, at: number): number[] => [div(at, size), size + (at % size), size * 2 + regions[at]!];

// ---------- every answer, by trying ----------

const lines = new Map<string, number[]>();
/** Every way to put `stars` in a row of `size` without two of them touching, as bits. */
function linesOf(size: number, stars: number): number[] {
  const name = `${size} ${stars}`;
  let all = lines.get(name);
  if (!all) {
    all = [];
    for (let bits = 0; bits < 1 << size; bits++) {
      let count = 0;
      for (let left = bits; left; left &= left - 1) count++;
      if (count === stars && !(bits & (bits << 1))) all.push(bits);
    }
    lines.set(name, all);
  }
  return all;
}

/**
 * Ways to put the stars, each a list of cells: no more than `limit`. Without
 * regions, only rows and columns count. With `rng`, in a random order.
 */
export function answers(size: number, stars: number, regions: readonly number[] | null, limit: number, rng?: Rng): number[][] {
  const all = linesOf(size, stars);
  const found: number[][] = [];
  const columns = Array<number>(size).fill(0);
  const held = Array<number>(size).fill(0);
  // How many stars a region could still get from a row and those below it.
  const room = Array.from({ length: size + 1 }, () => Array<number>(size).fill(0));
  if (regions) {
    for (let row = size - 1; row >= 0; row--) {
      const count = Array<number>(size).fill(0);
      for (let col = 0; col < size; col++) count[regions[row * size + col]!]!++;
      for (let one = 0; one < size; one++) room[row]![one] = room[row + 1]![one]! + Math.min(stars, count[one]!);
    }
  }
  const chosen: number[] = [];
  const down = (row: number, above: number): void => {
    if (row === size) {
      found.push([...chosen]);
      return;
    }
    const barred = above | (above << 1) | (above >> 1);
    for (const bits of rng ? rng.shuffle([...all]) : all) {
      if (bits & barred) continue;
      const from = chosen.length;
      let fits = true;
      for (let col = 0; col < size; col++) {
        if (!(bits & (1 << col))) continue;
        const at = row * size + col;
        chosen.push(at);
        if (++columns[col]! > stars) fits = false;
        if (regions && ++held[regions[at]!]! > stars) fits = false;
      }
      for (let one = 0; fits && one < size; one++) {
        if (columns[one]! + size - 1 - row < stars || (regions && held[one]! + room[row + 1]![one]! < stars)) fits = false;
      }
      if (fits) down(row + 1, bits);
      while (chosen.length > from) {
        const at = chosen.pop()!;
        columns[at % size]!--;
        if (regions) held[regions[at]!]!--;
      }
      if (found.length >= limit) return;
    }
  };
  down(0, 0);
  return found;
}

// ---------- what is known ----------

export const OPEN = 0;
export const OUT = 1;
export const STAR = 2;

/** Rules out what the stars rule out: the cells round each, and the rest of an area that has all of its own. */
export function rest(shape: Shape, cells: number[]): number[] {
  for (let at = 0; at < cells.length; at++) if (cells[at] === STAR) for (const one of shape.near[at]!) if (cells[one] === OPEN) cells[one] = OUT;
  for (const area of shape.areas) {
    let count = 0;
    for (const at of area) if (cells[at] === STAR) count++;
    if (count >= shape.stars) for (const at of area) if (cells[at] === OPEN) cells[at] = OUT;
  }
  return cells;
}

export type Rule =
  /** An area has just enough places left. */
  | 'last'
  /** A star there would leave an area too little room. */
  | 'room'
  /** Some regions need all the stars of some rows or columns, or the other way round. */
  | 'band'
  /** A star there leads, one plain step after another, to an area with too little room. */
  | 'chain';
export interface Step {
  /** Stars to put, or cells to rule out. */
  as: typeof OUT | typeof STAR;
  cells: number[];
  rule: Rule;
  /** The areas that show it. */
  areas: number[];
  /** 1 to 4: how hard it is to see. */
  hard: number;
}

/** The stars that an area still needs, and its open cells. */
interface Need {
  need: number;
  open: number[];
}
const needs = ({ areas, stars }: Shape, cells: readonly number[]): Need[] =>
  areas.map((area) => {
    let need = stars;
    const open: number[] = [];
    for (const at of area) {
      if (cells[at] === STAR) need--;
      else if (cells[at] === OPEN) open.push(at);
    }
    return { need, open };
  });
/** Every way to give an area what it needs. */
function waysOf({ near }: Shape, { need, open }: Need): number[][] {
  if (need === 1) return open.map((at) => [at]);
  const ways: number[][] = [];
  for (let a = 0; a < open.length; a++) for (let b = a + 1; b < open.length; b++) if (!near[open[a]!]!.includes(open[b]!)) ways.push([open[a]!, open[b]!]);
  return ways;
}

/** An area with just enough places left. */
function last(all: Need[]): Step | null {
  for (let area = all.length - 1; area >= 0; area--) {
    const { need, open } = all[area]!;
    if (need > 0 && open.length === need) return { as: STAR, cells: [...open], rule: 'last', areas: [area], hard: 1 };
  }
  return null;
}
/** What every way to fill an area has in common: a cell in all of them, or one that none of them allows. */
function room(shape: Shape, cells: readonly number[], all: Need[]): Step | null {
  let out: Step | null = null;
  // Regions come last and are looked at first: they stand out most.
  for (let area = all.length - 1; area >= 0; area--) {
    if (all[area]!.need < 1) continue;
    const ways = waysOf(shape, all[area]!);
    if (!ways.length) continue;
    const sure = ways[0]!.filter((at) => ways.every((way) => way.includes(at)));
    if (sure.length) return { as: STAR, cells: sure, rule: 'last', areas: [area], hard: 1 };
    if (out && ways.length > 8) continue;
    const inside = new Set(shape.areas[area]);
    const near = new Set(ways[0]!.flatMap((at) => shape.near[at]!));
    // Within the area too: a cell that is part of no way.
    const barred = [...new Set([...near, ...all[area]!.open])].filter((at) =>
      cells[at] === OPEN && (inside.has(at) ? !ways.some((way) => way.includes(at)) : ways.every((way) => way.some((one) => shape.near[one]!.includes(at)))),
    );
    if (barred.length && (!out || barred.length > out.cells.length)) out = { as: OUT, cells: barred.sort((a, b) => a - b), rule: 'room', areas: [area], hard: 2 };
  }
  return out;
}
/** Neighbouring rows, or columns, and the regions that need all of their stars; or that need all of theirs. */
function band({ size, regions }: Shape, all: Need[], most: number): Step | null {
  const wide = most < 3 ? 1 : size - 1;
  for (let count = 1; count <= wide; count++) {
    for (const base of [0, size]) {
      for (let from = base; from + count <= base + size; from++) {
        const rows = Array.from({ length: count }, (_, n) => from + n);
        const need = rows.reduce((sum, row) => sum + all[row]!.need, 0);
        if (!need) continue;
        const open = rows.flatMap((row) => all[row]!.open);
        const seen = Array<number>(size).fill(0);
        for (const at of open) seen[regions[at]!]!++;
        const some = seen.flatMap((n, region) => (n ? [region] : []));
        const of = (list: number[]) => list.reduce((sum, region) => sum + all[size * 2 + region]!.need, 0);
        const within = some.filter((region) => seen[region] === all[size * 2 + region]!.open.length);
        const hard = count === 1 ? 2 : 3;
        const say = (list: number[], cells: number[]): Step => ({ as: OUT, cells: cells.sort((a, b) => a - b), rule: 'band', areas: [...rows, ...list.map((region) => size * 2 + region)], hard });
        if (of(within) === need) {
          const cells = open.filter((at) => !within.includes(regions[at]!));
          if (cells.length) return say(within, cells);
        }
        if (of(some) === need) {
          const inside = new Set(open);
          const cells = some.flatMap((region) => all[size * 2 + region]!.open).filter((at) => !inside.has(at));
          if (cells.length) return say(some, cells);
        }
      }
    }
  }
  return null;
}
/** An area with too little room, once a star stands at `at` and each area with just enough places gets its own; or -1. */
function fails(shape: Shape, cells: readonly number[], at: number): number {
  const trial = [...cells];
  trial[at] = STAR;
  for (;;) {
    rest(shape, trial);
    const all = needs(shape, trial);
    const short = all.findIndex(({ need, open }) => need < 0 || open.length < need);
    if (short >= 0) return short;
    const next = last(all);
    if (!next) return all.findIndex((one) => one.need === 2 && !waysOf(shape, one).length);
    // Two of them that touch leave the board without room.
    for (const one of next.cells) {
      if (next.cells.some((other) => shape.near[one]!.includes(other))) return next.areas[0]!;
      trial[one] = STAR;
    }
  }
}
function chain(shape: Shape, cells: readonly number[], all: Need[]): Step | null {
  // Where little is open, a chain is short: begin there.
  const order = [...new Set([...all].filter((one) => one.need > 0).sort((a, b) => a.open.length - b.open.length).flatMap((one) => one.open))];
  for (const at of order) {
    const area = fails(shape, cells, at);
    if (area >= 0) return { as: OUT, cells: [at], rule: 'chain', areas: [area], hard: 4 };
  }
  return null;
}

/**
 * The easiest next thing to find out, no harder than `most`. `cells` is what is
 * known, after `rest`.
 */
export function step(shape: Shape, cells: readonly number[], most = 4): Step | null {
  const all = needs(shape, cells);
  const one = last(all);
  if (one) return one;
  const two = room(shape, cells, all);
  if (two && two.hard <= most) return two;
  const three = most > 1 ? band(shape, all, most) : null;
  return three ?? (most > 3 ? chain(shape, cells, all) : null);
}

/** How hard the hardest step to the answer is: 0 when steps up to `most` do not lead there. */
export function grade(shape: Shape, most = 4): { hard: number; steps: number } {
  const cells = shape.regions.map(() => OPEN as number);
  let hard = 1;
  for (let steps = 0; ; steps++) {
    rest(shape, cells);
    if (!cells.includes(OPEN)) return { hard, steps };
    const next = step(shape, cells, most);
    if (!next) return { hard: 0, steps };
    hard = Math.max(hard, next.hard);
    for (const at of next.cells) cells[at] = next.as;
  }
}
/** The hardest step on the way to the answer of a board of this level. */
const HARD: Record<Level, number> = { easy: 2, medium: 3, hard: 4 };

// ---------- making a board ----------

const sides = new Map<number, number[][]>();
function sidesOf(size: number): number[][] {
  let near = sides.get(size);
  if (!near) {
    const grid = gridOf(size);
    near = Array.from({ length: size * size }, (_, at) => grid.near(at));
    sides.set(size, near);
  }
  return near;
}

/** Regions round the stars of an answer, each in one piece with its share of them; null when the stars do not pair up. */
function grow(size: number, stars: number, answer: readonly number[], rng: Rng): number[] | null {
  const near = sidesOf(size);
  const regions = Array<number>(size * size).fill(-1);
  const waiting = rng.shuffle([...answer]);
  for (let region = 0; region < size; region++) {
    const first = waiting.pop()!;
    regions[first] = region;
    if (stars === 1) continue;
    // The shortest way to another star, over cells that are free.
    const from = new Map<number, number>([[first, -1]]);
    const queue = [first];
    let end = -1;
    for (let k = 0; k < queue.length && end < 0; k++) {
      for (const next of rng.shuffle([...near[queue[k]!]!])) {
        if (from.has(next) || regions[next]! >= 0) continue;
        from.set(next, queue[k]!);
        if (waiting.includes(next)) {
          end = next;
          break;
        }
        if (!answer.includes(next)) queue.push(next);
      }
    }
    if (end < 0) return null;
    waiting.splice(waiting.indexOf(end), 1);
    for (let at = end; at >= 0; at = from.get(at)!) regions[at] = region;
  }
  // Some regions want more room than others: boards where all are alike are dull, and have many answers.
  const greed = Array.from({ length: size }, () => 1 + rng.below(12));
  const free = regions.flatMap((region, at) => (region < 0 ? [at] : []));
  while (free.length) {
    const edge = free.flatMap((at) => near[at]!.flatMap((one) => (regions[one]! >= 0 ? [{ at, region: regions[one]! }] : [])));
    let much = rng.below(edge.reduce((sum, { region }) => sum + greed[region]!, 0));
    const { at, region } = edge.find((one) => (much -= greed[one.region]!) < 0)!;
    regions[at] = region;
    free.splice(free.indexOf(at), 1);
  }
  return regions;
}

/** Whether a region stays in one piece without one of its cells. */
function holds(size: number, regions: readonly number[], at: number): boolean {
  const near = sidesOf(size);
  const left = regions.flatMap((region, one) => (region === regions[at] && one !== at ? [one] : []));
  if (!left.length) return false;
  const seen = new Set([left[0]!]);
  for (const one of seen) for (const next of near[one]!) if (next !== at && regions[next] === regions[at]) seen.add(next);
  return seen.size === left.length;
}

/** Moves borders until no other answer is left. False when it gives up. */
function narrow(size: number, stars: number, regions: number[], answer: readonly number[], rng: Rng): boolean {
  const near = sidesOf(size);
  for (let k = 0; k < 40; k++) {
    const other = answers(size, stars, regions, 2).find((one) => one.some((at) => !answer.includes(at)));
    if (!other) return true;
    // One of its stars goes to the region next to it, which then has too many.
    const moves = other.flatMap((at) => (answer.includes(at) || !holds(size, regions, at) ? [] : [...new Set(near[at]!.map((one) => regions[one]!))].filter((region) => region !== regions[at]).map((region) => ({ at, region }))));
    if (!moves.length) return false;
    const { at, region } = rng.pick(moves);
    regions[at] = region;
  }
  return false;
}

/** Regions with exactly one answer and how hard they are, or null: this try came to nothing. */
export function attempt(size: number, stars: number, rng: Rng): { regions: number[]; answer: number[]; level: Level } | null {
  const answer = answers(size, stars, null, 1, rng)[0]!;
  const regions = grow(size, stars, answer, rng);
  if (!regions || !narrow(size, stars, regions, answer, rng)) return null;
  const { hard } = grade(shapeOf(size, stars, regions));
  const level = LEVELS.find((one) => HARD[one] === Math.max(HARD.easy, hard));
  if (!hard || !level) return null;
  // A region of one cell gives its star away.
  if (level !== 'easy' && regions.some((region, at) => regions.indexOf(region) === at && regions.lastIndexOf(region) === at)) return null;
  return { regions, answer, level };
}

/** A board seen from another side: one of eight. */
export function turned(size: number, cells: readonly number[], way: number): number[] {
  return cells.map((_, at) => {
    const [row, col] = [div(at, size), at % size];
    const [down, across] = way & 1 ? [col, row] : [row, col];
    return cells[(way & 2 ? size - 1 - down : down) * size + (way & 4 ? size - 1 - across : across)]!;
  });
}

/** A board of this level with exactly one answer. The larger and harder ones take too long to make while somebody waits: they are kept in boards.ts. */
export function make(size: number, stars: number, level: Level, rng: Rng): { regions: number[]; answer: number[] } {
  const kept = BOARDS[`${size} ${stars} ${level}`];
  if (kept) {
    const regions = turned(size, [...rng.pick(kept)].map((letter) => letter.charCodeAt(0) - 97), rng.below(8));
    return { regions, answer: answers(size, stars, regions, 1)[0]! };
  }
  for (;;) {
    const made = attempt(size, stars, rng);
    if (made?.level === level) return { regions: made.regions, answer: made.answer };
  }
}
