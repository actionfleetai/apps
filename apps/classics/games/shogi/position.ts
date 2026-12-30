// The board and the hands as the rules and the computer player both use them:
// one move generator for both sizes. It is written for speed, since the
// computer player looks at tens of thousands of positions in a call: the board
// is a flat array with a wall round it, and a move is one number.

export const PAWN = 1, LANCE = 2, KNIGHT = 3, SILVER = 4, BISHOP = 5, ROOK = 6, GOLD = 7, KING = 8;
/** Set on a kind that is promoted. Gold and king never are, so no two kinds share a number. */
export const UP = 8;
/** A piece is its kind and its side's bit, `BLACK << side`. */
export const BLACK = 16;
const WALL = 64;
/** What pieces in hand are filed under, beside those on the board: `HAND + side * 8 + kind`. */
export const HAND = 64;
const LETTERS = ' PLNSBRGK';
/** The order in which hands are written and shown, the strongest first. */
export const IN_HAND = [ROOK, BISHOP, GOLD, SILVER, KNIGHT, LANCE, PAWN];

export const kindOf = (piece: number): number => piece & 15;
/** What it goes back to once it is taken. */
export const plain = (kind: number): number => (kind === KING ? KING : kind & 7);
export const isUp = (kind: number): boolean => kind > KING;
/** "P", "+P", whatever its side. */
export const letterOf = (kind: number): string => (isUp(kind) ? '+' : '') + LETTERS[plain(kind)];
export const kindFrom = (letter: string): number => (letter[0] === '+' ? UP | LETTERS.indexOf(letter[1]!) : LETTERS.indexOf(letter));

/** Whether staying as it is, where it could promote, is all but never better. */
export const foolish = (kind: number): boolean => kind === PAWN || kind === BISHOP || kind === ROOK;

/** Squares are 16 to a row, so that a step off the side always meets the wall. */
const DOWN = 16;
/** Clockwise from straight ahead, as black sees it. White's ahead is four further round. */
const WAYS = [-DOWN, -DOWN + 1, 1, DOWN + 1, DOWN, DOWN - 1, -1, -DOWN - 1];
const ways = (...which: number[]): number => which.reduce((sum, n) => sum | (1 << n), 0);
const STRAIGHT = ways(0, 2, 4, 6), SLANTED = ways(1, 3, 5, 7), LIKE_GOLD = ways(0, 1, 2, 4, 6, 7);
/** For each piece the ways it may go one step, and those it may go as far as is free. */
const STEPS = new Uint8Array(128), SLIDES = new Uint8Array(128);
for (const [kind, steps, slides] of [
  [PAWN, ways(0), 0], [LANCE, 0, ways(0)], [SILVER, ways(0, 1, 3, 5, 7), 0], [GOLD, LIKE_GOLD, 0], [KING, 255, 0], [BISHOP, 0, SLANTED], [ROOK, 0, STRAIGHT],
  [UP | PAWN, LIKE_GOLD, 0], [UP | LANCE, LIKE_GOLD, 0], [UP | KNIGHT, LIKE_GOLD, 0], [UP | SILVER, LIKE_GOLD, 0], [UP | BISHOP, STRAIGHT, SLANTED], [UP | ROOK, SLANTED, STRAIGHT],
] as const) {
  const round = (mask: number) => ((mask << 4) | (mask >> 4)) & 255;
  STEPS[BLACK | kind] = steps;
  SLIDES[BLACK | kind] = slides;
  STEPS[(BLACK << 1) | kind] = round(steps);
  SLIDES[(BLACK << 1) | kind] = round(slides);
}

export const squareAt = (col: number, row: number): number => (row + 2) * DOWN + col + 2;
export const colOf = (square: number): number => (square & 15) - 2;
export const rowOf = (square: number): number => (square >> 4) - 2;

/** A move: from, to, and whether it promotes. For a drop, `from` is the kind: no square has so low a number. */
const moveOf = (from: number, to: number, up = 0): number => from | (to << 8) | (up << 16);
export const fromOf = (move: number): number => move & 255;
export const toOf = (move: number): number => (move >> 8) & 255;
export const upOf = (move: number): boolean => move >> 16 > 0;
export const isDrop = (move: number): boolean => (move & 255) < DOWN;

// Every position has a name of two numbers, changed a little with each move:
// one pair for each piece on each square and for each number in hand.
const ROWS = HAND + 16;
const names = new Int32Array(ROWS * 256 * 2);
for (let n = 0, x = 0x1d872b41; n < names.length; n++) {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  names[n] = Math.imul(x, 0x5bd1e995);
}

