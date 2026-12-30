// The board as the rules and the computer player both use it: one move
// generator for every start, size and goal. It is written for speed, since
// the computer player looks at tens of thousands of positions in a call: the
// board is a flat array with a wall round it, and a move is one number.
export type Goal = 'mate' | 'hill' | 'checks' | 'give' | 'race';

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
/** A piece is its kind and its side's bit, `WHITE << side`. */
export const WHITE = 8;
const WALL = 32;
/** "N" is a white knight, "n" a black one, "" nothing. */
export const letterOf = (piece: number): string => (piece ? (piece & WHITE ? ' PNBRQK' : ' pnbrqk')[piece & 7]! : '');
export const pieceOf = (letter: string): number => ' pnbrqk'.indexOf(letter.toLowerCase()) | (letter === letter.toLowerCase() ? WHITE << 1 : WHITE);
/** Squares are 16 to a row, so that a step off the side always meets the wall. */
const DOWN = 16;
const ORTHO = [1, -1, DOWN, -DOWN];
const SLIDES = [...ORTHO, DOWN + 1, DOWN - 1, -DOWN + 1, -DOWN - 1];
const JUMPS = [2 * DOWN + 1, 2 * DOWN - 1, -2 * DOWN + 1, -2 * DOWN - 1, DOWN + 2, DOWN - 2, -DOWN + 2, -DOWN - 2];

export const squareAt = (col: number, row: number): number => (row + 2) * DOWN + col + 2;
export const colOf = (square: number): number => (square & 15) - 2;
export const rowOf = (square: number): number => (square >> 4) - 2;

/** A move: from, to, what a pawn becomes, and what is special about it. Castling is the king onto its own rook. */
const TWO = 1;
export const PASSING = 2, CASTLE = 3;
const moveOf = (from: number, to: number, as = 0, kind = 0): number => from | (to << 8) | (as << 16) | (kind << 20);
export const fromOf = (move: number): number => move & 255;
export const toOf = (move: number): number => (move >> 8) & 255;
export const asOf = (move: number): number => (move >> 16) & 15;
export const kindOf = (move: number): number => move >> 20;

// A number for every piece on every square: together they name a position.
const names = new Int32Array(2 * 24 * 256);
for (let n = 0, x = 0x2545f491; n < names.length; n++) {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  names[n] = Math.imul(x, 0x5bd1e995);
}
// Rows of `names` that no piece has: whose turn, castling, passing, checks given.
const TURN = 0, RIGHTS = 1, EP = 2, CHECKS = 3;

/** What `back` must put back, for each move made. */
const KEPT = 8;
export const DEEPEST = 160;

export type Kind = 'all' | 'loud' | 'takes';

export class Position {
  readonly size: number;
  readonly goal: Goal;
  /** The square of each cell, row by row from the top left. */
  readonly squares: Int32Array;
  /** What a pawn may become. */
  readonly become: number[];
  readonly board = new Uint8Array(256).fill(WALL);
  readonly kings = new Int32Array(2);
  turn = 0;
  /** Four bits: white's king side, white's queen side, then black's. */
  rights = 0;
  /** Where the rook of each of those stands. */
  readonly homes = new Int32Array(4);
  private readonly spoils = new Uint8Array(256);
  /** The square a pawn may be taken on in passing, or 0. Only set when a pawn stands ready to. */
  ep = 0;
  /** Moves by either side since a capture or a pawn move. */
  quiet = 0;
  readonly checks = new Int32Array(2);
  low = 0;
  high = 0;
  /** Moves made on this board. */
  made = 0;
  private readonly kept = new Int32Array(DEEPEST * KEPT);
  /** Where `list` writes moves. */
  readonly moves = new Int32Array(256 * 48);

