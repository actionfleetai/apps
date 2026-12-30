// The reasoning behind Light Up: what follows from the lamps and crosses on a
// floor, how hard that is to see, and how a puzzle with one answer is made.
import { div, gridOf, type Grid, type Rng } from '../../kit/rules/index.ts';

/** What a cell is made of: floor, a wall that says nothing, or the number of lamps beside a wall. */
export const FLOOR = -1;
export const BLANK = 5;
/** What stands on the floor. */
export const NONE = 0;
export const LAMP = 1;
export const CROSS = 2;

export const LEVELS = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof LEVELS)[number];

export interface Plan {
  cols: number;
  rows: number;
  walls: readonly number[];
  /** For each floor cell, those a lamp there shines on, its own first. */
  reach: number[][];
  /** For each cell, the floor beside it. */
  floorBy: number[][];
  /** For each cell, the walls beside it. */
  wallsBy: number[][];
}
export function planOf(cols: number, rows: number, walls: readonly number[]): Plan {
  const grid = gridOf(cols, rows);
  const near = walls.map((_, at) => grid.near(at));
  return {
    cols, rows, walls,
    reach: walls.map((wall, at) => (wall === FLOOR ? reachOf(grid, walls, at) : [])),
    floorBy: near.map((cells) => cells.filter((one) => walls[one] === FLOOR)),
    wallsBy: near.map((cells) => cells.filter((one) => walls[one] !== FLOOR)),
  };
}
function reachOf(grid: Grid, walls: readonly number[], at: number): number[] {
  const cells = [at];
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
    for (let one = grid.step(at, dx, dy); one >= 0 && walls[one] === FLOOR; one = grid.step(one, dx, dy)) cells.push(one);
  }
  return cells;
}
export const numbered = (wall: number): boolean => wall !== FLOOR && wall !== BLANK;

/** What is known of a floor. Every cell is open, has a lamp, or can have none. */
class Known {
  plan: Plan;
  marks: Uint8Array;
  /** Lamps that shine on each cell, its own too. */
  light: Uint8Array;
  /** Open cells from where a lamp would light this one, itself among them. */
  from: Uint8Array;
  /** For each number: lamps still missing, and open cells beside it. */
  need: Int8Array;
  open: Int8Array;
  /** Cells still dark, and lamps still missing beside numbers. */
  undone: number;
  /** The wall or the dark cell that can no longer come right, or -1. */
  broken = -1;
  private next: number[] = [];

  constructor(plan: Plan) {
    const { walls, reach, floorBy } = plan;
    const size = walls.length;
    this.plan = plan;
    this.marks = new Uint8Array(size);
    this.light = new Uint8Array(size);
    this.from = new Uint8Array(size);
    this.need = new Int8Array(size);
    this.open = new Int8Array(size);
    this.undone = 0;
    for (let at = 0; at < size; at++) {
      const wall = walls[at]!;
      this.from[at] = reach[at]!.length;
      this.open[at] = floorBy[at]!.length;
      if (numbered(wall)) this.need[at] = wall;
      if (wall !== BLANK) this.next.push(at);
      this.undone += wall === FLOOR ? 1 : this.need[at]!;
    }
  }
  /** Becomes the same as another of this plan. One is used for many trials: new ones cost more than the thinking. */
  like(other: Known): this {
    this.marks.set(other.marks);
    this.light.set(other.light);
    this.from.set(other.from);
    this.need.set(other.need);
    this.open.set(other.open);
    this.undone = other.undone;
    this.broken = other.broken;
    this.next.length = 0;
    return this;
  }
  /** The cell is open no more, whatever it is now. */
  private shut(at: number): void {
    const { reach, wallsBy } = this.plan;
    for (const one of reach[at]!) {
      this.from[one]!--;
      if (this.light[one]) continue;
      if (!this.from[one]) this.broken = one;
      else if (this.from[one] === 1) this.next.push(one);
    }
    for (const wall of wallsBy[at]!) {
      this.open[wall]!--;
      if (this.plan.walls[wall] === BLANK) continue;
      if (this.need[wall]! < 0 || this.open[wall]! < this.need[wall]!) this.broken = wall;
      else this.next.push(wall);
    }
  }
  lamp(at: number): void {
    const { reach, wallsBy } = this.plan;
    if (this.marks[at]) return void (this.broken = at);
    this.marks[at] = LAMP;
    for (const one of reach[at]!) if (!this.light[one]++) this.undone--;
    for (const wall of wallsBy[at]!) {
      this.need[wall]!--;
      if (numbered(this.plan.walls[wall]!)) this.undone--;
    }
    this.shut(at);
    for (const one of reach[at]!) this.cross(one);
  }
  cross(at: number): void {
    if (this.marks[at]) return;
    this.marks[at] = CROSS;
    this.shut(at);
  }
  isOpen(at: number): boolean {
    return this.plan.walls[at] === FLOOR && !this.marks[at];
  }
  /** The open cells whose lamp would light a dark cell. */
  sources(at: number): number[] {
    return this.plan.reach[at]!.filter((one) => this.isOpen(one));
  }
  beside(wall: number): number[] {
    return this.plan.floorBy[wall]!.filter((one) => this.isOpen(one));
  }
  /** Follows everything that is plain to see, until nothing is left or something breaks. */
  settle(): this {
    while (this.next.length && this.broken < 0) {
      const at = this.next.pop()!;
      if (this.plan.walls[at] === FLOOR) {
        if (!this.light[at] && this.from[at] === 1) this.lamp(this.sources(at)[0]!);
      } else if (this.open[at]! > 0) {
        if (this.need[at] === 0) for (const one of this.beside(at)) this.cross(one);
        else if (this.need[at] === this.open[at]) {
          for (const one of this.beside(at)) this.lamp(one);
        }
      }
    }
    return this;
  }
  get done(): boolean {
    return this.broken < 0 && this.undone === 0;
  }
}

