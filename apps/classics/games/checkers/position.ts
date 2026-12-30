// The board as the rules and the computer player both use it: one move
// generator for every size and every way of taking. A turn is made of steps,
// and a chain of jumps is several of them by the same side.
//
// Only the dark squares are played on. They have the numbers that players
// write down: 1 is at the top left, on the dark side's back row.

/** What the rules of play depend on. Everything else is in rules.ts. */
export interface Ways {
  size: number;
  /** Men may jump backwards too. */
  back: boolean;
  /** Kings go any number of squares. */
  flying: boolean;
  /** Any jump will do, or only one that takes the most pieces, or none has to be made. */
  take: 'any' | 'most' | 'free';
  /** A man that jumps onto the last row: its turn ends, or it goes on as a man, or it goes on as a king. */
  crown: 'stop' | 'man' | 'king';
  /** Where the dark corner nearest to each player is. */
  corner: 'left' | 'right';
}

export const DARK = 0, LIGHT = 1;
/** A piece is the sign of its side, and more signs if it is a king, or was jumped and still lies there. */
const SIDES = [1, 2] as const;
export const KING = 4, TAKEN = 8;
export const isKing = (piece: number): boolean => (piece & KING) > 0;
export const sideOf = (piece: number): number => (piece & 1 ? DARK : LIGHT);

export interface Squares {
  size: number;
  /** How many there are. They are numbered from 1. */
  count: number;
  col: number[];
  row: number[];
  /** By square × 4 + way: the next square, or 0. Ways 0 and 1 go up the board, 2 and 3 down. */
  next: number[];
}
const known = new Map<string, Squares>();
export function squaresOf(size: number, corner: Ways['corner']): Squares {
  const name = `${size}${corner}`;
  const old = known.get(name);
  if (old) return old;
  const half = size / 2, count = size * half;
  const col = [0], row = [0];
  for (let n = 0; n < count; n++) {
    const down = (n / half) | 0;
    row.push(down);
    col.push((n % half) * 2 + ((down % 2 === 0) === (corner === 'left') ? 1 : 0));
  }
  const next = Array<number>((count + 1) * 4).fill(0);
  for (let at = 1; at <= count; at++) {
    for (const [way, [dx, dy]] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].entries()) {
      const c = col[at]! + dx!, r = row[at]! + dy!;
      if (c >= 0 && r >= 0 && c < size && r < size) next[at * 4 + way] = r * half + (c >> 1) + 1;
    }
  }
  const made = { size, count, col, row, next };
  known.set(name, made);
  return made;
}

/** One move of one piece: a slide, or a single jump over `over`. */
export interface Step {
  from: number;
  to: number;
  /** The square of the piece it jumps, or 0. */
  over: number;
}
/** A square, and the piece that was jumped on it. */
type Dead = readonly [at: number, piece: number];
interface Made extends Step {
  piece: number;
  jumped: number;
  chain: number;
  turn: number;
  quiet: number;
  dead: Dead[];
  low: number;
  high: number;
}

