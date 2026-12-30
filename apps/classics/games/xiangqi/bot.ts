// The computer player: a search for the best move that goes one move deeper
// each time until its positions are spent.
import type { Rng } from '../../kit/rules/index.ts';
import { ADVISER, CANNON, colOf, DEEPEST, ELEPHANT, fromOf, homeOf, HORSE, KING, Position, RED, ROOK, SOLDIER, SQUARES, toOf } from './position.ts';

const LEVELS = [
  { nodes: 600, depth: 1, noise: 130, wild: 5 },
  { nodes: 5000, depth: 3, noise: 32, wild: 0 },
  { nodes: 36_000, depth: 40, noise: 7, wild: 0 },
];

// ---------- what a position is worth ----------

/** In hundredths of a soldier at home. */
const WORTH = [0, 0, 200, 210, 420, 940, 460, 0];
/** By rows from home. A soldier is worth most beside the enemy palace, and little once it has run past. */
const MARCH = [0, 0, 0, 90, 105, 175, 205, 230, 225, 110];

/** What each piece adds where it stands. */
const PLACE = new Int32Array(24 * 256);
for (let side = 0; side < 2; side++) {
  for (let kind = KING; kind <= SOLDIER; kind++) {
    for (const square of SQUARES) {
      const row = homeOf(side, square);
      // How far from the edge: 0 to 4.
      const in_ = 4 - Math.abs(colOf(square) - 4);
      let worth = WORTH[kind]!;
      if (kind === KING) worth += (in_ === 4 ? 14 : 0) - row * 22;
      else if (kind === ADVISER) worth += row === 1 ? 8 : 0;
      else if (kind === ELEPHANT) worth += in_ === 4 ? 16 : in_ === 0 ? -10 : 0;
      else if (kind === HORSE) worth += [-30, -6, 6, 10, 18, 26, 32, 34, 22, -4][row]! + in_ * 6 - (row === 1 && in_ === 4 ? 40 : 14);
      else if (kind === ROOK) worth += [-24, -2, 0, 4, 12, 18, 18, 20, 22, 12][row]! + in_ * 3 + (row === 0 && in_ === 0 ? -14 : 0);
      else if (kind === CANNON) worth += [-4, 0, 6, 2, 2, 4, 6, 0, 2, 12][row]! + (in_ === 4 ? 22 : in_ * 2);
      else worth = MARCH[row]! + (row > 4 ? in_ * 9 - 18 : in_ % 2 ? 0 : 4);
      PLACE[((RED << side) | kind) << 8 | square] = worth;
    }
  }
}

/** What the advisers and elephants a side has lost cost it, for each big piece that comes at its general. */
const BARE = 9;

/** For whoever is to move. */
export function worth(at: Position): number {
  const { board, count, turn } = at;
  let sum = 0;
  for (let n = 0; n < 90; n++) {
    const square = SQUARES[n]!;
    const piece = board[square]!;
    if (piece) sum += piece & RED ? PLACE[(piece << 8) | square]! : -PLACE[(piece << 8) | square]!;
  }
  const big = (side: number) => count[side | ROOK]! * 2 + count[side | HORSE]! + count[side | CANNON]!;
  const guards = (side: number) => count[side | ADVISER]! + count[side | ELEPHANT]!;
  sum += BARE * (big(RED) * (4 - guards(RED << 1)) - big(RED << 1) * (4 - guards(RED)));
  // Whoever has nothing left to cross the river with can only hold out.
  const ahead = sum > 0 ? RED : RED << 1;
  if (!big(ahead) && !count[ahead | SOLDIER]) sum = (sum / 8) | 0;
  // A lead that leads to nothing for long is worth less: go and use it.
  sum -= ((sum * at.quiet) / 240) | 0;
  return (turn ? -sum : sum) + 8;
}

// ---------- the search ----------

const MATE = 30_000;
/** Beyond this, a worth says that the game is decided, and in how many moves. */
const SURE = MATE - 1000;
/** For the other side to have checked for ever: as good as won, though not yet. */
const HOUNDED = 12_000;
/** Positions seen before, by the end of their name: what was found there, and the move that did it. */
const SLOTS = 1 << 16;
const EXACT = 1, LEAST = 2, MOST = 3;
/** Thrown once the positions are spent. The board is left as it was then, and not used again. */
class Spent extends Error {}