  constructor(size: number, goal: Goal) {
    this.size = size;
    this.goal = goal;
    this.squares = Int32Array.from({ length: size * size }, (_, cell) => squareAt(cell % size, (cell / size) | 0));
    for (const square of this.squares) this.board[square] = 0;
    // The 6 × 6 game has no bishops at all.
    this.become = [QUEEN, ROOK, ...(size === 6 ? [] : [BISHOP]), KNIGHT, ...(goal === 'give' ? [KING] : [])];
  }

  // ---------- setting up ----------

  /**
   * Reads a position in the usual notation (FEN): the pieces, whose turn, who
   * may castle, what may be taken in passing, and checks given (`+1+0`). A
   * rook that may castle is K or Q for the outer one, or its column's letter.
   */
  static read(fen: string, size: number, goal: Goal): Position {
    const at = new Position(size, goal);
    const [rows = '', turn, castle = '-', ep = '-', given = ''] = fen.split(' ');
    rows.split('/').forEach((line, row) => {
      let col = 0;
      for (const one of line) {
        if (one >= '1' && one <= '8') col += Number(one);
        else at.put(squareAt(col++, row), pieceOf(one));
      }
    });
    for (const one of castle.replace('-', '')) {
      const side = one === one.toLowerCase() ? 1 : 0;
      const king = at.kings[side]!;
      const letter = one.toLowerCase();
      const row = king & 0xf0;
      let rook = row + 2 + 'abcdefgh'.indexOf(letter);
      const step = letter === 'k' ? -1 : 1;
      if (letter === 'k' || letter === 'q') for (rook = row + (letter === 'k' ? 9 : 2); at.board[rook] !== ((WHITE << side) | ROOK); ) rook += step;
      at.allow(side, rook > king ? 0 : 1, rook);
    }
    for (let side = 0; side < 2; side++) for (let n = Number(given[side * 2 + 1] ?? 0); n > 0; n--) at.count(side);
    at.give(turn === 'b' ? 1 : 0, ep === '-' ? 0 : squareAt('abcdefgh'.indexOf(ep[0]!), size - Number(ep[1])));
    return at;
  }
  /**
   * The position in the same notation: the same words mean the same position.
   * `files` names rooks by their columns. `passing` is whether a pawn may
   * really be taken in passing: if not, it makes no other position of it.
   */
  write(files: boolean, passing: boolean): string {
    const rows = Array.from({ length: this.size }, (_, row) => {
      const line = Array.from({ length: this.size }, (_, col) => letterOf(this.board[squareAt(col, row)]!) || '.').join('');
      return line.replace(/\.+/g, (gap) => String(gap.length));
    });
    let castle = '';
    for (let n = 0; n < 4; n++) if (this.rights & (1 << n)) castle += files ? 'ABCDEFGHabcdefgh'[(n > 1 ? 8 : 0) + colOf(this.homes[n]!)] : 'KQkq'[n];
    return `${rows.join('/')} ${'wb'[this.turn]} ${castle || '-'} ${passing ? this.nameOf(this.ep) : '-'}${this.goal === 'checks' ? ` +${this.checks[0]}+${this.checks[1]}` : ''}`;
  }
  /** "e4". */
  nameOf(square: number): string {
    return `${'abcdefgh'[colOf(square)]}${this.size - rowOf(square)}`;
  }

  private put(square: number, piece: number): void {
    this.board[square] = piece;
    this.name(piece, square);
    if ((piece & 7) === KING) this.kings[piece >> 4] = square;
  }
  private allow(side: number, wing: number, rook: number): void {
    const bit = 1 << (side * 2 + wing);
    this.toggle(RIGHTS, this.rights);
    this.rights |= bit;
    this.toggle(RIGHTS, this.rights);
    this.homes[side * 2 + wing] = rook;
    this.spoils[rook] |= bit;
    this.spoils[this.kings[side]!] |= bit;
  }
  private count(side: number): void {
    this.toggle(CHECKS, side * 8 + ++this.checks[side]!);
  }
  private give(turn: number, ep: number): void {
    if (turn !== this.turn) this.toggle(TURN, 0);
    this.turn = turn;
    if (ep && this.readyFor(ep, turn)) this.pass(ep);
  }

