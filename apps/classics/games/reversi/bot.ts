// The computer player. It looks ahead by alpha-beta on a board of its own, one
// move deeper each time until its positions are spent, and plays the end of the
// game exactly. What it knows of the game: few discs and many moves are good in
// the middle, corners and what they hold are for good, and the squares beside
// an empty corner give it away.
import { div, type Rng } from '../../kit/rules/index.ts';
import { turnsAt, type Cell } from './lines.ts';

export interface Problem {
  size: number;
  cells: readonly Cell[];
  seat: number;
  /** The fewest discs win. */
  least: boolean;
}
interface Level {
  /** Positions it may look at, with up to 40 empty squares. */
  nodes: number;
  depth: number;
  /** With this many empty squares left it plays the rest to the end. */
  end: number;
  /** As much is added at random to each first move, in hundredths of a disc. */
  noise: number;
}
const MEDIUM: Level = { nodes: 1500, depth: 3, end: 6, noise: 120 };
const HARD: Level = { nodes: 45_000, depth: 40, end: 10, noise: 12 };

/** What each habit counts for, in hundredths of a disc. */
interface Weights {
  /** Share of all the moves on the board that are yours. */
  moves: number;
  /** Share of the empty squares beside discs that are beside theirs: moves to come. */
  open: number;
  corner: number;
  /** Next to an empty corner, along the edge and inwards. */
  beside: number;
  inside: number;
  /** A disc on the edge that can never be turned again. */
  firm: number;
  edge: number;
}
const MOST: Weights = { moves: 1300, open: 450, corner: 850, beside: -170, inside: -400, firm: 250, edge: 25 };
/** When the fewest win, what can never be turned is a burden, and moves are still freedom. */
const LEAST: Weights = { moves: 1000, open: 400, corner: -900, beside: 150, inside: 260, firm: -260, edge: -60 };

const EMPTY = 0, WALL = 3;
const FAR = 1 << 28;
/** More than any habit is worth: the count at the end of the game. */
const SURE = 1_000_000;
const TABLE = 1 << 14;

class Spent extends Error {}

/** Where a square is on a board with a wall round it. */
const walled = (size: number, at: number): number => (size + 2) * (((at / size) | 0) + 1) + (at % size) + 1;

/** The board, with a wall round it, and all that stays the same in a search. */
class Search {
  cells: Int8Array;
  ways: Int32Array;
  /** Empty squares, the most wanted first. Those that are taken stay in the list. */
  open: number[] = [];
  empty = 0;
  /** Squares that no line can cross in any direction, and what is around them. */
  corners: { at: number; beside: number[]; inside: number[]; edges: number[] }[] = [];
  edges: number[] = [];
  counts = [0, 0, 0];
  flips = new Int16Array(4096);
  top = 0;
  sign: number;
  // Two numbers for each square and colour, to know a position again.
  keyA: Int32Array;
  keyB: Int32Array;
  a = 0;
  b = 0;
  table = new Int32Array(TABLE * 4);
  /** Which squares are held for good, as last counted. */
  held: Int32Array;
  stamp = 0;

  /** Positions it may still look at. */
  left: number;
  weights: Weights;

