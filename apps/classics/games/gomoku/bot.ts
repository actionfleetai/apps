// The computer player. For every free point and direction it keeps what a stone
// of either colour would make there: a five, a four, an open three. Those
// numbers change only near a stone put down, so it can try many moves. It looks
// for a chain of fours that wins, for one that it has to stop, and then searches
// the few best points a few moves deep.
import { div, type Rng } from '../../kit/rules/index.ts';
import { DARK, ends, judge, LIGHT, makes, REACH, runOf, straight, takenBy, WAYS, type Line } from './lines.ts';
import type { Move, O, State } from './rules.ts';

const WIN = 1_000_000;
const SURE = WIN / 2;

/** What a stone makes in one direction. */
const NOTHING = 0, TWO = 1, OPEN_TWO = 2, THREE = 3, OPEN_THREE = 4, FOUR = 5, OPEN_FOUR = 6, FIVE = 7, LONG = 8, TWO_FOURS = 9;
/** What a stone makes in all four, 1 to 3 for little. A four, and all above it, must be answered. */
const MAY_BE_BARRED = 0, JOINED_THREES = 5, A_FOUR = 6, FOUR_THREE = 7, WINS_NEXT = 8, WINS = 9;

const LEVELS = [
  { tries: 0, depth: 0, wide: 0, noise: 0, chain: 0, rush: 0 },
  { tries: 1200, depth: 2, wide: 8, noise: 24, chain: 0, rush: 0 },
  { tries: 6500, depth: 12, wide: 11, noise: 3, chain: 1500, rush: 3000 },
];

// ---------- what a line is worth ----------

const POWERS = Array.from({ length: 2 * REACH }, (_, k) => 3 ** k);
const CODES = 3 ** (2 * REACH);
/** The places of a line but its middle. */
const PLACES = Array.from({ length: 2 * REACH + 1 }, (_, k) => k).filter((k) => k !== REACH);

interface Sheet {
  /** By the code of a line, 1 more than what is above; 0 is not known yet. */
  shape: Uint8Array;
  worth: Int16Array;
}
const sheets = new Map<string, Sheet>();
const sheetOf = (six: boolean, exact: boolean): Sheet => {
  const key = `${six}${exact}`;
  let sheet = sheets.get(key);
  if (!sheet) sheets.set(key, (sheet = { shape: new Uint8Array(CODES), worth: new Int16Array(CODES) }));
  return sheet;
};

const WORTH = [0, 6, 16, 18, 60, 64, 260, 900, 0, 200];
/** Six in a row: by the most stones of one's own in a stretch of six with nothing in the way. */
const WORTH_SIX = [0, 1, 5, 14, 40, 60, 900];

function read(code: number, six: boolean, exact: boolean): [shape: number, worth: number] {
  const line: Line = Array(2 * REACH + 1).fill(1);
  for (const place of PLACES) {
    line[place] = code % 3;
    code = (code / 3) | 0;
  }
  const need = six ? 6 : 5;
  // Stretches that have room, and the stones in the fullest.
  let room = 0, most = 0;
  for (let from = REACH - need + 1; from <= REACH; from++) {
    let own = 0;
    for (let k = from; k < from + need; k++) own += line[k] === 2 ? -99 : line[k]!;
    if (own > 0) room++;
    if (own > most) most = own;
  }
  if (six) return [[NOTHING, NOTHING, TWO, OPEN_TWO, FOUR, OPEN_FOUR, FIVE][most]!, WORTH_SIX[most]! * 2 + room * (most > 1 ? most : 1)];
  const shape = shapeOf(line, exact, most);
  return [shape, WORTH[shape]! + room];
}
function shapeOf(line: Line, exact: boolean, most: number): number {
  if (makes(line, 5, exact)) return FIVE;
  if (exact && runOf(line) > 5) return LONG;
  const open = ends(line, 5, exact).length;
  if (open > 1) return !exact || straight(line) ? OPEN_FOUR : TWO_FOURS;
  if (open) return FOUR;
  if (most < 2) return NOTHING;
  let best = most > 2 ? THREE : TWO;
  for (let k = 1; k < 2 * REACH; k++) {
    if (line[k] !== 0) continue;
    line[k] = 1;
    const next = ends(line, 5, exact).length;
    if (next > 1) best = Math.max(best, OPEN_THREE);
    else if (most === 2) {
      for (let j = k + 1; j < 2 * REACH; j++) {
        if (line[j] !== 0) continue;
        line[j] = 1;
        if (ends(line, 5, exact).length > 1) best = OPEN_TWO;
        line[j] = 0;
      }
    }
    line[k] = 0;
  }
  return best;
}

