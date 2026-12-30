// Ten Thousand: roll six dice, set aside what scores, and roll the rest or
// bank the points before a throw without any takes them.
import { choice, defineGame, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { endTurn, everyDie, firstTurn, isKept, keptOf, standing, throwAgain, type Mask, type Turns } from '../../kit/engines/dice/rules.ts';
import { think } from './bot.ts';
import { inWords, valueOf } from './score.ts';

const options = {
  target: choice('Points to win', [[5000, '5,000'], [10000, '10,000']], 10000),
  entry: choice('First bank', [[0, 'Any'], [500, '500'], [1000, '1,000']], 500, 'The least you must win in one turn to write down your first points.'),
  kinds: choice('Four or more alike', [['double', 'Double'], ['fixed', 'Fixed'], ['three', 'Threes only']], 'double', 'Double: each die after the third doubles it. Fixed: 1,000, 2,000 and 3,000 for four, five and six.'),
  straight: choice('One to six', [[0, 'Nothing'], [1000, '1,000'], [1500, '1,500'], [2000, '2,000']], 1500, 'All six faces in one throw.'),
  pairs: choice('Three pairs', [[0, 'Nothing'], [500, '500'], [1000, '1,000'], [1500, '1,500']], 1500, 'In one throw. Four alike and a pair count too.'),
  chase: flag('Last turn', true, 'Once someone has enough points, everyone else gets one more turn.'),
  beat: flag('Must beat', false, 'Bank more than the player before you just did. If they missed, anything will do.'),
  steal: flag('Steal the roll', false, 'Once you have banked before, you may go on where the player before you banked: with their points, and the dice they left.'),
  misses: flag('Three misses', false, 'Three turns in a row without points cost 1,000. Nobody goes below nothing.'),
};
export type O = Values<typeof options>;

export const DICE = 6;
const ALL = everyDie(DICE);
/** What three misses in a row cost. */
const FINE = 1000;
/** A game that nobody can finish ends here. */
const LONGEST = 100;

/** Begin a turn with all six dice, or with those of the player before. Then set dice aside, and roll the rest or bank. */
export type Move = { roll: true } | { take: true } | { keep: Mask; bank: boolean };
export interface State {
  o: O;
  /** `pot` is what was set aside in this turn, before the throw that lies there now. */
  turns: Turns;
  /** All six as they lie. */
  dice: number[];
  /** Those set aside in throws before this one. */
  aside: Mask;
  /** Throws in the whole game. */
  thrown: number;
  /** Whether the dice were thrown in this turn, and wait for a choice. */
  live: boolean;
  /** Who has banked before, by seat. */
  opened: boolean[];
  /** Misses in a row, by seat. */
  misses: number[];
  /** What the turn before banked, or null after a miss. */
  before: { seat: number; points: number } | null;
  /** The last miss, until the next throw: what was lost, and what three in a row cost. */
  fell: { seat: number; lost: number; fine: number } | null;
}

export const looseOf = (state: State): Mask => ALL & ~state.aside;
/** The least a turn must have come to before it can be banked. */
export function leastOf({ o, opened, before }: State, seat: number): number {
  return Math.max(opened[seat] ? 0 : o.entry, o.beat && before && before.seat !== seat ? before.points + 50 : 0);
}
/** What there is to go on with from the player before: their points, and the dice they left; all six if they left none. */
export function offerOf({ o, opened, before, live, aside }: State, seat: number): { points: number; dice: number } | null {
  if (!o.steal || live || !before || before.seat === seat || !opened[seat]) return null;
  const left = DICE - keptOf(Array(DICE).fill(1), aside).length;
  return { points: before.points, dice: left || DICE };
}

/** What these dice of the throw are worth: 0 if one of them does not score. */
export const worthOf = (state: State, keep: Mask): number => (keep & state.aside ? 0 : valueOf(state.o, keptOf(state.dice, keep)));
/** Every set of dice that can be put aside now. */
export function keeps(state: State): Mask[] {
  const out: Mask[] = [];
  for (let keep = 1; keep <= ALL; keep++) if (worthOf(state, keep)) out.push(keep);
  return out;
}

function legal(state: State): Move[] {
  const { seat, pot } = state.turns;
  if (!state.live) return [{ roll: true }, ...(offerOf(state, seat) ? [{ take: true } as const] : [])];
  const least = leastOf(state, seat);
  return keeps(state).flatMap((keep) => [{ keep, bank: false }, ...(pot + worthOf(state, keep) >= least ? [{ keep, bank: true }] : [])]);
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [1, 8],
  setup: (o, seats) => ({ o, turns: firstTurn(seats), dice: Array(DICE).fill(1), aside: 0, thrown: 0, live: false, opened: Array(seats).fill(false), misses: Array(seats).fill(0), before: null, fell: null }),
  turn: (state) => [state.turns.seat],
  moves: legal,
  play(state, seat, move, ctx) {
    const { o, turns } = state;
    const finish = (won: number) => {
      // Once someone has enough, the last turns are played, whatever the round.
      const reached = turns.first >= 0 || turns.scores[seat]! + won >= o.target;
      endTurn(turns, won, { target: o.target, chase: o.chase, ...(!reached && { rounds: LONGEST }) });
    };
    const roll = () => {
      // With every die set aside, all six are rolled again.
      if (state.aside === ALL) state.aside = 0;
      state.dice = throwAgain(ctx.rng, state.dice, state.aside);
      state.thrown++;
      state.live = true;
      state.fell = null;
      ctx.note('roll');
      if (keeps(state).length) return;
      state.live = false;
      state.before = null;
      state.misses[seat]!++;
      const fine = o.misses && state.misses[seat] === 3 ? Math.min(FINE, turns.scores[seat]!) : 0;
      if (state.misses[seat] === 3) state.misses[seat] = 0;
      state.fell = { seat, lost: turns.pot, fine };
      ctx.note('bad');
      finish(fine ? -fine : 0);
    };
    if (!state.live) {
      if ('take' in move && move.take === true) {
        const offer = offerOf(state, seat);
        if (!offer) return refuse('move', 'There is nothing to go on with. Roll all six dice.');
        turns.pot = offer.points;
        return roll();
      }
      if (!('roll' in move) || move.roll !== true) return refuse('move', 'Roll the dice first.');
      state.aside = 0;
      return roll();
    }
    if (!('keep' in move) || typeof move.bank !== 'boolean' || !Number.isInteger(move.keep) || move.keep < 1 || move.keep > ALL) return refuse('move', 'Set aside a die that scores.');
    const won = worthOf(state, move.keep);
    if (!won) return refuse('move', 'Not all of these dice score.');
    const pot = turns.pot + won;
    if (move.bank && pot < leastOf(state, seat)) return refuse('move', `You need ${inWords(leastOf(state, seat))} in this turn to bank.`);
    turns.pot = pot;
    state.aside |= move.keep;
    if (!move.bank) {
      if (state.aside === ALL) ctx.note('chime');
      return roll();
    }
    state.live = false;
    state.opened[seat] = true;
    state.misses[seat] = 0;
    state.before = { seat, points: pot };
    ctx.note('good', { points: pot });
    finish(pot);
  },
  over({ o, turns }) {
    if (!turns.done) return null;
    const alone = turns.scores.length === 1;
    if (turns.first < 0) {
      const none = standing(turns.scores, `Nobody had ${inWords(o.target)} points after ${LONGEST} rounds`);
      return alone ? { ...none, winners: [] } : none;
    }
    // Alone, the turns it took are what to beat.
    if (alone) return { winners: [0], reason: `Done in ${turns.round} ${turns.round === 1 ? 'turn' : 'turns'}`, scores: [...turns.scores] };
    return standing(turns.scores, `${inWords(o.target)} points reached`);
  },
  bot: (state, { seat, level, rng }) => think(state, seat, level, rng),
  // A miss is the big moment of a turn: the next throw would wipe it away.
  pace: ({ live, fell }) => (live ? 1900 : fell ? (fell.fine ? 3800 : 2600) : 1500),
  say(state, _seat, move) {
    // Nobody knows of a miss before the throw, so the turn after it tells.
    if ('roll' in move) return state.fell ? `Begins after a miss${state.fell.lost + state.fell.fine ? ` that cost ${inWords(state.fell.lost + state.fell.fine)}` : ''}` : '';
    if ('take' in move) return `Goes on with ${inWords(state.before?.points ?? 0)}`;
    const won = worthOf(state, move.keep);
    return move.bank ? `Banks ${inWords(state.turns.pot + won)}` : `${state.dice.filter((_, n) => isKept(move.keep, n)).sort().join(' ')} for ${inWords(won)}`;
  },
  // Taken back, the same dice would come again, and be known.
  undo: 'never',
});
