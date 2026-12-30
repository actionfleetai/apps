// The course of a race, as plain data: the places, each seat's way over them,
// what is thrown, and everything that differs between two races by a value.
// The rules, the computer player and the page all read it, so nothing here
// imports either of them.
import { choice } from '../../rules/options.ts';
import type { Rng } from '../../rules/random.ts';

// ---------- what is thrown ----------

export interface Dice {
  /** What its pictures are called: `die` has `die-1` to `die-6`, `cowrie` has `cowrie-0` and `cowrie-1`. */
  part: string;
  count: number;
  /** The faces of one of them. */
  faces: readonly number[];
  /** The numbers a throw lets you move. 0 is none. */
  read(faces: readonly number[]): number[];
}
/** Dice with six faces: each moves a piece, or their `sum` does. */
export const cubes = (count = 1, how: 'each' | 'sum' = 'each'): Dice => ({
  part: 'die', count, faces: [1, 2, 3, 4, 5, 6],
  read: (faces) => (how === 'each' ? [...faces] : [faces.reduce((sum, one) => sum + one, 0)]),
});
/** Things with two sides, such as sticks and shells: `worth[k]` is what the throw counts when k of them show their mark. */
export const marked = (part: string, worth: readonly number[]): Dice => ({
  part, count: worth.length - 1, faces: [0, 1],
  read: (faces) => [worth[faces.reduce((sum, one) => sum + one, 0)]!],
});
export const cast = (dice: Dice, rng: Rng): number[] => Array.from({ length: dice.count }, () => rng.pick(dice.faces));

// ---------- the course ----------

/** Everything about a race that is a value. A piece stands on a step of its own seat's path: 0 waiting to start, 1 the first place, and `home` past the last. */
export interface Plan {
  /** The places each seat goes over, in order. Seats that share a place can meet there. */
  paths: readonly (readonly number[])[];
  /** The step that is home. The one after the path, if left out; steps after it are byways that only a `trail` hook leads to. */
  home?: number;
  /** Pieces each. */
  pieces: number;
  /** The steps they begin on. All wait, if left out. */
  begin?(seat: number): number[];

  dice: Dice;
  /** Of several numbers thrown, play each, or choose `one`. */
  use?: 'each' | 'one';
  /** These numbers give another throw. */
  again?(pips: readonly number[]): boolean;
  /** So many such throws in a row lose the turn. */
  burn?: number;

  /** The numbers that bring a waiting piece to step 1. Left out, it counts its way in like any other move. */
  enter?(n: number): boolean;
  /** All that was thrown, added, may bring a piece in too. */
  enterBySum?: boolean;
  /** Going home: with the exact number (the rule), with any that is enough, or back again by what is too much. */
  finish?: 'exact' | 'over' | 'bounce';

  /** Landing on a rival sends it back. On, if left out. */
  hits?: boolean;
  /** Pieces of one side may stand together, and rivals too on a safe place. */
  share?: boolean;
  /** Places where nobody is hit. */
  safe?: readonly number[];
  /** Places that give another throw. */
  more?: readonly number[];
  /**
   * Two of one side together: `safe` cannot be hit, `wall` cannot be passed by
   * rivals either, `bridge` cannot be passed by anyone, and no place holds more than two.
   */
  blocks?: 'none' | 'safe' | 'wall' | 'bridge';
  /** For hitting a rival: another throw, or steps for any one piece. `home` is steps for a piece brought home. */
  prize?: { roll?: boolean; steps?: number; home?: number };
  /** The game stops after so many moves, and whoever is furthest wins. */
  limit?: number;
  /** How long the page takes to carry a piece after it landed, in ms. 500, if left out. */
  carryMs?: number;
}

/** A ring that every seat goes round from its own corner, and a lane home for each: ludo and its cousins. Places 0 to `ring` - 1 are the ring, then come the lanes, corner by corner. */
export function ringPaths({ ring, lane, corners, short = 1 }: { ring: number; lane: number; corners: readonly number[]; short?: number }): number[][] {
  return corners.map((corner) => {
    const from = corner * ((ring / 4) | 0);
    return [...Array.from({ length: ring - short }, (_, k) => (from + k) % ring), ...Array.from({ length: lane }, (_, k) => ring + corner * lane + k)];
  });
}
/** The corners that so many seats sit at: two face each other. */
export const cornersOf = (seats: number): number[] => (seats === 2 ? [0, 2] : Array.from({ length: seats }, (_, n) => n));

