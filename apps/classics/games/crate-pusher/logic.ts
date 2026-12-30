// The warehouse floor and what can be worked out about it: where the worker can
// walk, where a crate can be pushed, how a level is solved, and how a new one
// is made. The rules, the page and levels.mjs all use it.
import type { Rng } from '../../kit/rules/index.ts';

/** A level drawn in letters, its rows joined by "/": # wall, . floor, o mark, x crate, X crate on a mark, @ worker, + worker on a mark, - outside. */
export interface Room {
  cols: number;
  rows: number;
  /** 1 where nothing can ever stand. */
  wall: Uint8Array;
  marks: number[];
  crates: number[];
  walker: number;
  /** One cell to the right, down, left and up. */
  steps: readonly [number, number, number, number];
}
/** One push: the cell the crate stood in, and which of `steps` it went. */
export type Push = readonly [cell: number, way: number];

export function read(map: string): Room {
  const lines = map.split('/');
  const cols = lines[0]!.length;
  const letters = lines.join('');
  const find = (which: string) => [...letters].flatMap((letter, cell) => (which.includes(letter) ? [cell] : []));
  return {
    cols, rows: lines.length, wall: Uint8Array.from(letters, (letter) => Number('#-'.includes(letter))),
    marks: find('oX+'), crates: find('xX'), walker: find('@+')[0]!, steps: [1, cols, -1, -cols],
  };
}

/** The same for a level however it is turned or mirrored, and wherever the worker stands in it. */
export function shapeOf(map: string): string {
  let rows = map.replace('@', '.').replace('+', 'o').split('/');
  const all: string[] = [];
  for (let turn = 0; turn < 4; turn++) {
    all.push(rows.join('/'), [...rows].reverse().join('/'));
    rows = [...rows[0]!].map((_, col) => rows.map((row) => row[col]).reverse().join(''));
  }
  return all.sort()[0]!;
}

/** What stands in the way now: the walls, and the crates but for one. */
export function filled({ wall }: Room, crates: readonly number[], but = -1): Uint8Array {
  const full = wall.slice();
  for (const cell of crates) if (cell !== but) full[cell] = 1;
  return full;
}

/** Every cell that can be walked to, each with the one before it on the shortest way; -1 for the rest. */
export function reach(steps: Room['steps'], full: Uint8Array, from: number): Int16Array {
  const before = new Int16Array(full.length).fill(-1);
  before[from] = from;
  const queue = [from];
  for (const cell of queue) {
    for (const step of steps) {
      if (full[cell + step] || before[cell + step]! >= 0) continue;
      before[cell + step] = cell;
      queue.push(cell + step);
    }
  }
  return before;
}
/** The cells walked through, the last one included and the first left out. */
export function walk(before: Int16Array, to: number): number[] {
  const cells: number[] = [];
  for (let cell = to; before[cell] !== cell; cell = before[cell]!) cells.push(cell);
  return cells.reverse();
}

/** Where one crate can be pushed to while the others stay, each with the pushes that take it there: the fewest there are. */
export function ways(room: Room, crates: readonly number[], crate: number, walker: number): Map<number, number[]> {
  const { steps } = room;
  const full = filled(room, crates, crate);
  const found = new Map<number, number[]>();
  const seen = new Set<number>();
  const queue = [{ at: crate, walker, path: [] as number[] }];
  for (const { at, walker: stands, path } of queue) {
    full[at] = 1;
    const before = reach(steps, full, stands);
    full[at] = 0;
    for (let way = 0; way < 4; way++) {
      const to = at + steps[way]!;
      if (full[to] || before[at - steps[way]!]! < 0 || seen.has(to * 4 + way)) continue;
      seen.add(to * 4 + way);
      const next = [...path, way];
      if (to !== crate && !found.has(to)) found.set(to, next);
      queue.push({ at: to, walker: at, path: next });
    }
  }
  return found;
}

