// Snakes and ladders, on the race engine. Here is what the engine does not
// know: the board of the day, where a square leads, what a six is worth with
// two dice, and what the computer player thinks of a square.
import { think } from '../../kit/engines/race/mind.ts';
import { raceGame, TUMBLE_MS, walkMs, type Move, type Race, type State as RaceState } from '../../kit/engines/race/rules.ts';
import { defineGame, div } from '../../kit/rules/index.ts';
import { carried, layoutOf, options, plan, RIDE_MS, type Layout, type O } from './board.ts';

export type { Move };
export interface Extra extends Layout {
  /** The last piece to move was carried up or down. */
  rode: boolean;
}
export type State = RaceState<O, Extra>;

/** The numbers a throw can offer, each with how often it comes, of 6 or of 36. */
const THROWS: Record<string, { numbers: number[]; weight: number }[]> = {
  one: [1, 2, 3, 4, 5, 6].map((n) => ({ numbers: [n], weight: 1 })),
  sum: Array.from({ length: 11 }, (_, k) => ({ numbers: [k + 2], weight: 6 - Math.abs(5 - k) })),
  choose: [1, 2, 3, 4, 5, 6].flatMap((a) => [a, a + 1, a + 2, a + 3, a + 4, a + 5].filter((b) => b <= 6).map((b) => ({ numbers: [a, b], weight: a === b ? 1 : 2 }))),
};

let known: { board: string; rolls: number[] } | null = null;
/** From each square, the rolls it takes to get home when every choice is the best, in hundredths. */
export function rollsFrom(o: O, layout: Layout): number[] {
  const { size, dice, finish } = o;
  const board = `${size} ${dice} ${finish} ${layout.ladders.join()} ${layout.snakes.join()}`;
  if (known?.board === board) return known.rolls;
  const throws = THROWS[dice]!;
  const all = dice === 'one' ? 6 : 36;
  const to = Array.from({ length: size }, (_, from) => Array.from({ length: 13 }, (_, by) => {
    const end = from + by;
    return carried(layout, end <= size ? end : finish === 'over' ? size : finish === 'exact' ? from : 2 * size - end);
  }));
  // Better guesses from guesses, until they stay as they are.
  const rolls = Array<number>(size + 1).fill(0);
  for (let round = 0; round < 400; round++) {
    let most = 0;
    for (let from = size - 1; from >= 0; from--) {
      let sum = 0;
      for (const { numbers, weight } of throws) sum += weight * Math.min(...numbers.map((by) => rolls[to[from]![by]!]!));
      const now = 100 + div(sum, all);
      most = Math.max(most, Math.abs(now - rolls[from]!));
      rolls[from] = now;
    }
    if (most < 2) break;
  }
  known = { board, rolls };
  return rolls;
}

const race: Race<typeof options, Extra> = {
  options,
  check: (o) => (o.dice === 'sum' && o.finish === 'exact' ? 'Two dice never add up to one, so nobody could leave the last square but one. Bounce back, or take any roll that is enough.' : null),
  seats: [1, 6],
  plan,
  extra: (o, _seats, { rng }) => ({ ...layoutOf(o, rng), rode: false }),
  carry: ({ x }, _seat, step) => carried(x, step),
  // When both dice are enough to get home there is one way, by the greater: a three may not pass for a six.
  choose: ({ o }, _seat, moves) => (o.finish === 'over' ? moves.filter((one) => !moves.some((other) => other.piece === one.piece && other.to === o.size && one.to === o.size && other.by! > one.by!)) : moves),
  after(at, { seat, trail, carried: end }, _hits, note) {
    at.x.rode = end !== undefined;
    if (end !== undefined) note(end > trail[trail.length - 1]! ? 'climb' : 'slip', { seat });
    // A six that was more than enough walked less than six squares.
    const sixth = trail.length === 6 || (at.o.finish === 'over' && at.faces.includes(6) && trail[trail.length - 1] === at.o.size);
    if (at.o.six && at.o.dice !== 'one') at.again = at.o.dice === 'sum' ? at.faces[0] === at.faces[1] : sixth;
  },
  // The engine counts squares. What matters is how many rolls are still to come, and only the hard player knows that.
  likes({ o, x, steps }, seat, level) {
    if (level < 3) return 0;
    const rolls = rollsFrom(o, x);
    let sum = 0;
    for (const step of steps[seat]!) if (step < o.size) sum += o.size * 100 - div(rolls[step]! * o.size * 100, rolls[0]!) - step * 100;
    return sum;
  },
};
const common = raceGame(race);

export const game = defineGame<typeof options, State, Move>({
  ...common,
  over(at) {
    const result = common.over(at);
    if (!result) return null;
    const home = at.steps[result.winners[0]!]!.every((step) => step === at.o.size);
    if (at.seats === 1) return { winners: home ? [0] : [], reason: home ? `On ${at.o.size}` : 'Not home after 4000 moves', scores: [at.rolls] };
    return { winners: result.winners, reason: home ? (at.o.pieces === 1 ? `First to ${at.o.size}` : `Both pieces on ${at.o.size}`) : result.reason };
  },
  // Half the usual thinking: up to six play here, with two pieces and two dice each.
  // Luck covers so much here that medium has to slip now and then to be the weaker one.
  bot: (at, { level, moves, rng }) => (level === 2 && rng.chance(1, 5) ? rng.pick(moves!) : think(race, at, level, rng, 2500)),
  // Long enough to see the throw, the walk and the ride.
  pace(at) {
    const last = at.went ? walkMs(at.went) + (at.x.rode ? RIDE_MS : 0) : 0;
    return at.rolls ? (last && !at.rolling ? last : TUMBLE_MS + last) + 500 : 800;
  },
  say: (at, seat, move) => (move.roll || move.pass ? common.say(at, seat, move) : `+${move.by} to ${move.to}`),
  daily: { options: { board: 'new', dice: 'choose' }, best: 'lowest' },
});