// ---------- the board, as it thinks ----------

/** By size: for a point, a direction and a place in its line, the point that sees it there. */
const seers = new Map<number, Int16Array>();
function seersOf(size: number): Int16Array {
  let all = seers.get(size);
  if (all) return all;
  all = new Int16Array(size * size * 4 * PLACES.length).fill(-1);
  for (let at = 0; at < size * size; at++) {
    for (const [way, [dx, dy]] of WAYS.entries()) {
      for (const [k, place] of PLACES.entries()) {
        const x = (at % size) - dx * (place - REACH), y = ((at / size) | 0) - dy * (place - REACH);
        if (x >= 0 && y >= 0 && x < size && y < size) all[(at * 4 + way) * PLACES.length + k] = y * size + x;
      }
    }
  }
  seers.set(size, all);
  return all;
}

class Spent extends Error {}

class Mind {
  readonly o: O;
  readonly size: number;
  readonly cells: number[];
  /** The colour to play, and how many stones it still puts down. */
  stone: number;
  left: number;
  pairs: [number, number];
  tries = 0;
  /** By colour: the code of every line, what it makes, its worth, and for a point the worth and the rank of all four. */
  private code = [new Uint16Array(0), new Uint16Array(0)];
  private shape = [new Uint8Array(0), new Uint8Array(0)];
  private worth = [new Int16Array(0), new Int16Array(0)];
  private total = [new Int16Array(0), new Int16Array(0)];
  readonly rank = [new Uint8Array(0), new Uint8Array(0)];
  /** By colour: how many free points have each rank, and the worth of them all. */
  readonly many = [new Int32Array(10), new Int32Array(10)];
  readonly sum = [0, 0];
  private seen: Int16Array;
  private sheet: Sheet[];
  private exact: boolean[];

  constructor(state: State) {
    const { o } = state;
    const all = o.size * o.size;
    this.o = o;
    this.size = o.size;
    this.cells = Array<number>(all).fill(0);
    this.stone = state.stone;
    this.left = state.left;
    this.pairs = [...state.pairs];
    this.seen = seersOf(o.size);
    this.exact = [o.exact || o.limits, o.exact];
    this.sheet = this.exact.map((exact) => sheetOf(o.six, exact));
    for (const side of [0, 1]) {
      this.code[side] = new Uint16Array(all * 4);
      this.shape[side] = new Uint8Array(all * 4);
      this.worth[side] = new Int16Array(all * 4);
      this.total[side] = new Int16Array(all);
      this.rank[side] = new Uint8Array(all);
    }
    // The edge is in the way of both.
    for (let at = 0; at < all; at++) {
      for (const [way, [dx, dy]] of WAYS.entries()) {
        let code = 0;
        for (const [k, place] of PLACES.entries()) {
          const x = (at % o.size) + dx * (place - REACH), y = ((at / o.size) | 0) + dy * (place - REACH);
          if (x < 0 || y < 0 || x >= o.size || y >= o.size) code += 2 * POWERS[k]!;
        }
        for (const side of [0, 1]) this.setLine(side, at, way, code);
      }
      for (const side of [0, 1]) {
        this.rank[side]![at] = this.rankOf(side, at);
        this.count(side, at, 1);
      }
    }
    state.cells.forEach((stone, at) => stone && this.put(at, stone));
  }