  private name(piece: number, square: number): void {
    const at = (piece * 256 + square) * 2;
    this.low ^= names[at]!;
    this.high ^= names[at + 1]!;
  }
  private toggle(row: number, value: number): void {
    this.low ^= names[(row * 256 + value) * 2]!;
    this.high ^= names[(row * 256 + value) * 2 + 1]!;
  }
  private pass(ep: number): void {
    if (this.ep) this.toggle(EP, this.ep);
    this.ep = ep;
    if (ep) this.toggle(EP, ep);
  }
  /** Whether `side` has a pawn beside the one that just passed `ep`. */
  private readyFor(ep: number, side: number): boolean {
    const pawn = (WHITE << side) | PAWN;
    const row = ep + (side ? -DOWN : DOWN);
    return this.board[row - 1] === pawn || this.board[row + 1] === pawn;
  }

  // ---------- what is attacked ----------

  attacked(square: number, by: number): boolean {
    const { board } = this;
    const side = WHITE << by;
    const behind = square + (by ? -DOWN : DOWN);
    if (board[behind - 1] === (side | PAWN) || board[behind + 1] === (side | PAWN)) return true;
    for (let n = 0; n < 8; n++) if (board[square + JUMPS[n]!] === (side | KNIGHT)) return true;
    for (let n = 0; n < 8; n++) {
      const step = SLIDES[n]!;
      let at = square + step;
      let piece = board[at]!;
      if (piece === (side | KING)) return true;
      while (!piece) piece = board[(at += step)]!;
      if (piece === (side | QUEEN) || piece === (side | (n < 4 ? ROOK : BISHOP))) return true;
    }
    return false;
  }
  /** Whether the side to move is in check. In giveaway there is no such thing. */
  get checked(): boolean {
    return this.goal !== 'give' && this.attacked(this.kings[this.turn]!, this.turn ^ 1);
  }

  // ---------- moves ----------

  /**
   * Writes the moves of the side to move into `moves` from `at`, and answers
   * where they end. They may still leave the king in check: `fair` tells, once
   * one is made. 'loud' are captures and promotions, 'takes' captures only.
   */
  list(at: number, which: Kind): number {
    const { board, moves, squares, turn, size, ep } = this;
    const mine = WHITE << turn;
    const theirs = WHITE << (turn ^ 1);
    const on = turn ? DOWN : -DOWN;
    const all = which === 'all';
    const last = turn ? size - 1 : 0;
    // Only on the full board may a pawn go two at first.
    const home = size === 8 ? (turn ? 1 : 6) : -1;
    for (let n = 0; n < squares.length; n++) {
      const from = squares[n]!;
      const piece = board[from]!;
      if (!(piece & mine)) continue;
      const type = piece & 7;
      if (type === PAWN) {
        const ends = rowOf(from + on) === last;
        for (let to = from + on - 1; to <= from + on + 1; to += 2) {
          if (board[to]! & theirs) {
            if (ends) for (const as of this.become) moves[at++] = moveOf(from, to, as);
            else moves[at++] = moveOf(from, to);
          } else if (to === ep && ep) moves[at++] = moveOf(from, to, 0, PASSING);
        }
        const to = from + on;
        if (board[to]) continue;
        if (ends) {
          if (which !== 'takes') for (const as of this.become) moves[at++] = moveOf(from, to, as);
        } else if (all) {
          moves[at++] = moveOf(from, to);
          if (rowOf(from) === home && !board[to + on]) moves[at++] = moveOf(from, to + on, 0, TWO);
        }
      } else if (type === KNIGHT || type === KING) {
        const steps = type === KNIGHT ? JUMPS : SLIDES;
        for (let k = 0; k < 8; k++) {
          const to = from + steps[k]!;
          const there = board[to]!;
          if (there ? there & theirs : all) moves[at++] = moveOf(from, to);
        }
      } else {
        for (let k = type === BISHOP ? 4 : 0; k < (type === ROOK ? 4 : 8); k++) {
          const step = SLIDES[k]!;
          let to = from + step;
          let there = board[to]!;
          while (!there) {
            if (all) moves[at++] = moveOf(from, to);
            there = board[(to += step)]!;
          }
          if (there & theirs) moves[at++] = moveOf(from, to);
        }
      }
    }
    if (all && this.rights & (3 << (turn * 2))) {
      for (let wing = 0; wing < 2; wing++) if (this.castles(wing)) moves[at++] = moveOf(this.kings[turn]!, this.homes[turn * 2 + wing]!, 0, CASTLE);
    }
    return at;
  }
  /** Where the king and the rook end up, whatever squares they started from. */
  castled(rook: number, king: number): readonly [number, number] {
    const row = king & 0xf0;
    return rook > king ? [row + 8, row + 7] : [row + 4, row + 5];
  }
  private castles(wing: number): boolean {
    const { board, turn } = this;
    const n = turn * 2 + wing;
    if (!(this.rights & (1 << n))) return false;
    const king = this.kings[turn]!;
    const rook = this.homes[n]!;
    const [kingTo, rookTo] = this.castled(rook, king);
    for (let at = Math.min(king, rook, kingTo, rookTo); at <= Math.max(king, rook, kingTo, rookTo); at++) if (board[at] && at !== king && at !== rook) return false;
    for (let at = Math.min(king, kingTo); at <= Math.max(king, kingTo); at++) if (this.attacked(at, turn ^ 1)) return false;
    return true;
  }

