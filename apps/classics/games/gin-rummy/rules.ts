// Gin rummy: for two. Melds stay in the hand until someone knocks. The engine
// has the course of a hand; here are the first card's offer, the knock, and
// what both hands come to.
import { arrange, meldGame, pickUp, playedTo, type Move as EngineMove, type State as EngineState, type View as EngineView } from '../../kit/engines/melds/rules.ts';
import { choice, flag, rank, SPADES, suit, type Card, type Values } from '../../kit/rules/index.ts';
import { answer, LAW, PACK, spread, type Shown } from './law.ts';

const options = {
  knock: choice('Knock with', [[10, '10 or less'], [-1, 'The first card'], [0, 'Gin only']], 10, 'The most deadwood you may knock with. The first card: the one turned up says how much, and an ace means gin only.'),
  to: choice('Played to', [[0, 'One hand'], [100, '100 points'], [250, '250 points']], 100),
  bonus: choice('Bonus', [[25, '25 and 25'], [20, '20 and 10']], 25, 'For gin, and for an undercut: when whoever knocked has no less than the other.'),
  big: flag('Big gin', true, 'All eleven cards in melds, with none to discard: 6 points more than gin.'),
  spades: flag('Spades count double', false, 'When the first card is a spade, the hand counts double.'),
};
type O = Values<typeof options>;
export interface Own {
  /** The most deadwood to knock with in this hand. */
  limit: number;
  /** This hand counts double. */
  double: boolean;
  /** Both let the first card lie: the first draw is from the stock. */
  passed: boolean;
  /** At the end, by seat: how the hands came out. */
  shown: Shown[] | null;
  /** Points for gin or an undercut, in what the hand scored. */
  bonus: number;
}
export type Move = EngineMove & {
  /** Let the first card lie. */
  pass?: true;
  /** Knock, and discard this card. */
  knock?: Card;
  /** Big gin: no discard. */
  big?: true;
};
export type State = EngineState<O, Own>;
/** `at.end.how`: 'knock', 'gin', 'big' or 'dry'. */
export type View = EngineView<O, Own>;

/** For the computer player where only gin will do: how many cards are left over matters then, not what they count. */
const GIN_ONLY = { ...LAW, worth: () => 10 };

/** What is left without one card: ten of eleven. */
const ten = (at: { hands: Card[][] }, seat: number, without: Card) => arrange(at.hands[seat]!.filter((card) => card !== without), LAW).left;