/**
 * Open cells where a lamp would at once leave a number short or a cell dark, and
 * which one. A lamp sees two at most of the places that a cell or a number counts
 * on, unless it lights that cell or stands beside that number itself: so only
 * where all hangs on two is there something to find.
 */
function shorts(known: Known): { at: number; by: number }[] {
  const { plan: { walls, reach }, light, from, need, open } = known;
  const found: { at: number; by: number }[] = [];
  const both = (a: number, b: number, by: number): void => {
    for (const at of reach[a]!) if (at !== a && at !== b && known.isOpen(at) && reach[b]!.includes(at) && !reach[by]!.includes(at)) found.push({ at, by });
  };
  for (let by = 0; by < walls.length; by++) {
    if (walls[by] === FLOOR ? !light[by] && from[by] === 2 : numbered(walls[by]!) && need[by]! > 0 && open[by]! - need[by]! === 1) {
      const places = walls[by] === FLOOR ? known.sources(by) : known.beside(by);
      places.forEach((a, n) => places.slice(n + 1).forEach((b) => both(a, b, by)));
    }
  }
  return found;
}

export interface Solved {
  /** The lamps, or null if this much reasoning does not find them all. */
  lamps: number[] | null;
  /** How often it took a look one step ahead, and how often several. */
  looks: number;
  trials: number;
}
/**
 * Solves by reasoning alone: 1 is what is plain to see, 2 looks one step ahead, 3
 * follows a lamp, or none, until something breaks. No step ever guesses, so what
 * it solves has exactly one answer. With `answer`, one that is known to fit, it
 * looks only where there is something to find.
 */
export function solve(plan: Plan, most: number, answer?: ReadonlySet<number>): Solved {
  const known = new Known(plan).settle();
  let trial: Known | null = null;
  const cells = plan.walls.flatMap((wall, at) => (wall === FLOOR ? [at] : []));
  let looks = 0;
  let trials = 0;
  let twice = false;
  const look = (): boolean => {
    let any = false;
    for (const { at } of shorts(known)) {
      if (known.broken >= 0 || !known.isOpen(at)) continue;
      looks++;
      known.cross(at);
      known.settle();
      any = true;
    }
    return any;
  };
  const follow = (at: number): boolean => {
    for (const mark of [LAMP, CROSS]) {
      if (answer && answer.has(at) === (mark === LAMP)) continue;
      trial = (trial ?? new Known(plan)).like(known);
      if (mark === LAMP) trial.lamp(at);
      else trial.cross(at);
      if (trial.settle().done) {
        // Another answer, or the only one: with `answer` it is never that.
        if (answer) return (twice = true);
        continue;
      }
      if (trial.broken < 0) continue;
      if (mark === LAMP) known.cross(at);
      else known.lamp(at);
      trials++;
      return true;
    }
    return false;
  };
  while (!known.done && known.broken < 0 && !twice) {
    if (most >= 2 && look()) continue;
    // Back to the plain steps as soon as one of these has helped.
    if (most >= 3 && cells.some((at) => known.isOpen(at) && follow(at))) {
      known.settle();
      continue;
    }
    break;
  }
  return { lamps: known.done ? cells.filter((at) => known.marks[at] === LAMP) : null, looks, trials };
}