class Search {
  private readonly at: Position;
  private left: number;
  /** The names of every position on the way here, the game's own first, and whether each was a check. */
  private readonly lows: Int32Array;
  private readonly highs: Int32Array;
  private readonly checks: Uint8Array;
  private count = 0;
  private readonly known = new Int32Array(SLOTS * 4);
  /** Two quiet moves for each depth that refuted something beside it. */
  private readonly killers = new Int32Array(DEEPEST * 2);
  /** How often a quiet move by a piece to a square did so. */
  private readonly often = new Int32Array(24 * 256);
  private readonly rank: Int32Array;

  constructor(at: Position, past: Position[], nodes: number) {
    this.at = at;
    this.left = nodes;
    const room = past.length + DEEPEST + 2;
    this.lows = new Int32Array(room);
    this.highs = new Int32Array(room);
    this.checks = new Uint8Array(room);
    this.rank = new Int32Array(at.moves.length);
    for (const one of [...past, at]) this.enter(one);
  }
  private enter(at: Position): void {
    this.lows[this.count] = at.low;
    this.highs[this.count] = at.high;
    this.checks[this.count++] = Number(at.checked);
  }

  /** What it is worth that this position came before, or null. Once is enough: what led there would lead there again. */
  private again(): number | null {
    const { lows, highs, checks, count, at } = this;
    let hounded = true, hounding = true;
    for (let n = count - 1; n >= 2 && n > count - at.quiet; n -= 2) {
      hounded &&= !!checks[n];
      hounding &&= !!checks[n - 1];
      if (lows[n - 2] === at.low && highs[n - 2] === at.high) return hounded === hounding ? 0 : hounded ? HOUNDED : -HOUNDED;
    }
    return null;
  }

  /** Puts the most promising of the moves left first. */
  private pick(n: number, end: number): number {
    const { rank } = this;
    const { moves } = this.at;
    let top = n;
    for (let k = n + 1; k < end; k++) if (rank[k]! > rank[top]!) top = k;
    const move = moves[top]!, promise = rank[top]!;
    moves[top] = moves[n]!;
    rank[top] = rank[n]!;
    moves[n] = move;
    rank[n] = promise;
    return move;
  }
  private sort(from: number, end: number, first: number, ply: number): void {
    const { rank, killers, often } = this;
    const { board, moves } = this.at;
    for (let n = from; n < end; n++) {
      const move = moves[n]!;
      const mover = board[fromOf(move)]!, taken = board[toOf(move)]!;
      if (move === first) rank[n] = 1 << 30;
      else if (taken) rank[n] = (1 << 24) + PLACE[(taken << 8) | toOf(move)]! * 16 - (WORTH[mover & 7]! >> 3);
      else if (move === killers[ply * 2]) rank[n] = (1 << 23) + 1;
      else if (move === killers[ply * 2 + 1]) rank[n] = 1 << 23;
      else rank[n] = often[(mover << 8) | toOf(move)]!;
    }
  }

