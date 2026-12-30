// The field: the cross of 33 points, its lines, who may go where and when it is
// over. The points are cells of a 7 × 7 grid whose corners are missing. The geese
// start in the upper rows, so "ahead" is down the board for them.
import { ALL8, gridOf } from '../../kit/rules/index.ts';

export interface Options {
  geese: number;
  foxes: number;
  /** Who may go along the slanting lines. */
  slants: 'all' | 'fox' | 'none';
  /** Which way geese may go. */
  steps: 'any' | 'side' | 'ahead';
  must: boolean;
  goal: 'trap' | 'fort';
  place: boolean;
}
export interface Move {
  /** Left out when a fox is put on the board. */
  from?: number;
  to?: number;
  /** Jump no further. */
  stop?: true;
}
export interface State {
  o: Options;
  /** 7 × 7: 0 nothing, 1 a goose, 2 a fox. */
  cells: number[];
  geese: number;
  /** Seat 0 has the geese. */
  turn: number;
  /** Foxes still to be put on the board. */
  hand: number;
  /** Where the fox is that may jump again, or -1. */
  chain: number;
  /** A number for each position the geese have made since one was last taken, so that the computer does not go to and fro. */
  seen: number[];
  /** Moves since a goose was taken. */
  quiet: number;
  /** The last turn: every point the piece stood on, and the geese it took. */
  last: { path: number[]; took: number[] };
  end: { won: number; reason: string } | null;
}

export const GOOSE = 1, FOX = 2;
/** The game is drawn after this many moves without a goose taken. */
export const DULL = 100;
export const grid = gridOf(7);
export const POINTS = Array.from({ length: 49 }, (_, cell) => cell).filter((cell) => Math.abs(grid.col(cell) - 3) < 2 || Math.abs(grid.row(cell) - 3) < 2);
export const FORT = POINTS.filter((cell) => grid.row(cell) > 3 && Math.abs(grid.col(cell) - 3) < 2);
/** The smallest flock that goes on: nine fill the fort. Where slanting lines meet in a corner it takes six to hold a fox; four could do it at some points, but only if the fox walks into it. */
export const needs = (o: Pick<Options, 'goal'>): number => (o.goal === 'fort' ? 9 : 6);

export interface Way {
  to: number;
  /** The next point in the same line, or -1. */
  beyond: number;
}
const onBoard = (cell: number) => (POINTS.includes(cell) ? cell : -1);
/** Slanting lines meet at every second point. */
const ways = (cell: number, slants: boolean): Way[] =>
  ALL8.filter(([dx, dy]) => !dx || !dy || (slants && (grid.col(cell) + grid.row(cell)) % 2 === 0))
    .map(([dx, dy]) => ({ to: onBoard(grid.step(cell, dx, dy)), beyond: onBoard(grid.step(cell, dx, dy, 2)) }))
    .filter(({ to }) => to >= 0);
const every = (slants: boolean) => Array.from({ length: 49 }, (_, cell) => (onBoard(cell) < 0 ? [] : ways(cell, slants)));
const straight = every(false);
const slanting = every(true);
/** The lines from each point, for a fox. */
export const foxWays = (o: Options): Way[][] => (o.slants === 'none' ? straight : slanting);

/** Whether a goose may take this step. Out in the wings, where nothing lies ahead, it goes in towards the fort. */
function onward(o: Options, from: number, to: number): boolean {
  const ahead = grid.row(to) - grid.row(from);
  if (ahead > 0 || o.steps === 'any') return true;
  if (ahead < 0) return false;
  const [a, b] = [Math.abs(grid.col(from) - 3), Math.abs(grid.col(to) - 3)];
  return o.steps === 'side' || (grid.row(from) === 4 && a > 1 && b < a);
}
const flocks = new Map<string, number[][]>();
/** Where a goose may go from each point. */
export function gooseSteps(o: Options): number[][] {
  const key = `${o.slants} ${o.steps}`;
  let steps = flocks.get(key);
  if (!steps) flocks.set(key, (steps = (o.slants === 'all' ? slanting : straight).map((list, from) => list.map((way) => way.to).filter((to) => onward(o, from, to)))));
  return steps;
}

/** Whether going from one point to another is a jump: two steps along a line. */
export const isJump = (from: number, to: number): boolean => Math.abs(grid.col(to) - grid.col(from)) > 1 || Math.abs(grid.row(to) - grid.row(from)) > 1;