/** One thing to do next, and what there is to see that says so. */
export interface Step {
  put: typeof LAMP | typeof CROSS;
  cells: number[];
  /**
   * need: a number needs every place left. only: one place left to light a cell.
   * full: a number has its lamps. short: a lamp here leaves a number or a cell
   * without. chain: the same, some steps on. must: no lamp here does.
   */
  rule: 'need' | 'only' | 'full' | 'short' | 'chain' | 'must';
  /** The number or the cell it is about. */
  by: number;
}
/** The next step from these marks, which must all be right. The plainest first. */
export function step(plan: Plan, marks: readonly number[]): Step | null {
  const known = new Known(plan);
  marks.forEach((mark, at) => mark === LAMP && known.lamp(at));
  marks.forEach((mark, at) => mark === CROSS && known.cross(at));
  if (known.broken >= 0) return null;
  const all = plan.walls.map((_, at) => at);
  const walls = all.filter((at) => numbered(plan.walls[at]!) && known.open[at]! > 0);
  const floor = all.filter((at) => plan.walls[at] === FLOOR);
  const tight = walls.find((at) => known.need[at] === known.open[at]);
  if (tight !== undefined) return { put: LAMP, cells: known.beside(tight).slice(0, 1), rule: 'need', by: tight };
  const last = floor.find((at) => !known.light[at] && known.from[at] === 1);
  if (last !== undefined) return { put: LAMP, cells: known.sources(last), rule: 'only', by: last };
  const full = walls.find((at) => known.need[at] === 0);
  if (full !== undefined) return { put: CROSS, cells: known.beside(full), rule: 'full', by: full };

  const short = shorts(known).map(({ at, by }): Step => ({ put: CROSS, cells: [at], rule: 'short', by }));
  const trial = new Known(plan);
  // Rather one that leads to a lamp at once.
  const lamps = (one: Known): number => one.marks.reduce((n, mark) => n + Number(mark === LAMP), 0);
  const leads = ({ cells }: Step): boolean => {
    trial.like(known).cross(cells[0]!);
    return lamps(trial.settle()) > lamps(known);
  };
  if (short.length) return short.find(leads) ?? short[0]!;
  let chain: Step | null = null;
  for (const at of floor) {
    if (!known.isOpen(at)) continue;
    trial.like(known).cross(at);
    if (trial.settle().broken >= 0) return { put: LAMP, cells: [at], rule: 'must', by: trial.broken };
    if (chain) continue;
    trial.like(known).lamp(at);
    if (trial.settle().broken >= 0) chain = { put: CROSS, cells: [at], rule: 'chain', by: trial.broken };
  }
  return chain;
}

// ---------- making one ----------

/** Walls to a hundred cells, and how many of them keep their number at least. */
const WALLS = 22;
const KEEP: Record<Level, number> = { easy: 58, medium: 42, hard: 60 };

/** The same seen from the other side, in the mirror, or from every side: a plan looks drawn, not spilled. */
function twins(grid: Grid, way: number, at: number): number[] {
  const { cols, rows } = grid;
  const [x, y] = [grid.col(at), grid.row(at)];
  if (way === 0) return [at, grid.at(cols - 1 - x, rows - 1 - y)];
  if (way === 1) return [at, grid.at(cols - 1 - x, y)];
  return [at, grid.at(cols - 1 - y, x), grid.at(cols - 1 - x, rows - 1 - y), grid.at(y, rows - 1 - x)];
}
function build(grid: Grid, rng: Rng): number[] | null {
  const walls = Array<number>(grid.size).fill(FLOOR);
  const way = rng.below(grid.cols === grid.rows ? 3 : 2);
  const want = div(grid.size * (WALLS - 3 + rng.below(7)), 100);
  let built = 0;
  for (const at of rng.shuffle(walls.map((_, one) => one))) {
    if (built >= want) break;
    if (walls[at] !== FLOOR) continue;
    const cells = [...new Set(twins(grid, way, at))];
    for (const one of cells) walls[one] = BLANK;
    // No four in a block, and no cell shut in by itself.
    const good = cells.every((one) => {
      const [x, y] = [grid.col(one), grid.row(one)];
      const wall = (dx: number, dy: number) => grid.at(x + dx, y + dy) >= 0 && walls[grid.at(x + dx, y + dy)] === BLANK;
      const block = [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([dx, dy]) => wall(dx!, 0) && wall(0, dy!) && wall(dx!, dy!));
      return !block && grid.near(one).every((next) => walls[next] === BLANK || grid.near(next).some((far) => walls[far] === FLOOR));
    });
    if (good) built += cells.length;
    else for (const one of cells) walls[one] = FLOOR;
  }
  return built * 100 >= grid.size * (WALLS - 5) ? walls : null;
}
/** Lamps at random until all is lit: no lamp goes where light falls already, so none sees another. */
function furnish(plan: Plan, rng: Rng): Set<number> {
  const lamps = new Set<number>();
  const lit = new Set<number>();
  for (const at of rng.shuffle(plan.walls.flatMap((wall, one) => (wall === FLOOR ? [one] : [])))) {
    if (lit.has(at)) continue;
    lamps.add(at);
    for (const one of plan.reach[at]!) lit.add(one);
  }
  return lamps;
}

