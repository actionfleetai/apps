// The board as numbers, for speed: whose piece stands where, how each one
// goes, and who attacks a general. rules.ts and bot.ts both play by it.

export const KING = 1, ADVISER = 2, ELEPHANT = 3, HORSE = 4, ROOK = 5, CANNON = 6, SOLDIER = 7;
/** A piece is its kind and its side: RED | HORSE. RED << 1 is black. */
export const RED = 8;
const WALL = 64;
const LETTERS = ' kaehrcp';

// A square is (row + 3) * 16 + col + 3, with walls round the board as wide as the longest step.
export const colOf = (square: number): number => (square & 15) - 3;
export const rowOf = (square: number): number => (square >> 4) - 3;
export const squareOf = (cell: number): number => ((((cell / 9) | 0) + 3) << 4) + (cell % 9) + 3;
export const cellOf = (square: number): number => rowOf(square) * 9 + colOf(square);
/** Rows from this side's own back row. */
export const homeOf = (side: number, square: number): number => (side ? rowOf(square) : 9 - rowOf(square));
export const SQUARES = Uint8Array.from({ length: 90 }, (_, cell) => squareOf(cell));

const WAYS = [-16, 1, 16, -1];
const SLANTS = [-17, -15, 15, 17];
/** How a horse can strike a general: the slant from him to the horse's leg, and from there to the horse. */
const STRIKES = [[-17, -16], [-17, -1], [-15, -16], [-15, 1], [15, 16], [15, -1], [17, 16], [17, 1]] as const;
const PALACE = new Uint8Array(256);
for (const square of SQUARES) if (Math.abs(colOf(square) - 4) <= 1 && (rowOf(square) <= 2 || rowOf(square) >= 7)) PALACE[square] = 1;
/** Whether a square is on this side's own bank of the river. */
const own = (side: number, square: number): boolean => (side ? square < 128 : square >= 128);

export const letterOf = (piece: number): string => (piece ? (piece & RED ? LETTERS[piece & 7]!.toUpperCase() : LETTERS[piece & 7]!) : '');

/** A move is where from, and where to in the next eight bits. */
export const fromOf = (move: number): number => move & 255;
export const toOf = (move: number): number => move >> 8;

// Each piece on each square has a number of its own, in two halves. All of them together, xor-ed, name a position.
const LOW = new Int32Array(24 * 256), HIGH = new Int32Array(24 * 256);
{
  let x = 0x2545f491;
  const next = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x | 0;
  };
  for (let n = 0; n < LOW.length; n++) {
    LOW[n] = next();
    HIGH[n] = next();
  }
}
const TURN_LOW = 0x5bd1e995, TURN_HIGH = 0x1b873593;

/** Longest line of moves that can be made and taken back again. */
export const DEEPEST = 128;

export class Position {
  readonly board = new Uint8Array(256).fill(WALL);
  /** 0 is red, 1 is black. */
  turn = 0;
  readonly kings = [0, 0];
  /** How many there are of each piece. */
  readonly count = new Uint8Array(24);
  low = 0;
  high = 0;
  /** Moves by either side since something was taken. */
  quiet = 0;
  /** Room for the lists of moves of a whole search. */
  readonly moves = new Int32Array(8192);
  private readonly undo = new Int32Array(DEEPEST * 2);
  private made = 0;

  constructor() {
    for (const square of SQUARES) this.board[square] = 0;
  }

  /** From the usual notation: rows from black's side, "/" between them, then whose turn it is. What stands behind that is left alone. */
  static read(fen: string): Position {
    const at = new Position();
    const [rows, turn] = fen.split(' ');
    let cell = 0;
    for (const one of rows!) {
      if (one === '/') continue;
      if (one >= '1' && one <= '9') {
        cell += Number(one);
        continue;
      }
      at.put(squareOf(cell++), LETTERS.indexOf(one.toLowerCase()) | (one === one.toUpperCase() ? RED : RED << 1));
    }
    if (turn![0] === 'b') at.skip();
    return at;
  }
  write(): string {
    let text = '';
    for (let row = 0; row < 10; row++) {
      let empty = 0;
      for (let col = 0; col < 9; col++) {
        const piece = this.board[squareOf(row * 9 + col)]!;
        if (!piece) empty++;
        else {
          text += `${empty || ''}${letterOf(piece)}`;
          empty = 0;
        }
      }
      text += `${empty || ''}${row < 9 ? '/' : ''}`;
    }
    return `${text} ${this.turn ? 'b' : 'r'}`;
  }

