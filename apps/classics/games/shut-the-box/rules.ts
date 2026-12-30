// Shut the Box: roll, and tip over open flaps that fit the dice, until nothing
// fits. What is left open counts against you.
import { alike, choice, defineGame, refuse, type Values } from '../../kit/rules/index.ts';
import { endTurn, everyDie, firstTurn, isKept, standing, sum, throwDice, type Mask, type Turns } from '../../kit/engines/dice/rules.ts';
import { think } from './bot.ts';

const options = {
  flaps: choice('Flaps', [[9, '9'], [10, '10'], [12, '12']], 9),
  one: choice('One die', [['high', '7 and up shut'], ['low', 'Sum 6 or less'], ['never', 'Never']], 'high', 'When you may roll one die instead of two: once every flap from 7 up is shut, or once the open flaps add up to 6 or less.'),
  match: choice('What fits', [['sum', 'Any flaps'], ['dice', 'Dice or sum']], 'sum', 'Any flaps that add up to the roll. Or only the two numbers on the dice, or the one flap that is their sum. A double is its number once, or the sum.'),
  score: choice('Points', [['sum', 'Added up'], ['digits', 'As one number']], 'sum', 'What is left open is added up, or read from left to right as one number: 2, 5 and 9 are 259.'),
  rounds: choice('Rounds', [[1, '1'], [3, '3'], [5, '5']], 1, 'With more rounds, the lowest total wins.'),
  shut: choice('A shut box', [['wins', 'Wins at once'], ['zero', 'Counts 0']], 'wins'),
};
export type O = Values<typeof options>;

/** Roll one die or two; shut these flaps, 1 for the first, 2, 4, 8 and so on, added up; or, when nothing fits, end the turn. */
export type Move = { roll: number } | { shut: Mask } | { end: true };
export interface State {
  o: O;
  turns: Turns;
  /** The flaps that are open. */
  open: Mask;
  /** As they lie. They stay until the next roll. */
  dice: number[];
  /** They are rolled, and nothing is shut for them yet. */
  rolled: boolean;
  /** Rolls in the whole game. */
  thrown: number;
  /** The flaps shut last in this turn. */
  latest: Mask;
  /** The turn that ended last. */
  before: { seat: number; points: number } | null;
  /** Who shut the box and won by it, or -1. */
  winner: number;
}

/** The numbers of these flaps, lowest first. */
export const numbersOf = (flaps: Mask): number[] => Array.from({ length: 12 }, (_, n) => n + 1).filter((n) => isKept(flaps, n - 1));
const flap = (n: number): Mask => 1 << (n - 1);

/** What these flaps count when they are left open. */
export function pointsOf(o: O, open: Mask): number {
  const numbers = numbersOf(open);
  return o.score === 'digits' ? Number(numbers.join('') || 0) : sum(numbers);
}

/** Every set of different numbers up to `most` that adds up to `total`, the fewest flaps first. */
function addingUp(total: number, most: number): Mask[] {
  if (total === 0) return [0];
  const out: Mask[] = [];
  for (let n = Math.min(total, most); n > 0; n--) for (const rest of addingUp(total - n, n - 1)) out.push(rest | flap(n));
  return out.sort((a, b) => numbersOf(a).length - numbersOf(b).length || b - a);
}
/** All that would fit these dice in a box with every flap open. */
export function fitting(o: O, dice: readonly number[]): Mask[] {
  if (o.match === 'sum') return addingUp(sum(dice), o.flaps);
  const both = dice.reduce((all, die) => all | flap(die), 0);
  const total = sum(dice);
  return dice.length > 1 && total <= o.flaps ? [flap(total), both] : [both];
}
/** How many dice may be rolled with these flaps open. */
export function diceFor(o: O, open: Mask): number[] {
  const one = o.one === 'high' ? open < flap(7) : o.one === 'low' && sum(numbersOf(open)) <= 6;
  return one ? [2, 1] : [2];
}
/** What fits the dice now. */
export const fitsNow = ({ o, open, dice }: State): Mask[] => fitting(o, dice).filter((flaps) => (flaps & open) === flaps);

function legal(state: State): Move[] {
  const { o, open, rolled } = state;
  if (!open) return [{ end: true }];
  if (!rolled) return diceFor(o, open).map((roll) => ({ roll }));
  const fits = fitsNow(state);
  return fits.length ? fits.map((shut) => ({ shut })) : [{ end: true }];
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [1, 6],
  setup: (o, seats) => ({ o, turns: firstTurn(seats), open: everyDie(o.flaps), dice: [], rolled: false, thrown: 0, latest: 0, before: null, winner: -1 }),
  turn: ({ turns }) => [turns.seat],
  moves: legal,
  play(state, seat, move, ctx) {
    const { o, turns } = state;
    const may = legal(state);
    if (!may.some((one) => alike(one, move))) return refuse('move', 'roll' in may[0]! ? 'Roll the dice first.' : 'shut' in may[0]! ? 'Shut flaps that fit the dice.' : 'Nothing is left to do but to end the turn.');
    if ('roll' in move) {
      state.dice = throwDice(ctx.rng, move.roll);
      state.rolled = true;
      state.thrown++;
      state.latest = 0;
      return ctx.note('roll');
    }
    if ('shut' in move) {
      state.open ^= move.shut;
      state.latest = move.shut;
      state.rolled = false;
      for (const flap of numbersOf(move.shut)) ctx.note('place', { flap });
      if (state.open) return;
      ctx.note('chime');
      if (o.shut === 'wins') state.winner = seat;
      return;
    }
    const points = pointsOf(o, state.open);
    state.before = { seat, points };
    endTurn(turns, points, { rounds: o.rounds });
    ctx.note(points ? 'thud' : 'good', { points });
    // At the very end the box stays as it is, to be looked at.
    if (turns.done) return;
    state.open = everyDie(o.flaps);
    state.rolled = false;
    state.latest = 0;
  },
  over({ o, turns, winner }) {
    const alone = turns.scores.length === 1;
    // The others have no score to compare: some never had their turn.
    if (winner >= 0) return { winners: [winner], reason: 'The box is shut', ...(alone && { scores: [...turns.scores] }) };
    if (!turns.done) return null;
    if (!alone) return standing(turns.scores, o.rounds > 1 ? `Lowest total after ${o.rounds} rounds` : 'The least left open', 'fewest');
    const open = `${turns.scores[0]} left open`;
    // Alone, only a shut box wins, unless it is the total that is to be beaten.
    return o.shut === 'wins' ? { winners: [], reason: open, scores: [...turns.scores] } : { winners: [0], reason: o.rounds > 1 ? `After ${o.rounds} rounds` : open, scores: [...turns.scores] };
  },
  bot: (state, { seat, level, rng }) => think(state, seat, level, rng, legal(state)),
  // The dice tumble first. A turn that ends is looked at for longer.
  pace: (state) => (!state.rolled && state.open ? 1100 : 'end' in legal(state)[0]! ? 2300 : 1700),
  say({ o, open }, _seat, move) {
    return 'shut' in move ? numbersOf(move.shut).join(' + ') : 'end' in move ? `Leaves ${pointsOf(o, open)}` : '';
  },
  // Taken back, the same dice would come again, and be known.
  undo: 'never',
  daily: { options: { rounds: 5, shut: 'zero' }, best: 'lowest' },
});
