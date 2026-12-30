// The board of senet: thirty squares that both sides go along, and what is
// special about the last five and the one in the middle. A place, a step and a
// square are the same number here, 1 to 30; 31 is off the board.
import { AUTO, marked, type Plan } from '../../kit/engines/race/track.ts';
import { choice, flag, type Values } from '../../kit/rules/options.ts';

export const options = {
  pieces: choice('Pieces each', [[7, 'Seven'], [5, 'Five']], 7),
  swap: flag('Swaps', true, 'Landing on a lone piece of the other side changes places with it. Off: a square with a piece on it is taken.'),
  back: flag('Going back', true, 'When no piece can go forward, one has to go back. Off: the turn passes.'),
  auto: AUTO,
};
export type O = Values<typeof options>;

export const LAST = 30;
export const OFF = LAST + 1;
export const REBIRTH = 15;
export const BEAUTY = 26;
export const WATER = 27;
/** Nobody can be swapped out of these. */
const SAFE = [BEAUTY, 28, 29, LAST];

/** Whether a piece has one of its own side next to it: then nobody can take its square. */
export const paired = (steps: readonly number[], square: number): boolean => square < OFF && (steps.includes(square - 1) || (square + 1 < OFF && steps.includes(square + 1)));

const path = Array.from({ length: LAST }, (_, n) => n + 1);
export const plan = (o: O): Plan => ({
  paths: [path, path],
  pieces: o.pieces,
  // Whoever begins has the squares behind, one step from everything.
  begin: (seat) => Array.from({ length: o.pieces }, (_, n) => 1 + 2 * n + seat),
  // Flat sides up: none is the best throw of all.
  dice: marked('stick', [6, 1, 2, 3, 4]),
  again: ([n]) => n === 1 || n === 4 || n === 6,
  safe: SAFE,
  limit: 1500,
});

/** Where a square is on the board as it lies: row 0 to 2, and how far along it from the left. */
export function cellOf(square: number): { row: number; along: number } {
  const row = Math.floor((square - 1) / 10), k = (square - 1) % 10;
  return { row, along: row === 1 ? 9 - k : k };
}
