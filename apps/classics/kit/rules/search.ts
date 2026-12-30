// How computer players think. The host allows a call half a second, on a
// machine it shares, and rules must not read a clock: so every search is given
// a number of positions to look at, never a time.
import { div } from '@actionfleet/rules';
import type { Rng } from './random.ts';

export interface TwoSided<S, M> {
  /** The legal moves of whoever is to move, better ones first if that is cheap to tell: it makes the search far deeper. */
  moves(state: S): M[];
  /** The position after a move. Must not change `state`. */
  play(state: S, move: M): S;
  /** How good the position is for whoever is to move. A win is near WIN, a loss near -WIN. */
  worth(state: S): number;
  /** Whether it is over. `worth` then says who won. */
  over(state: S): boolean;
  /** Whether the side to move is the same as before the last move, for games with extra turns. */
  same?(before: S, after: S): boolean;
  /** Moves worth following past the end of the search: captures, so that it does not stop halfway through an exchange. */
  loud?(state: S): M[];
}
export const WIN = 1_000_000;

export interface SearchLimit {
  /** Positions it may look at. 2,000 is easy; 60,000 is a lot. */
  nodes: number;
  /** Deepest it goes, in moves. */
  depth: number;
  /** Adds up to this much to each first move's worth, to vary its play or to make it weaker. */
  noise?: number;
}

class Spent extends Error {}

/** The best move by alpha-beta, going one move deeper each time until its positions are spent. */
export function bestMove<S, M>(game: TwoSided<S, M>, state: S, limit: SearchLimit, rng: Rng): M | null {
  const first = game.moves(state);
  if (first.length <= 1) return first[0] ?? null;
  let left = limit.nodes;
  const spend = () => {
    if (left-- <= 0) throw new Spent();
  };
  const settle = (at: S, alpha: number, beta: number, deep: number): number => {
    spend();
    const stand = game.worth(at);
    if (!game.loud || deep <= 0 || game.over(at)) return stand;
    if (stand >= beta) return stand;
    let best = stand;
    alpha = Math.max(alpha, stand);
    for (const move of game.loud(at)) {
      const next = game.play(at, move);
      const worth = game.same?.(at, next) ? settle(next, alpha, beta, deep - 1) : -settle(next, -beta, -alpha, deep - 1);
      if (worth > best) best = worth;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  };
  const look = (at: S, depth: number, alpha: number, beta: number): number => {
    if (game.over(at)) {
      spend();
      // A win sooner is better than one later.
      const worth = game.worth(at);
      return worth > WIN / 2 ? worth + depth : worth < -WIN / 2 ? worth - depth : worth;
    }
    if (depth <= 0) return settle(at, alpha, beta, 6);
    spend();
    let best = -Infinity;
    for (const move of game.moves(at)) {
      const next = game.play(at, move);
      const worth = game.same?.(at, next) ? look(next, depth - 1, alpha, beta) : -look(next, depth - 1, -beta, -alpha);
      if (worth > best) best = worth;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best === -Infinity ? game.worth(at) : best;
  };
  const noise = limit.noise ?? 0;
  let ranked = rng.shuffle([...first]).map((move) => ({ move, worth: 0, luck: noise ? rng.below(noise + 1) : 0 }));
  let best = ranked[0]!.move;
  for (let depth = 1; depth <= limit.depth; depth++) {
    try {
      let alpha = -Infinity;
      for (const one of ranked) {
        const next = game.play(state, one.move);
        const found = game.same?.(state, next) ? look(next, depth - 1, alpha - noise, Infinity) : -look(next, depth - 1, -Infinity, -(alpha - noise));
        one.worth = found + one.luck;
        if (one.worth > alpha) {
          alpha = one.worth;
          best = one.move;
        }
      }
      ranked = ranked.sort((a, b) => b.worth - a.worth);
      best = ranked[0]!.move;
      if (ranked[0]!.worth > WIN / 2) break;
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
      break;
    }
  }
  return best;
}

export interface Playable<S, M> {
  /** Whose turn it is, or -1 when it is over. */
  turn(state: S): number;
  moves(state: S): M[];
  /** Changes `state`. */
  play(state: S, move: M, rng: Rng): void;
  /** A copy that shares nothing it will change. */
  clone(state: S): S;
  /** Once over, or when a trial is cut short: how each seat did, from 0 to 100. */
  value(state: S): number[];
  /** A sensible move for trials, instead of any at all. */
  hunch?(state: S, moves: M[], rng: Rng): M;
}

export interface TrialLimit {
  /** Moves it may play in all its trials. */
  steps: number;
  /** Longest trial, in moves. */
  length: number;
}

/** About 70 × √(ln(all) / tried), in whole numbers: how much a move tried little is worth another look. */
const root70 = (all: number, tried: number): number => Math.sqrt(div((32 - Math.clz32(all)) * 3395, tried)) | 0;

/**
 * The best move by many trial games (Monte Carlo tree search), for games of
 * chance, of hidden cards or of more than two. `guess` gives a full state that
 * fits what the player can see: with hidden cards, deal the unseen ones anew
 * each time, so that it never uses what it should not know.
 */
export function bestByTrial<S, M>(game: Playable<S, M>, guess: (rng: Rng) => S, limit: TrialLimit, rng: Rng, key: (move: M) => string = (move) => JSON.stringify(move)): M | null {
  interface Node {
    visits: number;
    total: number;
    by: number;
    next: Map<string, Node>;
  }
  const node = (by: number): Node => ({ visits: 0, total: 0, by, next: new Map() });
  const root = node(-1);
  const seen = new Map<string, M>();
  let steps = limit.steps;
  while (steps > 0) {
    const state = guess(rng);
    const path: Node[] = [root];
    let at = root;
    let grown = false;
    for (let n = 0; n < limit.length; n++) {
      const seat = game.turn(state);
      if (seat < 0) break;
      const moves = game.moves(state);
      if (!moves.length) break;
      let move: M;
      if (grown) move = game.hunch ? game.hunch(state, moves, rng) : moves[rng.below(moves.length)]!;
      else {
        const fresh = moves.filter((one) => !at.next.has(key(one)));
        if (fresh.length) {
          move = fresh[rng.below(fresh.length)]!;
          grown = true;
          at.next.set(key(move), node(seat));
        } else {
          // The move that did best so far, or has been tried least.
          let top = -Infinity;
          move = moves[0]!;
          for (const one of moves) {
            const child = at.next.get(key(one))!;
            const score = div(child.total * 16, child.visits) + 16 * root70(at.visits + 1, child.visits);
            if (score > top) {
              top = score;
              move = one;
            }
          }
        }
        if (at === root) seen.set(key(move), move);
        at = at.next.get(key(move))!;
        path.push(at);
      }
      game.play(state, move, rng);
      steps--;
    }
    steps--;
    const value = game.value(state);
    for (const one of path) {
      one.visits++;
      if (one.by >= 0) one.total += value[one.by] ?? 0;
    }
  }
  let best: M | null = null;
  let most = -1;
  for (const [name, child] of root.next) {
    if (child.visits > most) {
      most = child.visits;
      best = seen.get(name)!;
    }
  }
  return best;
}
