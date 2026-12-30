// How the computer player sees a board: not tiles but patches, each a run of
// touching tiles of one colour, and which patches touch. A move joins to your
// area every patch of one colour that touches it, so whole patches are all that counts.
import { bestMove, WIN, type Rng, type SearchLimit } from '../../kit/rules/index.ts';

export interface Patches {
  /** The patch each tile is in. */
  of: number[];
  colour: number[];
  /** Tiles in each patch. */
  size: number[];
  near: number[][];
}

export function patchesOf(cells: readonly number[], size: number): Patches {
  const of: number[] = Array(cells.length).fill(-1);
  const out: Patches = { of, colour: [], size: [], near: [] };
  const beside = (at: number) => [at % size ? at - 1 : -1, at % size < size - 1 ? at + 1 : -1, at - size, at + size < cells.length ? at + size : -1].filter((one) => one >= 0);
  const stack: number[] = [];
  for (let first = 0; first < cells.length; first++) {
    if (of[first] >= 0) continue;
    const patch = out.size.length;
    out.colour.push(cells[first]);
    out.size.push(0);
    out.near.push([]);
    of[first] = patch;
    stack.push(first);
    while (stack.length) {
      const at = stack.pop()!;
      out.size[patch]++;
      for (const next of beside(at)) {
        if (of[next] >= 0 || cells[next] !== cells[first]) continue;
        of[next] = patch;
        stack.push(next);
      }
    }
  }
  for (let at = 0; at < cells.length; at++) {
    for (const next of beside(at)) if (of[next] !== of[at] && !out.near[of[at]].includes(of[next])) out.near[of[at]].push(of[next]);
  }
  return out;
}

// ---------- alone: the fewest moves ----------

interface Try {
  /** 0 free, 1 yours, 2 free and touching yours. */
  is: Uint8Array;
  edge: number[];
  /** Tiles that are not yours yet. */
  left: number;
  first: number;
  worth: number;
}

function step(map: Patches, from: Try, colour: number): Try {
  const is = from.is.slice();
  const edge: number[] = [];
  let left = from.left;
  for (const patch of from.edge) {
    if (map.colour[patch] !== colour) {
      edge.push(patch);
      continue;
    }
    is[patch] = 1;
    left -= map.size[patch];
    for (const next of map.near[patch]) {
      if (is[next]) continue;
      is[next] = 2;
      edge.push(next);
    }
  }
  return { is, edge, left, first: from.first, worth: 0 };
}

/** How far it still is, about: less is better. The furthest patch says how many moves are needed at least; the others, how many come on the way. */
function distance(map: Patches, at: Try): number {
  const seen = at.is.slice();
  let ring = at.edge;
  let far = 0;
  let sum = 0;
  const colours = new Set<number>();
  for (const patch of ring) seen[patch] = 1;
  while (ring.length) {
    far++;
    const next: number[] = [];
    for (const patch of ring) {
      sum += far;
      colours.add(map.colour[patch]);
      for (const one of map.near[patch]) {
        if (seen[one]) continue;
        seen[one] = 1;
        next.push(one);
      }
    }
    ring = next;
  }
  return Math.max(far, colours.size) * 24 + sum;
}

/**
 * A short way to one colour from the patch `home`, by keeping the `wide` best
 * boards after each move: how many moves, and the first of them.
 */
export function shortest(map: Patches, home: number, wide: number): { moves: number; first: number } {
  const is = new Uint8Array(map.size.length);
  is[home] = 1;
  for (const next of map.near[home]) is[next] = 2;
  let boards: Try[] = [{ is, edge: [...map.near[home]], left: map.of.length - map.size[home], first: 0, worth: 0 }];
  if (!boards[0].left) return { moves: 0, first: 0 };
  for (let moves = 1; ; moves++) {
    const next = new Map<string, Try>();
    for (const board of boards) {
      for (const colour of new Set(board.edge.map((patch) => map.colour[patch]))) {
        const after = step(map, board, colour);
        after.first ||= colour;
        if (!after.left) return { moves, first: after.first };
        after.worth = distance(map, after);
        // The same area by another order of moves is the same board.
        const key = after.is.join('');
        if (!next.has(key)) next.set(key, after);
      }
    }
    boards = [...next.values()].sort((a, b) => a.worth - b.worth).slice(0, wide);
  }
}

/** The patch from which every other is nearest: a good place to start. */
export function middleOf(map: Patches): number {
  let best = 0;
  let least = Infinity;
  for (let patch = 0; patch < map.size.length; patch++) {
    const is = new Uint8Array(map.size.length);
    is[patch] = 1;
    const far = distance(map, { is, edge: map.near[patch], left: 0, first: 0, worth: 0 });
    if (far < least) [best, least] = [patch, far];
  }
  return best;
}

// ---------- a duel ----------

export interface Duel {
  /** 0 free, 1 and 2 the two sides. */
  is: Uint8Array;
  colour: [number, number];
  tiles: [number, number];
  /** Who is to move. */
  turn: 0 | 1;
  /** Turns in a row that won nothing. */
  dull: number;
}

/** A colour for whoever is to move, by looking ahead. */
export function duelMove(map: Patches, colours: number, half: number, dullest: number, start: Duel, limit: SearchLimit, rng: Rng): number {
  const over = (at: Duel) => at.tiles[0] > half || at.tiles[1] > half || at.tiles[0] + at.tiles[1] === half * 2 || at.dull >= dullest;
  const play = (at: Duel, colour: number): Duel => {
    const is = at.is.slice();
    const mine = at.turn + 1;
    let won = 0;
    for (let patch = 0; patch < is.length; patch++) {
      if (is[patch] || map.colour[patch] !== colour || !map.near[patch].some((one) => at.is[one] === mine)) continue;
      is[patch] = mine;
      won += map.size[patch];
    }
    const after: Duel = { is, colour: [...at.colour], tiles: [...at.tiles], turn: at.turn ? 0 : 1, dull: won ? 0 : at.dull + 1 };
    after.colour[at.turn] = colour;
    after.tiles[at.turn] += won;
    return after;
  };
  /** Tiles held, and the free ones that this side gets to first. */
  const worth = (at: Duel): number => {
    const lead = at.tiles[at.turn] - at.tiles[1 - at.turn];
    if (over(at)) return lead ? (lead > 0 ? WIN : -WIN) : 0;
    const to = at.is.slice();
    let ring: number[] = [];
    for (let patch = 0; patch < to.length; patch++) if (to[patch] === at.turn + 1) ring.push(patch);
    for (let patch = 0; patch < to.length; patch++) if (to[patch] === 2 - at.turn) ring.push(patch);
    let reach = 0;
    while (ring.length) {
      const next: number[] = [];
      for (const patch of ring) {
        for (const one of map.near[patch]) {
          if (to[one]) continue;
          to[one] = to[patch];
          reach += to[patch] === at.turn + 1 ? map.size[one] : -map.size[one];
          next.push(one);
        }
      }
      ring = next;
    }
    return lead * 3 + reach * 2;
  };
  const moves = (at: Duel): number[] => Array.from({ length: colours }, (_, n) => n + 1).filter((colour) => !at.colour.includes(colour));
  return bestMove<Duel, number>({ moves, play, worth, over }, start, limit, rng)!;
}