/** What `back` must put back, for each move made. */
const KEPT = 4;
export const DEEPEST = 100;
/** No position has more moves than 593. */
export const ROOM = 600;
const NO_SHEET = new Int32Array(ROWS * 256);

export class Position {
  readonly size: number;
  /** How many of the far rows promote. */
  readonly zone: number;
  /** The square of each cell, row by row from the top left. */
  readonly squares: Int32Array;
  readonly board = new Uint8Array(256).fill(WALL);
  /** How many of each kind are in hand: `side * 8 + kind`. */
  readonly hands = new Int32Array(16);
  readonly kings = new Int32Array(2);
  turn = 0;
  low = 0;
  high = 0;
  /** The sum of `sheet` over all pieces: what they are worth where they are, to whoever gave the sheet. */
  sum = 0;
  private readonly sheet: Int32Array;
  private made = 0;
  private readonly kept = new Int32Array(DEEPEST * KEPT);
  /** Where `list` writes moves. */
  readonly moves = new Int32Array(ROOM * 40);

  constructor(size: number, sheet: Int32Array = NO_SHEET) {
    this.size = size;
    this.zone = size === 9 ? 3 : 1;
    this.sheet = sheet;
    this.squares = Int32Array.from({ length: size * size }, (_, cell) => squareAt(cell % size, (cell / size) | 0));
    for (const square of this.squares) this.board[square] = 0;
  }

  // ---------- setting up ----------

  /** Reads a position in the usual notation (SFEN): the pieces, whose turn, the hands. */
  static read(text: string, size: number, sheet?: Int32Array): Position {
    const at = new Position(size, sheet);
    const [rows = '', turn, hands = '-'] = text.split(' ');
    const sideOf = (letter: string) => (letter === letter.toLowerCase() ? 1 : 0);
    rows.split('/').forEach((line, row) => {
      let col = 0;
      for (const [one] of line.matchAll(/\+?[a-z]|\d/gi)) {
        if (one >= '1' && one <= '9') col += Number(one);
        else at.put(squareAt(col++, row), (BLACK << sideOf(one.at(-1)!)) | kindFrom(one.toUpperCase()));
      }
    });
    for (const [, count, letter] of hands.matchAll(/(\d*)([a-z])/gi)) for (let n = Number(count || 1); n > 0; n--) at.hold(sideOf(letter!), kindFrom(letter!.toUpperCase()));
    if (turn === 'w') at.pass();
    return at;
  }
  /** The same notation: the same words mean the same position. */
  write(): string {
    const said = (kind: number, side: number) => (side ? letterOf(kind).toLowerCase() : letterOf(kind));
    const rows = Array.from({ length: this.size }, (_, row) => {
      const line = Array.from({ length: this.size }, (_, col) => {
        const piece = this.board[squareAt(col, row)]!;
        return piece ? said(kindOf(piece), piece & BLACK ? 0 : 1) : '.';
      }).join('');
      return line.replace(/\.+/g, (gap) => String(gap.length));
    });
    const hands = [0, 1].flatMap((side) => IN_HAND.map((kind) => {
      const count = this.hands[side * 8 + kind]!;
      return count ? `${count > 1 ? count : ''}${said(kind, side)}` : '';
    })).join('');
    return `${rows.join('/')} ${'bw'[this.turn]} ${hands || '-'}`;
  }

  private name(row: number, col: number): void {
    const at = (row << 8) | col;
    this.low ^= names[at * 2]!;
    this.high ^= names[at * 2 + 1]!;
  }
  private put(square: number, piece: number): void {
    this.board[square] = piece;
    this.name(piece, square);
    this.sum += this.sheet[(piece << 8) | square]!;
    if (kindOf(piece) === KING) this.kings[piece >> 5] = square;
  }
  private lift(square: number): number {
    const piece = this.board[square]!;
    this.board[square] = 0;
    this.name(piece, square);
    this.sum -= this.sheet[(piece << 8) | square]!;
    return piece;
  }
  private hold(side: number, kind: number): void {
    const count = ++this.hands[side * 8 + kind]!;
    this.name(HAND + side * 8 + kind, count);
    this.sum += this.sheet[((HAND + side * 8 + kind) << 8) | count]!;
  }
  private spend(side: number, kind: number): void {
    const count = this.hands[side * 8 + kind]!--;
    this.name(HAND + side * 8 + kind, count);
    this.sum -= this.sheet[((HAND + side * 8 + kind) << 8) | count]!;
  }
  /** Gives the other side the move. Done again, it is taken back. */
  pass(): void {
    this.turn ^= 1;
    this.name(0, 0);
  }

  // ---------- what is attacked ----------

