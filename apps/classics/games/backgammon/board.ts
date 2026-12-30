// The board, the options and what the game keeps, for the rules and the page
// alike. A checker stands on a step of its own seat's way, as in any race: 0 is
// the bar, 1 the far corner, 19 to 24 the home board, 25 borne off.
import { AUTO, cubes, type Move as RaceMove, type Plan, type State as RaceState } from '../../kit/engines/race/track.ts';
import { choice, flag, type Values } from '../../kit/rules/options.ts';

export const options = {
  start: choice('Start', [['classic', 'Backgammon'], ['nack', 'Nackgammon'], ['hyper', 'Hypergammon']], 'classic', 'Nackgammon has two more checkers back. Hypergammon has three in all.'),
  points: choice('Play to', [[1, 'One game'], [3, '3 points'], [5, '5 points'], [7, '7 points']], 1, 'A gammon counts two points, a backgammon three.'),
  cube: flag('Doubling cube', false, 'Offer to play for twice the points. The other side takes it, or gives up the game.'),
  crawford: flag('Crawford rule', true, 'The first game after a side is one point short is played without the cube.'),
  jacoby: flag('Jacoby rule', false, 'For a single game: gammons and backgammons count only once the cube has been turned.'),
  roll: flag('Rolls by itself', false, 'Your dice are rolled for you, unless you could double first.'),
  auto: AUTO,
};
export type Options = Values<typeof options>;

export const BAR = 0;
/** The first step of the home board. */
export const HOME = 19;
export const OFF = 25;

/** Checkers by step, as [step, how many]. */
const STARTS: Record<Options['start'], [number, number][]> = {
  classic: [[1, 2], [12, 5], [17, 3], [19, 5]],
  nack: [[1, 2], [2, 2], [12, 4], [17, 3], [19, 4]],
  hyper: [[1, 1], [2, 1], [3, 1]],
};
const there = Array.from({ length: 24 }, (_, n) => n);
const paths = [there, [...there].reverse()];

export function plan(o: Options): Plan {
  const begin = STARTS[o.start].flatMap(([step, count]) => Array<number>(count).fill(step));
  return {
    paths, pieces: begin.length, begin: () => [...begin],
    dice: { ...cubes(2), read: (faces) => (faces[0] === faces[1] ? [...faces, ...faces] : [...faces]) },
    // One alone can be hit, two hold the point. Any roll that is enough bears off: `trail` in rules.ts says when.
    share: true, blocks: 'safe', finish: 'over',
  };
}

/** Where a step is on the board: `p0` to `p23`, `bar-<seat>`, `off-<seat>`. */
export const spotOf = (seat: number, step: number): string => (step === BAR ? `bar-${seat}` : step === OFF ? `off-${seat}` : `p${paths[seat]![step - 1]}`);
/** The number players give a point: 24 for the far corner down to 1. */
export const pointName = (step: number): string => (step === BAR ? 'bar' : step >= OFF ? 'off' : String(OFF - step));

export interface Move extends RaceMove {
  double?: true;
  take?: true;
  drop?: true;
  /** The next game of the match. */
  next?: true;
}
export interface Ending {
  seat: number;
  points: number;
  how: 'game' | 'gammon' | 'backgammon' | 'drop' | 'limit';
}
interface Gone {
  from: string;
  to: string;
}
/** What goes on from game to game, and the cube. */
export interface Match {
  score: number[];
  cube: number;
  /** Who may double next, or -1 for both. */
  owner: number;
  /** The side to roll has doubled, and waits for the answer. */
  offered: boolean;
  /** The game without the cube: still to come, now, or played. */
  crawford: 'later' | 'now' | 'past';
  /** How the last game ended, until the next begins. */
  end: Ending | null;
  /** What was moved with the dice that lie there, and with those before them. */
  hops: Gone[];
  before: Gone[];
}
export type State = RaceState<Options, Match>;

/** Steps still to go for all checkers of a seat. */
export const pips = (at: State, seat: number): number => at.steps[seat]!.reduce((sum, step) => sum + OFF - step, 0);

/** Whether the side to roll may double. A cube that already wins the match has nothing left to give, so it stays where it is. */
export function mayDouble({ o, x, turn, rolling }: State): boolean {
  return o.cube && rolling && !x.end && !x.offered && x.crawford !== 'now' && x.owner !== 1 - turn && x.cube < 64 && (o.points === 1 || x.score[turn]! + x.cube < o.points);
}
