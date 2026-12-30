// Mahjong solitaire: take away pairs of tiles that lie open, until none is
// left. How the tiles are stacked is in layouts.ts; here is the set of tiles,
// a deal that can always be cleared, and what a player may do.
import { choice, div, flag, puzzleGame, refuse, type BotAsk, type Puzzle, type Rng, type Values } from '../../kit/rules/index.ts';
import { isHidden, isOpen, shapeOf, type LayoutName, type Shape } from './layouts.ts';
import { FLOWERS, GONE, HIDDEN, KINDS, kindOf, nameOf, SEASONS } from './tiles.ts';

const options = {
  layout: choice<LayoutName>('Layout', [['turtle', 'Turtle'], ['tall', 'Tall'], ['pyramid', 'Pyramid'], ['fortress', 'Fortress'], ['small', 'Small']], 'turtle'),
  tiles: choice<'all' | 'few'>('Tiles', [['all', 'The full set'], ['few', 'Fewer kinds']], 'all', 'Fewer: 18 kinds at most, easy to tell apart, with eight tiles of each.'),
  shuffles: choice('Shuffles', [[0, 'None'], [1, 'One'], [3, 'Three']], 1, 'Mix the tiles that are left. They can always be cleared after it.'),
  show: flag('Show open tiles', true, 'Tiles that cannot be taken are in the shade.'),
};
type O = Values<typeof options>;

/** The kinds that are easy to tell apart. */
const FEW = [0, 1, 4, 8, 9, 11, 14, 16, 18, 22, 27, 28, 29, 31, 32, 33, 34, 35];

export interface Board {
  layout: LayoutName;
  /** The face at each place, or GONE. */
  faces: number[];
  shuffles: number;
  /** The player stopped with tiles left. */
  ended: boolean;
}
export interface Seen extends Board {
  /** The faces that are HIDDEN, in order: which tiles are still out of sight, but not where. */
  under: number[];
}
export type Action =
  | { do: 'pair'; a: number; b: number }
  | { do: 'shuffle' }
  /** Nothing goes any more, and the player leaves it at that. */
  | { do: 'end' };

const placesLeft = (faces: number[]): number[] => faces.flatMap((face, at) => (face === GONE ? [] : [at]));
const openIn = (shape: Shape, faces: number[]): number[] => {
  const there = (at: number) => faces[at] !== GONE;
  return faces.flatMap((face, at) => (face !== GONE && isOpen(shape, there, at) ? [at] : []));
};
/** Every pair that may be taken, the lower place first. */
export function pairsIn({ layout, faces }: Pick<Board, 'layout' | 'faces'>): [number, number][] {
  const open = openIn(shapeOf(layout), faces);
  return open.flatMap((a, n) => open.slice(n + 1).flatMap((b): [number, number][] => (kindOf(faces[a]!) === kindOf(faces[b]!) ? [[a, b]] : [])));
}

// ---------- a deal that can be cleared ----------

/**
 * An order in which these places can be emptied, two by two, or null when
 * there seems to be none. Tiles given in pairs along it can always be cleared.
 */
function clearing(shape: Shape, places: number[], rng: Rng): number[] | null {
  for (let tries = 0; tries < 40; tries++) {
    const left: number[] = shape.places.map(() => GONE);
    for (const at of places) left[at] = 0;
    const order: number[] = [];
    while (order.length < places.length) {
      const open = rng.shuffle(openIn(shape, left));
      // What fails is a last tile on top of another. So the later the try, the more it takes from the top.
      if (rng.below(20) < tries) open.sort((a, b) => shape.places[b]!.layer - shape.places[a]!.layer);
      if (open.length < 2) break;
      for (const at of open.slice(0, 2)) {
        left[at] = GONE;
        order.push(at);
      }
    }
    if (order.length === places.length) return order;
  }
  return null;
}
/** Two by two, by what they match. Which of four goes with which is chance. */
function paired(faces: number[], rng: Rng): number[] {
  const kinds: number[][] = Array.from({ length: KINDS }, () => []);
  for (const face of rng.shuffle([...faces])) kinds[kindOf(face)]!.push(face);
  const pairs = kinds.flatMap((kind) => Array.from({ length: kind.length / 2 }, (_, n) => [kind[2 * n]!, kind[2 * n + 1]!]));
  return rng.shuffle(pairs).flat();
}
function lay(layout: LayoutName, places: number[], faces: number[], rng: Rng): number[] {
  const shape = shapeOf(layout);
  let order = clearing(shape, places, rng);
  if (!order) {
    // Two tiles that lie on each other never go, whatever is on them. So the
    // tiles move: to where the last ones of a whole layout would lie.
    const all = shape.places.map((_, at) => at);
    do order = clearing(shape, all, rng);
    while (!order);
    order = order.slice(-faces.length);
  }
  const out = shape.places.map(() => GONE);
  for (const [n, face] of paired(faces, rng).entries()) out[order[n]!] = face;
  return out;
}
/** The tiles in the box: four of each kind, or eight of the few. A small layout takes only some of the kinds, all of each. */
function tilesFor(count: number, tiles: O['tiles'], rng: Rng): number[] {
  const kinds = tiles === 'few' ? [...FEW] : Array.from({ length: KINDS }, (_, kind) => kind);
  const each = tiles === 'few' ? 8 : 4;
  return rng.shuffle(kinds).slice(0, count / each).flatMap((kind) =>
    Array.from({ length: each }, (_, n) => (kind < FLOWERS ? kind : (kind === FLOWERS ? FLOWERS : SEASONS) + (n % 4))));
}

