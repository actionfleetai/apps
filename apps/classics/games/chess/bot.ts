// The computer player: a search for the best move, the good captures first,
// that goes one move deeper each time until its positions are spent. It
// plays every goal and board with the same few habits.
import type { Rng } from '../../kit/rules/index.ts';
import { asOf, BISHOP, colOf, DEEPEST, fromOf, KING, KNIGHT, PAWN, QUEEN, ROOK, rowOf, squareAt, toOf, WHITE, type Goal, type Position } from './position.ts';

const LEVELS = [
  { nodes: 600, depth: 1, noise: 120, wild: 5 },
  { nodes: 6000, depth: 3, noise: 30, wild: 0 },
  { nodes: 36_000, depth: 40, noise: 8, wild: 0 },
];

// ---------- what a position is worth ----------

/** In hundredths of a pawn: while the board is full, and once it is empty. */
const EARLY = [0, 88, 325, 340, 485, 980, 0];
const LATE = [0, 112, 300, 318, 530, 960, 0];
/** Giving away: what it costs to still have it. Bishops, rooks and queens are the hardest to stop. */
const BURDEN = [0, 90, 110, 160, 170, 150, 70];
/** How much each piece says that the board is still full. */
const WEIGHT = [0, 0, 1, 1, 2, 4, 0];
/** Counts of pieces are kept in one number, four bits for each kind. */
const PAWNS = 0xf << (PAWN * 4), BISHOPS = 0xf << (BISHOP * 4), ONE_BISHOP = 1 << (BISHOP * 4), ONE_KNIGHT = 1 << (KNIGHT * 4);
/** By rows still to go, for a pawn. */
const RUN = [0, 95, 58, 32, 16, 7, 0, 0];

interface Sheet {
  early: Int32Array;
  late: Int32Array;
  /** The weights of all the pieces a game starts with. */
  full: number;
}
const sheets = new Map<string, Sheet>();

/** What each piece is worth on each square. Black's numbers count down. */
function sheetOf(size: number, goal: Goal): Sheet {
  const known = sheets.get(`${size}${goal}`);
  if (known) return known;
  const early = new Int32Array(24 * 256), late = new Int32Array(24 * 256);
  for (let side = 0; side < 2; side++) {
    for (let kind = PAWN; kind <= KING; kind++) {
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          const own = side ? row : size - 1 - row;
          // How far from the edge, 0 to 3, across and up.
          const across = Math.min(col, size - 1 - col), up = Math.min(own, size - 1 - own);
          let a = EARLY[kind]!, b = LATE[kind]!;
          if (kind === PAWN) {
            const run = RUN[size - 1 - own]!;
            a += (run >> 1) + (across === 3 ? [0, -16, 6, 24, 20, 8, 0, 0][own]! : across === 2 ? [0, 0, 4, 12, 8, 4, 0, 0][own]! : 0);
            b += run;
          } else if (kind === KNIGHT) {
            a += across * 9 + up * 9 - 32;
            b += across * 7 + up * 7 - 24;
          } else if (kind === BISHOP) {
            a += across * 4 + up * 5 - (own === 0 ? 18 : 8);
            b += across * 3 + up * 3 - 8;
          } else if (kind === ROOK) {
            a += across * 4 + (own === size - 2 ? 18 : 0) - 6;
            b += own === size - 2 ? 12 : 0;
          } else if (kind === QUEEN) {
            a += across * 2 + up * 2 - 6;
            b += across * 5 + up * 5 - 16;
          } else {
            a += own === 0 ? [16, 30, 4, -10][across]! : -18 * own - 4 * across;
            b += across * 11 + up * 11 - 36;
          }
          if (kind === KING && goal === 'hill') {
            const far = ((size - 1) >> 1) - Math.min(across, up);
            a += [0, 110, 40, 0][far]!;
            b += [0, 220, 110, 40][far]!;
          }
          if (kind === KING && goal === 'race') a = b = (7 - row) * (7 - row) * 14 + across * 4;
          if (goal === 'give') a = b = -BURDEN[kind]!;
          const at = (((WHITE << side) | kind) << 8) | squareAt(col, row);
          early[at] = side ? -a : a;
          late[at] = side ? -b : b;
        }
      }
    }
  }
  const made = { early, late, full: { 8: 24, 6: 20, 5: 16 }[size]! };
  sheets.set(`${size}${goal}`, made);
  return made;
}

const apart = (a: number, b: number): number => Math.max(Math.abs((a & 15) - (b & 15)), Math.abs((a >> 4) - (b >> 4)));