  constructor({ size, cells, least }: Problem, left: number, weights: Weights) {
    const wide = size + 2;
    this.left = left;
    this.weights = weights;
    this.sign = least ? -1 : 1;
    this.cells = new Int8Array(wide * wide).fill(WALL);
    this.held = new Int32Array(wide * wide);
    this.ways = Int32Array.of(1, -1, wide, -wide, wide + 1, -wide - 1, wide - 1, 1 - wide);
    this.keyA = new Int32Array(wide * wide * 3);
    this.keyB = new Int32Array(wide * wide * 3);
    let seed = 0x2545f491;
    const next = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return seed | 0;
    };
    for (let n = 0; n < this.keyA.length; n++) {
      this.keyA[n] = next();
      this.keyB[n] = next();
    }
    cells.forEach((cell, n) => {
      const at = walled(size, n);
      this.cells[at] = cell;
      if (cell === WALL) return;
      if (cell === EMPTY) {
        this.open.push(at);
        this.empty++;
      } else {
        this.counts[cell]!++;
        this.a ^= this.keyA[at * 3 + cell]!;
        this.b ^= this.keyB[at * 3 + cell]!;
      }
    });
    const inner = [...this.cells.keys()].filter((at) => this.cells[at] !== WALL);
    const shut = (at: number, way: number) => this.cells[at + way] === WALL || this.cells[at - way] === WALL;
    for (const at of inner) {
      const axes = [1, wide, wide + 1, wide - 1].filter((way) => shut(at, way));
      if (axes.length === 4) this.corners.push({ at, beside: [], inside: [], edges: [] });
      else if (shut(at, 1) || shut(at, wide)) this.edges.push(at);
    }
    const isCorner = new Set(this.corners.map((one) => one.at));
    for (const corner of this.corners) {
      for (const way of this.ways) {
        const at = corner.at + way;
        if (this.cells[at] === WALL || isCorner.has(at)) continue;
        const straight = Math.abs(way) === 1 || Math.abs(way) === wide;
        (straight ? corner.beside : corner.inside).push(at);
        // Along a wall, a corner holds what is joined to it.
        const side = Math.abs(way) === 1 ? wide : 1;
        if (straight && (this.cells[at + side] === WALL || this.cells[at - side] === WALL)) corner.edges.push(way);
      }
    }
    const value = new Map<number, number>();
    for (const at of this.edges) value.set(at, 3);
    for (const { at, beside, inside } of this.corners) {
      for (const one of beside) value.set(one, -4);
      for (const one of inside) value.set(one, -8);
      value.set(at, 20);
    }
    this.open.sort((x, y) => ((value.get(y) ?? 0) - (value.get(x) ?? 0)) * this.sign || x - y);
  }

  can(at: number, me: number): boolean {
    const { cells, ways } = this;
    const them = 3 - me;
    for (let k = 0; k < 8; k++) {
      const way = ways[k]!;
      let to = at + way;
      if (cells[to] !== them) continue;
      do to += way;
      while (cells[to] === them);
      if (cells[to] === me) return true;
    }
    return false;
  }
  /** Plays there, if it turns anything, and answers how many. */
  put(at: number, me: number): number {
    const { cells, ways, flips } = this;
    const them = 3 - me;
    const from = this.top;
    for (let k = 0; k < 8; k++) {
      const way = ways[k]!;
      let to = at + way;
      if (cells[to] !== them) continue;
      do to += way;
      while (cells[to] === them);
      if (cells[to] !== me) continue;
      for (to -= way; to !== at; to -= way) flips[this.top++] = to;
    }
    const turned = this.top - from;
    if (!turned) return 0;
    this.swap(from, me);
    cells[at] = me;
    this.a ^= this.keyA[at * 3 + me]!;
    this.b ^= this.keyB[at * 3 + me]!;
    this.counts[me]! += turned + 1;
    this.counts[them]! -= turned;
    this.empty--;
    return turned;
  }
  take(at: number, me: number, turned: number): void {
    const them = 3 - me;
    this.swap(this.top - turned, them);
    this.top -= turned;
    this.cells[at] = EMPTY;
    this.a ^= this.keyA[at * 3 + me]!;
    this.b ^= this.keyB[at * 3 + me]!;
    this.counts[me]! -= turned + 1;
    this.counts[them]! += turned;
    this.empty++;
  }
  private swap(from: number, to: number): void {
    for (let n = from; n < this.top; n++) {
      const at = this.flips[n]! * 3;
      this.cells[this.flips[n]!] = to;
      this.a ^= this.keyA[at + 1]! ^ this.keyA[at + 2]!;
      this.b ^= this.keyB[at + 1]! ^ this.keyB[at + 2]!;
    }
  }

  /** The count when it is over, for whoever is to move: winning first, then by how much. */
  final(me: number): number {
    const ahead = (this.counts[me]! - this.counts[3 - me]!) * this.sign;
    return ahead * 100 + (ahead > 0 ? SURE : ahead < 0 ? -SURE : 0);
  }

  /** What the position is worth to whoever is to move. */
  worth(me: number): number {
    const { cells, ways, open, weights } = this;
    const them = 3 - me;
    if (!this.counts[me] || !this.counts[them]) return this.final(me);
    let mine = 0, theirs = 0, near = 0, far = 0;
    for (let n = 0; n < open.length; n++) {
      const at = open[n]!;
      if (cells[at] !== EMPTY) continue;
      let a = 0, b = 0, besideMe = 0, besideThem = 0;
      for (let k = 0; k < 8; k++) {
        const way = ways[k]!;
        let to = at + way;
        const first = cells[to]!;
        if (first === EMPTY || first === WALL) continue;
        if (first === me) besideMe = 1;
        else besideThem = 1;
        if (first === me ? b : a) continue;
        do to += way;
        while (cells[to] === first);
        if (cells[to] === 3 - first) {
          if (first === me) b = 1;
          else a = 1;
        }
      }
      mine += a;
      theirs += b;
      near += besideThem;
      far += besideMe;
    }
    let sum = div(weights.moves * (mine - theirs), mine + theirs + 2) + div(weights.open * (near - far), near + far + 2);
    const stamp = ++this.stamp;
    for (const { at, beside, inside, edges } of this.corners) {
      const who = cells[at]!;
      if (who === EMPTY) {
        for (const one of beside) if (cells[one]) sum += cells[one] === me ? weights.beside : -weights.beside;
        for (const one of inside) if (cells[one]) sum += cells[one] === me ? weights.inside : -weights.inside;
        continue;
      }
      let firm = 0;
      for (const way of edges) {
        for (let to = at + way; cells[to] === who; to += way) {
          if (this.held[to] !== stamp) firm++;
          this.held[to] = stamp;
        }
      }
      sum += (who === me ? 1 : -1) * (weights.corner + firm * weights.firm);
    }
    for (const at of this.edges) if (cells[at]) sum += cells[at] === me ? weights.edge : -weights.edge;
    return sum;
  }

  look(me: number, depth: number, alpha: number, beta: number, passed: boolean): number {
    if (this.left-- <= 0) throw new Spent();
    if (!this.empty) return this.final(me);
    if (depth <= 0) return this.worth(me);
    const { open, cells, table } = this;
    // Whose move it is makes it another position.
    const slot = ((this.a ^ (me === 1 ? 0 : 0x5bd1e995)) & (TABLE - 1)) * 4;
    const mark = this.b ^ (me === 1 ? 0 : 0x1b873593);
    let first = 0;
    if (table[slot] === mark && table[slot + 1]) {
      const info = table[slot + 1]!, worth = table[slot + 2]!;
      first = info & 0xff;
      const kind = (info >> 8) & 3;
      if (info >> 10 >= depth && (kind === 1 || (kind === 2 && worth >= beta) || (kind === 3 && worth <= alpha))) return worth;
    }
    const start = alpha;
    let best = -FAR, move = 0;
    const follow = (at: number): boolean => {
      const turned = this.put(at, me);
      if (!turned) return false;
      let worth: number;
      if (best === -FAR) worth = -this.look(3 - me, depth - 1, -beta, -alpha, false);
      else {
        worth = -this.look(3 - me, depth - 1, -alpha - 1, -alpha, false);
        if (worth > alpha && worth < beta) worth = -this.look(3 - me, depth - 1, -beta, -alpha, false);
      }
      this.take(at, me, turned);
      if (worth > best) {
        best = worth;
        move = at;
      }
      if (best > alpha) alpha = best;
      return alpha >= beta;
    };
    let cut = first > 0 && follow(first);
    if (!cut && depth >= 4) {
      // Worth the trouble far from the end of the search: first what leaves the other side the fewest moves.
      const list: number[] = [];
      for (let n = 0; n < open.length; n++) {
        const at = open[n]!;
        if (at === first || cells[at] !== EMPTY) continue;
        const turned = this.put(at, me);
        if (!turned) continue;
        let moves = 0;
        for (let k = 0; k < open.length; k++) if (cells[open[k]!] === EMPTY && this.can(open[k]!, 3 - me)) moves++;
        this.take(at, me, turned);
        this.left--;
        list.push((moves * 4 + (this.empty > 14 ? n >> 1 : 0)) * 256 + at);
      }
      list.sort((x, y) => x - y);
      for (let n = 0; n < list.length && !cut; n++) cut = follow(list[n]! & 0xff);
    } else {
      for (let n = 0; n < open.length && !cut; n++) if (open[n] !== first && cells[open[n]!] === EMPTY) cut = follow(open[n]!);
    }
    if (best === -FAR) return passed ? this.final(me) : -this.look(3 - me, depth - 1, -beta, -alpha, true);
    table[slot] = mark;
    table[slot + 1] = move | ((best >= beta ? 2 : best > start ? 1 : 3) << 8) | (depth << 10);
    table[slot + 2] = best;
    return best;
  }
}