/** The way the worker goes to push a crate along `path`, one cell after another; null if it cannot be done. */
export function carry(room: Room, crates: readonly number[], crate: number, walker: number, path: readonly number[]): number[] | null {
  const { steps } = room;
  const full = filled(room, crates, crate);
  const cells: number[] = [];
  for (const way of path) {
    full[crate] = 1;
    const before = reach(steps, full, walker);
    full[crate] = 0;
    if (before[crate - steps[way]!]! < 0 || full[crate + steps[way]!]) return null;
    cells.push(...walk(before, crate - steps[way]!), crate);
    walker = crate;
    crate += steps[way]!;
  }
  return cells;
}

const FAR = 999;
/** For each mark, how many pushes take a lone crate there from each cell. */
function distances({ wall, steps, marks }: Room): Int16Array[] {
  return marks.map((mark) => {
    const far = new Int16Array(wall.length).fill(FAR);
    far[mark] = 0;
    const queue = [mark];
    for (const cell of queue) {
      for (const step of steps) {
        const from = cell - step;
        if (wall[from] || wall[from - step] || far[from]! < FAR) continue;
        far[from] = far[cell]! + 1;
        queue.push(from);
      }
    }
    return far;
  });
}

/** Whether a crate stands so that nothing can ever move it, held by walls, by lost cells and by crates that cannot move either. */
function frozen({ wall, steps }: Room, crates: ReadonlySet<number>, lost: (cell: number) => boolean, cell: number, held: ReadonlySet<number> = new Set()): boolean {
  const stuck = new Set([...held, cell]);
  return [steps[0], steps[1]].every((step) => {
    const [a, b] = [cell - step, cell + step];
    if (wall[a] || wall[b] || held.has(a) || held.has(b) || (lost(a) && lost(b))) return true;
    return [a, b].some((one) => crates.has(one) && frozen({ wall, steps } as Room, crates, lost, one, stuck));
  });
}

/** The crates that can never come home from where they are. Not all there may be: only what a careful look shows. */
export function hopeless(room: Room, crates: readonly number[]): number[] {
  const far = distances(room);
  const lost = (cell: number) => far.every((one) => one[cell]! >= FAR);
  const there = new Set(crates);
  return crates.filter((cell) => !room.marks.includes(cell) && (lost(cell) || frozen(room, there, lost, cell)));
}

/** The least number of pushes still to come if crates never were in each other's way; FAR or more when some crate has no mark. */
function least(far: readonly Int16Array[], crates: readonly number[]): number {
  // The best way for the first crates to share out the marks in `taken`, for each set of marks.
  const all = (1 << far.length) - 1;
  const sums = new Int16Array(all + 1).fill(FAR);
  sums[0] = 0;
  for (let taken = 0; taken < all; taken++) {
    if (sums[taken]! >= FAR) continue;
    let crate = 0;
    for (let bits = taken; bits; bits &= bits - 1) crate++;
    for (let mark = 0; mark < far.length; mark++) {
      const more = taken | (1 << mark);
      const way = far[mark]![crates[crate]!]!;
      if (more !== taken && way < FAR) sums[more] = Math.min(sums[more]!, sums[taken]! + way);
    }
  }
  return sums[all]!;
}

interface Node {
  crates: number[];
  walker: number;
  pushes: number;
  last: Push | null;
  before: Node | null;
}
/** A position whatever cell the worker stands in, as long as he can walk there. */
const keyOf = (crates: readonly number[], before: Int16Array): string => {
  let first = 0;
  while (before[first]! < 0) first++;
  return String.fromCharCode(first, ...[...crates].sort((a, b) => a - b));
};
const trail = (node: Node): Push[] => {
  const pushes: Push[] = [];
  for (let at: Node | null = node; at?.last; at = at.before) pushes.push(at.last);
  return pushes.reverse();
};

/**
 * Looks for a solution, most hopeful positions first. `haste` 1 gives the fewest
 * pushes there are; more is quicker, and not always the shortest.
 * null: there is none. 'spent': none was found in `most` positions.
 */
