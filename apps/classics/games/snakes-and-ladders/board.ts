// The board of snakes and ladders: where its squares are, where the snakes and
// the ladders stand, and what each option means to the race engine. The rules
// and the page both read it. Squares have the numbers printed on them, from 1.
import { AUTO, cubes, type Plan } from '../../kit/engines/race/track.ts';
import { choice, flag, type Values } from '../../kit/rules/options.ts';
import { rngOver, seededBy, type Rng } from '../../kit/rules/random.ts';

export const options = {
  dice: choice('Dice', [['one', 'One'], ['choose', 'Two, choose one'], ['sum', 'Two, added']], 'one'),
  pieces: choice('Pieces each', [[1, 'One'], [2, 'Two']], 1, 'With two, you choose which one moves. Both have to get home.'),
  finish: choice('The last roll', [['bounce', 'Exact, or bounce back'], ['exact', 'Exact, or stay'], ['over', 'Any that is enough']], 'bounce'),
  six: flag('Six rolls again', true, 'With two dice: the six you choose, or a double when they are added.'),
  bump: flag('Bumping', false, 'Land on another player’s piece to send it back to the start.'),
  size: choice('Squares', [[100, '100'], [50, '50']], 100),
  board: choice('Board', [['classic', 'The same one'], ['new', 'New every game']], 'classic'),
  snakes: choice('Snakes', [['few', 'A few'], ['some', 'Some'], ['many', 'Many']], 'some'),
  longest: choice('Longest snake', [[0, 'Any'], [30, '30 squares'], [15, '15 squares']], 0, 'No snake takes you further down than this.'),
  auto: { ...AUTO, default: 'all' },
};
export type O = Values<typeof options>;

/** Ladders as [foot, top] and snakes as [head, tail]. */
export interface Layout {
  ladders: [number, number][];
  snakes: [number, number][];
}

// ---------- the race ----------

const pathTo = (size: number): number[] => Array.from({ length: size - 1 }, (_, k) => k + 1);
const PATHS: Record<number, number[]> = { 50: pathTo(50), 100: pathTo(100) };

/** How long the page takes to carry a piece along a snake or a ladder. */
export const RIDE_MS = 900;

/** Everyone goes over the same squares. The last one is home. */
export const plan = (o: O, seats: number): Plan => ({
  paths: Array<number[]>(seats).fill(PATHS[o.size]!),
  home: o.size,
  pieces: o.pieces,
  dice: o.dice === 'one' ? cubes() : cubes(2, o.dice === 'sum' ? 'sum' : 'each'),
  use: 'one',
  // Which die is chosen, and what a double adds up to, is only known later: see `after` in rules.ts.
  ...(o.six && o.dice === 'one' && { again: ([n]) => n === 6 }),
  finish: o.finish as NonNullable<Plan['finish']>,
  share: true,
  hits: o.bump,
  carryMs: RIDE_MS,
});

/** Where a piece that lands on a square ends up. */
export function carried({ ladders, snakes }: Layout, square: number): number {
  for (const [from, to] of ladders) if (from === square) return to;
  for (const [from, to] of snakes) if (from === square) return to;
  return square;
}

// ---------- where things are ----------

export const ROWS = 10;
export const colsOf = (size: number): number => size / ROWS;
/** Column and row of a square, from the top left. The way winds: every other row goes back. */
export function squareAt(size: number, square: number): [number, number] {
  const cols = colsOf(size);
  const row = Math.floor((square - 1) / cols), k = (square - 1) % cols;
  return [row % 2 ? cols - 1 - k : k, ROWS - 1 - row];
}

// ---------- the layouts ----------

const LADDERS: Record<number, number> = { 100: 8, 50: 5 };
const SNAKES: Record<number, Record<string, number>> = { 100: { few: 5, some: 8, many: 13 }, 50: { few: 3, some: 5, many: 8 } };

/** The boards that stay the same. The first snakes are the ones that a board with fewer has. */
const CLASSIC: Record<number, Layout> = {
  100: {
    ladders: [[4, 22], [13, 34], [31, 51], [37, 64], [42, 59], [54, 68], [66, 92], [80, 97]],
    snakes: [[15, 7], [36, 16], [56, 46], [78, 43], [95, 86], [29, 9], [91, 72], [61, 40], [20, 2], [39, 24], [48, 32], [71, 52], [85, 77]],
  },
  50: {
    ladders: [[3, 13], [14, 23], [16, 35], [28, 46], [39, 48]],
    snakes: [[15, 6], [29, 22], [40, 21], [19, 12], [47, 38], [9, 2], [24, 17], [34, 27]],
  },
};

