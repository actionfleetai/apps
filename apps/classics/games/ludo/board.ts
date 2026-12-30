// The cross board of ludo, 15 × 15, and what each option means to the race
// engine. The rules and the page both read it.
import { AUTO, cornersOf, cubes, handOf, marked, placeOf, ringPaths, type Dice, type Move, type Plan, type State } from '../../kit/engines/race/track.ts';
import { choice, flag, type Values } from '../../kit/rules/options.ts';

export const options = {
  pieces: choice('Pieces each', [[4, 'Four'], [2, 'Two'], [1, 'One']], 4),
  dice: choice('Dice', [['one', 'One die'], ['two', 'Two dice'], ['cowries', 'Six cowries']], 'one', 'Two dice: each moves a piece, and doubles roll again. Cowries: 2 to 6, and 10 or 25 steps.'),
  out: choice('Brings a piece out', [['six', 'A six'], ['ones', 'One or six'], ['five', 'A five'], ['any', 'Any roll']], 'six', 'With cowries 10 and 25 count as a six does. A five must be used, and two dice may add up to it.'),
  blocks: choice('Two together', [['none', 'Nothing special'], ['safe', 'Cannot be hit'], ['wall', 'Bar the way'], ['bridge', 'Bridge']], 'wall', 'Bar the way: rivals cannot hit or pass them. Bridge: nobody passes, no square holds more than two, and a double opens it.'),
  safe: choice('Safe squares', [['none', 'None'], ['starts', 'Starts'], ['stars', 'Starts and stars']], 'stars', 'Nobody is sent home from these.'),
  prize: choice('For a capture', [['none', 'Nothing'], ['roll', 'Another roll'], ['steps', '20 steps']], 'none', '20 steps for any one piece, and 10 for each piece that gets home.'),
  blood: flag('Capture first', false, 'No piece goes home until its side has captured one. Until then it goes round again.'),
  burn: flag('Third six loses the turn', true, 'Or the third double, with two dice: that also sends back the piece moved last.'),
  begin: flag('All start out', false, 'Every piece begins on its start square.'),
  partners: flag('Partners', false, 'Four players: you and whoever sits opposite win together.'),
  auto: AUTO,
};
export type O = Values<typeof options>;

/** The way round is 52 squares. A piece goes over 51 of them, then up its lane of 5 to home. */
const RING = 52, LANE = 5;
/** The last step on the ring, home, and the one square of the ring that a piece passes only when it must go round again. */
export const TURN = 51, HOME = 57, BYWAY = 58;
const paths = [2, 3, 4].map((seats) => {
  const corners = cornersOf(seats);
  return ringPaths({ ring: RING, lane: LANE, corners }).map((path, n) => [...path, -1, (corners[n]! * 13 + 51) % RING]);
});
export const STARTS = [0, 13, 26, 39];
const STARS = [8, 21, 34, 47];

const DICE: Record<string, Dice> = { one: cubes(), two: cubes(2), cowries: marked('cowrie', [25, 10, 2, 3, 4, 5, 6]) };
const enters: Record<string, (n: number) => boolean> = { six: (n) => n === 6 || n === 10 || n === 25, ones: (n) => n === 1 || n === 6 || n === 10 || n === 25, five: (n) => n === 5, any: () => true };

export const plan = (o: O, seats: number): Plan => ({
  paths: paths[seats - 2]!,
  home: HOME,
  pieces: o.pieces,
  ...(o.begin && { begin: () => Array<number>(o.pieces).fill(1) }),
  dice: DICE[o.dice]!,
  again: o.dice === 'two' ? ([a, b]) => a === b : ([n]) => n! >= 6,
  ...(o.burn && { burn: 3 }),
  enter: enters[o.out]!,
  enterBySum: o.out === 'five' && o.dice === 'two',
  // No throw of the shells counts 1, so the last square would be a trap.
  finish: o.dice === 'cowries' ? 'over' : 'exact',
  share: true,
  safe: o.safe === 'none' ? [] : o.safe === 'starts' ? STARTS : [...STARTS, ...STARS],
  blocks: o.blocks as NonNullable<Plan['blocks']>,
  ...(o.prize !== 'none' && { prize: o.prize === 'roll' ? { roll: true } : { steps: 20, home: 10 } }),
});

/** A seat's side has captured nobody yet, and has to before it goes home. */
export const mustHit = (at: { o: O; took: number[]; sides: number[] }, seat: number): boolean => at.o.blood && !at.took.some((took, n) => took > 0 && at.sides[n] === at.sides[seat]);

/** The places where one of these moves would send somebody back. */
export function catches(course: Plan, at: State, moves: Move[]): number[] {
  const hand = handOf(course, at);
  const taken = new Set<number>();
  for (const { piece, to } of moves) {
    if (piece === undefined) continue;
    const place = placeOf(course, hand, to!);
    const there = place < 0 ? [] : at.steps.flatMap((steps, seat) => steps.flatMap((step) => (placeOf(course, seat, step) === place ? [at.sides[seat]] : [])));
    // Whoever comes in at a full start sends a rival away from it, safe or not.
    const full = course.blocks === 'bridge' && there.length > 1 && at.steps[hand]![piece] === 0;
    if (there.some((side) => side !== at.sides[hand]) && (full || !course.safe?.includes(place))) taken.add(place);
  }
  return [...taken];
}

// ---------- where things are ----------

/** A square turned clockwise round the middle of the board, a quarter at a time. */
export function turned([x, y]: readonly [number, number], quarters: number): [number, number] {
  let at: [number, number] = [x, y];
  for (let k = 0; k < ((quarters % 4) + 4) % 4; k++) at = [14 - at[1], at[0]];
  return at;
}
/** The first quarter of the ring, from the start square of the corner at the bottom left. */
const QUARTER: [number, number][] = [[6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6]];
const PIECES: [number, number][] = [[0.8, 9.9], [4.2, 9.9], [0.8, 13.1], [4.2, 13.1]];
/** In the middle, each corner has the triangle its lane leads to. */
const DONE: [number, number][] = [[6.25, 8.2], [7, 8.2], [7.75, 8.2], [7, 7.6]];
/** The same at the left. Pieces always stand up, so one below another needs more room than one beside it. */
const DONE_LEFT: [number, number][] = [[5.8, 5.98], [5.8, 6.9], [5.8, 7.82], [6.45, 6.75]];

/** Column and row of a place, with corner 0 at the bottom left. */
export function squareOf(place: number): [number, number] {
  return place < RING ? turned(QUARTER[place % 13]!, Math.floor(place / 13)) : turned([7, 13 - ((place - RING) % LANE)], Math.floor((place - RING) / LANE));
}
/** Where a corner's k-th piece waits, and where it stands once home. */
export const waitingAt = (corner: number, k: number): [number, number] => turned(PIECES[k]!, corner);
export function homeAt(corner: number, k: number): [number, number] {
  if (corner % 2 === 0) return turned(DONE[k]!, corner);
  const [x, y] = DONE_LEFT[k]!;
  return [corner % 4 === 1 ? x : 14 - x, y];
}
export const cornerOf = (seat: number, seats: number): number => cornersOf(seats)[seat]!;