/** Reads a board for the side to move. Kept apart from the search, with room of its own to count in. */
class Judge {
  private readonly sheet: Sheet;
  private readonly at: Position;
  /** Pawns and rooks, to look at again once every pawn is known. */
  private readonly again = new Int32Array(64);
  /** By column, with a spare one at each side: the row of black's highest pawn, and of white's lowest. */
  private readonly high = new Int32Array(12);
  private readonly low = new Int32Array(12);
  /** What was worked out before: the end of a position's name, and its worth. */
  private readonly told = new Int32Array(2 << 14);

  constructor(at: Position) {
    this.at = at;
    this.sheet = sheetOf(at.size, at.goal);
  }

  worth(): number {
    const { at, told } = this;
    const slot = (at.low & 0x3fff) * 2;
    if (told[slot] !== at.high) {
      told[slot] = at.high;
      told[slot + 1] = this.read();
    }
    const sum = told[slot + 1]!;
    // A lead that leads to nothing for long is worth less: go and use it.
    return sum - ((sum * at.quiet) / 200 | 0) + 8;
  }
  private read(): number {
    const { at, sheet, again, high, low } = this;
    const { board, squares, kings, goal, turn } = at;
    const { early, late } = sheet;
    // `white` and `black` count what each side has, four bits for each kind.
    let a = 0, b = 0, full = 0, count = 0, white = 0, black = 0;
    high.fill(99);
    low.fill(-1);
    for (let n = 0; n < squares.length; n++) {
      const square = squares[n]!;
      const piece = board[square]!;
      if (!piece) continue;
      a += early[(piece << 8) | square]!;
      b += late[(piece << 8) | square]!;
      const kind = piece & 7;
      full += WEIGHT[kind]!;
      if (kind === KING) continue;
      if (piece & WHITE) white += 1 << (kind * 4);
      else black += 1 << (kind * 4);
      if (kind === PAWN) {
        const col = (square & 15) - 1, row = square >> 4;
        if (piece & WHITE) low[col] = row;
        else if (high[col] === 99) high[col] = row;
        again[count++] = square;
      } else if (kind === ROOK) again[count++] = square;
    }
    if (goal === 'give') return turn ? -a : a;
    const pairs = Number((white & BISHOPS) > ONE_BISHOP) - Number((black & BISHOPS) > ONE_BISHOP);
    a += 28 * pairs;
    b += 44 * pairs;
    for (let n = 0; n < count; n++) {
      const square = again[n]!;
      const piece = board[square]!;
      const side = piece & WHITE ? 0 : 1;
      const way = side ? -1 : 1;
      const col = (square & 15) - 1, row = square >> 4;
      const own = side ? high : low;
      const none = side ? 99 : -1;
      if ((piece & 7) === ROOK) {
        if (own[col] === none) {
          const open = (side ? low[col] === -1 : high[col] === 99) ? 22 : 11;
          a += way * open;
          b += way * (open >> 1);
        }
        continue;
      }
      if (own[col - 1] === none && own[col + 1] === none) {
        a -= way * 12;
        b -= way * 14;
      }
      const ahead = square + (side ? 16 : -16);
      if (board[ahead] === piece) {
        a -= way * 8;
        b -= way * 18;
      }
      // Nobody can stop it but pieces: worth more the nearer it is, and with its own king at its side.
      const free = side ? low[col - 1]! <= row && low[col]! <= row && low[col + 1]! <= row : high[col - 1]! >= row && high[col]! >= row && high[col + 1]! >= row;
      if (free) {
        const run = RUN[side ? at.size + 1 - row : row - 2]!;
        a += way * (run >> 1);
        b += way * (run + (board[ahead] ? 0 : run >> 2) + ((apart(kings[side ^ 1]!, ahead) * 5 - apart(kings[side]!, ahead) * 3) * run >> 5));
      }
    }
    for (let side = 0; side < 2; side++) {
      const king = kings[side]!;
      if (goal === 'race' || (side ? rowOf(king) : at.size - 1 - rowOf(king)) > 1) continue;
      const pawn = (WHITE << side) | PAWN, on = side ? 16 : -16;
      let wall = 0;
      for (let step = -1; step <= 1; step++) wall += board[king + on + step] === pawn ? 11 : board[king + 2 * on + step] === pawn ? 6 : -9;
      a += side ? -wall : wall;
    }
    if (goal === 'checks') {
      // Two checks given are most of a win.
      const given = [0, 90, 330, 0];
      a += given[at.checks[0]!]! - given[at.checks[1]!]!;
      b += given[at.checks[0]!]! - given[at.checks[1]!]!;
    }
    full = Math.min(full, sheet.full);
    let sum = ((a * full + b * (sheet.full - full)) / sheet.full) | 0;
    if (goal === 'mate' && sum) sum = sum > 0 ? this.last(sum, 0, white, black) : -this.last(-sum, 1, black, white);
    return turn ? -sum : sum;
  }

