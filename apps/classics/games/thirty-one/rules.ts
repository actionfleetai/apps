// Thirty-One: three cards, one suit, and the lowest hand loses a life. The
// engine has the course of a hand; here are the knock, the 31 that ends it at
// once, the lives, and the other way to play, with three open cards to swap with.
import { letGo, meldGame, type Acts, type State as EngineState, type View as EngineView, type Move as EngineMove } from '../../kit/engines/melds/rules.ts';
import { cardName, choice, flag, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import { best, FULL, isIn, LAW, livesOf, losses, packOf } from './law.ts';
import { think } from './mind.ts';

const options = {
  lives: choice('Lives', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], 3, 'The lowest hand loses one.'),
  chance: flag('Last chance', false, 'With no life left you play on, and are out when you lose again.'),
  double: flag('Knock and lose two', true, 'Whoever knocks and then has the lowest hand loses two lives.'),
  trio: flag('Three of a kind', false, 'Three cards of one rank count 30½.'),
  middle: flag('Swap with the table', false, 'Three open cards lie in the middle. You swap one card or all three, and there is no draw.'),
  pack: choice('Pack', [['full', '52 cards'], ['short', '32 cards']], 'full', 'The short pack has sevens to aces, so every hand is higher.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Who knocked, or -1. Everyone else has one more turn. */
  knocker: number;
  /** Seats in a row that passed, where cards are swapped with the table. */
  passes: number;
}
export type Move = Pick<EngineMove, 'draw' | 'take' | 'throw' | 'go'> & {
  /** Instead of a turn. */
  knock?: true;
  /** Swap with the table: this card of yours for that one, or all three. */
  give?: Card;
  get?: Card;
  all?: true;
  pass?: true;
};
/** `at.end.how`: 'knock', 'full' for 31, 'dealt' for 31 in the deal, 'dry' or 'long' when nobody knocked. With open cards, the last three of `at.pile` are those. */
export type State = EngineState<O, Own>;
export type View = EngineView<O, Own>;

/** Turns each, after which a hand ends without a knock. */
const LONG = 40;

const allSeats = (at: State): number[] => at.hands.flatMap((hand, seat) => (hand.length ? [seat] : []));
const full = (at: State): number => at.hands.findIndex((hand) => best(hand, at.o.trio).points === FULL);
/** Three more cards for the middle. */
function open(at: State, count: number): void {
  at.pile.push(...at.stock.splice(-count));
  at.from.push(...Array<number>(count).fill(-1));
}
function knock(at: State, seat: number, ctx: PlayCtx): void {
  at.own.knocker = seat;
  at.phase = 'next';
  // Knock, knock.
  ctx.note('thud', { seat });
  ctx.note('thud', { seat });
}

const swap: Acts<State, View, Move> = {
  moves(at, seat) {
    const middle = at.pile.slice(-3);
    return [...at.hands[seat]!.flatMap((give) => middle.map((get) => ({ give, get }))), { all: true }, { pass: true }, ...(at.own.knocker < 0 ? [{ knock: true as const }] : [])];
  },
  play(at, seat, { give, get, all, knock: knocks }, ctx) {
    if (knocks) return knock(at, seat, ctx);
    at.phase = 'next';
    if (give === undefined && !all) {
      at.own.passes++;
      return ctx.note('pass', { seat });
    }
    at.own.passes = 0;
    const gives = all ? [...at.hands[seat]!] : [give!], gets = all ? at.pile.slice(-3) : [get!];
    gives.forEach((card, n) => {
      const place = at.pile.lastIndexOf(gets[n]!);
      at.pile[place] = card;
      at.from[place] = seat;
      letGo(at, seat, card);
    });
    at.hands[seat]!.push(...gets);
    at.known[seat]!.push(...gets);
    ctx.note('place', { seat, gives, gets });
  },
  say: (_, __, { give, get, all, pass }) => (all ? 'swap all three' : pass ? 'pass' : give === undefined ? 'knock' : `${cardName(give)} for ${cardName(get!)}`),
};

const hands = meldGame<typeof options, Own, Move>({
  options,
  seats: [2, 8],
  law: () => LAW,
  lays: false,
  pack: packOf,
  each: () => 3,
  plays: isIn,
  // The discards become the stock again for as long as it takes.
  again: () => 1000,
  // `turned` ends a long hand: it knows who is out, and lets a knock be answered.
  longest: 1000,
  dealt(at) {
    at.own = { knocker: -1, passes: 0 };
    if (at.o.middle) {
      open(at, 2);
      at.phase = 'swap';
    }
    const by = full(at);
    if (by >= 0) at.end = { by, how: 'dealt' };
  },
  steps: { swap },
  opens: {
    moves: (at) => (at.own.knocker < 0 ? [{ knock: true }] : []),
    play: (at, seat, _, ctx) => knock(at, seat, ctx),
    say: () => 'knock',
  },
  turned(at, ctx) {
    const by = full(at), { knocker, passes } = at.own;
    if (by >= 0) at.end = { by, how: 'full' };
    else if (knocker === at.turn) at.end = { by: knocker, how: 'knock' };
    else if (knocker < 0 && at.turns >= LONG * allSeats(at).length) at.end = { by: -1, how: 'long' };
    else if (at.o.middle) {
      at.phase = 'swap';
      if (knocker >= 0 || passes < allSeats(at).length) return;
      // Nobody wants these three.
      at.own.passes = 0;
      if (at.stock.length < 3) return void (at.end = { by: -1, how: 'dry' });
      open(at, 3);
      ctx.note('flip');
    }
  },
  score: (at) => losses(at, at.hands, at.own.knocker).map((lost) => 0 - lost),
  ends(at) {
    const left = at.scores.flatMap((_, seat) => (isIn(at, seat) ? [seat] : []));
    const lives = at.scores.map((_, seat) => Math.max(0, livesOf(at, seat)));
    if (left.length === 1) return { winners: left, reason: at.end!.how === 'full' || at.end!.how === 'dealt' ? 'Thirty-one' : 'Nobody else has a life left', scores: lives };
    // Hands that are all alike could go on for ever.
    const most = Math.max(...lives);
    return at.sheet.length < 200 ? null : { winners: left.filter((seat) => lives[seat] === most), reason: 'Two hundred hands played', scores: lives };
  },
  bot: think,
});

export const game: typeof hands = {
  ...hands,
  // The count only takes lives: all hands are turned over, and nobody has made a point.
  play: (at, seat, move, ctx) => hands.play(at, seat, move, { ...ctx, note: (kind, ...more) => ctx.note(kind === 'score' ? 'reveal' : kind, ...more) }),
  // Someone who is out has no button to press: the count stays until they have read it.
  pace: (at, seat, level) => (at.phase !== 'count' ? hands.pace!(at, seat, level) : 2600 + 350 * allSeats(at).length),
};