export function layoutOf(o: O, rng: Rng): Layout {
  const count = SNAKES[o.size]![o.snakes]!;
  if (o.board === 'new') return draw(o.size, count, o.longest, rng);
  const { ladders, snakes } = CLASSIC[o.size]!;
  const fit = snakes.filter(([head, tail]) => !o.longest || head - tail <= o.longest).slice(0, count);
  // With too few short ones on it, another board takes its place, the same each time.
  return fit.length === count ? { ladders, snakes: fit } : draw(o.size, count, o.longest, rngOver(seededBy('short snakes')));
}

type Point = [number, number];
const side = ([ax, ay]: Point, [bx, by]: Point, [px, py]: Point): number => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
/** Whether two lines on the board cross. */
const cross = (a: Point, b: Point, c: Point, d: Point): boolean => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
/** Whether a square is so near a line that what is drawn along it would lie over it: under 0.8 of a square, by whole numbers. */
function under(a: Point, b: Point, p: Point): boolean {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = dx * dx + dy * dy, along = (p[0] - a[0]) * dx + (p[1] - a[1]) * dy;
  if (along <= 0 || along >= long) return false;
  const off = side(a, b, p);
  return off * off * 25 < long * 16;
}

/**
 * A board by chance, and fair: feet and heads are spread over the whole way, no
 * two things share a square, so nothing leads on to another and nobody goes
 * round in a loop, and three heads never lie side by side, so any die gets past.
 * Of several places for each thing it takes the one that hides the others least.
 */
export function draw(size: number, snakes: number, longest: number, rng: Rng): Layout {
  const cols = colsOf(size);
  const taken = new Set([1, size]);
  const heads = new Set<number>();
  const lines: [Point, Point][] = [];
  const at = (square: number) => squareAt(size, square);
  /** From `low`, up by `least` to `most` squares: one thing among the others. */
  const put = (low: number, high: number, least: number, most: number, up: boolean): [number, number] => {
    let best: [number, number] = [0, 0], fewest = Infinity;
    for (let tries = 0; tries < 60 || fewest === Infinity; tries++) {
      // Where no room is left in its own stretch it may stand anywhere.
      const start = tries < 60 ? low + rng.below(high - low + 1) : 2 + rng.below(size - 2);
      const end = up ? start + least + rng.below(most - least + 1) : start - least - rng.below(most - least + 1);
      if (end < 2 || end >= size || taken.has(start) || taken.has(end)) continue;
      if (!up && (heads.has(start - 1) || heads.has(start + 1)) && (heads.has(start - 2) || heads.has(start + 2) || (heads.has(start - 1) && heads.has(start + 1)))) continue;
      const [a, b] = [at(start), at(end)];
      // Flat along a row nobody would see where it leads.
      if (Math.abs(a[1] - b[1]) < 1) continue;
      let bad = 0;
      for (const [c, d] of lines) bad += (cross(a, b, c, d) ? 2 : 0) + (under(a, b, c) ? 3 : 0) + (under(a, b, d) ? 3 : 0) + (under(c, d, a) ? 3 : 0) + (under(c, d, b) ? 3 : 0);
      if (bad < fewest) [best, fewest] = [[start, end], bad];
    }
    taken.add(best[0]).add(best[1]);
    if (!up) heads.add(best[0]);
    lines.push([at(best[0]), at(best[1])]);
    return best;
  };
  const layout: Layout = { ladders: [], snakes: [] };
  const ladders = LADDERS[size]!;
  // Ladders: one foot in each stretch from the start to the last rows.
  const reach = size - cols * 2;
  for (let n = 0; n < ladders; n++) layout.ladders.push(put(2 + Math.floor((reach * n) / ladders), 1 + Math.floor((reach * (n + 1)) / ladders), cols, Math.floor(size * (n % 3 ? 22 : 40) / 100), true));
  // Snakes: one head in each stretch from the second row to the last square but one.
  const first = cols + 3, over = size - first;
  const most = Math.floor(size * 45 / 100);
  for (let n = 0; n < snakes; n++) layout.snakes.push(put(first + Math.floor((over * n) / snakes), first - 1 + Math.floor((over * (n + 1)) / snakes), Math.min(cols, 8), Math.min(longest || most, n % 3 ? Math.floor(size * 25 / 100) : most), false));
  return layout;
}