export function jumps(state: State): Move[] {
  const found: Move[] = [];
  const all = foxWays(state.o);
  for (const from of state.chain >= 0 ? [state.chain] : POINTS) {
    if (state.cells[from] !== FOX) continue;
    for (const { to, beyond } of all[from]!) if (beyond >= 0 && state.cells[to] === GOOSE && !state.cells[beyond]) found.push({ from, to: beyond });
  }
  return found;
}
export function legal(state: State): Move[] {
  const { o, cells } = state;
  if (state.hand) return (o.goal === 'fort' ? FORT : POINTS).filter((to) => !cells[to]).map((to) => ({ to }));
  const found: Move[] = [];
  if (state.turn === 0) {
    const steps = gooseSteps(o);
    for (const from of POINTS) if (cells[from] === GOOSE) for (const to of steps[from]!) if (!cells[to]) found.push({ from, to });
    return found;
  }
  const takes = jumps(state);
  if (state.chain >= 0) return o.must ? takes : [...takes, { stop: true }];
  if (o.must && takes.length) return takes;
  const all = foxWays(o);
  for (const from of POINTS) if (cells[from] === FOX) for (const { to } of all[from]!) if (!cells[to]) found.push({ from, to });
  return [...takes, ...found];
}

/** Numbers to tell positions apart: what is where, whose turn it is, and which fox is in the middle of its jumps. */
const mixed = (n: number): number => {
  let h = Math.imul(n + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return Math.imul(h ^ (h >>> 13), 0xc2b2ae35) | 0;
};
export const SIGNS = Int32Array.from({ length: 49 * 4 }, (_, n) => mixed(n));
export const FOX_TURN = mixed(999);
export function signOf(cells: ArrayLike<number>, turn: number, chain: number): number {
  let sign = turn ? FOX_TURN : 0;
  for (let at = 0; at < 49; at++) if (cells[at]) sign ^= SIGNS[at * 4 + cells[at]!]!;
  return chain >= 0 ? sign ^ SIGNS[chain * 4]! : sign;
}

function ending(state: State): State['end'] {
  const { o, cells } = state;
  const fort = o.goal === 'fort';
  if (state.geese < needs(o)) return { won: 1, reason: fort ? 'Too few are left to fill the fort' : 'Too few geese are left' };
  if (fort && FORT.every((cell) => cells[cell] === GOOSE)) return { won: 0, reason: 'The fort is taken' };
  if (!state.hand && !legal(state).length) {
    if (state.turn === 0) return { won: 1, reason: fort ? 'The rebels cannot move' : 'The geese cannot move' };
    return { won: 0, reason: `The ${fort ? 'officer' : 'fox'}${o.foxes > 1 ? `${fort ? 's' : 'es'} are` : ' is'} trapped` };
  }
  return state.quiet >= DULL ? { won: -1, reason: `Nothing was taken in ${DULL} moves` } : null;
}

/** Plays a legal move, and gives the point of the goose it took, or -1. */
export function put(state: State, { from, to, stop }: Move): number {
  const { cells } = state;
  let took = -1;
  if (stop) {
    state.chain = -1;
    state.turn = 0;
  } else if (from === undefined) {
    cells[to!] = FOX;
    state.hand--;
    state.last = { path: [to!], took: [] };
    if (!state.hand) state.turn = 0;
  } else {
    const chained = state.chain >= 0;
    cells[to!] = cells[from]!;
    cells[from] = 0;
    state.last = chained ? { path: [...state.last.path, to!], took: [...state.last.took] } : { path: [from, to!], took: [] };
    state.chain = -1;
    if (isJump(from, to!)) {
      took = (from + to!) / 2;
      cells[took] = 0;
      state.geese--;
      state.quiet = 0;
      state.seen = [];
      state.last.took.push(took);
      state.chain = to!;
      // A flock too small ends it there and then.
      if (state.geese < needs(state.o) || !jumps(state).length) state.chain = -1;
    } else state.quiet++;
    if (state.chain < 0) state.turn = 1 - state.turn;
    if (state.turn === 1 && took < 0) state.seen.push(signOf(cells, 1, -1));
  }
  state.end = ending(state);
  return took;
}