/**
 * Hard ones of 14 × 14, made here in the same way. Now and then a new one takes
 * too long to find, and one of these is turned about instead.
 */
export const SPARE = [
  '.....#...2.##.#..2..........#...01..2.........#....2..#.#..#....3.#1....2.3.#....#.1........#..........#........1.1....#.0.2....#2.#....1..#.0..#....1.........2..#1...1..........2..1.10.1...0.....',
  '......#..##..#....01..0....0....1....#..#.2..............2.#.....0...........0.1.#.#..#.........###3.........#..#.#.#.0...........#.....2.#..............2.#..3....#....1....2..#0....#..1#..0......',
  '....#......#...1....#..01..#.#...3.1.#.................#....0.#........2..#..1..#...#..#....0#...##...2#....1..1...1..3..1..#........#.0....1.................#.3.#...#.#..1#..3....2...#......1....',
  '..#01..1........1.....2.1...............1#.2...#...#...1...1..2#.....#.2........3...#...#....1........2....#...#...#........#.#.....00..0...#...#...#...0.#2...............1.3.....#........2..0#0..',
];
export const readPlan = (text: string): number[] => [...text].map((one) => (one === '.' ? FLOOR : one === '#' ? BLANK : Number(one)));
function turned(walls: readonly number[], side: number, rng: Rng): number[] {
  const [flipX, flipY, swap] = [rng.below(2), rng.below(2), rng.below(2)];
  return walls.map((_, at) => {
    const x = flipX ? side - 1 - (at % side) : at % side;
    const y = flipY ? side - 1 - div(at, side) : div(at, side);
    return walls[swap ? x * side + y : y * side + x]!;
  });
}

/** So often lamps are set out on one plan before the next is drawn: a new plan costs more. */
const SETS = 5;
/** So often it solves one before the best so far will do. */
const ENOUGH = 120;

/** The walls of a puzzle with one answer that takes the reasoning of its level: all of it, and no more. */
export function make(cols: number, rows: number, level: Level, rng: Rng): number[] {
  const grid = gridOf(cols, rows);
  const most = LEVELS.indexOf(level) + 1;
  /** How much of its level's reasoning it takes, and how much is plenty. */
  const worth = ({ looks, trials }: Solved): number => [1, looks, trials][most - 1]!;
  const plenty = [1, Math.max(1, div(grid.size, 30)), grid.size > 100 ? 1 : 2][most - 1]!;
  let best: { walls: number[]; worth: number } | null = null;
  let bare: Plan | null = null;
  let sets = 0;
  let spent = 0;
  while (!best || (best.worth < plenty && spent < ENOUGH)) {
    if (level === 'hard' && grid.size === 196 && spent > 2 * ENOUGH) return turned(readPlan(rng.pick(SPARE)), 14, rng);
    if (!bare || sets === SETS) {
      const blank = build(grid, rng);
      if (!blank) continue;
      bare = planOf(cols, rows, blank);
      sets = 0;
    }
    sets++;
    const plan = bare;
    const lamps = furnish(plan, rng);
    let walls = plan.walls.map((wall, at) => (wall === FLOOR ? FLOOR : plan.floorBy[at]!.filter((one) => lamps.has(one)).length));
    const order = rng.shuffle(walls.flatMap((wall, at) => (wall === FLOOR ? [] : [at])));
    const least = div(order.length * KEEP[level], 100);
    let found: Solved = { lamps: null, looks: 0, trials: 0 };
    let left = order.length;
    /** Takes these walls if this much reasoning still solves them. */
    const take = (next: number[], reach: number): boolean => {
      spent++;
      const now = solve({ ...plan, walls: next }, reach, lamps);
      if (now.lamps) [walls, found] = [next, now];
      return now.lamps !== null;
    };
    // By lighter reasoning first, which is quick to check: the last few numbers make a hard one.
    const light = Math.min(most, 2);
    if (!take(walls, light)) continue;
    for (const reach of light < most ? [light, most] : [most]) {
      for (const at of order) {
        if (reach === most && left <= least && worth(found) >= plenty) break;
        if (walls[at] !== BLANK && take(walls.map((wall, one) => (one === at ? BLANK : wall)), reach)) left--;
      }
    }
    if (worth(found) > (best?.worth ?? 0)) best = { walls, worth: worth(found) };
  }
  return best.walls;
}