  /** The last few pieces, once the side ahead has no pawns: how to win with them, or that there is no way. */
  private last(lead: number, side: number, mine: number, theirs: number): number {
    if (mine & PAWNS) return lead;
    // One small piece more wins nothing.
    if (lead < 420) return lead >> 2;
    if (theirs) return lead;
    // Their king is alone: drive it to the edge, and bring the other king up.
    const { kings, size, squares, board } = this.at;
    const alone = kings[side ^ 1]!, near = kings[side]!;
    const col = colOf(alone), row = rowOf(alone);
    const from = (c: number, r: number) => Math.abs(col - c) + Math.abs(row - r);
    let push = size - Math.min(col, size - 1 - col) - Math.min(row, size - 1 - row);
    if (mine === ONE_BISHOP + ONE_KNIGHT) {
      // Bishop and knight: only a corner of the bishop's own colour will do.
      const bishop = squares.find((square) => (board[square]! & 7) === BISHOP)!;
      const dark = (colOf(bishop) + rowOf(bishop)) & 1;
      push += 6 * (size - (dark ? Math.min(from(0, size - 1), from(size - 1, 0)) : Math.min(from(0, 0), from(size - 1, size - 1))));
    }
    return lead + push * 14 + (size * 2 - from(colOf(near), rowOf(near))) * 7;
  }
}

// ---------- the search ----------

const MATE = 30_000;
/** Beyond this, a worth says that the game is decided, and in how many moves. */
const SURE = MATE - 1000;
/** Positions seen before, by the end of their name: what was found there, and the move that did it. */
const SLOTS = 1 << 16;
const EXACT = 1, LEAST = 2, MOST = 3;
/** Thrown once the positions are spent. The board is left as it was then, and not used again. */
class Spent extends Error {}

class Search {
  private readonly at: Position;
  private readonly judge: Judge;
  private left: number;
  /** The names of every position on the way here, the game's own first. */
  private readonly lows: Int32Array;
  private readonly highs: Int32Array;
  private count = 0;
  private readonly known = new Int32Array(SLOTS * 4);
  /** Two quiet moves for each depth that refuted something beside it. */
  private readonly killers = new Int32Array(DEEPEST * 2);
  /** How often a quiet move by a piece to a square did so. */
  private readonly often = new Int32Array(24 * 256);
  /** How promising each move in `at.moves` looks. */
  private readonly rank: Int32Array;

  constructor(at: Position, past: Position[], nodes: number) {
    this.at = at;
    this.judge = new Judge(at);
    this.left = nodes;
    this.lows = new Int32Array(past.length + DEEPEST + 2);
    this.highs = new Int32Array(past.length + DEEPEST + 2);
    this.rank = new Int32Array(at.moves.length);
    for (const one of [...past, at]) this.enter(one);
  }
  private enter({ low, high }: Position): void {
    this.lows[this.count] = low;
    this.highs[this.count++] = high;
  }
  make(move: number): void {
    this.at.make(move);
    this.enter(this.at);
  }
  back(move: number): void {
    this.at.back(move);
    this.count--;
  }
  /** The same position came before. Once is enough: what led there would lead there again. */
  private repeated(): boolean {
    const { lows, highs, count } = this;
    const { low, high, quiet } = this.at;
    for (let n = count - 3; n >= 0 && n >= count - 1 - quiet; n -= 2) if (lows[n] === low && highs[n] === high) return true;
    return false;
  }

  /** Puts the most promising of the moves left first. */
  private pick(n: number, end: number): number {
    const { rank } = this;
    const { moves } = this.at;
    let top = n;
    for (let k = n + 1; k < end; k++) if (rank[k]! > rank[top]!) top = k;
    const move = moves[top]!, worth = rank[top]!;
    moves[top] = moves[n]!;
    rank[top] = rank[n]!;
    moves[n] = move;
    rank[n] = worth;
    return move;
  }
  private sort(from: number, end: number, first: number, ply: number): void {
    const { rank, killers, often, at } = this;
    const { board, moves } = at;
    for (let n = from; n < end; n++) {
      const move = moves[n]!;
      const mover = board[fromOf(move)]!;
      if (move === first) rank[n] = 1 << 30;
      else if (at.takes(move) || asOf(move)) rank[n] = (1 << 24) + EARLY[board[toOf(move)]! & 7]! * 16 + EARLY[asOf(move)]! * 8 - (mover & 7);
      else if (move === killers[ply * 2]) rank[n] = (1 << 23) + 1;
      else if (move === killers[ply * 2 + 1]) rank[n] = 1 << 23;
      else rank[n] = often[(mover << 8) | toOf(move)]!;
    }
  }

