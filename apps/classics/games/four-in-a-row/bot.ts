// The computer player: alpha-beta over a rack that is changed and changed back.
// Every line knows how many discs each side has in it, so a win, a threat and
// the worth of a position are known at once, and most of the time goes into
// looking further ahead.
import type { Rng } from '../../kit/rules/index.ts';

export interface Rack {
  cols: number;
  rows: number;
  /** Every line, as holes counted row by row from the top left. */
  lines: number[][];
  line: number;
  pop: boolean;
  lose: boolean;
  /** 0 free, 1 and 2 the two sides, 3 a block. */
  cells: readonly number[];
  turn: number;
}

/** `work`: how many times it may bring a line up to date. `wild`: moves in ten that are any move at all. `noise`: how much worse a move may be and still be played. */
const LEVELS = [
  { work: 5_000, depth: 1, noise: 30, wild: 5 },
  { work: 60_000, depth: 4, noise: 5, wild: 0 },
  { work: 800_000, depth: 60, noise: 1, wild: 0 },
];
const WON = 100_000;
/** Beyond this, a worth is a win that was seen. */
const SURE = WON - 1000;
const EXACT = 1, LEAST = 2, MOST = 3;
const SLOTS = 1 << 16;

class Search {
  private readonly rack: Rack;
  private readonly rows: number;
  private readonly cols: number;
  /** By column, from the foot up. */
  private readonly board: Int8Array;
  private readonly height: Int8Array;
  private readonly room: number;
  /** The lines through each hole. */
  private readonly through: Int32Array[];
  private readonly holes: Int32Array[];
  /** Discs of each side in each line: line × 2 + side. */
  private readonly count: Int8Array;
  private readonly made = [0, 0];
  /** Lines that lack one disc. */
  private readonly near = [0, 0];
  /** What each line is worth to the first side, and all of them. */
  private readonly worths: Int32Array;
  private sum = 0;
  private readonly weight: number[];
  /** Whether it matters how high the last hole of a line is: see `value`. */
  private readonly parity: boolean;
  private readonly order: Int32Array;
  private readonly liked: Int32Array;
  private low = 0;
  private high = 0;
  private readonly keys: Int32Array;
  private readonly table = new Int32Array(SLOTS * 4);
  /** Lines it may still look at: what a search costs, however long the lines and whatever the moves. */
  private left = 0;

  constructor(rack: Rack, work: number) {
    this.rack = rack;
    const { cols, rows, cells, line } = rack;
    this.cols = cols;
    this.rows = rows;
    this.board = new Int8Array(cols * rows);
    this.height = new Int8Array(cols);
    this.room = cells.filter((one) => one === 0).length;
    const place = (at: number) => (at % cols) * rows + rows - 1 - Math.floor(at / cols);
    this.holes = rack.lines.filter((one) => one.every((at) => cells[at] !== 3)).map((one) => Int32Array.from(one, place));
    const through: number[][] = Array.from({ length: cols * rows }, () => []);
    this.holes.forEach((holes, n) => holes.forEach((at) => through[at]!.push(n)));
    this.through = through.map((one) => Int32Array.from(one));
    this.count = new Int8Array(this.holes.length * 2);
    this.worths = new Int32Array(this.holes.length);
    this.weight = [0, 1, 5, 24, 60, 0].slice(0, line).concat(0);
    this.parity = !rack.pop && !rack.lose && rows % 2 === 0 && !cells.includes(3);
    // The middle first: more lines go through it.
    this.order = Int32Array.from(Array.from({ length: cols }, (_, col) => col).sort((a, b) => Math.abs(2 * a - cols + 1) - Math.abs(2 * b - cols + 1)));
    this.liked = new Int32Array(cols * rows * 2);
    this.keys = new Int32Array(cols * rows * 4);
    for (let n = 0, seed = 0x2545f491; n < this.keys.length; n++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      this.keys[n] = seed;
    }
    for (let col = 0; col < cols; col++) {
      for (let up = 0; up < rows; up++) {
        const one = cells[(rows - 1 - up) * cols + col]!;
        if (!one) break;
        this.height[col]!++;
        if (one === 3) this.board[col * rows + up] = 3;
        else this.set(col * rows + up, one - 1);
      }
    }
    this.left = work;
  }

