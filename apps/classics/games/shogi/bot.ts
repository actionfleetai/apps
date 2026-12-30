// The computer player: a search for the best move, the good captures first,
// that goes one move deeper each time until its work is spent.
import type { Rng } from '../../kit/rules/index.ts';
import { BISHOP, BLACK, DEEPEST, foolish, fromOf, GOLD, HAND, isDrop, isUp, KING, kindOf, KNIGHT, LANCE, PAWN, plain, Position, ROOK, ROOM, SILVER, squareAt, toOf, UP, upOf } from './position.ts';

/** `work` is moves tried and positions weighed: a position with a full hand has many times the moves of another. */
const LEVELS = [
  { work: 2000, depth: 1, noise: 160, wild: 4 },
  { work: 9000, depth: 3, noise: 40, wild: 0 },
  { work: 100_000, depth: 30, noise: 10, wild: 0 },
];

// ---------- what a position is worth ----------

/** In hundredths of a pawn, by kind: on the board, and in hand, where it can go anywhere. */
const WORTH: number[] = [];
for (const [kind, worth] of [[PAWN, 95], [LANCE, 260], [KNIGHT, 280], [SILVER, 400], [GOLD, 460], [BISHOP, 660], [ROOK, 790], [UP | PAWN, 430], [UP | LANCE, 420], [UP | KNIGHT, 430], [UP | SILVER, 450], [UP | BISHOP, 900], [UP | ROOK, 1050], [KING, 0]] as const) WORTH[kind] = worth;
const inHand = (kind: number, count: number): number => (kind === PAWN ? [0, 115, 105, 95, 80][count] ?? 60 : ((WORTH[kind]! * (count > 2 ? 100 : 108)) / 100) | 0);
/** What taking it changes: it is lost there, and won here. */
const PRIZE = WORTH.map((worth, kind) => (kind === KING ? 0 : worth + inHand(plain(kind), 1)));

const sheets = new Map<number, Int32Array>();
/** What each piece is worth on each square, and in hand. White's numbers count down. */
function sheetOf(size: number): Int32Array {
  const known = sheets.get(size);
  if (known) return known;
  const sheet = new Int32Array((HAND + 16) * 256);
  const middle = (size - 1) / 2;
  for (let side = 0; side < 2; side++) {
    const way = side ? -1 : 1;
    for (let kind = PAWN; kind <= GOLD; kind++) for (let count = 1; count <= 18; count++) sheet[((HAND + side * 8 + kind) << 8) | count] = way * inHand(kind, count);
    for (const [kind, worth] of WORTH.entries()) {
      if (worth === undefined) continue;
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          const on = side ? row : size - 1 - row;
          const across = side ? size - 1 - col : col;
          const wide = Math.abs(col - middle);
          let more = 0;
          if (size === 9) {
            if (kind === PAWN) more = [0, 0, 0, 5, 10, 18, 26, 30, 0][on]! + (across === 7 ? 6 : 0);
            else if (kind === LANCE) more = -3 * on;
            else if (kind === KNIGHT) more = on === 0 ? 0 : on > 3 ? 10 : -6;
            else if (kind === SILVER) more = [0, 10, 16, 20, 24, 18, 20, 16, 4][on]! - ((wide * 3) | 0);
            else if (kind === GOLD) more = [0, 12, 8, -4, -8, 0, 14, 20, 0][on]! - ((wide * 2) | 0);
            else if (kind === ROOK) more = on >= 6 ? 40 : on === 1 ? 10 : 0;
            else if (kind === BISHOP) more = on >= 6 ? 25 : on === 1 || on === 2 ? 8 : 0;
            // Out of the middle, away from where the rook fights.
            else if (kind === KING) more = -26 * on + [22, 40, 34, 12, -8, -14, 0, 14, 10][across]! + (on === 1 ? 24 : 0);
            else if (isUp(kind)) more = plain(kind) >= BISHOP ? 0 : 12 - ((wide * 5) | 0);
          } else if (kind === KING) more = -10 * on;
          else more = ((on * 6) - wide * 4) | 0;
          sheet[(((BLACK << side) | kind) << 8) | squareAt(col, row)] = way * (worth + more);
        }
      }
    }
  }
  sheets.set(size, sheet);
  return sheet;
}

