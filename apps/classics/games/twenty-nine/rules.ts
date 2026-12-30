// Twenty-Nine: bid on four cards, choose a trump that nobody else knows, and
// take as many points as you bid. The tricks themselves are the engine's; the
// bids, the hidden trump, the royal pair and the score are here.
import { choice, flag, KING, QUEEN, rank, suit, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import { bidding, Look, open, PASS, trickGame, type Move as Any, type Open, type State as At, type Step, type Tricks, type View as Seen } from '../../kit/engines/tricks/rules.ts';
import { bestSuit, bidFor, bidsFor, doubles, likes, sweeps, wantsTrump } from './bot.ts';
import { HIDDEN, inAll, LEAST, NONE, ORDER, points, power } from './cards.ts';

const options = {
  pair: flag('Royal pair', true, 'King and queen of trump in one hand change the bid by 4.'),
  last: flag('Last trick', true, 'It counts one point: 29 in all. Off: 28.'),
  ask: choice('Asking for the trump', [['may', 'If you like'], ['must', 'Always']], 'may', 'If you like: whoever asks has to play a trump. Always: the first who cannot follow shows it, and may play anything.'),
  double: flag('Doubling', false, 'The other side may double the game points, and the bidder’s side may double them again.'),
  alone: flag('Single hand', false, 'Take all eight tricks alone, without a trump, for 3 game points.'),
  target: choice('Play to', [[1, 'One hand'], [3, '3'], [6, '6']], 6, 'Game points. A side that falls as far below nothing loses.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** The trump, NONE, or HIDDEN from whoever looks. */
  chosen: number;
  /** What the bidder’s side has to take: the bid, until a pair changes it. */
  need: number;
  /** Whoever asked for the trump, until they have played to that trick; or -1. */
  asker: number;
  /** By seat: its side took a trick since the trump was shown. */
  since: boolean[];
  /** Who showed the royal pair, or -1. */
  pair: number;
  /** How many game points the hand is for. */
  stake: number;
  /** Who is still to say whether to double, or to play alone. */
  asks: number[];
  /** Who plays alone, or -1. */
  alone: number;
}
export interface Move extends Any {
  trump?: number;
  double?: boolean;
  alone?: boolean;
  /** Ask for the trump. */
  ask?: true;
  /** Show the royal pair. */
  pair?: true;
}
export type State = At<O, Own>;
export type View = Seen<O, Own>;

/** Card points a seat's side has taken. */
export const took = (at: Open, seat: number): number => at.taken.reduce((sum, n, one) => sum + (at.sides[one] === at.sides[seat] ? n : 0), 0);
/** Every seat, from the one after this. */
const round = (at: State, seat: number): number[] => at.hands.map((_, k) => (seat + 1 + k) % at.seats);
const ofSide = (at: State, seat: number, ours: boolean): number[] => round(at, seat).filter((one) => one !== seat && (at.sides[one] === at.sides[seat]) === ours);

function show(at: State, seat: number, ctx: PlayCtx): void {
  at.trump = at.own.chosen;
  at.lacks[seat]! |= 1 << at.trick!.led;
  ctx.note('reveal', { suit: at.trump, seat });
}
/** What the bidder's side has to take once this seat has shown a pair. */
const paired = (at: State, seat: number): number => (at.sides[seat] === at.sides[at.maker] ? Math.max(LEAST, at.own.need - 4) : Math.min(inAll(at.o), at.own.need + 4));
const lacksLed = (at: State, seat: number): boolean => !!open(at) && !at.hands[seat]!.some((card) => suit(card) === at.trick!.led);

function mayBid(at: State): number[] {
  const top = at.maker < 0 ? LEAST - 1 : at.bids[at.maker]!;
  // Three have passed: the dealer has to bid.
  if (at.maker < 0 && at.bids.filter((bid) => bid === PASS).length === at.seats - 1) return [LEAST];
  return [PASS, ...Array.from({ length: inAll(at.o) - top }, (_, n) => top + 1 + n)];
}
const bids = bidding<State>({
  rounds: 'auction',
  bids: mayBid,
  tries: bidsFor,
  done: (at) => void (at.own.need = at.bids[at.maker]!),
  quick: bidFor,
});

const trump: Step<State, Move> = {
  name: 'trump',
  turn: (at) => (at.own.chosen === NONE ? [at.maker] : []),
  moves: () => [0, 1, 2, 3].map((one) => ({ trump: one })),
  play(at, seat, move, ctx) {
    at.own.chosen = move.trump!;
    ctx.note('place', { seat });
  },
  say: () => 'Hides the trump',
  quick: (at, seat) => ({ trump: bestSuit(at.hands[seat]!) }),
};

const double: Step<State, Move> = {
  name: 'double',
  begin: (at) => void (at.own.asks = at.o.double ? ofSide(at, at.maker, false) : []),
  turn: (at) => at.own.asks.slice(0, 1),
  moves: () => [{ double: false }, { double: true }],
  play(at, seat, move, ctx) {
    const { own } = at;
    own.asks.shift();
    if (!move.double) return;
    own.stake *= 2;
    own.asks = own.stake === 2 ? [at.maker, ...ofSide(at, at.maker, true)] : [];
    ctx.note('check', { seat, stake: own.stake });
  },
  say: (at, _seat, move) => (move.double ? (at.own.stake === 1 ? 'Doubles' : 'Doubles again') : 'Lets it be'),
  quick: (at, seat) => ({ double: doubles(at, seat) }),
};

const alone: Step<State, Move> = {
  name: 'alone',
  begin(at, ctx) {
    for (const seat of round(at, at.dealer)) at.hands[seat]!.push(...at.rest.splice(0, 4));
    ctx.note('deal');
    at.own.asks = at.o.alone ? round(at, at.dealer) : [];
  },
  turn: (at) => at.own.asks.slice(0, 1),
  moves: () => [{ alone: false }, { alone: true }],
  play(at, seat, move, ctx) {
    const { own } = at;
    own.asks.shift();
    if (!move.alone) return;
    // No trump, no bid, no partner.
    Object.assign(own, { alone: seat, asks: [], chosen: NONE, stake: 3 });
    for (const one of ofSide(at, seat, true)) at.rest.push(...at.hands[one]!.splice(0));
    ctx.note('check', { seat, alone: true });
  },
  say: (_at, _seat, move) => (move.alone ? 'Plays a single hand' : 'Plays with a partner'),
  quick: (at, seat) => ({ alone: sweeps(at.hands[seat]!) }),
};

export const spec: Tricks<typeof options, Own, Move> = {
  options,
  seats: [4, 4],
  sides: (_o, seats) => Array.from({ length: seats }, (_, seat) => seat % 2),
  pack: () => Array.from({ length: 52 }, (_, card) => card).filter((card) => ORDER.includes(rank(card))),
  each: () => 4,
  dealt(at) {
    at.own = { chosen: NONE, need: 0, asker: -1, since: at.sides.map(() => false), pair: -1, stake: 1, asks: [], alone: -1 };
  },
  steps: [bids, trump, double, alone],
  leads: (at) => (at.own.alone < 0 ? (at.dealer + 1) % at.seats : at.own.alone),
  power: (_at, card) => power(card),
  points: (_at, card) => points(card),
  // Whoever asked has to trump, if they can.
  limit: (at, seat, cards) => (at.own.asker === seat ? cards.filter((card) => suit(card) === at.trump) : cards),
  played(at, seat, ctx) {
    const { own, o, sides, hands } = at;
    const trick = at.trick!;
    if (own.asker === seat) {
      own.asker = -1;
      if (suit(trick.cards.at(-1)!) !== at.trump) at.lacks[seat]! |= 1 << at.trump;
    }
    if (trick.won < 0) {
      if (o.ask === 'must' && at.trump < 0 && own.chosen >= 0 && lacksLed(at, at.turn)) show(at, at.turn, ctx);
      return;
    }
    if (at.trump >= 0) own.since = own.since.map((yes, n) => yes || sides[n] === sides[trick.won]);
    // One trick lost, and a single hand is over.
    if (own.alone >= 0 && trick.won !== own.alone) for (const hand of hands) hand.splice(0);
    if (o.last && own.alone < 0 && !hands[seat]!.length) at.taken[trick.won]!++;
  },
  aside: {
    moves(at, seat) {
      const { own, o } = at;
      if (at.trump < 0) return own.chosen !== NONE && lacksLed(at, seat) ? [{ ask: true }] : [];
      const royal = o.pair && own.pair < 0 && own.since[seat] && [KING, QUEEN].every((one) => at.hands[seat]!.some((card) => suit(card) === at.trump && rank(card) === one));
      return royal && paired(at, seat) !== own.need ? [{ pair: true }] : [];
    },
    play(at, seat, move, ctx) {
      const { own } = at;
      if (move.ask) {
        show(at, seat, ctx);
        own.asker = seat;
        return;
      }
      own.pair = seat;
      own.need = paired(at, seat);
      for (const one of [KING, QUEEN]) at.sure.push({ card: at.trump * 13 + one, seat, by: -1 });
      ctx.note('promote', { seat, need: own.need });
    },
    say: (at, _seat, move) => (move.ask ? `Asks: ${'♣♦♥♠'[at.own.chosen]} is trump` : 'Shows the royal pair'),
    quick(at, seat) {
      const [move] = this.moves(at, seat);
      return move && (move.pair || wantsTrump(at, seat)) ? move : null;
    },
  },
  hide(view, at, seat) {
    if (at.trump < 0 && at.own.chosen !== NONE && seat !== at.maker && at.phase !== 'count') view.own.chosen = HIDDEN;
  },
  suppose(at, _seat, rng) {
    if (at.own.chosen !== HIDDEN) return;
    // Most likely the suit that the bidder has most of.
    const much = [0, 1, 2, 3].map((one) => at.hands[at.maker]!.reduce((sum, card) => sum + (suit(card) === one ? 2 + power(card) : 0), 1) ** 2);
    let spot = rng.below(much.reduce((sum, n) => sum + n, 0));
    at.own.chosen = much.findIndex((n) => (spot -= n) < 0);
  },
  score(at) {
    const { own, maker, sides, tricks } = at;
    const mine = own.alone < 0 ? maker : own.alone;
    const made = own.alone < 0 ? took(at, maker) >= own.need : tricks[own.alone] === 8;
    // Nobody saw the trump: the hand does not count.
    const stake = own.alone < 0 && at.trump < 0 ? 0 : made ? own.stake : -own.stake;
    return sides.map((side) => (side === sides[mine] ? stake : 0));
  },
  ends({ scores, sheet, o }) {
    const best = Math.max(...scores), worst = Math.min(...scores);
    if (best < o.target && worst > -o.target && sheet.length < 100) return null;
    const winners = best === worst ? [] : scores.flatMap((score, seat) => (score === best ? [seat] : []));
    const reason = o.target === 1 ? 'One hand played' : best >= o.target ? `Played to ${o.target} game points` : worst <= -o.target ? `A side fell to −${o.target} game points` : '100 hands played';
    return { winners, reason, scores };
  },
  // Before the trump is shown, whoever leads thinks of the one it probably is.
  likes: (look, at) => likes(look.led < 0 && at.trump < 0 && at.own.chosen >= 0 ? new Look(spec, { ...at, trump: at.own.chosen }, look.seat) : look, at),
  worth: (at) => at.sheet.at(-1)!.map((won, seat) => won * 24 + took(at, seat)),
};
export const game = trickGame(spec);