  /** What a line is worth to the first side. Only its own holes matter, so that taking a disc back takes this back. */
  private value(n: number): number {
    const a = this.count[n * 2]!, b = this.count[n * 2 + 1]!;
    if (a && b) return 0;
    let worth = this.weight[a || b]!;
    if (this.parity && (a || b) === this.rack.line - 1) {
      // When the rack fills up, the first side gets the odd rows and the second the even ones.
      const holes = this.holes[n]!;
      let k = 0;
      while (this.board[holes[k]!]) k++;
      const up = holes[k]! % this.rows;
      if (up > 0 && up % 2 === (a ? 0 : 1)) worth += a ? 40 : 30;
    }
    return a ? worth : -worth;
  }
  private set(at: number, side: number): void {
    const { count, through, near, made, worths } = this;
    const lines = through[at]!;
    const full = this.rack.line;
    this.left -= lines.length;
    this.board[at] = side + 1;
    for (let k = 0; k < lines.length; k++) {
      const n = lines[k]!;
      const mine = ++count[n * 2 + side]!;
      const theirs = count[n * 2 + 1 - side]!;
      if (!theirs) {
        if (mine === full) made[side]!++;
        if (mine === full - 1) near[side]!++;
        else if (mine === full) near[side]!--;
      } else if (mine === 1 && theirs === full - 1) near[1 - side]!--;
      const worth = this.value(n);
      this.sum += worth - worths[n]!;
      worths[n] = worth;
    }
    this.low ^= this.keys[(at * 2 + side) * 2]!;
    this.high ^= this.keys[(at * 2 + side) * 2 + 1]!;
  }
  private unset(at: number, side: number): void {
    const { count, through, near, made, worths } = this;
    const lines = through[at]!;
    const full = this.rack.line;
    this.board[at] = 0;
    for (let k = 0; k < lines.length; k++) {
      const n = lines[k]!;
      const mine = count[n * 2 + side]!--;
      const theirs = count[n * 2 + 1 - side]!;
      if (!theirs) {
        if (mine === full) made[side]!--;
        if (mine === full - 1) near[side]!--;
        else if (mine === full) near[side]!++;
      } else if (mine === 1 && theirs === full - 1) near[1 - side]!++;
      const worth = this.value(n);
      this.sum += worth - worths[n]!;
      worths[n] = worth;
    }
    this.low ^= this.keys[(at * 2 + side) * 2]!;
    this.high ^= this.keys[(at * 2 + side) * 2 + 1]!;
  }

  private may(move: number, side: number): boolean {
    return move < this.cols ? this.height[move]! < this.rows : this.board[(move - this.cols) * this.rows] === side + 1;
  }
  private go(move: number, side: number): void {
    if (move < this.cols) return this.set(move * this.rows + this.height[move]!++, side);
    const foot = (move - this.cols) * this.rows;
    const high = --this.height[move - this.cols]!;
    this.unset(foot, side);
    for (let up = 1; up <= high; up++) this.shift(foot + up, foot + up - 1);
  }
  private back(move: number, side: number): void {
    if (move < this.cols) return this.unset(move * this.rows + --this.height[move]!, side);
    const foot = (move - this.cols) * this.rows;
    const high = this.height[move - this.cols]!++;
    for (let up = high; up >= 1; up--) this.shift(foot + up - 1, foot + up);
    this.set(foot, side);
  }
  private shift(from: number, to: number): void {
    const side = this.board[from]! - 1;
    this.unset(from, side);
    this.set(to, side);
  }

  /** After a move of `side`: 1 if that won, -1 if it lost, 0 if it goes on. */
  private end(side: number): number {
    if (!this.made[0] && !this.made[1]) return 0;
    return !!this.made[side] === !this.rack.lose ? 1 : -1;
  }
  /** A column where this side makes a line now, or -1. `but` leaves one out. */
  private winning(side: number, but = -1): number {
    if (!this.near[side]) return -1;
    for (let col = 0; col < this.cols; col++) {
      const high = this.height[col]!;
      if (high === this.rows || col === but) continue;
      const lines = this.through[col * this.rows + high]!;
      for (let k = 0; k < lines.length; k++) if (this.count[lines[k]! * 2 + side] === this.rack.line - 1) return col;
    }
    return -1;
  }