  private put(square: number, piece: number): void {
    this.board[square] = piece;
    this.count[piece]!++;
    this.low ^= LOW[(piece << 8) | square]!;
    this.high ^= HIGH[(piece << 8) | square]!;
    if ((piece & 7) === KING) this.kings[piece & RED ? 0 : 1] = square;
  }
  private lift(square: number): void {
    const piece = this.board[square]!;
    this.board[square] = 0;
    this.count[piece]!--;
    this.low ^= LOW[(piece << 8) | square]!;
    this.high ^= HIGH[(piece << 8) | square]!;
  }
  /** Gives the turn away. */
  skip(): void {
    this.turn ^= 1;
    this.low ^= TURN_LOW;
    this.high ^= TURN_HIGH;
  }
  make(move: number): void {
    const from = fromOf(move), to = toOf(move);
    const piece = this.board[from]!, taken = this.board[to]!;
    this.undo[this.made++] = taken;
    this.undo[this.made++] = this.quiet;
    if (taken) this.lift(to);
    this.lift(from);
    this.put(to, piece);
    this.quiet = taken ? 0 : this.quiet + 1;
    this.skip();
  }
  back(move: number): void {
    const from = fromOf(move), to = toOf(move);
    this.skip();
    this.quiet = this.undo[--this.made]!;
    const taken = this.undo[--this.made]!;
    const piece = this.board[to]!;
    this.lift(to);
    this.put(from, piece);
    if (taken) this.put(to, taken);
  }

  /** Whether this side's general can be taken now, the enemy general looking down an open column among them. */
  attacked(side: number): boolean {
    const { board } = this;
    const king = this.kings[side]!;
    const enemy = side ? RED : RED << 1;
    for (let n = 0; n < 4; n++) {
      const way = WAYS[n]!;
      let square = king + way;
      // A soldier strikes ahead, or to its sides once over the river, and whoever stands by a general is.
      if (board[square] === (enemy | SOLDIER) && way !== (side ? -16 : 16)) return true;
      while (!board[square]) square += way;
      const first = board[square]!;
      if (first === WALL) continue;
      if (first === (enemy | ROOK) || (first === (enemy | KING) && !(n & 1))) return true;
      do square += way;
      while (!board[square]);
      if (board[square] === (enemy | CANNON)) return true;
    }
    for (const [leg, on] of STRIKES) if (!board[king + leg] && board[king + leg + on] === (enemy | HORSE)) return true;
    return false;
  }
  get checked(): boolean {
    return this.attacked(this.turn);
  }

  /** Writes the moves from here on into `moves`, whether or not they leave the general open. `loud`: captures only. Returns the end. */
  list(free: number, loud = false): number {
    const { board } = this;
    const mine = RED << this.turn, theirs = RED << (this.turn ^ 1);
    for (let n = 0; n < 90; n++) if (board[SQUARES[n]!]! & mine) free = this.from(SQUARES[n]!, free, loud, theirs);
    return free;
  }
  private from(square: number, free: number, loud: boolean, theirs: number): number {
    const { board, moves } = this;
    const side = theirs === RED ? 1 : 0;
    const step = (to: number) => {
      const there = board[to]!;
      if (there & theirs || (!there && !loud)) moves[free++] = square | (to << 8);
    };
    switch (board[square]! & 7) {
      case KING:
        for (const way of WAYS) if (PALACE[square + way]) step(square + way);
        break;
      case ADVISER:
        for (const way of SLANTS) if (PALACE[square + way]) step(square + way);
        break;
      case ELEPHANT:
        for (const way of SLANTS) if (!board[square + way] && own(side, square + 2 * way)) step(square + 2 * way);
        break;
      case HORSE:
        for (let n = 0; n < 4; n++) {
          const way = WAYS[n]!, across = WAYS[n ^ 1]!;
          if (board[square + way]) continue;
          step(square + 2 * way + across);
          step(square + 2 * way - across);
        }
        break;
      case ROOK:
        for (const way of WAYS) {
          let to = square + way;
          for (; !board[to]; to += way) if (!loud) moves[free++] = square | (to << 8);
          if (board[to]! & theirs) moves[free++] = square | (to << 8);
        }
        break;
      case CANNON:
        for (const way of WAYS) {
          let to = square + way;
          for (; !board[to]; to += way) if (!loud) moves[free++] = square | (to << 8);
          if (board[to] === WALL) continue;
          do to += way;
          while (!board[to]);
          if (board[to]! & theirs) moves[free++] = square | (to << 8);
        }
        break;
      case SOLDIER:
        step(square + (side ? 16 : -16));
        if (!own(side, square)) {
          step(square - 1);
          step(square + 1);
        }
    }
    return free;
  }
  /** Every move that the rules allow. */
  legal(): number[] {
    const end = this.list(0);
    const side = this.turn;
    return Array.from(this.moves.subarray(0, end)).filter((move) => {
      this.make(move);
      const fair = !this.attacked(side);
      this.back(move);
      return fair;
    });
  }
  /** Where the pieces stand that give check now. */
  checkers(): number[] {
    const king = this.kings[this.turn]!;
    this.skip();
    const end = this.list(0, true);
    this.skip();
    return Array.from(this.moves.subarray(0, end)).filter((move) => toOf(move) === king).map(fromOf);
  }
}
