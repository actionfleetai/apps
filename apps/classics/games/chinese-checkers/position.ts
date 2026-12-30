// Where the marbles are and how they may go: shared by the rules and the
// computer player.
import { choice, flag, type Values } from '../../kit/rules/index.ts';
import { cornersOf, gridFor, type Grid } from './board.ts';

export const options = {
  board: choice('Board', [['star', 'Star'], ['square', 'Square']], 'star', 'The square board is the older game of halma: marbles also go corner to corner.'),
  marbles: choice('Marbles each', [[6, '6'], [10, '10'], [15, '15']], 10, 'With 6 the star is smaller. 15 is for two players.'),
  hops: choice('Hops', [['near', 'Near'], ['far', 'Far too']], 'near', 'Far too: hop over a marble some way off, and land as far behind it.'),
  six: flag('Six players', false, 'Every point of the star is taken. Otherwise two, three or four play: five would not be fair.'),
  fill: flag('No blocking', true, 'After 20 turns each, a full point is yours if any of its marbles is. So nobody can stop you by staying at home.'),
  partners: flag('Partners', false, 'Opposite players win together, once both are home.'),
};
type Chosen = Values<typeof options>;
/** The options, and how many play. */
export type O = Chosen & { seats: number };
export const withSeats = (o: Chosen, seats: number): O => ({ ...o, seats, partners: o.partners && seats > 3 });

export type Move =
  /** To the next hole, or a hop. */
  | { from: number; to: number }
  /** Ends a chain of hops. */
  | { stop: true }
  /** When no marble can move. */
  | { pass: true };

export interface State {
  o: O;
  /** By hole: 0 is empty, else the seat plus 1. */
  cells: number[];
  turn: number;
  /** In the middle of a chain: the marble that hopped may hop on. */
  hopping: boolean;
  /** The holes each seat's marble went through on its last turn, from the start on. */
  paths: number[][];
  /** Turns finished, by all. */
  turns: number;
  end: { winners: number[]; reason: string } | null;
}

/** Turns each before a full point counts. On a crowded star one marble may get across in two. */
const SETTLED = 20;
/** The rules as they are at this moment. */
export const nowOf = ({ o, turns }: State): O => (o.fill && turns < SETTLED * o.seats ? { ...o, fill: false } : o);

export const gridOf = (o: O): Grid => gridFor(o.board, o.marbles);
/** The corner a seat starts in. */
export const homeOf = (o: O, seat: number): number => cornersOf(o.board, o.seats)[seat]!;
/** The corner it goes to. */
export const goalOf = (o: O, seat: number): number => {
  const { corners } = gridOf(o);
  return (homeOf(o, seat) + corners / 2) % corners;
};
/** Partners sit opposite each other. */
export const sidesOf = (o: O): number[] => Array.from({ length: o.seats }, (_, seat) => (o.partners ? seat % (o.seats / 2) : seat));

/** How many of a seat's marbles are where they should go. */
export const homeCount = (o: O, cells: number[], seat: number): number =>
  gridOf(o).camps[goalOf(o, seat)]!.filter((at) => cells[at] === seat + 1).length;

/** Whether a seat has done it. */
export function isHome(o: O, cells: number[], seat: number): boolean {
  let mine = 0;
  for (const at of gridOf(o).camps[goalOf(o, seat)]!) {
    if (cells[at] === seat + 1) mine++;
    else if (!o.fill || !cells[at]) return false;
  }
  return mine > 0;
}

/** Whose marbles a seat moves: its own, or its partner's once its own are home. */
export function handOf(o: O, cells: number[], seat: number): number {
  if (!o.partners || !isHome(o, cells, seat)) return seat;
  return (seat + o.seats / 2) % o.seats;
}

/** Where a marble may hop to from here, but for the holes it has been in. */
export function hops(o: O, cells: number[], from: number, been: number[]): number[] {
  const { next } = gridOf(o);
  const found: number[] = [];
  for (let way = 0; way < next[from]!.length; way++) {
    let over = next[from]![way]!;
    let apart = 1;
    if (o.hops === 'far') {
      while (over >= 0 && !cells[over]) {
        over = next[over]![way]!;
        apart++;
      }
    }
    if (over < 0 || !cells[over]) continue;
    // As many empty holes behind it as there were before it.
    let to = over;
    for (let k = 0; k < apart && to >= 0; k++) {
      to = next[to]![way]!;
      if (to >= 0 && cells[to]) to = -1;
    }
    if (to >= 0 && !been.includes(to)) found.push(to);
  }
  return found;
}

/** A marble that has reached its goal stays inside it. */
export function mayGo(o: O, owner: number, from: number, to: number): boolean {
  const { depth, rows } = gridOf(o);
  const far = depth[goalOf(o, owner)]!;
  return far[from]! >= rows || far[to]! < rows;
}

export function legal(state: State): Move[] {
  const { cells, turn } = state;
  const o = nowOf(state);
  if (state.hopping) {
    const at = state.paths[turn]!.at(-1)!;
    return [...onward(state).map((to): Move => ({ from: at, to })), { stop: true }];
  }
  const owner = handOf(o, cells, turn);
  const moves: Move[] = [];
  for (let from = 0; from < cells.length; from++) {
    if (cells[from] !== owner + 1) continue;
    for (const to of [...gridOf(o).next[from]!.filter((at) => at >= 0 && !cells[at]), ...hops(o, cells, from, [])]) {
      if (mayGo(o, owner, from, to)) moves.push({ from, to });
    }
  }
  return moves.length ? moves : [{ pass: true }];
}

/** Where the marble that just hopped may hop on to. */
export function onward({ o, cells, turn, paths }: State): number[] {
  const at = paths[turn]!.at(-1)!;
  return hops(o, cells, at, paths[turn]!).filter((to) => mayGo(o, cells[at]! - 1, at, to));
}