/** Around a king: the squares beside it, then those one further. */
const NEAR: number[] = [], FAR: number[] = [];
for (let down = -2; down <= 2; down++) for (let across = -2; across <= 2; across++) if (down || across) (Math.max(Math.abs(down), Math.abs(across)) === 1 ? NEAR : FAR).push(down * 16 + across);
/** How much each kind helps to hunt a king, and to guard it. */
const HUNTS: number[] = [], GUARDS: number[] = [];
for (const [kind, hunts, guards] of [[PAWN, 1, 1], [LANCE, 1, 1], [KNIGHT, 2, 1], [SILVER, 3, 3], [GOLD, 3, 4], [BISHOP, 3, 2], [ROOK, 4, 1], [UP | PAWN, 4, 3], [UP | LANCE, 4, 3], [UP | KNIGHT, 4, 3], [UP | SILVER, 4, 3], [UP | BISHOP, 5, 4], [UP | ROOK, 6, 3], [KING, 0, 0]] as const) [HUNTS[kind], GUARDS[kind]] = [hunts, guards];

/** How badly a king stands: who is near it, and what the other side holds to drop there. */
function danger(at: Position, side: number): number {
  const { board, hands } = at;
  const king = at.kings[side]!;
  const own = BLACK << side, other = BLACK << (side ^ 1);
  let hunt = 0, guard = 0, open = 0;
  for (const step of NEAR) {
    const piece = board[king + step]!;
    if (!piece) open++;
    else if (piece & own) guard += GUARDS[kindOf(piece)]!;
    else if (piece & other) hunt += 2 * HUNTS[kindOf(piece)]!;
  }
  for (const step of FAR) {
    const piece = board[king + step];
    // Two squares away the board may be over, wall and all.
    if (piece! & other) hunt += HUNTS[kindOf(piece!)]!;
  }
  const h = (side ^ 1) * 8;
  const held = Math.min(12, 2 * hands[h + GOLD]! + 2 * hands[h + SILVER]! + 3 * hands[h + ROOK]! + 2 * hands[h + BISHOP]! + Math.min(2, hands[h + KNIGHT]! + hands[h + LANCE]!));
  return hunt * (5 + held) + held * (3 + open) - guard * 9;
}
/** What the position is worth to the side to move. */
function worthOf(at: Position): number {
  const sum = at.sum - danger(at, 0) + danger(at, 1);
  return (at.turn ? -sum : sum) + 12;
}

// ---------- the search ----------

const MATE = 30_000;
/** Beyond this, a worth says that the game is decided, and in how many moves. */
const SURE = MATE - 1000;
/** Positions seen before, by the end of their name: what was found there, and the move that did it. */
const SLOTS = 1 << 16;
const EXACT = 1, LEAST = 2, MOST = 3;
/** What a draw by going round costs the computer player: it would rather play on. */
const DULL = 60;
/** Past this many moves on, only captures are followed. */
const DEEP = 48;
/** Thrown once the work is spent. The board is left as it was then, and not used again. */
class Spent extends Error {}

class Search {
  private readonly at: Position;
  private left: number;
  /** The names of every position on the way here, the game's own first, and whether each was check. */
  private readonly lows: Int32Array;
  private readonly highs: Int32Array;
  private readonly checks: Uint8Array;
  private count = 0;
  private readonly known = new Int32Array(SLOTS * 4);
  /** Two quiet moves for each depth that refuted something beside it. */
  private readonly killers = new Int32Array(DEEPEST * 2);
  /** How often a quiet move by a piece to a square did so. */
  private readonly often = new Int32Array(64 * 256);
  /** How promising each move in `at.moves` looks. */
  private readonly rank: Int32Array;