  /** A line has changed: what it makes now. Its point's worth goes with it, not its rank. */
  private setLine(side: number, at: number, way: number, code: number): void {
    const { shape, worth } = this.sheet[side]!;
    if (!shape[code]) {
      const [a, b] = read(code, this.o.six, this.exact[side]!);
      shape[code] = a + 1;
      worth[code] = b;
    }
    const line = at * 4 + way;
    this.code[side]![line] = code;
    this.shape[side]![line] = shape[code]! - 1;
    this.total[side]![at]! += worth[code]! - this.worth[side]![line]!;
    this.worth[side]![line] = worth[code]!;
  }
  /** Adds a free point to the counts, or takes it out. */
  private count(side: number, at: number, by: 1 | -1): void {
    this.many[side]![this.rank[side]![at]!]! += by;
    this.sum[side]! += by * this.total[side]![at]!;
  }
  private rankOf(side: number, at: number): number {
    let fours = 0, threes = 0, twos = 0, next = false, long = false;
    for (let line = at * 4; line < at * 4 + 4; line++) {
      const shape = this.shape[side]![line]!;
      if (shape === FIVE) return WINS;
      if (shape === OPEN_FOUR) next = true;
      if (shape === OPEN_FOUR || shape === FOUR) fours++;
      else if (shape === TWO_FOURS) fours += 2;
      else if (shape === OPEN_THREE) threes++;
      else if (shape === OPEN_TWO) twos++;
      else if (shape === LONG) long = true;
    }
    if (this.o.six) return next ? WINS_NEXT : fours > 1 ? FOUR_THREE : fours ? A_FOUR : Math.min(3, 1 + twos);
    if (this.o.limits && side === 0 && (long || fours > 1 || threes > 1)) return MAY_BE_BARRED;
    if (next || fours > 1) return WINS_NEXT;
    if (fours) return threes ? FOUR_THREE : A_FOUR;
    return threes > 1 ? JOINED_THREES : threes ? 4 : Math.min(3, 1 + twos);
  }
  /** A stone appears (`by` 1) or goes (-1): whatever sees it looks again. */
  private change(at: number, stone: number, by: 1 | -1): void {
    const { seen, cells } = this;
    for (let side = 0; side < 2; side++) {
      const codes = this.code[side]!, shapes = this.shape[side]!, total = this.total[side]!, rank = this.rank[side]!, many = this.many[side]!;
      const step = by * (stone === side + 1 ? 1 : 2);
      let sum = 0;
      for (let k = 0, from = at * 4 * PLACES.length; k < 4 * PLACES.length; k++) {
        const other = seen[from + k]!;
        if (other < 0) continue;
        const way = (k / PLACES.length) | 0;
        const line = other * 4 + way;
        const shape = shapes[line]!, worth = total[other]!;
        this.setLine(side, other, way, codes[line]! + step * POWERS[k % PLACES.length]!);
        const free = cells[other] === 0;
        if (free) sum += total[other]! - worth;
        if (shapes[line] === shape) continue;
        const now = this.rankOf(side, other);
        if (free) {
          many[rank[other]!]!--;
          many[now]!++;
        }
        rank[other] = now;
      }
      this.sum[side]! += sum;
    }
  }
  private put(at: number, stone: number): void {
    this.count(0, at, -1);
    this.count(1, at, -1);
    this.cells[at] = stone;
    this.change(at, stone, 1);
  }
  private lift(at: number): void {
    const stone = this.cells[at]!;
    this.change(at, stone, -1);
    this.cells[at] = 0;
    this.count(0, at, 1);
    this.count(1, at, 1);
  }

  /** Plays a stone and gives back how to undo it. */
  play(at: number): () => void {
    this.tries--;
    const { stone, left } = this;
    this.put(at, stone);
    const gone = this.o.captures ? takenBy(this.cells, this.size, at, stone) : [];
    for (const one of gone) this.lift(one);
    this.pairs[stone - 1]! += gone.length / 2;
    if (--this.left === 0) {
      this.stone = 3 - stone;
      this.left = this.o.six ? 2 : 1;
    }
    return () => {
      this.stone = stone;
      this.left = left;
      this.pairs[stone - 1]! -= gone.length / 2;
      for (const one of gone) this.put(one, 3 - stone);
      this.lift(at);
    };
  }
  barred(at: number): boolean {
    if (!this.o.limits || this.stone !== DARK || this.rank[0]![at] !== MAY_BE_BARRED) return false;
    const said = judge(this.cells, this.size, at);
    return said !== null && said !== 'five';
  }
  takes(at: number, stone: number): number {
    return this.o.captures ? takenBy(this.cells, this.size, at, stone).length / 2 : 0;
  }

