// The board as a machine likes it: whole numbers in flat lists, with a border
// round them. The rules ask it what is legal and what is taken; the computer
// player plays thousands of games to the end on it. A chain is every stone of
// one colour that hangs together. For each chain it keeps how often a free
// point touches it, and the sum and the sum of squares of those points: when
// all of them are the same point, the chain has one liberty left, and that
// point is sum ÷ times. So nothing is ever searched for.
import { div, type Rng } from '../../kit/rules/index.ts';

export const BLACK = 1;
export const WHITE = 2;
const EDGE = 3;

/** What a stone put somewhere comes to. */
export const SUICIDE = 0;
export const ALONE = 1;
export const SAFE = 2;
export const TAKES = 3;

/** Two numbers of 32 bits for each stone on each point: together they name a position. */
const NAMES = new Int32Array(421 * 4);
let mix = 0x2545f491;
for (let n = 0; n < NAMES.length; n++) {
  mix = (mix + 0x9e3779b9) | 0;
  let z = Math.imul(mix ^ (mix >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  NAMES[n] = z ^ (z >>> 15);
}

/** Around a point: up, right, down, left at 0, 2, 4, 6, and the corners between them. For each colour, whether a stone there makes good shape. */
let shapes: Uint8Array | null = null;
function makeShapes(): Uint8Array {
  const good = new Uint8Array(65536 * 2);
  for (let all = 0; all < 65536; all++) {
    for (const own of [BLACK, WHITE]) {
      const foe = 3 - own;
      const at = (n: number) => (all >> ((n & 7) * 2)) & 3;
      let found = 0;
      for (let n = 0; n < 8 && !found; n += 2) {
        for (const way of [1, 7]) {
          const beside = at(n), corner = at(n + way), next = at(n + way * 2);
          // Round the end of a stone; through a gap; across a gap of one's own.
          if (beside === foe && corner === own && next === 0 && at(n + 4) !== own && at(n - way * 2) !== own) found = 1;
          if (beside === foe && corner === own && next === foe) found = 1;
          if (beside === own && corner === foe && next === own) found = 1;
        }
        if (at(n) === foe && at(n + 2) === own && at(n + 6) === own) found = 1;
        // On the first line: under a stone, from one's own side.
        if (at(n) === EDGE && at(n + 4) === foe && (at(n + 2) === own || at(n + 6) === own)) found = 1;
      }
      good[(own - 1) * 65536 + all] = found;
    }
  }
  return good;
}

export class Goban {
  readonly n: number;
  readonly wide: number;
  readonly cells: Uint8Array;
  private readonly head: Int16Array;
  private readonly next: Int16Array;
  /** By a chain's head: its stones, how often a free point touches it, and their sums. */
  readonly size: Int16Array;
  private readonly libs: Int32Array;
  private readonly sum: Int32Array;
  private readonly square: Int32Array;
  readonly free: Int16Array;
  private readonly place: Int16Array;
  frees = 0;
  /** The point that may not be taken back at once, or 0. */
  ko = 0;
  /** Stones taken by each colour. */
  taken: [number, number, number] = [0, 0, 0];
  low = 0;
  high = 0;
  private readonly around: Int32Array;
  /** The eight points round one, from the one above. */
  readonly ring: Int32Array;
  private readonly heads = new Int16Array(4);

  constructor(n: number) {
    this.n = n;
    this.wide = n + 1;
    const all = (n + 2) * this.wide + 1;
    this.cells = new Uint8Array(all).fill(EDGE);
    this.head = new Int16Array(all);
    this.next = new Int16Array(all);
    this.size = new Int16Array(all);
    this.libs = new Int32Array(all);
    this.sum = new Int32Array(all);
    this.square = new Int32Array(all);
    this.free = new Int16Array(n * n);
    this.place = new Int16Array(all);
    const w = this.wide;
    this.around = new Int32Array([-w, 1, w, -1]);
    this.ring = new Int32Array([-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1]);
    for (let cell = 0; cell < n * n; cell++) {
      const p = this.point(cell);
      this.cells[p] = 0;
      this.release(p);
    }
  }
  static of(n: number, cells: readonly number[], ko = -1): Goban {
    const board = new Goban(n);
    // The other colour may be short of liberties while the stones go down one by
    // one, never here: each is only joined to its own.
    for (let cell = 0; cell < cells.length; cell++) if (cells[cell]) board.put(board.point(cell), cells[cell]!);
    board.ko = ko < 0 ? 0 : board.point(ko);
    return board;
  }
  point(cell: number): number {
    return (((cell / this.n) | 0) + 1) * this.wide + (cell % this.n) + 1;
  }
  cell(p: number): number {
    return (((p / this.wide) | 0) - 1) * this.n + (p % this.wide) - 1;
  }
  copy(from: Goban): this {
    this.cells.set(from.cells);
    this.head.set(from.head);
    this.next.set(from.next);
    this.size.set(from.size);
    this.libs.set(from.libs);
    this.sum.set(from.sum);
    this.square.set(from.square);
    this.free.set(from.free);
    this.place.set(from.place);
    this.frees = from.frees;
    this.ko = from.ko;
    this.taken[1] = from.taken[1];
    this.taken[2] = from.taken[2];
    this.low = from.low;
    this.high = from.high;
    return this;
  }

  /** The position as one whole number: 53 bits, so two never share it in practice. */
  get name(): number {
    return (this.high & 0x1fffff) * 4294967296 + (this.low >>> 0);
  }
  private rename(p: number, colour: number): void {
    this.low ^= NAMES[p * 4 + colour - 1]!;
    this.high ^= NAMES[p * 4 + colour + 1]!;
  }
  private release(p: number): void {
    this.place[p] = this.frees;
    this.free[this.frees++] = p;
  }

  /** The chain a stone is in, by one of its points. */
  chain(p: number): number {
    return this.head[p]!;
  }
  /** Whether a chain, by its head, has one liberty left. */
  short(h: number): boolean {
    return this.libs[h]! * this.square[h]! === this.sum[h]! * this.sum[h]!;
  }
  /** The liberty of a chain that has only one. */
  liberty(h: number): number {
    return div(this.sum[h]!, this.libs[h]!);
  }
  /** Every point of a chain. */
  stones(p: number): number[] {
    const list = [p];
    for (let q = this.next[p]!; q !== p; q = this.next[q]!) list.push(q);
    return list;
  }
  /** A chain's liberties, at most `most` of them. */
  liberties(p: number, most: number): number[] {
    const found: number[] = [];
    let q = p;
    do {
      for (let k = 0; k < 4; k++) {
        const at = q + this.around[k]!;
        if (this.cells[at] === 0 && !found.includes(at)) {
          found.push(at);
          if (found.length === most) return found;
        }
      }
      q = this.next[q]!;
    } while (q !== p);
    return found;
  }

  /** What a stone of `colour` on the free point p would come to. */
  after(p: number, colour: number): number {
    const { cells, head, libs, sum, square, around, heads } = this;
    let l = 0, s = 0, q2 = 0, seen = 0;
    for (let k = 0; k < 4; k++) {
      const q = p + around[k]!;
      const one = cells[q]!;
      if (one === 0) {
        l++;
        s += q;
        q2 += q * q;
      } else if (one === colour) {
        const h = head[q]!;
        l--;
        s -= p;
        q2 -= p * p;
        let known = false;
        for (let j = 0; j < seen; j++) if (heads[j] === h) known = true;
        if (!known) {
          heads[seen++] = h;
          l += libs[h]!;
          s += sum[h]!;
          q2 += square[h]!;
        }
      } else if (one !== EDGE && this.short(head[q]!)) return TAKES;
    }
    return l === 0 ? SUICIDE : l * q2 === s * s ? ALONE : SAFE;
  }
  legal(p: number, colour: number): boolean {
    return this.cells[p] === 0 && p !== this.ko && this.after(p, colour) !== SUICIDE;
  }
  /** The name of the position that a legal move leads to. */
  nameAfter(p: number, colour: number): number {
    let low = this.low ^ NAMES[p * 4 + colour - 1]!;
    let high = this.high ^ NAMES[p * 4 + colour + 1]!;
    const gone: number[] = [];
    for (let k = 0; k < 4; k++) {
      const q = p + this.around[k]!;
      if (this.cells[q] !== 3 - colour || !this.short(this.head[q]!) || gone.includes(this.head[q]!)) continue;
      gone.push(this.head[q]!);
      for (const one of this.stones(q)) {
        low ^= NAMES[one * 4 + 2 - colour]!;
        high ^= NAMES[one * 4 + 4 - colour]!;
      }
    }
    return (high & 0x1fffff) * 4294967296 + (low >>> 0);
  }

  /** Puts a stone down and joins it to its own. */
  private put(p: number, colour: number): void {
    const { cells, head, next, size, libs, sum, square, free, place, around } = this;
    const last = free[--this.frees]!;
    free[place[p]!] = last;
    place[last] = place[p]!;
    cells[p] = colour;
    this.rename(p, colour);
    let mine = p;
    head[p] = p;
    next[p] = p;
    size[p] = 1;
    libs[p] = 0;
    sum[p] = 0;
    square[p] = 0;
    for (let k = 0; k < 4; k++) {
      const q = p + around[k]!;
      const one = cells[q]!;
      if (one === 0) {
        libs[mine]!++;
        sum[mine]! += q;
        square[mine]! += q * q;
      } else if (one !== EDGE) {
        const h = head[q]!;
        libs[h]!--;
        sum[h]! -= p;
        square[h]! -= p * p;
        if (one !== colour || h === mine) continue;
        const [to, from] = size[h]! >= size[mine]! ? [h, mine] : [mine, h];
        let at = from;
        do {
          head[at] = to;
          at = next[at]!;
        } while (at !== from);
        at = next[to]!;
        next[to] = next[from]!;
        next[from] = at;
        size[to]! += size[from]!;
        libs[to]! += libs[from]!;
        sum[to]! += sum[from]!;
        square[to]! += square[from]!;
        mine = to;
      }
    }
  }
  /** Plays a legal move; gives how many stones it took. */
  play(p: number, colour: number): number {
    const { cells, head, next, libs, sum, square, around } = this;
    this.put(p, colour);
    this.ko = 0;
    let gone = 0;
    let where = 0;
    for (let k = 0; k < 4; k++) {
      const q = p + around[k]!;
      if (cells[q] !== 3 - colour || libs[head[q]!] !== 0) continue;
      let at = q;
      do {
        cells[at] = 0;
        this.rename(at, 3 - colour);
        this.release(at);
        gone++;
        at = next[at]!;
      } while (at !== q);
      do {
        for (let j = 0; j < 4; j++) {
          const beside = at + around[j]!;
          if (cells[beside] !== colour) continue;
          const h = head[beside]!;
          libs[h]!++;
          sum[h]! += at;
          square[h]! += at * at;
        }
        at = next[at]!;
      } while (at !== q);
      where = q;
    }
    this.taken[colour]! += gone;
    if (gone === 1 && this.size[head[p]!] === 1 && libs[head[p]!] === 1) this.ko = where;
    return gone;
  }

  /** A free point that only one colour can use, and should keep free. */
  eye(p: number, colour: number): boolean {
    const { cells, ring } = this;
    for (let k = 0; k < 8; k += 2) {
      const one = cells[p + ring[k]!]!;
      if (one !== colour && one !== EDGE) return false;
    }
    let edge = 0, foe = 0;
    for (let k = 1; k < 8; k += 2) {
      const one = cells[p + ring[k]!]!;
      if (one === EDGE) edge = 1;
      else if (one === 3 - colour) foe++;
    }
    return foe + edge < 2;
  }
  /** Whether a stone there makes good shape with those beside it. */
  shape(p: number, colour: number): boolean {
    shapes ??= makeShapes();
    const { cells, wide } = this;
    const all = cells[p - wide]! | (cells[p - wide + 1]! << 2) | (cells[p + 1]! << 4) | (cells[p + wide + 1]! << 6) | (cells[p + wide]! << 8) | (cells[p + wide - 1]! << 10) | (cells[p - 1]! << 12) | (cells[p - wide - 1]! << 14);
    return shapes[(colour - 1) * 65536 + all] === 1;
  }

  /** Whether a chain with one liberty is lost, though it is its turn: it runs, and is chased. `left` is how many moves to look at. */
  caught(p: number, left = { moves: 160 }): boolean {
    const colour = this.cells[p]!;
    const h = this.head[p]!;
    if (!this.short(h)) return false;
    // It may take one of those that chase it.
    for (const one of this.stones(p)) {
      for (let k = 0; k < 4; k++) {
        const q = one + this.around[k]!;
        if (this.cells[q] === 3 - colour && this.short(this.head[q]!) && this.legal(this.liberty(this.head[q]!), colour)) return false;
      }
    }
    const out = this.liberty(h);
    if (this.after(out, colour) < SAFE || !this.legal(out, colour)) return true;
    const run = new Goban(this.n).copy(this);
    run.play(out, colour);
    const ways = run.liberties(out, 3);
    if (ways.length > 2 || --left.moves < 0) return false;
    return ways.some((way) => {
      if (!run.legal(way, 3 - colour) || run.after(way, 3 - colour) === ALONE) return false;
      const chase = new Goban(this.n).copy(run);
      chase.play(way, 3 - colour);
      return chase.caught(out, left);
    });
  }
}

/** Cheap chance for games played to the end: one number, changed as it goes. */
export class Luck {
  private x: number;
  constructor(seed: number) {
    this.x = seed | 0 || 1;
  }
  next(): number {
    let x = this.x;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.x = x;
    return x >>> 1;
  }
  static from(rng: Rng): Luck {
    return new Luck(rng.next());
  }
}

const near = new Int16Array(16);
/** A move for a game played out quickly: answer what was just done, else anywhere that is not foolish. 0 to pass. */
function quick(g: Goban, colour: number, last: number, luck: Luck): number {
  const { cells, ring, free } = g;
  const roll = luck.next();
  if (last && cells[last] === 3 - colour) {
    let count = 0;
    if ((roll & 15) !== 0) {
      const h = g.chain(last);
      if (g.short(h)) {
        const p = g.liberty(h);
        if (p !== g.ko) return p;
      }
      for (let k = 0; k < 8; k += 2) {
        const at = last + ring[k]!;
        if (cells[at] !== colour) continue;
        const mine = g.chain(at);
        if (!g.short(mine)) continue;
        const p = g.liberty(mine);
        if (p !== g.ko && g.after(p, colour) >= SAFE) near[count++] = p;
      }
      if (count) return near[(roll >>> 8) % count]!;
    }
    if ((roll & 48) !== 0) {
      for (let k = 0; k < 8; k++) {
        const p = last + ring[k]!;
        if (cells[p] === 0 && p !== g.ko && g.shape(p, colour) && g.after(p, colour) >= SAFE) near[count++] = p;
      }
      if (count) return near[(roll >>> 8) % count]!;
    }
  }
  // Elsewhere, look in a few places for something to take.
  for (let k = 0; k < 3; k++) {
    const p = free[(luck.next() >>> 3) % g.frees]!;
    if (p !== g.ko && g.after(p, colour) === TAKES) return p;
  }
  const from = (luck.next() >>> 3) % g.frees;
  for (let k = 0; k < g.frees; k++) {
    const p = free[from + k < g.frees ? from + k : from + k - g.frees]!;
    if (p === g.ko || g.eye(p, colour)) continue;
    const to = g.after(p, colour);
    // Giving stones away is right now and then, to spoil an eye.
    if (to === SUICIDE || (to === ALONE && (luck.next() & 7) !== 0)) continue;
    return p;
  }
  return 0;
}

/** Plays a game to its end. `first` keeps who played each point first; `goal` stones taken end it. */
export function playOut(g: Goban, colour: number, last: number, luck: Luck, goal: number, first: Uint8Array | null): void {
  let passes = 0;
  for (let k = g.n * g.n * 3; k > 0 && passes < 2; k--) {
    const p = g.frees ? quick(g, colour, last, luck) : 0;
    if (p) {
      passes = 0;
      if (first && !first[p]) first[p] = colour;
      if (g.play(p, colour) && goal && g.taken[colour]! >= goal) return;
    } else {
      passes++;
      g.ko = 0;
    }
    last = p;
    colour = 3 - colour;
  }
}

/** Whose each point is, once a game is played out: 1 is Black's, -1 White's. Adds it to `sums`; gives Black's points less White's. */
export function owners(g: Goban, sums: Int32Array): number {
  const { cells, wide, n } = g;
  let all = 0;
  for (let row = 1; row <= n; row++) {
    for (let p = row * wide + 1; p <= row * wide + n; p++) {
      let one = cells[p]!;
      if (!one) {
        // An eye is whose stones are round it; the edge says nothing.
        const kinds = (1 << cells[p - 1]!) | (1 << cells[p + 1]!) | (1 << cells[p - wide]!) | (1 << cells[p + wide]!);
        one = (kinds & 6) === 2 ? BLACK : (kinds & 6) === 4 ? WHITE : 0;
      }
      if (one === BLACK) {
        sums[p]!++;
        all++;
      } else if (one === WHITE) {
        sums[p]!--;
        all--;
      }
    }
  }
  return all;
}

/** The stones that would not live, as cells: many games are played to the end from here, and what is mostly taken is dead. */
export function deadStones(n: number, cells: readonly number[]): number[] {
  const start = Goban.of(n, cells);
  const luck = new Luck(start.low);
  const sums = new Int32Array(start.cells.length);
  const g = new Goban(n);
  const games = n > 13 ? 90 : 180;
  for (let k = 0; k < games; k++) {
    playOut(g.copy(start), 1 + (k & 1), 0, luck, 0, null);
    owners(g, sums);
  }
  const dead: number[] = [];
  cells.forEach((colour, cell) => {
    if (!colour) return;
    const stones = start.stones(start.point(cell));
    let sum = 0;
    for (const p of stones) sum += sums[p]!;
    if ((colour === BLACK ? -sum : sum) * 10 > stones.length * games * 4) dead.push(cell);
  });
  return dead;
}