export const game = meldGame<typeof options, Own, Move>({
  options,
  check: (o) => (o.spades && o.knock !== -1 ? 'Spades count double only when the first card says what to knock with.' : null),
  seats: [2, 2],
  law: (at) => (at.own.limit ? LAW : GIN_ONLY),
  pack: () => [...PACK],
  each: () => 10,
  dealt(at) {
    const up = at.pile[0]!;
    const limit = at.o.knock >= 0 ? at.o.knock : rank(up) === 0 ? 0 : LAW.worth(up);
    at.own = { limit, double: at.o.spades && suit(up) === SPADES, passed: false, shown: null, bonus: 0 };
    at.phase = 'offer';
  },
  steps: {
    // The first card is offered to whoever did not deal, and then to the dealer.
    offer: {
      moves: () => [{ take: 1 }, { pass: true }],
      play(at, seat, move, ctx) {
        if (move.take) return pickUp(at, seat, 1, ctx);
        ctx.note('pass', { seat });
        at.turn = 1 - seat;
        if (seat === at.dealer) Object.assign(at, { phase: 'draw' }).own.passed = true;
      },
      say: () => 'pass',
      quick: (look, at) => (look.wants(at.pile[0]!) > 0 ? { take: 1 } : { pass: true }),
    },
  },
  barred: (at) => (at.own.passed && at.turns === 0 ? 'You both let that card lie. Draw from the stock.' : null),
  lays: false,
  acts: {
    moves(at, seat) {
      const hand = at.hands[seat]!;
      const all = arrange(hand, LAW).left;
      // No discard takes more than 10 away.
      if (all > at.own.limit + 10) return [];
      const list: Move[] = hand.filter((card) => card !== at.took && ten(at, seat, card) <= at.own.limit).map((knock) => ({ knock }));
      return at.o.big && all === 0 ? [...list, { big: true }] : list;
    },
    play(at, seat, { knock }, ctx) {
      let how = 'big';
      if (knock !== undefined) {
        how = ten(at, seat, knock) ? 'knock' : 'gin';
        at.hands[seat] = at.hands[seat]!.filter((card) => card !== knock);
        at.known[seat] = at.known[seat]!.filter((card) => card !== knock);
        at.pile.push(knock);
        at.from.push(seat);
      }
      at.end = { by: seat, how };
      ctx.note(how === 'knock' ? 'check' : 'good', { seat });
    },
    say: (at, seat, { knock }) => (knock === undefined ? 'big gin' : ten(at, seat, knock) ? `knock with ${ten(at, seat, knock)}` : 'gin'),
    quick(look, at, moves, rng) {
      const big = moves.find((move) => move.big);
      if (big) return big;
      const ways = moves.flatMap((move) => (move.knock === undefined ? [] : [{ move, left: look.best(at.hand.filter((card) => card !== move.knock)).left }]));
      if (ways.length) {
        // Of cards that leave as much, the one that helps nobody.
        const best = ways.reduce((a, b) => (b.left < a.left ? b : a));
        // To knock as soon as one can is best: waiting for gin loses more than it wins.
        if (best.left === 0 || look.level === 3 || rng.chance(look.level, 3)) return best.move;
      }
      // Medium does not always think it through, and throws any card that is in no meld.
      if (look.level !== 2 || rng.chance(1, 2)) return null;
      const { dead } = look.best();
      const loose = moves.filter((move) => move.throw !== undefined && dead.includes(move.throw));
      return loose.length ? rng.pick(loose) : null;
    },
  },
  // With two cards left in the stock, nobody wins the hand.
  spare: 2,
  score(at) {
    const { by, how } = at.end!;
    if (by < 0) {
      // The same player deals again.
      at.dealer = 1 - at.dealer;
      at.own.shown = at.hands.map((hand) => ({ ...arrange(hand, LAW), adds: [] }));
      return [0, 0];
    }
    const mine = spread(at.hands[by]!);
    const theirs = how === 'knock' ? answer(at.hands[1 - by]!, mine.melds) : { ...arrange(at.hands[1 - by]!, LAW), adds: [] };
    const under = how === 'knock' && theirs.left <= mine.left;
    at.own.shown = by === 0 ? [mine, theirs] : [theirs, mine];
    at.own.bonus = how === 'big' ? at.o.bonus + 6 : how === 'gin' ? at.o.bonus : !under ? 0 : at.o.bonus === 25 ? 25 : 10;
    const won = (Math.abs(theirs.left - mine.left) + at.own.bonus) * (at.own.double ? 2 : 1);
    const winner = under ? 1 - by : by;
    return [0, 1].map((seat) => (seat === winner ? won : 0));
  },
  ends(at) {
    // Many hands may pass without a point, above all when only gin counts.
    if (at.o.to) return playedTo(at, { to: at.o.to, hands: 60 });
    // A hand that nobody won is dealt again, ten times at most.
    if (at.scores[0] === at.scores[1] && at.sheet.length < 10) return null;
    const result = playedTo(at, { hands: 1 })!;
    const knocked = at.end!.by >= 0;
    return { ...result, winners: result.winners.length > 1 ? [] : result.winners, reason: !knocked ? 'No cards left to draw' : { big: 'Big gin', gin: 'Gin' }[at.end!.how] ?? (at.own.bonus ? 'Undercut' : 'Knocked') };
  },
});