  /** What a point is worth to whoever plays there next: its own lines, and those it spoils, by how much it heeds them. */
  value(at: number, heed = 4): number {
    const me = this.stone - 1, them = 1 - me;
    let value = (this.total[me]![at]! + RANK_WORTH[this.rank[me]![at]!]!) * 5 + (this.total[them]![at]! + RANK_WORTH[this.rank[them]![at]!]!) * heed;
    if (this.o.captures) value += 260 * this.takes(at, this.stone) * (1 + this.pairs[me]!) + 220 * this.takes(at, 3 - this.stone) * (1 + this.pairs[them]!);
    return value;
  }

  /** The points worth a look, the best first. `must`: only these answer a threat. */
  choices(wide: number): { points: number[]; must: boolean } {
    const me = this.stone - 1, them = 1 - me;
    const [mine, theirs] = [this.rank[me]!, this.rank[them]!];
    const many = this.many[them]!;
    const { six, captures } = this.o;
    // Six: a stretch with four of theirs is lost if it stays. Five: they win at one point, or make an open four.
    const five = many[WINS]! > 0;
    const danger = five || many[WINS_NEXT]! > 0;
    const from = !danger ? 0 : six ? WINS_NEXT : five ? WINS : A_FOUR;
    const most = danger ? wide + 4 : wide;
    const points: number[] = [], values: number[] = [];
    for (let at = 0; at < this.cells.length; at++) {
      if (this.cells[at]) continue;
      if (danger && theirs[at]! < from && (five || six || mine[at]! < A_FOUR) && !(captures && this.takes(at, this.stone))) continue;
      const value = this.value(at);
      if ((!danger && value <= LEAST) || (points.length === most && value <= values[most - 1]!) || this.barred(at)) continue;
      let k = points.length === most ? most - 1 : points.length;
      for (; k > 0 && values[k - 1]! < value; k--) [points[k], values[k]] = [points[k - 1]!, values[k - 1]!];
      [points[k], values[k]] = [at, value];
    }
    return { points, must: danger };
  }

  /** Won with the next stone or two, or 0. */
  won(): number {
    const many = this.many[this.stone - 1]!;
    if (many[WINS]! > 0) return WIN;
    if (this.o.six) return this.left === 2 && many[WINS_NEXT]! > 0 ? WIN : 0;
    if (this.o.captures) {
      if (this.pairs[this.stone - 1]! >= 3) for (let at = 0; at < this.cells.length; at++) if (!this.cells[at] && this.pairs[this.stone - 1]! + this.takes(at, this.stone) >= 5) return WIN;
      return 0;
    }
    return this.many[2 - this.stone]![WINS]! === 0 && many[WINS_NEXT]! > 0 ? WIN - 2 : 0;
  }
  /** How it stands for whoever is to play. */
  stand(): number {
    const me = this.stone - 1, them = 1 - me;
    const mine = this.many[me]!, theirs = this.many[them]!;
    let worth = this.sum[me]! - this.sum[them]! + div(this.sum[me]!, 8);
    if (this.o.six) return worth + (this.left === 2 ? 60 : 30) * (1 + Math.min(4, mine[A_FOUR]!)) - (theirs[FOUR_THREE]! > 0 ? 120 : 0);
    const quiet = theirs[WINS_NEXT] === 0;
    if (mine[FOUR_THREE]! > 0) worth += quiet ? 2600 : 1200;
    else if (mine[JOINED_THREES]! > 0 && quiet) worth += theirs[A_FOUR]! > 0 ? 500 : 1500;
    if (!quiet) worth -= 250;
    if (theirs[FOUR_THREE]! > 0) worth -= 500;
    if (theirs[JOINED_THREES]! > 0) worth -= 200;
    if (this.o.captures) worth += 170 * (this.pairs[me]! * (this.pairs[me]! + 1) - this.pairs[them]! * (this.pairs[them]! + 1));
    return worth;
  }