// ---------- the computer player ----------

/** Pairs that can do no harm: all that is left of their kind lies open. */
function safe(faces: number[], pairs: [number, number][]): [number, number] | undefined {
  const left: number[] = Array(KINDS).fill(0);
  for (const face of faces) if (face >= 0) left[kindOf(face)]!++;
  const open: number[] = Array(KINDS).fill(0);
  for (const at of new Set(pairs.flat())) open[kindOf(faces[at]!)]!++;
  return pairs.find(([a]) => open[kindOf(faces[a]!)] === left[kindOf(faces[a]!)]);
}
/** How many tiles would open. */
function opens(shape: Shape, faces: number[], [a, b]: [number, number]): number {
  const after = [...faces];
  after[a] = after[b] = GONE;
  return openIn(shape, after).length - openIn(shape, faces).length;
}
/** How many of these there still are around each place. */
const around = (near: number[][], faces: number[]): number[] => near.map((each) => each.reduce((sum, at) => sum + (faces[at] === GONE ? 0 : 1), 0));
/**
 * Takes a pair, then plays on to the end by chance and good sense, and gives
 * back how many tiles are left. It runs thousands of times for one move, so it
 * counts what lies on and beside each tile instead of looking again.
 */
function finish(shape: Shape, faces: number[], [on, left, right]: readonly number[][], first: [number, number], rng: Rng): number {
  const cover = [...on!], west = [...left!], east = [...right!];
  const there = faces.map((face) => face !== GONE);
  const inAll: number[] = Array(KINDS).fill(0);
  const byKind: number[][] = Array.from({ length: KINDS }, () => []);
  const kind = faces.map((face) => (face === GONE ? -1 : kindOf(face)));
  const isFree = (at: number) => !cover[at] && (!west[at] || !east[at]);
  let count = 0;
  for (let at = 0; at < kind.length; at++) {
    if (!there[at]) continue;
    count++;
    inAll[kind[at]!]!++;
    if (isFree(at)) byKind[kind[at]!]!.push(at);
  }
  const take = (at: number) => {
    there[at] = false;
    const same = byKind[kind[at]!]!;
    same.splice(same.indexOf(at), 1);
    inAll[kind[at]!]!--;
    count--;
    const loosen = (near: number[], by: number[]) => {
      for (const one of near) {
        const was = isFree(one);
        by[one]!--;
        if (!was && there[one] && isFree(one)) byKind[kind[one]!]!.push(one);
      }
    };
    loosen(shape.below[at]!, cover);
    loosen(shape.left[at]!, east);
    loosen(shape.right[at]!, west);
  };
  /** How much hangs on a tile: what it covers alone, and what it alone holds in. */
  const worth = (at: number) => {
    let sum = 2 * shape.places[at]!.layer;
    for (const one of shape.below[at]!) if (cover[one] === 1) sum += 2;
    for (const one of shape.left[at]!) if (there[one] && !cover[one] && west[one]) sum += 2;
    for (const one of shape.right[at]!) if (there[one] && !cover[one] && east[one]) sum += 2;
    return sum;
  };
  take(first[0]);
  take(first[1]);
  while (count) {
    const pairs = byKind.filter((same) => same.length > 1);
    if (!pairs.length) return count;
    const sure = pairs.find((same) => same.length === inAll[kind[same[0]!]!]);
    if (sure) {
      for (const at of [...sure]) take(at);
      continue;
    }
    let best: number[] = [];
    let most = -1;
    for (let k = 0; k < 3; k++) {
      const same = rng.pick(pairs);
      const n = rng.below(same.length);
      const two = [same[n]!, same[(n + 1 + rng.below(same.length - 1)) % same.length]!];
      const sum = worth(two[0]!) + worth(two[1]!);
      if (sum > most) [best, most] = [two, sum];
    }
    take(best[0]!);
    take(best[1]!);
  }
  return 0;
}
/** Games it may play to their end in its head, for one move of its own, and fewer while they are long. */
const TRIALS = 900;
function bestPair(view: Seen, pairs: [number, number][], rng: Rng): [number, number] {
  const shape = shapeOf(view.layout);
  const sure = safe([...view.faces, ...view.under], pairs);
  if (sure || pairs.length === 1) return sure ?? pairs[0]!;
  let tried = rng.shuffle([...pairs]).map((pair) => ({ pair, sum: 0 }));
  const hidden = view.faces.flatMap((face, at) => (face === HIDDEN ? [at] : []));
  const near = [around(shape.above, view.faces), around(shape.left, view.faces), around(shape.right, view.faces)];
  // Three rounds: each looks closer at the better half of the pairs.
  for (let round = 0; round < 3; round++) {
    const times = Math.max(2, div(TRIALS, 3 * tried.length));
    for (let k = 0; k < times; k++) {
      // The same guess at what is out of sight for every pair, so that luck does not choose.
      const faces = [...view.faces];
      rng.shuffle([...view.under]).forEach((face, n) => (faces[hidden[n]!] = face));
      for (const one of tried) one.sum += finish(shape, faces, near, one.pair, rng) || -30;
    }
    tried = tried.sort((a, b) => a.sum - b.sum).slice(0, Math.max(2, div(tried.length + 1, 2)));
  }
  return tried[0]!.pair;
}