  constructor(at: Position, past: Position[], work: number) {
    this.at = at;
    this.left = work;
    const long = past.length + DEEPEST + 2;
    this.lows = new Int32Array(long);
    this.highs = new Int32Array(long);
    this.checks = new Uint8Array(long);
    this.rank = new Int32Array(at.moves.length);
    for (const one of [...past, at]) {
      this.enter(one);
      this.checks[this.count - 1] = Number(one.checked);
    }
  }
  private enter({ low, high }: Position): void {
    this.lows[this.count] = low;
    this.highs[this.count++] = high;
  }
  private make(move: number): void {
    if (--this.left < 0) throw new Spent();
    this.at.make(move);
    this.enter(this.at);
  }
  private back(move: number): void {
    this.at.back(move);
    this.count--;
  }
  /**
   * What it is worth that this position came before, or null if it did not.
   * Once is enough: what led here would lead here again. Whoever gave check all
   * the way round loses by it.
   */
  private again(ply: number): number | null {
    const { lows, highs, checks, count } = this;
    const here = count - 1;
    let gave = checks[here]!, got = checks[here - 1]!;
    for (let n = here - 2; n >= 0; n -= 2) {
      gave &= checks[n]!;
      if (lows[n] === lows[here] && highs[n] === highs[here]) return gave ? MATE - ply : got ? ply - MATE : ply & 1 ? DULL : -DULL;
      if (n) got &= checks[n - 1]!;
    }
    return null;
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
    const mine = BLACK << at.turn;
    const theirs = at.kings[at.turn ^ 1]!;
    for (let n = from; n < end; n++) {
      const move = moves[n]!;
      const to = toOf(move);
      const took = board[to]!;
      const drop = isDrop(move);
      const kind = drop ? fromOf(move) : kindOf(board[fromOf(move)]!);
      if (move === first) rank[n] = 1 << 30;
      else if (took || upOf(move)) rank[n] = (1 << 24) + (took ? PRIZE[kindOf(took)]! * 16 : 0) + (upOf(move) ? (WORTH[kind | UP]! - WORTH[kind]!) * 12 : 0) - WORTH[kind]!;
      else if (move === killers[ply * 2]) rank[n] = (1 << 23) + 1;
      else if (move === killers[ply * 2 + 1]) rank[n] = 1 << 23;
      else {
        rank[n] = often[((mine | kind) << 8) | to]! * 4;
        // Drops are many. Those by the other king come first, cheap ones before dear.
        if (drop) rank[n] += (Math.max(Math.abs((to & 15) - (theirs & 15)), Math.abs((to >> 4) - (theirs >> 4))) < 3 ? 60 : -60) - (kind << 1);
      }
    }
  }

  /** What the position is worth to the side to move, between `alpha` and `beta`, `depth` moves deep. */
  private look(depth: number, alpha: number, beta: number, ply: number, free: number, passed = false): number {
    const { at, known, checks } = this;
    const { checked } = at;
    checks[this.count - 1] = Number(checked);
    if (!passed) {
      const again = this.again(ply);
      if (again !== null) return again;
    }
    if (checked) depth++;
    if (depth <= 0 || ply >= DEEP || free > at.moves.length - 3 * ROOM) return this.settle(alpha, beta, ply, free, 0, checked);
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
    const stand = checked ? 0 : worthOf(at);
    if (narrow && !checked && Math.abs(beta) < SURE) {
      // So far ahead that a few quiet moves will not change it.
      if (depth <= 2 && stand - 160 * depth >= beta) return stand;
      // Even with a move given away it is good enough: with drops, no side is ever the worse for having to move.
      if (depth >= 2 && !passed && stand >= beta) {
        at.pass();
        this.enter(at);
        const worth = -this.look(depth - 3 - (depth >> 2), -beta, 1 - beta, ply + 1, free, true);
        at.pass();
        this.count--;
        if (worth >= beta) return worth > SURE ? beta : worth;
      }
    }
    const end = at.list(free, 'wise', checked);
    this.sort(free, end, first, ply);
    let best = -MATE, found = 0, tried = 0;
    const floor = alpha;
    for (let n = free; n < end; n++) {
      const move = this.pick(n, end);
      const loud = at.board[toOf(move)]! > 0 || upOf(move);
      const mover = isDrop(move) ? (BLACK << at.turn) | fromOf(move) : at.board[fromOf(move)]!;
      // Late quiet moves on the last level cannot make up for what is missing.
      if (narrow && tried > 2 && !loud && !checked && depth <= 2 && best > -SURE && stand + 130 * depth <= alpha && !this.near(move)) continue;
      this.make(move);
      if (!at.fair(move, checked, end)) {
        this.back(move);
        continue;
      }
      tried++;
      // The later a quiet move comes, the less deep it is worth looking, unless it surprises.
      const less = !loud && !checked && depth >= 2 && tried > 3 ? Math.min(depth - 1, 1 + Number(tried > 12) + Number(tried > 40)) : 0;
      let worth: number;
      if (tried === 1) worth = -this.look(depth - 1, -beta, -alpha, ply + 1, end);
      else {
        worth = -this.look(depth - 1 - less, -alpha - 1, -alpha, ply + 1, end);
        if (less && worth > alpha) worth = -this.look(depth - 1, -alpha - 1, -alpha, ply + 1, end);
        if (worth > alpha && worth < beta) worth = -this.look(depth - 1, -beta, -alpha, ply + 1, end);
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
        this.often[on] = Math.min(1 << 18, this.often[on]! + depth * depth);
      }
      break;
    }
    // Nothing to play loses, in check or not.
    if (!tried) return ply - MATE;
    known[slot] = at.high;
    known[slot + 1] = found || first;
    known[slot + 2] = best > SURE ? best + ply : best < -SURE ? best - ply : best;
    known[slot + 3] = (depth << 2) | (best >= beta ? LEAST : best > floor ? EXACT : MOST);
    return best;
  }
  /** Whether a move ends beside the other king: it may be check. */
  private near(move: number): boolean {
    const king = this.at.kings[this.at.turn ^ 1]!, to = toOf(move);
    return Math.max(Math.abs((to & 15) - (king & 15)), Math.abs((to >> 4) - (king >> 4))) < 3;
  }