  takes(move: number): boolean {
    const kind = kindOf(move);
    return kind === PASSING || (kind !== CASTLE && this.board[toOf(move)] !== 0);
  }

  make(move: number): void {
    const { board, turn, kept } = this;
    const from = fromOf(move), to = toOf(move), as = asOf(move), kind = kindOf(move);
    const k = this.made++ * KEPT;
    const piece = board[from]!;
    kept[k + 1] = this.ep;
    kept[k + 2] = this.quiet++;
    kept[k + 3] = this.rights;
    kept[k + 4] = this.low;
    kept[k + 5] = this.high;
    let took = 0;
    if (this.ep) this.pass(0);
    board[from] = 0;
    this.name(piece, from);
    if (kind === CASTLE) {
      const [kingTo, rookTo] = this.castled(to, from);
      const rook = board[to]!;
      board[to] = 0;
      this.name(rook, to);
      board[rookTo] = rook;
      this.name(rook, rookTo);
      board[kingTo] = piece;
      this.name(piece, kingTo);
      this.kings[turn] = kingTo;
    } else {
      const at = kind === PASSING ? to + (turn ? -DOWN : DOWN) : to;
      took = board[at]!;
      if (took) {
        board[at] = 0;
        this.name(took, at);
        this.quiet = 0;
      }
      const put = as ? (WHITE << turn) | as : piece;
      board[to] = put;
      this.name(put, to);
      if ((piece & 7) === PAWN) this.quiet = 0;
      else if ((piece & 7) === KING) this.kings[turn] = to;
    }
    kept[k] = took;
    const spoiled = this.rights & (this.spoils[from]! | this.spoils[to]!);
    if (spoiled) {
      this.toggle(RIGHTS, this.rights);
      this.rights ^= spoiled;
      this.toggle(RIGHTS, this.rights);
    }
    this.turn = turn ^ 1;
    this.toggle(TURN, 0);
    if (kind === TWO) {
      const over = (from + to) >> 1;
      if (this.readyFor(over, this.turn)) this.pass(over);
    }
    if (this.goal === 'checks') {
      kept[k + 6] = this.checks[turn]!;
      if (this.checked) this.count(turn);
    }
  }