  /** What the position is worth to the side to move, between `alpha` and `beta`, `depth` moves deep. */
  private look(depth: number, alpha: number, beta: number, ply: number, free: number, passed = false): number {
    const { at, known } = this;
    const again = this.again();
    if (again !== null) return again;
    if (at.quiet >= 120) return 0;
    const checked = !!this.checks[this.count - 1];
    if (checked) depth++;
    if (depth <= 0 || ply > 60 || free > at.moves.length - 512) return this.settle(alpha, beta, ply, free);
    if (--this.left < 0) throw new Spent();
    const narrow = beta - alpha <= 1;
    const slot = (at.low & (SLOTS - 1)) * 4;
    let first = 0;
    if (known[slot] === at.high && known[slot + 3]) {
      first = known[slot + 1]!;
      const bound = known[slot + 3]! & 3;
      if (narrow && known[slot + 3]! >> 2 >= depth) {
        let told = known[slot + 2]!;
        told -= told > SURE ? ply : told < -SURE ? -ply : 0;
        if (bound === EXACT || (bound === LEAST && told >= beta) || (bound === MOST && told <= alpha)) return told;
      }
    }
    const stand = checked ? 0 : worth(at);
    if (narrow && !checked && Math.abs(beta) < SURE) {
      // So far ahead that a few quiet moves will not change it.
      if (depth <= 3 && stand - 110 * depth >= beta) return stand;
      // Even with a move given away it is good enough. Not with soldiers alone: having to move can lose.
      const mine = RED << at.turn;
      if (depth >= 3 && !passed && stand >= beta && at.count[mine | ROOK]! + at.count[mine | HORSE]! + at.count[mine | CANNON]!) {
        at.skip();
        this.enter(at);
        const found = -this.look(depth - 3 - (depth >> 2), -beta, 1 - beta, ply + 1, free, true);
        at.skip();
        this.count--;
        if (found >= beta) return found > SURE ? beta : found;
      }
    }
    const end = at.list(free);
    this.sort(free, end, first, ply);
    const side = at.turn, floor = alpha;
    let best = -MATE, found = 0, tried = 0;
    for (let n = free; n < end; n++) {
      const move = this.pick(n, end);
      const loud = at.board[toOf(move)]! > 0;
      const mover = at.board[fromOf(move)]!;
      at.make(move);
      if (at.attacked(side)) {
        at.back(move);
        continue;
      }
      tried++;
      this.enter(at);
      const checks = !!this.checks[this.count - 1];
      let value: number;
      if (narrow && tried > 1 && !loud && !checked && !checks && depth <= 2 && best > -SURE && stand + 120 * depth <= alpha) {
        // Far behind, and this changes nothing.
        this.count--;
        at.back(move);
        continue;
      }
      // The later a quiet move comes, the less deep it is worth looking, unless it surprises.
      const less = !loud && !checked && !checks && depth >= 3 && tried > 3 ? 1 + Number(tried > 12) + Number(depth > 6) : 0;
      if (tried === 1) value = -this.look(depth - 1, -beta, -alpha, ply + 1, end);
      else {
        value = -this.look(depth - 1 - less, -alpha - 1, -alpha, ply + 1, end);
        if (less && value > alpha) value = -this.look(depth - 1, -alpha - 1, -alpha, ply + 1, end);
        if (value > alpha && value < beta) value = -this.look(depth - 1, -beta, -alpha, ply + 1, end);
      }
      this.count--;
      at.back(move);
      if (value <= best) continue;
      best = value;
      if (value <= alpha) continue;
      alpha = value;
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
    // No move left loses here, in check or not.
    if (!tried) return ply - MATE;
    known[slot] = at.high;
    known[slot + 1] = found || first;
    known[slot + 2] = best > SURE ? best + ply : best < -SURE ? best - ply : best;
    known[slot + 3] = (depth << 2) | (best >= beta ? LEAST : best > floor ? EXACT : MOST);
    return best;
  }

  /** Past the end of the search: follow only captures, so as not to stop halfway through an exchange. */
  private settle(alpha: number, beta: number, ply: number, free: number): number {
    const { at } = this;
    if (--this.left < 0) throw new Spent();
    const stand = worth(at);
    if (stand >= beta || free > at.moves.length - 512 || ply >= DEEPEST - 2) return stand;
    let best = stand;
    if (best > alpha) alpha = best;
    const end = at.list(free, true);
    this.sort(free, end, 0, ply);
    const side = at.turn;
    for (let n = free; n < end; n++) {
      const move = this.pick(n, end);
      const taken = at.board[toOf(move)]!;
      if (stand + PLACE[(taken << 8) | toOf(move)]! + 150 <= alpha) continue;
      at.make(move);
      if (at.attacked(side)) {
        at.back(move);
        continue;
      }
      const value = -this.settle(-beta, -alpha, ply + 1, end);
      at.back(move);
      if (value <= best) continue;
      best = value;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** The best of `moves`, each a little luckier or not, so that no two games are the same. */
  best(moves: number[], depth: number, luck: () => number): number {
    const { at } = this;
    let ranked = moves.map((move) => ({ move, luck: luck(), worth: 0 }));
    let best = ranked[0]!;
    try {
      for (let deep = 1; deep <= depth; deep++) {
        let alpha = -MATE;
        for (const one of ranked) {
          const least = Math.max(-MATE, alpha - one.luck);
          at.make(one.move);
          this.enter(at);
          let value = one === ranked[0] ? MATE : -this.look(deep - 1, -least - 1, -least, 1, 0);
          if (value > least) value = -this.look(deep - 1, -MATE, -least, 1, 0);
          this.count--;
          at.back(one.move);
          one.worth = value + (Math.abs(value) > SURE ? 0 : one.luck);
          if (one.worth > alpha) {
            alpha = one.worth;
            best = one;
          }
        }
        ranked = [best, ...ranked.filter((one) => one !== best)];
        if (Math.abs(best.worth) > SURE && MATE - Math.abs(best.worth) <= deep) break;
      }
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
    }
    return best.move;
  }
}

/** The move a computer player makes. `past` are the positions before this one that could come again. */
export function think(at: Position, past: Position[], level: 1 | 2 | 3, rng: Rng): number {
  const { nodes, depth, noise, wild } = LEVELS[level - 1]!;
  const moves = rng.shuffle(at.legal());
  if (moves.length === 1 || (wild && rng.chance(1, wild))) return moves[0]!;
  return new Search(at, past, nodes).best(moves, depth, () => rng.below(noise + 1));
}