  /** Whether the side to move has more than pawns and a king. */
  private pieces(): boolean {
    const { board, squares, turn } = this.at;
    for (let n = 0; n < squares.length; n++) {
      const piece = board[squares[n]!]!;
      if (piece & (WHITE << turn) && (piece & 7) > PAWN && (piece & 7) < KING) return true;
    }
    return false;
  }

  /** What the move just made decides at once, for whoever made it, or null. */
  private decided(ply: number, free: number): number | null {
    const { at } = this;
    if (at.goal === 'mate' || at.goal === 'give') return null;
    const winner = at.reached(free);
    return winner < 0 ? null : winner === 2 ? 0 : winner === at.turn ? ply + 1 - MATE : MATE - ply - 1;
  }

  /** What the position is worth to the side to move, between `alpha` and `beta`, `depth` moves deep. */
  look(depth: number, alpha: number, beta: number, ply: number, free: number, passed = false): number {
    const { at, known } = this;
    if (this.repeated() || at.quiet >= 100) return 0;
    const { checked, goal } = at;
    if (checked) depth++;
    if (depth <= 0 || ply > 60 || free > at.moves.length - 512) return this.settle(alpha, beta, ply, free, 0);
    if (--this.left < 0) throw new Spent();
    const narrow = beta - alpha <= 1;
    const slot = (at.low & (SLOTS - 1)) * 4;
    let first = 0;
    if (known[slot] === at.high && known[slot + 3]) {
      first = known[slot + 1]!;
      const bound = known[slot + 3]! & 3;
      if (narrow && known[slot + 3]! >> 2 >= depth) {
        let worth = known[slot + 2]!;
        worth -= worth > SURE ? ply : worth < -SURE ? -ply : 0;
        if (bound === EXACT || (bound === LEAST && worth >= beta) || (bound === MOST && worth <= alpha)) return worth;
      }
    }
    const stand = checked ? 0 : this.judge.worth();
    if (narrow && !checked && goal !== 'give' && Math.abs(beta) < SURE) {
      // So far ahead that a few quiet moves will not change it.
      if (depth <= 3 && stand - 95 * depth >= beta) return stand;
      // Even with a move given away it is good enough. Not with pawns alone, where having to move can lose.
      if (depth >= 3 && !passed && stand >= beta && goal !== 'race' && this.pieces()) {
        at.skip();
        this.enter(at);
        const worth = -this.look(depth - 3 - (depth >> 2), -beta, 1 - beta, ply + 1, free, true);
        at.unskip();
        this.count--;
        if (worth >= beta) return worth > SURE ? beta : worth;
      }
    }
    let end = goal === 'give' ? at.list(free, 'takes') : free;
    if (end === free) end = at.list(free, 'all');
    this.sort(free, end, first, ply);
    let best = -MATE, found = 0, tried = 0;
    const floor = alpha;
    for (let n = free; n < end; n++) {
      const move = this.pick(n, end);
      const loud = at.takes(move) || asOf(move) > 0;
      const mover = at.board[fromOf(move)]!;
      this.make(move);
      if (!at.fair) {
        this.back(move);
        continue;
      }
      tried++;
      let worth = this.decided(ply, end);
      if (worth === null) {
        if (narrow && tried > 1 && !loud && !checked && depth <= 2 && best > -SURE && goal !== 'give' && stand + 110 * depth <= alpha && !at.checked) {
          this.back(move);
          continue;
        }
        // The later a quiet move comes, the less deep it is worth looking, unless it surprises.
        const less = !loud && !checked && depth >= 3 && tried > 3 ? 1 + Number(tried > 10) + Number(depth > 6) : 0;
        if (tried === 1) worth = -this.look(depth - 1, -beta, -alpha, ply + 1, end);
        else {
          worth = -this.look(depth - 1 - less, -alpha - 1, -alpha, ply + 1, end);
          if (less && worth > alpha) worth = -this.look(depth - 1, -alpha - 1, -alpha, ply + 1, end);
          if (worth > alpha && worth < beta) worth = -this.look(depth - 1, -beta, -alpha, ply + 1, end);
        }
      }
      this.back(move);
      if (worth <= best) continue;
      best = worth;
      if (worth <= alpha) continue;
      alpha = worth;
      found = move;
      if (alpha < beta) continue;
      if (!loud) {
        if (this.killers[ply * 2] !== move) {
          this.killers[ply * 2 + 1] = this.killers[ply * 2]!;
          this.killers[ply * 2] = move;
        }
        const on = (mover << 8) | toOf(move);
        this.often[on] = Math.min(1 << 22, this.often[on]! + depth * depth);
      }
      break;
    }
    // Nothing to play: in giveaway that wins; else it is mate, or nobody's.
    if (!tried) return goal === 'give' ? MATE - ply : checked ? ply - MATE : 0;
    known[slot] = at.high;
    known[slot + 1] = found || first;
    known[slot + 2] = best > SURE ? best + ply : best < -SURE ? best - ply : best;
    known[slot + 3] = (depth << 2) | (best >= beta ? LEAST : best > floor ? EXACT : MOST);
    return best;
  }