  attacked(square: number, by: number): boolean {
    const { board } = this;
    const side = BLACK << by;
    for (let way = 0; way < 8; way++) {
      const step = WAYS[way]!;
      let at = square - step;
      let piece = board[at]!;
      if (piece) {
        if (piece & side && ((STEPS[piece]! | SLIDES[piece]!) >> way) & 1) return true;
        continue;
      }
      while (!piece) piece = board[(at -= step)]!;
      if (piece & side && (SLIDES[piece]! >> way) & 1) return true;
    }
    const behind = square + (by ? -2 * DOWN : 2 * DOWN);
    return board[behind - 1] === (side | KNIGHT) || board[behind + 1] === (side | KNIGHT);
  }
  /** Whether the side to move is in check. */
  get checked(): boolean {
    return this.attacked(this.kings[this.turn]!, this.turn ^ 1);
  }

  // ---------- moves ----------

  /** The row a side has still to go, 0 for the last: what decides where pieces promote or are stuck. */
  private left(square: number, side: number): number {
    return side ? this.size - 1 - rowOf(square) : rowOf(square);
  }
  /** Whether a piece that only goes forward could never move from here. */
  stuck(kind: number, square: number, side: number): boolean {
    return kind === PAWN || kind === LANCE ? this.left(square, side) < 1 : kind === KNIGHT && this.left(square, side) < 2;
  }

  /**
   * Writes the moves of the side to move into `moves` from `at`, and answers
   * where they end. They may still leave the king in check: `fair` tells, once
   * one is made. 'loud' are captures and promotions; 'wise' leaves out rooks,
   * bishops and pawns that could promote and do not. `checked` is whether the
   * king is in check now: then only drops that stand in between are listed.
   */
  list(at: number, which: 'all' | 'wise' | 'loud', checked: boolean): number {
    const { board, moves, squares, turn, zone } = this;
    const mine = BLACK << turn;
    const all = which !== 'loud';
    for (let n = 0; n < squares.length; n++) {
      const from = squares[n]!;
      const piece = board[from]!;
      if (!(piece & mine)) continue;
      const kind = kindOf(piece);
      const rises = kind < GOLD;
      const home = rises && this.left(from, turn) < zone;
      const add = (to: number, takes: boolean) => {
        const up = rises && (home || this.left(to, turn) < zone);
        if (up) moves[at++] = moveOf(from, to, 1);
        if (up ? which === 'all' || (which === 'wise' && !foolish(kind)) : all || takes) if (!this.stuck(kind, to, turn)) moves[at++] = moveOf(from, to);
      };
      if (kind === KNIGHT) {
        const row = from + (turn ? 2 * DOWN : -2 * DOWN);
        for (let to = row - 1; to <= row + 1; to += 2) {
          const there = board[to]!;
          if (!(there & (mine | WALL))) add(to, there !== 0);
        }
        continue;
      }
      const steps = STEPS[piece]!, slides = SLIDES[piece]!;
      for (let way = 0; way < 8; way++) {
        const bit = 1 << way;
        if (!((steps | slides) & bit)) continue;
        const step = WAYS[way]!;
        let to = from + step;
        let there = board[to]!;
        if (slides & bit) {
          while (!there) {
            add(to, false);
            there = board[(to += step)]!;
          }
        }
        if (!(there & (mine | WALL))) add(to, there !== 0);
      }
    }
    return all ? this.drops(at, checked) : at;
  }
  private drops(at: number, checked: boolean): number {
    const { board, moves, squares, turn, hands, size } = this;
    let any = 0;
    for (let kind = PAWN; kind <= GOLD; kind++) any |= hands[turn * 8 + kind]!;
    if (!any) return at;
    // A check from beside the king, or by a knight, or by two at once: nothing dropped helps.
    let step = 0, end = 0;
    const king = this.kings[turn]!;
    if (checked) {
      end = this.checker(king, turn ^ 1);
      if (!end) return at;
      const far = Math.max(Math.abs((end & 15) - (king & 15)), Math.abs((end >> 4) - (king >> 4)));
      step = (end - king) / far;
    }
    for (let kind = PAWN; kind <= GOLD; kind++) {
      if (!hands[turn * 8 + kind]) continue;
      if (checked) {
        for (let to = king + step; to !== end; to += step) if (this.mayDrop(kind, to)) moves[at++] = moveOf(kind, to);
      } else if (kind === PAWN) {
        for (let col = 0; col < size; col++) {
          if (this.pawnIn(col, turn)) continue;
          for (let row = 0; row < size; row++) {
            const to = squareAt(col, row);
            if (!board[to] && !this.stuck(PAWN, to, turn)) moves[at++] = moveOf(PAWN, to);
          }
        }
      } else {
        for (let n = 0; n < squares.length; n++) {
          const to = squares[n]!;
          if (!board[to] && !this.stuck(kind, to, turn)) moves[at++] = moveOf(kind, to);
        }
      }
    }
    return at;
  }
  /** The one far piece that gives check, or 0. */
  private checker(king: number, by: number): number {
    const { board } = this;
    const side = BLACK << by;
    const behind = king + (by ? -2 * DOWN : 2 * DOWN);
    if (board[behind - 1] === (side | KNIGHT) || board[behind + 1] === (side | KNIGHT)) return 0;
    let found = 0;
    for (let way = 0; way < 8; way++) {
      const step = WAYS[way]!;
      let at = king - step;
      let piece = board[at]!;
      if (piece) {
        if (piece & side && ((STEPS[piece]! | SLIDES[piece]!) >> way) & 1) return 0;
        continue;
      }
      while (!piece) piece = board[(at -= step)]!;
      if (!(piece & side) || !((SLIDES[piece]! >> way) & 1)) continue;
      if (found) return 0;
      found = at;
    }
    return found;
  }
  /** Whether that side has a pawn, not promoted, in the column. */
  pawnIn(col: number, side: number): boolean {
    const pawn = (BLACK << side) | PAWN;
    for (let row = 0; row < this.size; row++) if (this.board[squareAt(col, row)] === pawn) return true;
    return false;
  }
  private mayDrop(kind: number, to: number): boolean {
    return !this.board[to] && !this.stuck(kind, to, this.turn) && !(kind === PAWN && this.pawnIn(colOf(to), this.turn));
  }