  back(move: number): void {
    const { board, kept } = this;
    const from = fromOf(move), to = toOf(move), kind = kindOf(move);
    const k = --this.made * KEPT;
    const turn = (this.turn ^= 1);
    if (kind === CASTLE) {
      const [kingTo, rookTo] = this.castled(to, from);
      board[kingTo] = 0;
      board[rookTo] = 0;
      board[from] = (WHITE << turn) | KING;
      board[to] = (WHITE << turn) | ROOK;
      this.kings[turn] = from;
    } else {
      const piece = asOf(move) ? (WHITE << turn) | PAWN : board[to]!;
      board[to] = 0;
      board[kind === PASSING ? to + (turn ? -DOWN : DOWN) : to] = kept[k]!;
      board[from] = piece;
      if ((piece & 7) === KING) this.kings[turn] = from;
    }
    this.ep = kept[k + 1]!;
    this.quiet = kept[k + 2]!;
    this.rights = kept[k + 3]!;
    this.low = kept[k + 4]!;
    this.high = kept[k + 5]!;
    if (this.goal === 'checks') this.checks[turn] = kept[k + 6]!;
  }

  /** Gives the other side the move, for the computer player's search. */
  skip(): void {
    const k = this.made++ * KEPT;
    this.kept[k + 1] = this.ep;
    this.kept[k + 2] = this.quiet++;
    this.kept[k + 4] = this.low;
    this.kept[k + 5] = this.high;
    if (this.ep) this.pass(0);
    this.turn ^= 1;
    this.toggle(TURN, 0);
  }
  unskip(): void {
    const k = --this.made * KEPT;
    this.turn ^= 1;
    this.ep = this.kept[k + 1]!;
    this.quiet = this.kept[k + 2]!;
    this.low = this.kept[k + 4]!;
    this.high = this.kept[k + 5]!;
  }

  /** Whether the move just made was allowed: it left no king where none may be. */
  get fair(): boolean {
    if (this.goal === 'give') return true;
    const { turn, kings } = this;
    if (this.attacked(kings[turn ^ 1]!, turn)) return false;
    // In the king race nobody may give check either.
    return this.goal !== 'race' || !this.attacked(kings[turn]!, turn ^ 1);
  }
  /** Every legal move. It uses `moves` from `at` on. */
  legal(at = 0): number[] {
    // In giveaway, whoever can take must.
    let end = this.goal === 'give' ? this.list(at, 'takes') : at;
    if (end === at) end = this.list(at, 'all');
    return Array.from(this.moves.subarray(at, end)).filter((move) => {
      this.make(move);
      const { fair } = this;
      this.back(move);
      return fair;
    });
  }

  // ---------- goals other than mate ----------

  /** A square a king must reach to win: the middle four, or the one middle square of an odd board. */
  hill(square: number): boolean {
    const near = (n: number) => Math.abs(2 * n + 1 - this.size) <= 1;
    return near(colOf(square)) && near(rowOf(square));
  }
  /** Who has reached the goal by the move just made: a side, 2 for both at once, or -1. It may use `moves` from `free` on. */
  reached(free = 0): number {
    const { goal, turn, kings } = this;
    const mover = turn ^ 1;
    if (goal === 'hill') return this.hill(kings[mover]!) ? mover : -1;
    if (goal === 'checks') return this.checks[mover]! >= 3 ? mover : -1;
    if (goal === 'race') {
      const white = rowOf(kings[0]!) === 0, black = rowOf(kings[1]!) === 0;
      if (white && black) return 2;
      if (black) return 1;
      if (!white) return -1;
      // White went first, so black has one more move, if it can get there too.
      if (turn === 1 && rowOf(kings[1]!) === 1 && this.legal(free).some((move) => fromOf(move) === kings[1] && rowOf(toOf(move)) === 0)) return -1;
      return 0;
    }
    return -1;
  }
}