/** The best of the first moves, by looking further and further. */
function search(problem: Problem, choices: readonly number[], level: Level, rng: Rng): number {
  // Each empty square is looked at in every position: with more of them, fewer positions take as long.
  const empty = problem.cells.filter((cell) => cell === EMPTY).length;
  const one = new Search(problem, div(level.nodes * 40, Math.max(40, empty)), problem.least ? LEAST : MOST);
  const me = problem.seat + 1;
  const ranked = rng.shuffle([...choices]).map((move) => ({ move, at: walled(problem.size, move), luck: rng.below(level.noise + 1), worth: 0 }));
  let best = ranked[0]!;
  // To the end, once that is in reach: more moves than are left, passes and all.
  const all = one.empty * 2 + 2;
  let depth = 1;
  try {
    for (;;) {
      if (one.empty <= level.end && depth > Math.min(3, one.empty - 8)) depth = all;
      const noise = depth === all ? 0 : level.noise;
      let alpha = -FAR;
      for (const each of ranked) {
        const turned = one.put(each.at, me);
        // Chance may lift a move that is only a little worse, so that is how far down it must be exact.
        const low = alpha === -FAR ? -FAR : alpha - noise;
        let worth = low === -FAR ? -FAR : -one.look(3 - me, depth - 1, -low - 1, -low, false);
        if (low === -FAR || worth > low) worth = -one.look(3 - me, depth - 1, -FAR, -low, false);
        one.take(each.at, me, turned);
        each.worth = worth + (noise ? each.luck : 0);
        if (each.worth > alpha) {
          alpha = each.worth;
          best = each;
        }
      }
      ranked.sort((x, y) => y.worth - x.worth);
      if (depth >= level.depth || depth >= all) break;
      depth++;
    }
  } catch (error) {
    // The first move of each round is the best of the round before, so a round cut short is worth having.
    if (!(error instanceof Spent)) throw error;
  }
  return best.move;
}

export function think(problem: Problem, choices: readonly number[], level: 1 | 2 | 3, rng: Rng): number {
  if (level > 1) return search(problem, choices, level === 2 ? MEDIUM : HARD, rng);
  // As a beginner does: often anywhere, else wherever the most turn over now.
  if (rng.chance(1, 3)) return rng.pick(choices);
  const gain = (move: number): number => turnsAt(problem.cells, problem.size, problem.seat, move).length * (problem.least ? -1 : 1);
  const most = Math.max(...choices.map(gain));
  return rng.pick(choices.filter((move) => gain(move) === most));
}