  make(move: number): void {
    const { turn, kept } = this;
    const from = fromOf(move), to = toOf(move);
    const k = this.made++ * KEPT;
    kept[k + 1] = this.low;
    kept[k + 2] = this.high;
    kept[k + 3] = this.sum;
    if (isDrop(move)) {
      this.spend(turn, from);
      this.put(to, (BLACK << turn) | from);
    } else {
      const took = this.board[to]!;
      kept[k] = took;
      if (took) {
        this.lift(to);
        this.hold(turn, plain(kindOf(took)));
      }
      this.put(to, this.lift(from) | (upOf(move) ? UP : 0));
    }
    this.pass();
  }
  back(move: number): void {
    const { board, kept, hands } = this;
    const from = fromOf(move), to = toOf(move);
    const k = --this.made * KEPT;
    const turn = (this.turn ^= 1);
    if (isDrop(move)) {
      board[to] = 0;
      hands[turn * 8 + from]!++;
    } else {
      const piece = upOf(move) ? board[to]! ^ UP : board[to]!;
      const took = kept[k]!;
      board[from] = piece;
      board[to] = took;
      if (took) hands[turn * 8 + plain(kindOf(took))]!--;
      if (kindOf(piece) === KING) this.kings[turn] = from;
    }
    this.low = kept[k + 1]!;
    this.high = kept[k + 2]!;
    this.sum = kept[k + 3]!;
  }

  /**
   * Whether the move just made was allowed: its own king is safe, and no pawn
   * was dropped for mate. `checked` is as it was before it. Uses `moves` from `free` on.
   */
  fair(move: number, checked: boolean, free: number): boolean {
    const mover = this.turn ^ 1;
    const from = fromOf(move), king = this.kings[mover]!;
    // Those that `list` gives after a look at the check are safe already.
    if (isDrop(move)) return from !== PAWN || !this.mates(toOf(move), free);
    if (!checked && toOf(move) !== king) {
      // Only a piece in line with its king can uncover it.
      const across = (from & 15) - (king & 15), down = (from >> 4) - (king >> 4);
      if (across && down && across !== down && across !== -down) return true;
    }
    return !this.attacked(king, this.turn);
  }
  /** Whether the pawn just dropped at `to` is mate. */
  private mates(to: number, free: number): boolean {
    return this.kings[this.turn] === to + (this.turn ? -DOWN : DOWN) && !this.canMove(free);
  }
  /** Whether the side to move has a legal move. Uses `moves` from `free` on. */
  canMove(free = 0): boolean {
    const { checked } = this;
    const end = this.list(free, 'all', checked);
    for (let n = free; n < end; n++) {
      const move = this.moves[n]!;
      this.make(move);
      const fair = this.fair(move, checked, end);
      this.back(move);
      if (fair) return true;
    }
    return false;
  }
  /** Every legal move. */
  legal(): number[] {
    const { checked } = this;
    const end = this.list(0, 'all', checked);
    const found: number[] = [];
    for (let n = 0; n < end; n++) {
      const move = this.moves[n]!;
      this.make(move);
      if (this.fair(move, checked, end)) found.push(move);
      this.back(move);
    }
    return found;
  }
}