  /** How good it is for `side`, who is to move, `ply` moves from now. */
  private look(side: number, depth: number, alpha: number, beta: number, ply: number, room: number): number {
    if (this.left <= 0) return 0;
    const { cols, rows, rack, table } = this;
    let forced = -1;
    if (!rack.lose) {
      if (this.winning(side) >= 0) return WON - ply - 1;
      forced = this.winning(1 - side);
      // Two at once cannot both be stopped, unless a column can still be moved down.
      if (forced >= 0 && !rack.pop && this.winning(1 - side, forced) >= 0) return ply + 2 - WON;
    }
    if (!room && !rack.pop) return 0;
    // A move that is forced costs nothing: it is no choice.
    if (forced >= 0 && !rack.pop) depth++;
    if (depth <= 0 || ply > 70) return (side ? -this.sum : this.sum) * (rack.lose ? -1 : 1);

    const high = this.high ^ (side ? 0x5bd1e995 : 0);
    const slot = (this.low & (SLOTS - 1)) * 4;
    let first = -1;
    if (table[slot] === high && table[slot + 1] === this.low) {
      const kept = table[slot + 3]!;
      first = (kept & 31) - 1;
      const kind = (kept >> 5) & 3;
      let worth = table[slot + 2]!;
      if (worth > SURE) worth -= ply;
      else if (worth < -SURE) worth += ply;
      if (kept >> 7 >= depth && (kind === EXACT || (kind === LEAST && worth >= beta) || (kind === MOST && worth <= alpha))) return worth;
    }
    const from = alpha;
    let best = -WON * 2;
    let chosen = -1;
    // What did well before, then what often does well, the middle first. Moves tried are bits.
    let tried = 0;
    for (;;) {
      let move = -1;
      if (forced >= 0 && !rack.pop) {
        if (tried) break;
        move = forced;
      } else if (first >= 0 && !(tried & (1 << first)) && this.may(first, side)) move = first;
      else {
        let top = -1;
        for (let k = 0; k < cols; k++) {
          const col = this.order[k]!;
          if (tried & (1 << col) || this.height[col] === rows) continue;
          const liked = this.liked[(col * rows + this.height[col]!) * 2 + side]!;
          if (liked > top) {
            top = liked;
            move = col;
          }
        }
        for (let col = 0; move < 0 && rack.pop && col < cols; col++) if (!(tried & (1 << (cols + col))) && this.may(cols + col, side)) move = cols + col;
      }
      if (move < 0) break;
      tried |= 1 << move;
      this.go(move, side);
      const end = this.end(side);
      const worth = end ? end * (WON - ply - 1) : -this.look(1 - side, depth - 1, -beta, -alpha, ply + 1, room + (move < cols ? -1 : 1));
      this.back(move, side);
      if (this.left <= 0) return 0;
      if (worth > best) {
        best = worth;
        chosen = move;
      }
      if (best > alpha) alpha = best;
      if (alpha >= beta) {
        if (move < cols) this.liked[(move * rows + this.height[move]!) * 2 + side]! += depth * depth;
        break;
      }
    }
    if (chosen < 0) return 0;
    table[slot] = high;
    table[slot + 1] = this.low;
    table[slot + 2] = best > SURE ? best + ply : best < -SURE ? best - ply : best;
    table[slot + 3] = (Math.min(depth, 100) << 7) | ((best <= from ? MOST : best >= beta ? LEAST : EXACT) << 5) | (chosen + 1);
    return best;
  }

  /** The best move, going one deeper each time until its work is spent. */
  best(depth: number, noise: number, rng: Rng): number {
    const { turn, pop } = this.rack;
    let ranked = Array.from({ length: this.cols * (pop ? 2 : 1) }, (_, move) => move)
      .filter((move) => this.may(move, turn))
      .map((move) => ({ move, worth: 0, luck: rng.below(noise + 1) }));
    // Of moves that are as good, the one nearer the middle, and never by habit the left one.
    const off = (move: number) => Math.abs(2 * (move % this.cols) - this.cols + 1) * 2 + (move < this.cols ? 0 : 1);
    ranked = rng.shuffle(ranked).sort((a, b) => off(a.move) - off(b.move));
    let best = ranked[0]!;
    for (let deep = 1; deep <= depth; deep++) {
      let top: typeof best | null = null;
      for (const one of ranked) {
        this.go(one.move, turn);
        const end = this.end(turn);
        const alpha = top ? top.worth - noise - 1 : -WON * 2;
        const worth = end ? end * (WON - 1) : -this.look(1 - turn, deep - 1, -WON * 2, -alpha, 1, this.room + (one.move < this.cols ? -1 : 1));
        this.back(one.move, turn);
        if (this.left <= 0) return (top ?? best).move;
        one.worth = Math.abs(worth) > SURE ? worth : worth + one.luck;
        if (!top || one.worth > top.worth) top = one;
      }
      best = top!;
      ranked.sort((a, b) => b.worth - a.worth);
      // It is decided, or there is nothing more to see.
      if (Math.abs(best.worth) > SURE || (!pop && deep >= this.room)) break;
    }
    return best.move;
  }

  any(rng: Rng): number {
    const { turn, pop } = this.rack;
    return rng.pick(Array.from({ length: this.cols * (pop ? 2 : 1) }, (_, move) => move).filter((move) => this.may(move, turn)));
  }
}

/** The column to drop into, or the number of columns more than the one to take out of. */
export function think(rack: Rack, level: 1 | 2 | 3, rng: Rng): number {
  const { work, depth, noise, wild } = LEVELS[level - 1]!;
  const search = new Search(rack, work);
  return wild && rng.chance(wild, 10) ? search.any(rng) : search.best(depth, noise, rng);
}