const puzzle: Puzzle<typeof options, Board, Action, Seen> = {
  options,
  make({ layout, tiles, shuffles }, rng) {
    const places = shapeOf(layout).places.map((_, at) => at);
    return { layout, faces: lay(layout, places, tilesFor(places.length, tiles, rng), rng), shuffles, ended: false };
  },
  act(board, action, ctx) {
    if (action.do === 'pair') {
      const { a, b } = action;
      const open = openIn(shapeOf(board.layout), board.faces);
      if (a === b || !open.includes(a) || !open.includes(b)) return refuse('open', 'Both tiles must lie open: nothing on them, and one side clear.');
      const faces = [board.faces[a]!, board.faces[b]!];
      if (kindOf(faces[0]!) !== kindOf(faces[1]!)) return refuse('match', 'These two do not match.');
      board.faces[a] = board.faces[b] = GONE;
      ctx.note('pop', { places: [a, b], faces });
      if (placesLeft(board.faces).length && !pairsIn(board).length) ctx.note('alert');
    } else if (action.do === 'shuffle') {
      if (!board.shuffles) return refuse('shuffle', 'No shuffle is left.');
      const places = placesLeft(board.faces);
      board.faces = lay(board.layout, places, places.map((at) => board.faces[at]!), ctx.rng);
      board.shuffles--;
      ctx.note('deal');
    } else if (action.do === 'end') {
      if (board.shuffles || pairsIn(board).length) return refuse('end', 'You can still go on.');
      board.ended = true;
    } else return refuse('move', 'Take two tiles that match.');
  },
  actions(board) {
    const all: Action[] = pairsIn(board).map(([a, b]) => ({ do: 'pair', a, b }));
    if (board.shuffles) all.push({ do: 'shuffle' });
    return all.length ? all : [{ do: 'end' }];
  },
  state: (board) => (!placesLeft(board.faces).length ? 'solved' : board.ended ? 'stuck' : null),
  view(board) {
    const shape = shapeOf(board.layout);
    const there = (at: number) => board.faces[at] !== GONE;
    const faces = board.faces.map((face, at) => (face !== GONE && isHidden(shape, there, at) ? HIDDEN : face));
    return { ...board, faces, under: board.faces.filter((_, at) => faces[at] === HIDDEN).sort((a, b) => a - b) };
  },
  progress: ({ faces }) => ({ done: (faces.length - placesLeft(faces).length) / 2, of: faces.length / 2 }),
  next(view, { level, rng }: BotAsk<typeof options, Action>) {
    const pairs = pairsIn(view);
    if (!pairs.length) return { do: view.shuffles ? 'shuffle' : 'end' };
    let pair = rng.pick(pairs);
    if (level === 2) {
      const shape = shapeOf(view.layout);
      pair = safe([...view.faces, ...view.under], pairs) ?? rng.shuffle(pairs).map((one) => ({ one, worth: opens(shape, view.faces, one) })).sort((a, b) => b.worth - a.worth)[0]!.one;
    }
    if (level === 3) pair = bestPair(view, pairs, rng);
    return { do: 'pair', a: pair[0], b: pair[1] };
  },
  /** A pair is found at once or after a while, so it is never quite the same. */
  pace: ({ faces }, level) => div([9000, 6000, 3600][level - 1]! * (55 + ((placesLeft(faces).length * 37) % 90)), 100),
  say: ({ faces }, action) => (action.do === 'pair' ? nameOf(faces[action.a]!) : action.do === 'shuffle' ? 'Shuffle' : 'Stop'),
  stuck: 'No pairs left',
  redeal(board, rng) {
    const { faces, under } = this.view(board, false);
    const left = rng.shuffle(under);
    return { ...board, faces: faces.map((face) => (face === HIDDEN ? left.pop()! : face)) };
  },
  daily: { options: { layout: 'tall' }, best: 'fastest' },
};

export const game = puzzleGame(puzzle);
