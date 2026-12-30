// Pig: roll as often as you dare, and bank the points before a one takes them.
import { alike, choice, defineGame, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { counts, endTurn, firstTurn, standing, sum, throwDice, type Turns } from '../../kit/engines/dice/rules.ts';
import { think } from './bot.ts';

const options = {
  mode: choice('Turns', [['turns', 'One by one'], ['hog', 'One big roll'], ['together', 'All at once']], 'turns', 'One big roll: choose how many dice, and roll them once. All at once: the same dice count for everyone who stands.'),
  dice: choice('Dice', [[1, 'One'], [2, 'Two']], 1, 'With two dice, a one loses the turn, and two ones lose all your points.'),
  target: choice('Points to win', [[50, '50'], [100, '100'], [200, '200']], 100),
  big: flag('Big doubles', false, 'With two dice: doubles count twice, and two ones are 25.'),
  chase: flag('Last chance', false, 'Once someone has enough, everyone else gets one more turn.'),
};
export type O = Values<typeof options>;

/** The most dice in one big roll. */
export const MOST = 10;
/** A game nobody can finish ends here. */
const LONGEST = 150;

/** Roll that many dice, or bank what you have. When all play at once: go on standing, or sit down. */
export type Move = { roll: number } | { bank: true };
export interface State {
  o: O;
  /** `pot` is what the turn has won so far. All at once, `seat` means nothing. */
  turns: Turns;
  /** As they lie. */
  dice: number[];
  /** Rolls in the whole game. */
  thrown: number;
  /** Rolls in this turn, or this round. */
  rolls: number;
  /** What each of them brought. It stays until the next turn begins, to be seen. */
  won: number[];
  /** What the last roll took away, until the next: from whom, how much, and whether it was all they had. */
  fell: { seats: number[]; lost: number[]; all: boolean } | null;
  /** The last to bank points, until the next roll. */
  banked: { seats: number[]; points: number } | null;
  /** All at once, by seat: 0 has yet to choose, 1 stands, 2 sits down now, 3 sat down before. Others see only that you have chosen (4). */
  chose: number[];
}

/** What a roll does to a turn: points to add, or the turn is lost, or everything. */
export function fate(o: O, dice: readonly number[]): number | 'turn' | 'all' {
  const ones = counts(dice)[1]!;
  if (o.mode === 'hog') return ones ? 'turn' : sum(dice);
  const double = dice.length === 2 && dice[0] === dice[1];
  if (double && o.big) return ones ? 25 : 2 * sum(dice);
  return double && ones ? 'all' : ones ? 'turn' : sum(dice);
}

const free = (state: State): number[] => state.chose.flatMap((one, seat) => (one === 0 ? [seat] : []));

function legal({ o, turns }: State): Move[] {
  if (o.mode === 'hog') return Array.from({ length: MOST }, (_, n) => ({ roll: n + 1 }));
  return [{ roll: o.dice }, ...(turns.pot > 0 ? [{ bank: true } as const] : [])];
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.mode === 'hog' && (o.dice !== 1 || o.big) ? 'With one big roll you choose the dice each time: leave Dice at One, without big doubles.'
    : o.big && o.dice !== 2 ? 'Big doubles need two dice.'
    : o.mode === 'together' && o.chase ? 'All at once, every round is the same for everyone: there is no last chance.'
    : null,
  seats: [1, 8],
  setup: (o, seats) => ({ o, turns: firstTurn(seats), dice: [], thrown: 0, rolls: 0, won: [], fell: null, banked: null, chose: o.mode === 'together' ? Array(seats).fill(0) : [] }),
  turn: (state) => (state.o.mode === 'together' ? free(state) : [state.turns.seat]),
  moves: legal,
  play(state, seat, move, ctx) {
    const { o, turns } = state;
    const ends = { target: o.target, chase: o.chase, rounds: LONGEST };
    if (!legal(state).some((one) => alike(one, move))) return refuse('move', alike(move, { bank: true }) ? 'There is nothing to bank yet.' : 'Roll the dice of this game.');
    const roll = (count: number) => {
      if (!state.rolls) state.won = [];
      state.dice = throwDice(ctx.rng, count);
      state.thrown++;
      state.rolls++;
      state.fell = null;
      state.banked = null;
      // What the dice brought is heard when they lie still: the page sees to it.
      ctx.note('roll');
      const what = fate(o, state.dice);
      if (typeof what === 'number') {
        turns.pot += what;
        state.won.push(what);
      }
      return what;
    };
    if (state.chose.length) {
      state.chose[seat] = 'bank' in move ? 2 : 1;
      if (free(state).length) return ctx.note('tap');
      // Everyone has chosen.
      const down = state.chose.flatMap((one, n) => (one === 2 ? [n] : []));
      const up = state.chose.flatMap((one, n) => (one === 1 ? [n] : []));
      for (const n of down) turns.scores[n]! += turns.pot;
      const points = turns.pot;
      const what = up.length ? roll(o.dice) : 0;
      if (down.length) {
        state.banked = { seats: down, points };
        if (!up.length) ctx.note('good', { points });
      }
      if (typeof what !== 'number') {
        state.fell = { seats: up, lost: up.map((n) => turns.pot + (what === 'all' ? turns.scores[n]! : 0)), all: what === 'all' };
        if (what === 'all') for (const n of up) turns.scores[n] = 0;
      }
      if (up.length && typeof what === 'number') state.chose = state.chose.map((one) => (one === 1 ? 0 : 3));
      else {
        // The round is over for everyone.
        turns.pot = 0;
        state.rolls = 0;
        if (Math.max(...turns.scores) >= o.target || turns.round >= LONGEST) turns.done = true;
        else {
          turns.round++;
          state.chose = turns.scores.map(() => 0);
        }
      }
      return;
    }
    const bank = () => {
      state.banked = { seats: [seat], points: turns.pot };
      state.rolls = 0;
      if (o.mode !== 'hog') ctx.note('good', { points: turns.pot });
      endTurn(turns, turns.pot, ends);
    };
    if ('bank' in move) {
      state.fell = null;
      return bank();
    }
    const what = roll(move.roll);
    if (typeof what === 'number') {
      if (o.mode === 'hog') bank();
      return;
    }
    state.fell = { seats: [seat], lost: [turns.pot + (what === 'all' ? turns.scores[seat]! : 0)], all: what === 'all' };
    state.rolls = 0;
    endTurn(turns, what === 'all' ? -turns.scores[seat]! : 0, ends);
  },
  over({ o, turns }) {
    if (!turns.done) return null;
    if (Math.max(...turns.scores) < o.target) return standing(turns.scores, `Nobody had ${o.target} points after ${LONGEST} rounds`);
    // Alone, the turns it took are what to beat.
    if (turns.scores.length === 1) return { winners: [0], reason: `Done in ${turns.round} ${turns.round === 1 ? 'turn' : 'turns'}`, scores: [...turns.scores] };
    return standing(turns.scores, `${o.target} points reached`);
  },
  // All at once, what others chose is not told before everyone has.
  view: (state, seat) => (state.chose.length && !state.turns.done ? { ...state, chose: state.chose.map((one, n) => (n !== seat && (one === 1 || one === 2) ? 4 : one)) } : state),
  bot: (state, { seat, level, rng, hint }) => think(state, seat, level, rng, hint),
  pace: (state, seat) => (state.chose.length ? 900 + 170 * seat : state.rolls ? 1300 : 1500),
  // What a roll brings is not known here. That it was rolled is said, so that a lost turn is in the list too.
  say: ({ o, turns, chose }, _seat, move) => (chose.length ? '' : 'bank' in move ? `Banks ${turns.pot}` : o.mode === 'hog' ? `Rolls ${move.roll}` : 'Rolls'),
  // Taken back, the same dice would come again, and be known.
  undo: 'never',
});