  /** Past the end of the search: follow only what is loud, so as not to stop halfway through an exchange. */
  private settle(alpha: number, beta: number, ply: number, free: number, deep: number, checked: boolean): number {
    const { at } = this;
    if (--this.left < 0) throw new Spent();
    if (free > at.moves.length - 2 * ROOM || ply >= DEEPEST - 2) return worthOf(at);
    if (deep > 2) checked = false;
    let best = checked ? ply - MATE : worthOf(at);
    if (best >= beta) return best;
    const stand = best;
    if (best > alpha) alpha = best;
    const end = at.list(free, checked ? 'wise' : 'loud', checked);
    this.sort(free, end, 0, ply);
    for (let n = free; n < end; n++) {
      const move = this.pick(n, end);
      if (!checked) {
        const took = at.board[toOf(move)]!;
        const kind = kindOf(at.board[fromOf(move)]!);
        const prize = (took ? PRIZE[kindOf(took)]! : 0) + (upOf(move) ? WORTH[kind | UP]! - WORTH[kind]! : 0);
        if (stand + prize + 120 <= alpha || (deep > 5 && !took)) continue;
        // A big piece for a small one that a pawn guards is a bad trade.
        if (PRIZE[kind]! > prize + 100 && this.guarded(toOf(move))) continue;
      }
      this.make(move);
      if (!at.fair(move, checked, end)) {
        this.back(move);
        continue;
      }
      const worth = -this.settle(-beta, -alpha, ply + 1, end, deep + 1, deep < 2 && at.checked);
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
    return board[square + (turn ? 16 : -16)] === ((BLACK << (turn ^ 1)) | PAWN);
  }

  /** The best of `moves`, each a little luckier or not, so that no two games are the same. */
  best(moves: number[], depth: number, luck: () => number): number {
    let ranked = moves.map((move) => ({ move, luck: luck(), worth: 0 }));
    let best = ranked[0]!;
    try {
      for (let deep = 1; deep <= depth; deep++) {
        let alpha = -MATE;
        for (const one of ranked) {
          const least = Math.max(-MATE, alpha - one.luck);
          this.make(one.move);
          let worth = one === ranked[0] ? MATE : -this.look(deep - 1, -least - 1, -least, 1, 0);
          if (worth > least) worth = -this.look(deep - 1, -MATE, -least, 1, 0);
          this.back(one.move);
          one.worth = worth + (Math.abs(worth) > SURE ? 0 : one.luck);
          if (one.worth > alpha) {
            alpha = one.worth;
            best = one;
          }
        }
        // The best first. After the first look the others stand in order of their worth.
        if (deep === 1) ranked.sort((a, b) => b.worth - a.worth);
        ranked = [best, ...ranked.filter((one) => one !== best)];
        if (Math.abs(best.worth) > SURE && MATE - Math.abs(best.worth) <= deep) break;
      }
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
    }
    return best.move;
  }
}

/** How far ahead the side to move is, in hundredths of a pawn. */
export const ahead = (text: string, size: number): number => worthOf(Position.read(text, size, sheetOf(size)));

/** The move a computer player makes, from the positions of the game so far, the last one now. */
export function think(texts: string[], size: number, level: 1 | 2 | 3, rng: Rng): number {
  const { work, depth, noise, wild } = LEVELS[level - 1]!;
  const [at, ...past] = texts.slice(-40).reverse().map((text) => Position.read(text, size, sheetOf(size)));
  const legal = at!.legal();
  const twins = new Set(legal.filter(upOf).map((move) => move & 0xffff));
  const moves = rng.shuffle(legal.filter((move) => isDrop(move) || upOf(move) || !twins.has(move) || !foolish(kindOf(at!.board[fromOf(move)]!))));
  if (moves.length === 1 || (wild && rng.chance(1, wild))) return moves[0]!;
  return new Search(at!, past.reverse(), work).best(moves, depth, () => rng.below(noise + 1));
}
