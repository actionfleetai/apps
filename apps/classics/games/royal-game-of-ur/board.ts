// The board of the Royal Game of Ur: 20 squares in three rows of eight, with
// two gaps. A place is row * 8 + column; row 0 belongs to seat 0, row 2 to seat
// 1, and both race along row 1.
import { AUTO, homeOf, marked, placeOf, type Plan, type State } from '../../kit/engines/race/track.ts';
import { choice, flag, type Values } from '../../kit/rules/options.ts';

export const options = {
  pieces: choice('Pieces each', [[7, 'Seven'], [5, 'Five'], [3, 'Three']], 7),
  path: choice('Path', [['short', 'Short'], ['long', 'Long']], 'short', 'Short: 14 squares, as Irving Finkel plays it. Long: 16, as James Masters does, across the far end where the other side can meet you.'),
  dice: choice('Dice', [[4, 'Four'], [3, 'Three']], 4, 'Each counts 1 or nothing. With three, nothing at all counts 4.'),
  safe: flag('Rosettes are safe', true, 'Nobody is sent back from a rosette.'),
  auto: AUTO,
};
export type O = Values<typeof options>;

/** The path of a seat, from the row it owns to the middle and back. */
const pathOf = (seat: number, long: boolean): number[] => {
  const own = seat * 16, far = 16 - own;
  const start = [own + 3, own + 2, own + 1, own];
  const middle = [8, 9, 10, 11, 12, 13, 14];
  return [...start, ...middle, ...(long ? [far + 6, far + 7, 15] : [15]), own + 7, own + 6];
};
const paths = { short: [pathOf(0, false), pathOf(1, false)], long: [pathOf(0, true), pathOf(1, true)] };
export const ROSETTES = [0, 6, 11, 16, 22];

export const plan = (o: O): Plan => ({
  paths: paths[o.path as 'short' | 'long'],
  pieces: o.pieces,
  dice: marked('tetra', o.dice === 3 ? [4, 1, 2, 3] : [0, 1, 2, 3, 4]),
  more: ROSETTES,
  safe: o.safe ? ROSETTES : [],
});

/** Why the piece of the seat to play that was tapped stays where it is. Null for any other place. */
export function whyNot(course: Plan, { steps, turn, rolling, left }: State, at: number | string): string | null {
  const own = steps[turn]!;
  const waits = typeof at === 'string' && at.startsWith(`yard-${turn}-`);
  const step = waits ? 0 : own.find((one) => one > 0 && placeOf(course, turn, one) === at);
  if (step === undefined) return null;
  if (rolling) return 'Roll the dice first';
  const [by] = left;
  const [to, home] = [step + by!, homeOf(course, turn)];
  if (to > home) return `It needs exactly ${home - step} to get off`;
  if (own.includes(to)) return 'Your own piece is in the way';
  return steps[1 - turn]!.some((one) => placeOf(course, 1 - turn, one) === placeOf(course, turn, to)) ? 'That rosette is taken' : null;
}