export function solve(room: Room, crates: readonly number[], walker: number, most: number, haste = 1): Push[] | null | 'spent' {
  const { steps, marks } = room;
  const far = distances(room);
  const lost = (cell: number) => far.every((one) => one[cell]! >= FAR);
  const start = least(far, crates);
  if (start >= FAR) return null;
  // Positions by how long the whole looks: the lowest that is not empty is next.
  const open: Node[][] = [];
  let long = 0;
  const add = (node: Node, left: number) => {
    const whole = node.pushes + left * haste;
    (open[whole] ??= []).push(node);
    // With `haste` over 1 a push may make the whole look shorter.
    long = Math.min(long, whole);
  };
  add({ crates: [...crates], walker, pushes: 0, last: null, before: null }, start);
  const seen = new Set<string>();
  let looked = 0;
  while (long < open.length) {
    const node = open[long]?.pop();
    if (!node) {
      long++;
      continue;
    }
    if (node.crates.every((cell) => marks.includes(cell))) return trail(node);
    const full = filled(room, node.crates);
    const before = reach(steps, full, node.walker);
    const key = keyOf(node.crates, before);
    if (seen.has(key)) continue;
    seen.add(key);
    if (++looked > most) return 'spent';
    node.crates.forEach((cell, n) => {
      steps.forEach((step, way) => {
        const to = cell + step;
        if (full[to] || before[cell - step]! < 0 || lost(to)) return;
        const next = [...node.crates];
        next[n] = to;
        if (!marks.includes(to) && frozen(room, new Set(next), lost, to)) return;
        const left = least(far, next);
        if (left < FAR) add({ crates: next, walker: cell, pushes: node.pushes + 1, last: [cell, way], before: node }, left);
      });
    });
  }
  return null;
}

/** A level as it was made, with one of its shortest solutions. */
export interface Made {
  map: string;
  pushes: Push[];
  /** How often the solution turns to another crate or another way. */
  turns: number;
  /** Positions that lead to the end: a measure of the room to go wrong. */
  size: number;
}

/**
 * Plays a room backwards from the end, pulling, and keeps the start that takes
 * the most thought. Every start found this way can be solved, in exactly as
 * many pushes as it is pulls away.
 */
export function unwind(room: Room, most: number, worth: (pushes: number, turns: number, home: number) => number, rng: Rng): Made | null {
  const { steps, marks } = room;
  interface Back { crates: number[]; full: Uint8Array; before: Int16Array; pushes: number; turns: number; crate: number; way: number; next: Back | null }
  const seen = new Set<string>();
  const queue: Back[] = [];
  const see = (crates: number[], walker: number, node: Omit<Back, 'crates' | 'full' | 'before'>) => {
    const full = filled(room, crates);
    const before = reach(steps, full, walker);
    const key = keyOf(crates, before);
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ crates, full, before, ...node });
  };
  const end = filled(room, marks);
  end.forEach((full, cell) => full || see([...marks], cell, { pushes: 0, turns: 0, crate: -1, way: -1, next: null }));
  let best: Back | null = null;
  let most_ = 0;
  for (const node of queue) {
    const value = worth(node.pushes, node.turns, node.crates.filter((cell) => marks.includes(cell)).length);
    if (value > most_) [best, most_] = [node, value];
    if (queue.length >= most) continue;
    const { full, before } = node;
    node.crates.forEach((cell, crate) => {
      steps.forEach((step, way) => {
        // Pushed this way it came from the cell before, and the worker from the one before that.
        const [from, stood] = [cell - step, cell - 2 * step];
        if (full[from] || full[stood] || before[from]! < 0) return;
        const crates = [...node.crates];
        crates[crate] = from;
        see(crates, stood, { pushes: node.pushes + 1, turns: node.turns + Number(node.crate !== crate || node.way !== way), crate, way, next: node });
      });
    });
  }
  if (!best) return null;
  const { crates, before } = best;
  const stands = rng.pick([...before.keys()].filter((cell) => before[cell]! >= 0));
  const pushes: Push[] = [];
  for (let at: Back = best; at.next; at = at.next) pushes.push([at.crates[at.crate]!, at.way]);
  return { map: draw(room, crates, stands), pushes, turns: best.turns, size: queue.length };
}