/** The home step of a seat, and the place it stands on at a step: -1 when that is no shared place. */
export const homeOf = (plan: Plan, seat: number): number => plan.home ?? plan.paths[seat]!.length + 1;
export const placeOf = (plan: Plan, seat: number, step: number): number => (step < 1 || step === homeOf(plan, seat) ? -1 : (plan.paths[seat]![step - 1] ?? -1));

/** Every race has this option: `auto: AUTO`. */
export const AUTO = choice('Plays by itself', [['none', 'Nothing'], ['pass', 'Passes'], ['all', 'Passes and only moves']], 'pass', 'What needs no choice, so that you need not tap for it.');

// ---------- a game as it stands ----------

export interface Move {
  roll?: true;
  /** Which piece, and by how much. Pieces that stand together are one: the first of them is listed. */
  piece?: number;
  by?: number;
  /** The step it ends on. */
  to?: number;
  pass?: true;
}
export interface State<O = any, X = any> {
  o: O;
  seats: number;
  /** The side each seat is on. */
  sides: number[];
  /** Where each seat's pieces are, as steps of its own path. */
  steps: number[][];
  turn: number;
  /** The seat has to throw. */
  rolling: boolean;
  /** Another throw comes after this one is played. */
  again: boolean;
  /** Throws in a row that gave another. */
  run: number;
  /** The last throw as it lies, who threw it, and how many there have been. */
  faces: number[];
  by: number;
  rolls: number;
  /** Numbers still to play; `extra` ones, won on the way, come first. */
  left: number[];
  extra: number[];
  /** Rivals each seat has sent back. */
  took: number[];
  /** Places the last piece moved over, for the computer players to wait for. */
  went: number;
  count: number;
  /** What only this game has. */
  x: X;
}

export const allHome = (plan: Plan, at: State, seat: number): boolean => at.steps[seat]!.every((step) => step === homeOf(plan, seat));
/** Whose pieces the seat to play moves: its own, or its partner's once its own are home. */
export function handOf(plan: Plan, at: State): number {
  if (!allHome(plan, at, at.turn)) return at.turn;
  const other = at.sides.findIndex((side, n) => side === at.sides[at.turn] && !allHome(plan, at, n));
  return other < 0 ? at.turn : other;
}

/** What the rules tell the page about each move, with `ctx.note`. Steps are of the seat's own path. */
export interface Went {
  seat: number;
  piece: number;
  from: number;
  trail: number[];
  /** Where it was carried after it landed: up a ladder, down a slide. */
  carried?: number;
}
export interface Sent {
  seat: number;
  piece: number;
  from: number;
  to: number;
}
/** How long a piece takes over so many steps, in ms. */
export const walkMs = (steps: number): number => (steps ? Math.min(1500, 150 + steps * 150) : 0);
export const TUMBLE_MS = 640;
/** How long a piece that was hit takes to go back, at most. */
const BACK_MS = 420;

/** A thing that the last move did: when it begins to be seen, when a piece that walks has landed, and when it is over, in ms. */
export interface Seen {
  kind: string;
  data?: unknown;
  at: number;
  landed: number;
  done: number;
}
/**
 * When each thing that the last move did is seen: the throw, each walk with what carries the piece
 * on from there, and whoever is hit, who stays until the hitter is there. A piece that was put down by hand
 * does not walk: it lies on the place it `landed` on, or already where it was to be carried, at the `end`.
 */
export function timesOf(notes: readonly { kind: string; data?: unknown }[], { carryMs = 500 }: Pick<Plan, 'carryMs'>, put: 'landed' | 'end' | null = null): Seen[] {
  let time = 0;
  let thrown = false;
  return notes.map(({ kind, data }) => {
    // The dice lie there for a moment before anything walks.
    if (kind === 'move' && thrown) time += 120;
    const seen = { kind, data, at: time, landed: time, done: time };
    if (kind === 'roll') time = seen.done += TUMBLE_MS;
    else if (kind === 'move') {
      const { trail, carried } = data as Went;
      if (!put) seen.landed += walkMs(trail.length);
      time = seen.done = seen.landed + (carried === undefined || put === 'end' ? 0 : carryMs);
      put = null;
    } else if (kind === 'capture') {
      seen.at = seen.landed = Math.max(0, time - 60);
      seen.done = seen.at + BACK_MS;
    }
    thrown = kind === 'roll' || (thrown && kind !== 'move');
    return seen;
  });
}

/** By keyboard: which of `count` things an arrow key leads to from the one at `here` (-1 for none), or null if it is no arrow key. */
export function arrowTo(key: string, here: number, count: number): number | null {
  const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[key];
  if (!way || !count) return null;
  return here < 0 ? 0 : (here + way + count) % count;
}