/** Two numbers for each piece on each square: together they name a position, for the computer player. */
const NAMES = Int32Array.from({ length: 16 * 128 * 2 }, (_, n) => {
  let h = Math.imul(n + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return h ^ (h >>> 16);
});

export class Position {
  readonly ways: Ways;
  readonly squares: Squares;
  /** By square; 0 is empty, and so is square 0, which is not on the board. */
  readonly cells: number[];
  turn: number;
  /** The square of a piece in the middle of its jumps, or 0. */
  chain: number;
  /** What it has jumped so far. The pieces are lifted off together, at the end. */
  private dead: Dead[];
  /** Steps by either side since a jump or a move of a man. */
  quiet = 0;
  low = 0;
  high = 0;
  private readonly made: Made[] = [];

  constructor(ways: Ways, cells: readonly number[], turn: number, chain = 0) {
    this.ways = ways;
    this.squares = squaresOf(ways.size, ways.corner);
    this.cells = [...cells];
    this.turn = turn;
    this.chain = chain;
    this.dead = cells.flatMap((piece, at) => (piece & TAKEN ? [[at, piece] as const] : []));
    for (let at = 1; at < cells.length; at++) if (cells[at]) this.name(at, cells[at]!);
    if (turn) this.pass();
    this.name(0, chain);
  }

  private name(at: number, what: number): void {
    // A chain's square is told by its own numbers: there can be more of them than kinds of piece.
    const n = (at ? at * 16 + what : 1920 + what) * 2;
    this.low ^= NAMES[n]!;
    this.high ^= NAMES[n + 1]!;
  }
  private pass(): void {
    this.low ^= 0x5bd1e995;
    this.high ^= 0x1b873593;
  }
  private go(chain: number): void {
    this.name(0, this.chain);
    this.chain = chain;
    this.name(0, chain);
  }
  private put(at: number, piece: number): void {
    if (this.cells[at]) this.name(at, this.cells[at]!);
    if (piece) this.name(at, piece);
    this.cells[at] = piece;
  }
  /** Whether a man of this side is crowned there. */
  private far(at: number, side: number): boolean {
    return this.squares.row[at] === (side === DARK ? this.squares.size - 1 : 0);
  }

  /** Every single jump from a square, by a piece that need not stand there. */
  private jumps(from: number, piece: number, found: Step[]): void {
    const { cells, ways } = this;
    const { next } = this.squares;
    const side = sideOf(piece), king = isKing(piece), foe = SIDES[side ^ 1]!;
    const flies = king && ways.flying;
    for (let way = 0; way < 4; way++) {
      if (!king && !ways.back && way >> 1 !== (side === DARK ? 1 : 0)) continue;
      let over = next[from * 4 + way]!;
      if (flies) while (over && !cells[over]) over = next[over * 4 + way]!;
      if (!over || !(cells[over]! & foe) || cells[over]! & TAKEN) continue;
      for (let to = next[over * 4 + way]!; to && !cells[to]; to = next[to * 4 + way]!) {
        found.push({ from, to, over });
        if (!flies) break;
      }
    }
  }
  /** What a piece is when it goes on from there, or 0 if its turn ends there whatever else it could jump. */
  private onward(to: number, piece: number): number {
    if (isKing(piece) || this.ways.crown === 'man' || !this.far(to, sideOf(piece))) return piece;
    return this.ways.crown === 'king' ? piece | KING : 0;
  }
  /** The most pieces a turn can take that begins with this jump; no need to count past `enough`. */
  private most(step: Step, piece: number, enough = 99): number {
    const on = this.onward(step.to, piece);
    if (!on || enough < 2) return 1;
    const { cells } = this;
    const stood = cells[step.from]!;
    cells[step.from] = 0;
    cells[step.over]! |= TAKEN;
    const found: Step[] = [];
    this.jumps(step.to, on, found);
    let best = 0;
    for (const one of found) {
      best = Math.max(best, this.most(one, on, enough - 1));
      if (best >= enough - 1) break;
    }
    cells[step.over]! &= ~TAKEN;
    cells[step.from] = stood;
    return best + 1;
  }

  /** Every step the side to move may take now. */
  steps(): Step[] {
    const { cells, turn, ways } = this;
    const { count, next } = this.squares;
    const own = SIDES[turn]!;
    const found: Step[] = [];
    if (this.chain) this.jumps(this.chain, cells[this.chain]!, found);
    else for (let at = 1; at <= count; at++) if (cells[at]! & own) this.jumps(at, cells[at]!, found);
    const jumps = this.allowed(found);
    if (this.chain || (jumps.length && ways.take !== 'free')) return jumps;
    for (let from = 1; from <= count; from++) {
      const piece = cells[from]!;
      if (!(piece & own)) continue;
      const king = isKing(piece);
      const first = king || turn === LIGHT ? 0 : 2, last = king || turn === DARK ? 4 : 2;
      for (let way = first; way < last; way++) {
        for (let to = next[from * 4 + way]!; to && !cells[to]; to = next[to * 4 + way]!) {
          jumps.push({ from, to, over: 0 });
          if (!king || !ways.flying) break;
        }
      }
    }
    return jumps;
  }
  private allowed(found: Step[]): Step[] {
    const { cells, ways } = this;
    if (found.length < 2) return found;
    if (ways.take === 'most') {
      const counts = found.map((one) => this.most(one, cells[one.from]!));
      const top = Math.max(...counts);
      return found.filter((_, n) => counts[n] === top);
    }
    if (!ways.flying) return found;
    // A flying king chooses where it lands; but if it can jump on from one of those squares, it has to land on such a one.
    const on = found.map((one) => this.most(one, cells[one.from]!, 2) > 1);
    return found.filter((one, n) => on[n] || !found.some((other, k) => on[k] && other.from === one.from && other.over === one.over));
  }
  /** Whether a step is a jump, though perhaps not one that has to be chosen. */
  isJump({ from, to }: Pick<Step, 'from' | 'to'>): boolean {
    const found: Step[] = [];
    if (this.cells[from]! & SIDES[this.turn]!) this.jumps(from, this.cells[from]!, found);
    return found.some((one) => one.to === to);
  }
  /** Whether a side could jump, were it to move now. */
  threatens(side: number): boolean {
    const found: Step[] = [];
    for (let at = 1; at <= this.squares.count && !found.length; at++) if (this.cells[at]! & SIDES[side]!) this.jumps(at, this.cells[at]!, found);
    return found.length > 0;
  }

  /** Takes a step. The turn passes, unless the piece has to jump again. */
  make(step: Step): void {
    const { from, to, over } = step;
    const piece = this.cells[from]!;
    this.made.push({ from, to, over, piece, jumped: this.cells[over]!, chain: this.chain, turn: this.turn, quiet: this.quiet, dead: this.dead, low: this.low, high: this.high });
    this.quiet = over || !isKing(piece) ? 0 : this.quiet + 1;
    this.put(from, 0);
    if (over) {
      this.put(over, this.cells[over]! | TAKEN);
      this.dead = [...this.dead, [over, this.cells[over]!]];
      const on = this.onward(to, piece);
      if (on) {
        this.put(to, on);
        const more: Step[] = [];
        this.jumps(to, on, more);
        if (more.length) return this.go(to);
      }
      for (const [at] of this.dead) this.put(at, 0);
      this.dead = [];
    }
    this.put(to, !isKing(piece) && this.far(to, this.turn) ? piece | KING : (this.cells[to] || piece));
    this.go(0);
    this.turn ^= 1;
    this.pass();
  }
  /** Takes the last step back. */
  back(): void {
    const was = this.made.pop()!;
    const { cells } = this;
    cells[was.to] = 0;
    for (const [at, piece] of was.dead) cells[at] = piece;
    cells[was.from] = was.piece;
    if (was.over) cells[was.over] = was.jumped;
    this.chain = was.chain;
    this.turn = was.turn;
    this.quiet = was.quiet;
    this.dead = was.dead;
    this.low = was.low;
    this.high = was.high;
  }
}