  /** Past the end of the search: follow only what is loud, so as not to stop halfway through an exchange. */
  private settle(alpha: number, beta: number, ply: number, free: number, deep: number): number {
    const { at } = this;
    if (--this.left < 0) throw new Spent();
    const give = at.goal === 'give';
    const checked = deep < 2 && at.checked;
    if (free > at.moves.length - 512 || ply >= DEEPEST - 2) return this.judge.worth();
    // In giveaway whoever can take must: there is no standing still.
    const end = at.list(free, checked ? 'all' : give ? 'takes' : 'loud');
    const stand = checked ? ply - MATE : this.judge.worth();
    if (give && end === free) return at.list(free, 'all') === free ? MATE - ply : stand;
    let best = give ? -MATE : stand;
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
    this.sort(free, end, 0, ply);
    for (let n = free; n < end; n++) {
      const move = this.pick(n, end);
      if (!checked && !give) {
        const as = asOf(move);
        if (as && as !== QUEEN) continue;
        const prize = EARLY[at.board[toOf(move)]! & 7]! + (as ? 890 : 0);
        if (stand + prize + 160 <= alpha) continue;
        // A big piece for a small one that a pawn guards is a bad trade.
        if (!as && EARLY[at.board[fromOf(move)]! & 7]! > prize + 60 && this.guarded(toOf(move))) continue;
      }
      this.make(move);
      if (!at.fair) {
        this.back(move);
        continue;
      }
      const worth = this.decided(ply, end) ?? -this.settle(-beta, -alpha, ply + 1, end, deep + 1);
      this.back(move);
      if (worth <= best) continue;
      best = worth;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  private guarded(square: number): boolean {
    const { board, turn } = this.at;
    const pawn = (WHITE << (turn ^ 1)) | PAWN;
    const row = square + (turn ? 16 : -16);
    return board[row - 1] === pawn || board[row + 1] === pawn;
  }

  /** The best of `moves`, each a little luckier or not, so that no two games are the same. */
  best(moves: number[], depth: number, luck: () => number): { move: number; worth: number } {
    const { at } = this;
    let ranked = moves.map((move) => ({ move, luck: luck(), worth: 0 }));
    let best = ranked[0]!;
    try {
      for (let deep = 1; deep <= depth; deep++) {
        let alpha = -MATE;
        for (const one of ranked) {
          const least = Math.max(-MATE, alpha - one.luck);
          this.make(one.move);
          let worth = this.decided(0, 0);
          if (worth === null) {
            worth = one === ranked[0] ? MATE : -this.look(deep - 1, -least - 1, -least, 1, 0);
            if (worth > least) worth = -this.look(deep - 1, -MATE, -least, 1, 0);
          }
          this.back(one.move);
          one.worth = worth + (Math.abs(worth) > SURE ? 0 : one.luck);
          if (one.worth > alpha) {
            alpha = one.worth;
            best = one;
          }
        }
        // The best first, then the others in the order they were.
        ranked = [best, ...ranked.filter((one) => one !== best)];
        if (Math.abs(best.worth) > SURE && MATE - Math.abs(best.worth) <= deep) break;
      }
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
    }
    return best;
  }
}

/** The move a computer player makes. `past` are the positions before this one that could come again. */
export function think(at: Position, past: Position[], level: 1 | 2 | 3, rng: Rng): number {
  const { nodes, depth, noise, wild } = LEVELS[level - 1]!;
  const moves = rng.shuffle(at.legal());
  if (moves.length === 1 || (wild && rng.chance(1, wild))) return moves[0]!;
  return new Search(at, past, nodes).best(moves, depth, () => rng.below(noise + 1)).move;
}

/** What the position is worth to the side to move, in hundredths of a pawn, looking a few moves ahead. */
export const weigh = (at: Position): number => new Search(at, [], 6000).best(at.legal(), 3, () => 0).worth;