  /** What the position is worth to whoever is to play. `done`: first stones of this turn whose pairs were all tried. */
  look(depth: number, wide: number, alpha: number, beta: number, ply: number, done: number[] = []): number {
    if (this.tries <= 0) throw new Spent();
    const won = this.won();
    if (won) return won - ply;
    const forced = this.many[2 - this.stone]![WINS]! > 0 && !this.o.six;
    if (forced && !this.o.captures && this.many[2 - this.stone]![WINS]! > 1) return ply + 2 - WIN;
    if ((depth <= 0 && !forced) || ply > 24) return this.stand();
    const { points, must } = this.choices(wide);
    // No way to stop them, or none that dark may use.
    if (!points.length) return must ? ply + 2 - WIN : 0;
    let best = -Infinity;
    const tried: number[] = [];
    for (const at of points) {
      if (done.includes(at)) continue;
      const same = this.left > 1;
      const undo = this.play(at);
      // An answer there is no choice about costs no depth.
      const next = forced ? depth : depth - 1;
      const worth = same ? this.look(next, wide, alpha, beta, ply + 1, tried) : -this.look(next, wide, -beta, -alpha, ply + 1);
      undo();
      tried.push(at);
      if (worth > best) best = worth;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best === -Infinity ? this.stand() : best;
  }

  /** A win by fours alone, each answered in the one way there is: its first point, or -1. */
  chain(budget: { left: number }, depth = 12): number {
    const me = this.stone - 1, them = 1 - me;
    const block = this.many[them]![WINS]! > 0;
    if (block && this.many[them]![WINS]! > 1) return -1;
    for (let at = 0; at < this.cells.length; at++) {
      const rank = this.rank[me]![at]!;
      if (this.cells[at] || rank < A_FOUR || (block && this.rank[them]![at] !== WINS) || this.barred(at)) continue;
      if (rank >= WINS_NEXT && !block) return at;
      if (depth === 0 || budget.left-- <= 0) return -1;
      const undo = this.play(at);
      let good = false;
      if (this.many[them]![WINS] === 0) {
        if (this.many[me]![WINS]! > 1) good = true;
        else {
          const answer = this.rank[me]!.findIndex((one, cell) => one === WINS && !this.cells[cell]);
          if (answer >= 0 && this.barred(answer)) good = true;
          else if (answer >= 0) {
            const back = this.play(answer);
            good = this.chain(budget, depth - 1) >= 0;
            back();
          }
        }
      }
      undo();
      if (good) return at;
    }
    return -1;
  }
  /** The same for the other side, as if it were its turn. */
  chainOfOther(budget: { left: number }): number {
    this.stone = 3 - this.stone;
    const at = this.chain(budget);
    this.stone = 3 - this.stone;
    return at;
  }

  /**
   * Six in a row: a win by turns that each need two stones to stop, until two are
   * not enough. Its next point, or -1. The answer it reckons with is a stone on
   * every point that could be one, so what it finds holds against any two.
   */
  rush(budget: { left: number }, depth = 5): number {
    const me = this.stone - 1;
    const first = this.left === 2;
    const points: { at: number; value: number }[] = [];
    for (let at = 0; at < this.cells.length; at++) {
      if (!this.cells[at] && this.rank[me]![at]! >= (first ? 2 : A_FOUR)) points.push({ at, value: this.value(at, 1) });
    }
    points.sort((a, b) => b.value - a.value);
    for (const { at } of points.slice(0, 10)) {
      if (budget.left-- <= 0) return -1;
      const undo = this.play(at);
      const good = first ? this.rush(budget, depth) >= 0 : this.pressed(budget, depth);
      undo();
      if (good) return at;
    }
    return -1;
  }
  /** Points where a colour has four or five in a stretch of six with room: it wins there with one stone or two. */
  private open(side: number): number {
    return this.many[side]![WINS_NEXT]! + this.many[side]![WINS]!;
  }
  /** Whether the side to play, with its two stones, is lost to what the other threatens. */
  private pressed(budget: { left: number }, depth: number): boolean {
    const { stone } = this;
    const me = 2 - stone;
    if (this.open(1 - me) || !this.open(me)) return false;
    const answers = this.cells.flatMap((one, at) => (!one && this.rank[me]![at]! >= WINS_NEXT ? [at] : []));
    let two = false;
    for (const [n, one] of answers.entries()) {
      budget.left--;
      this.put(one, stone);
      const enough = !this.open(me);
      for (let k = n + 1; k < answers.length && !enough && !two; k++) {
        budget.left--;
        this.put(answers[k]!, stone);
        two = !this.open(me);
        this.lift(answers[k]!);
      }
      this.lift(one);
      if (enough) return false;
    }
    if (!two) return true;
    if (depth === 0 || budget.left <= 0) return false;
    for (const at of answers) this.put(at, stone);
    Object.assign(this, { stone: 3 - stone, left: 2 });
    const good = !this.open(1 - me) && this.rush(budget, depth - 1) >= 0;
    Object.assign(this, { stone, left: 2 });
    for (const at of answers) this.lift(at);
    return good;
  }
}
/** A point worth less has nothing near it. */
const LEAST = 90;
/** Within this much, neither side is ahead. */
const EVEN = 130;
const RANK_WORTH = [0, 0, 6, 14, 30, 220, 90, 700, 1500, 9000];

// ---------- choosing ----------

/** Unwraps a search that ran out of tries in the middle of a move. */
function whole<T>(state: State, tries: number, search: (mind: Mind) => T, otherwise: T): T {
  const mind = new Mind(state);
  mind.tries = tries;
  try {
    return search(mind);
  } catch (error) {
    if (error instanceof Spent) return otherwise;
    throw error;
  }
}

function best(state: State, allowed: Set<number>, how: (typeof LEVELS)[number], rng: Rng): number {
  const mind = new Mind(state);
  const { six, captures } = state.o;
  // Fours only make sense one stone at a time, and where nothing can be taken away.
  const chains = how.chain > 0 && !six && !captures;
  if (chains && !mind.won()) {
    const at = mind.chain({ left: how.chain });
    if (at >= 0 && allowed.has(at)) return at;
  }
  if (six && how.rush > 0 && !mind.won()) {
    const at = mind.rush({ left: how.rush });
    if (at >= 0) return at;
  }
  const { points } = mind.choices(how.wide * 2);
  let list = points.filter((at) => allowed.has(at));
  if (mind.won()) {
    const me = mind.stone - 1;
    const now = Math.max(...[...allowed].map((at) => mind.rank[me]![at]!));
    const pair = [...allowed].find((at) => captures && mind.pairs[me]! + mind.takes(at, mind.stone) >= 5);
    return now < WINS && pair !== undefined ? pair : [...allowed].find((at) => mind.rank[me]![at] === now)!;
  }
  if (!list.length) return -1;
  const last = six && how.rush > 0 && mind.left === 1;
  if (list.length > 1 && (last || (chains && mind.chainOfOther({ left: how.chain }) >= 0))) {
    const safe = list.filter((at) => {
      const undo = mind.play(at);
      const lost = last ? mind.won() > 0 || mind.rush({ left: 250 }) >= 0 : mind.chain({ left: 250 }) >= 0;
      undo();
      return !lost;
    });
    if (safe.length) list = safe;
  }
  let ranked = list.slice(0, how.wide + 6).map((at) => ({ at, worth: 0, luck: rng.below(how.noise + 1) }));
  // Looking for pairs to take is slow.
  mind.tries = captures ? div(how.tries, 3) : how.tries;
  // With two stones a turn, a turn is twice as deep.
  const deepest = six ? 2 * how.depth : how.depth;
  for (let depth = 1; depth <= deepest && ranked.length > 1; depth++) {
    const kept = ranked.map((one) => ({ ...one }));
    let alpha = -Infinity;
    const same = mind.left > 1;
    const done: number[] = [];
    try {
      for (const one of ranked) {
        const undo = mind.play(one.at);
        const floor = alpha === -Infinity ? -Infinity : alpha - how.noise;
        one.worth = one.luck + (same ? mind.look(depth - 1, how.wide, floor, Infinity, 1, done) : -mind.look(depth - 1, how.wide, -Infinity, -floor, 1));
        undo();
        done.push(one.at);
        if (one.worth > alpha) alpha = one.worth;
      }
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
      // What was looked at so far, the old favourite among it, still counts. This mind is lost halfway: no more depth.
      const seen = ranked.slice(0, done.length).sort((a, b) => b.worth - a.worth);
      return (seen[0] ?? kept[0]!).at;
    }
    ranked.sort((a, b) => b.worth - a.worth);
    if (ranked[0]!.worth > SURE || ranked[1]!.worth < -SURE) break;
  }
  return ranked[0]!.at;
}

/** A child's eye: it sees its own five, mostly sees the other's, likes to build, and every other turn forgets that it is not alone. */
function simple(state: State, allowed: Set<number>, rng: Rng): number {
  const mind = new Mind(state);
  const [me, them] = [mind.stone - 1, 2 - mind.stone];
  const heed = rng.below(2) * 3;
  let found = -1, most = -1;
  for (const at of allowed) {
    const mine = mind.rank[me]![at]!, theirs = mind.rank[them]![at]!;
    let value = rng.below(120) + div(mind.value(at, heed), 12);
    if (mine === WINS || (state.o.six && state.left === 2 && mine === WINS_NEXT)) value += 100_000;
    else if (theirs === WINS && rng.chance(4, 5)) value += 50_000;
    if (value > most) [found, most] = [at, value];
  }
  return found;
}

/** Whether a colour stands better, as far as a short search tells. */
export function leads(state: State, stone: number): boolean {
  const worth = whole(state, 1500, (mind) => mind.look(2, 7, -Infinity, Infinity, 0), 0);
  return (state.stone === stone ? worth : -worth) > EVEN;
}

/** How the position is for light, who plays next, as far as a short search tells. */
const forLight = (state: State, tries: number): number => {
  const next: State = { ...state, phase: 'play', stone: LIGHT, left: 1 };
  return whole(next, tries, (mind) => {
    const at = mind.chain({ left: 200 });
    return at >= 0 ? WIN : mind.look(4, 7, -Infinity, Infinity, 0);
  }, null) ?? whole(next, tries, (mind) => mind.look(1, 7, -Infinity, Infinity, 0), 0);
};

/** One stone of the opening: neither side should want the position too much. */
function lay(state: State, allowed: number[], level: number, rng: Rng): number {
  const { size } = state.o;
  const mid = size >> 1;
  const far = (at: number, to: number) => Math.max(Math.abs((at % size) - (to % size)), Math.abs(((at / size) | 0) - ((to / size) | 0)));
  if (state.count === 0) return rng.pick(allowed.filter((at) => allowed.length === 1 || far(at, mid * size + mid) <= 4));
  const first = state.cells.findIndex((stone) => stone !== 0);
  const about = allowed.filter((at) => far(at, first) <= 4 && (at % size) * (at % size - size + 1) !== 0);
  // The last stone settles it. The ones before only have to be near.
  if (state.left > 1 || level === 1) return rng.pick(about.length ? about : allowed);
  let found = about[0] ?? allowed[0]!, least = Infinity;
  for (const at of rng.shuffle(about).slice(0, level === 3 ? 12 : 5)) {
    const cells = [...state.cells];
    cells[at] = state.stone;
    const worth = Math.abs(forLight({ ...state, cells }, 350));
    if (worth < least) [found, least] = [at, worth];
  }
  return found;
}

export function think(state: State, moves: Move[], level: 1 | 2 | 3, rng: Rng): Move {
  if (moves.length === 1) return moves[0]!;
  if (state.phase === 'choose') {
    if (level === 1) return rng.pick(moves);
    const worth = forLight(state, level === 3 ? 3500 : 800);
    if (Math.abs(worth) < EVEN && moves.length > 2) return { take: 'more' };
    return { take: worth > 0 ? 'light' : 'dark' };
  }
  const points = moves.flatMap((move) => ('at' in move ? [move.at] : []));
  if (state.phase === 'lay') return { at: lay(state, points, level, rng) };
  const allowed = new Set(points);
  if (state.count === 0) return { at: (state.o.size * state.o.size - 1) / 2 };
  const at = level === 1 ? simple(state, allowed, rng) : best(state, allowed, LEVELS[level - 1]!, rng);
  // Nothing worth having: any point will do.
  return { at: at >= 0 ? at : rng.pick(points) };
}