/** A room in letters. Walls that touch no floor are outside. */
export function draw({ cols, rows, wall, marks }: Room, crates: readonly number[], walker: number): string {
  const near = (cell: number) => {
    const [col, row] = [cell % cols, (cell - (cell % cols)) / cols];
    for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y++) for (let x = Math.max(0, col - 1); x <= Math.min(cols - 1, col + 1); x++) if (!wall[y * cols + x]) return true;
    return false;
  };
  const letters = [...wall.keys()].map((cell) => {
    if (wall[cell]) return near(cell) ? '#' : '-';
    const mark = marks.includes(cell);
    return crates.includes(cell) ? (mark ? 'X' : 'x') : cell === walker ? (mark ? '+' : '@') : mark ? 'o' : '.';
  });
  return Array.from({ length: rows }, (_, row) => letters.slice(row * cols, (row + 1) * cols).join('')).join('/');
}

export interface Plan {
  /** Cells inside the outer walls. */
  cols: number;
  rows: number;
  /** Blocks of wall set into the room. */
  blocks: number;
  crates: number;
  /** Marks side by side, not scattered. */
  together: boolean;
}
const BLOCKS = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [0, 1], [1, 1]]] as const;

/** A room with marks and no crates yet, or null when this throw of the dice gave a poor one. */
export function build({ cols: across, rows: down, blocks, crates, together }: Plan, rng: Rng): Room | null {
  const [cols, rows] = [across + 2, down + 2];
  const wall = new Uint8Array(cols * rows).fill(1);
  for (let row = 1; row <= down; row++) for (let col = 1; col <= across; col++) wall[row * cols + col] = 0;
  for (let n = 0; n < blocks; n++) {
    const [col, row] = [1 + rng.below(across), 1 + rng.below(down)];
    for (const [x, y] of rng.pick(BLOCKS)) if (col + x <= across && row + y <= down) wall[(row + y) * cols + col + x] = 1;
  }
  const steps: Room['steps'] = [1, cols, -1, -cols];
  // Blind alleys are filled in: nothing can happen there.
  for (let again = true; again; ) {
    again = false;
    wall.forEach((full, cell) => {
      if (full || steps.filter((step) => wall[cell + step]).length < 3) return;
      wall[cell] = 1;
      again = true;
    });
  }
  const floor = [...wall.keys()].filter((cell) => !wall[cell]);
  if (floor.length < crates * 3 + 6) return null;
  const open = reach(steps, wall, floor[0]!);
  if (floor.some((cell) => open[cell]! < 0)) return null;
  // No outer row or column without floor: the room fills its picture.
  for (const row of [1, down]) if (!floor.some((cell) => (cell - (cell % cols)) / cols === row)) return null;
  for (const col of [1, across]) if (!floor.some((cell) => cell % cols === col)) return null;
  const marks = [rng.pick(floor)];
  while (marks.length < crates) {
    const free = floor.filter((cell) => !marks.includes(cell) && (!together || steps.some((step) => marks.includes(cell + step))));
    if (!free.length) return null;
    marks.push(rng.pick(free));
  }
  return { cols, rows, wall, marks: marks.sort((a, b) => a - b), crates: [], walker: -1, steps };
}

/** What a level made on the spot is like, from 1, a short one, to 16. */
export const planOf = (level: number, rng: Rng): Plan => {
  const crates = level < 3 ? 1 : level < 7 ? 2 : level < 13 ? 3 : 4;
  const grow = level < 3 ? 0 : level < 9 ? 1 : 2;
  return { cols: 4 + rng.below(2) + (level > 10 ? 1 : 0), rows: 4 + rng.below(2) + grow, blocks: 2 + rng.below(3) + grow, crates, together: rng.chance(1, 2) };
};
/** How many turns the solution of such a level should have, about. */
export const turnsOf = (level: number): number => 2 + level;

/** A new level within a budget of positions, as near to how hard it should be as the dice allow. */
export function invent(level: number, rng: Rng, budget = 7000): Made {
  let best: Made | null = null;
  let near = 1e9;
  for (let left = budget; left > 0 || !best; left -= 60) {
    const room = build(planOf(level, rng), rng);
    if (!room) continue;
    const want = turnsOf(level);
    const made = unwind(room, 2600, (_, turns, home) => (turns > want ? 0 : turns * 4 + 1 - home * 2), rng);
    if (!made || made.turns < 1) continue;
    left -= made.size;
    const off = Math.abs(want - made.turns);
    if (off < near) [best, near] = [made, off];
    if (!near) break;
  }
  return best!;
}
