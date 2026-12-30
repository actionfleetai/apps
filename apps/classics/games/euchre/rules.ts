// Euchre: five cards each, and one side makes trump and has to take three
// tricks of five. The tricks themselves are the engine's; here is how trump is
// made, what the jacks count as, and the score.
import { after, choice, flag, high, isJoker, suit, SUITS, take, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import { PASS, plain, playedTo, trickGame, type Look, type Move as Any, type Open, type State as At, type Step, type View as Seen } from '../../kit/engines/tricks/rules.ts';
import { powerAs, suitAs } from './bowers.ts';

const options = {
  pack: choice('Pack', [[24, '24 cards'], [32, '32 cards']], 24, 'Nines and up, or sevens and up. More cards stay out of play with 32.'),
  joker: flag('Joker', false, 'A joker joins the pack. It is the best bower: it beats even the jack of trumps.'),
  stick: flag('Stick the dealer', false, 'When everyone else has passed twice, the dealer must make trump. Off: the cards are dealt again.'),
  alone: flag('Going alone', true, 'Whoever makes trump may play without a partner, for four points if they take every trick.'),
  target: choice('Play to', [[5, '5 points'], [10, '10 points'], [11, '11 points']], 10),
};
export type O = Values<typeof options>;
export interface Own {
  /** The suit that is offered as trump: that of the card turned up, or the one a dealer named for a joker. -1 until then. */
  up: number;
  /** The maker plays without a partner. */
  alone: boolean;
  /** Deals in a row that nobody wanted. */
  thrown: number;
}
export interface Move extends Any {
  /** Make this suit trump; in the first round, order up the card that lies there. */
  trump?: number;
  alone?: true;
  /** A joker was turned up: the suit it stands for. */
  up?: number;
}
export type State = At<O, Own>;
export type View = Seen<O, Own>;

/** So many deals in a row are thrown in at most: then the dealer must make trump, or it could go on for ever. */
export const THROWN = 5;
const HAND = 5;

const partners = (at: Open, a: number, b: number): boolean => a !== b && at.sides[a] === at.sides[b];
const sideTricks = (at: Open, seat: number): number => at.tricks.reduce((sum, n, one) => sum + (at.sides[one] === at.sides[seat] ? n : 0), 0);
/** Whether the dealer may not pass in the second round. */
export const stuck = (at: Open<O, Own>): boolean => at.o.stick || at.own.thrown >= THROWN;

// ---------- the computer player ----------

/**
 * What it is worth to make a suit trump, in hundredths of a point. The numbers
 * are from many thousands of hands that the computer players played out.
 */
interface Weights {
  base: number;
  /** For holding the best trump of the pack, the second best and so on. */
  best: number[];
  /** For this many trumps. */
  trumps: number[];
  none: number;
  ace: number;
  king: number;
  /** The card that lies there goes to a partner, or to the other side: for each step from a low one to a jack. */
  ours: number;
  theirs: number;
  leads: number;
}
const TOGETHER: Weights = { base: -172, best: [70, 46, 26, 16, 9, 5], trumps: [0, 20, 40, 102, 150, 170], none: 12, ace: 43, king: 11, ours: 30, theirs: -14, leads: 4 };
const ALONE: Weights = { base: -595, best: [133, 90, 52, 27, 10, 5], trumps: [0, 100, 200, 320, 410, 500], none: 37, ace: 105, king: 40, ours: 0, theirs: 0, leads: 50 };

function worth(at: Open<O, Own>, seat: number, hand: Card[], trump: number, w: Weights): number {
  const powers = hand.filter((card) => suitAs(card, trump) === trump).map((card) => powerAs(card, trump));
  const order = [...(at.o.joker ? [30] : []), 21, 20, 14, 13, 12];
  let sum = w.base + w.trumps[powers.length]!;
  for (const power of powers) sum += w.best[order.indexOf(power)] ?? 0;
  for (const s of [0, 1, 2, 3]) {
    if (s === trump) continue;
    const side = hand.filter((card) => suitAs(card, trump) === s).map(high);
    sum += (side.length ? 0 : w.none) + (side.includes(14) ? w.ace : 0) + (side.includes(13) ? w.king : 0);
  }
  if (trump === at.own.up && seat !== at.dealer) {
    const power = powerAs(at.turned, trump);
    sum += (power > 14 ? 3 : power > 12 ? 2 : 1) * (partners(at, seat, at.dealer) ? w.ours : w.theirs);
  }
  return sum + (seat === after(at.dealer, at.seats) ? w.leads : 0);
}
/** The dealer's hand with the card turned up, less the one that is missed least. */
function without(at: Open<O, Own>, seat: number, six: Card[], trump: number): Card[] {
  const [, left] = six.filter((card) => card !== at.turned).map((card): [number, Card[]] => {
    const rest = six.filter((one) => one !== card);
    return [worth(at, seat, rest, trump, TOGETHER) * 40 - powerAs(card, trump), rest];
  }).reduce((a, b) => (b[0] > a[0] ? b : a));
  return left;
}
/** The best a seat can do with a suit, and what that is worth. */
function best(at: State, seat: number, trump: number): { move: Move; worth: number } {
  const hand = at.hands[seat]!;
  const five = trump === at.own.up && seat === at.dealer ? without(at, seat, [...hand, at.turned], trump) : hand;
  const [two, one] = [worth(at, seat, five, trump, TOGETHER), at.o.alone ? worth(at, seat, five, trump, ALONE) : -999];
  return one > two ? { move: { trump, alone: true }, worth: one } : { move: { trump }, worth: two };
}
/** Every suit that may be made trump now, the best first. */
const choices = (at: State, seat: number) => (at.phase === 'order' ? [at.own.up] : [0, 1, 2, 3].filter((trump) => trump !== at.own.up)).map((trump) => best(at, seat, trump)).sort((a, b) => b.worth - a.worth);
/** Better to make trump than to pass, from this on. A card that goes to the other side must be worth more. */
const enough = (at: State, seat: number): number => (at.phase === 'call' ? 0 : at.sides[seat] === at.sides[at.dealer] ? 5 : 45);
const forced = (at: State, seat: number): boolean => at.phase === 'call' && seat === at.dealer && stuck(at);
const quickMake = (at: State, seat: number): Move => {
  const [first] = choices(at, seat);
  return forced(at, seat) || first!.worth >= enough(at, seat) ? first!.move : { bid: PASS };
};
/** What is worth a second thought: to pass, the best suit, another nearly as good, and going alone. */
const tryMake = (at: State, seat: number): Move[] => {
  const [first, second] = choices(at, seat);
  const over = first!.worth - enough(at, seat);
  return [
    ...(forced(at, seat) || over > 90 ? [] : [{ bid: PASS }]),
    ...(over > -70 || forced(at, seat) ? [first!, ...(second && second.worth > first!.worth - 40 ? [second] : [])].flatMap(({ move, worth }): Move[] => {
      return [{ trump: move.trump! }, ...(at.o.alone && worth > 60 ? [{ trump: move.trump!, alone: true as const }] : [])];
    }) : []),
  ];
};

function likes(look: Look, at: State): (card: Card) => number {
  const { trump, maker } = at;
  const makers = at.sides[maker] === at.sides[look.seat];
  const trumps = look.mine(trump).length;
  return (card) => {
    const s = look.suit(card);
    let much = plain(look, card);
    // Whoever made trump draws the others' trumps; the others keep theirs to ruff with.
    if (look.led < 0 && s === trump) much += makers ? 80 : -100;
    // The last card of a suit goes first: then the next of that suit can be trumped.
    if (look.led >= 0 && s !== look.led && s !== trump && trumps && look.mine(s).length === 1) much += 10;
    return much;
  };
}

// ---------- making trump ----------

const pass = (at: State, seat: number, ctx: PlayCtx): void => {
  at.bids[seat] = PASS;
  at.turn = after(seat, at.seats);
  ctx.note('pass', { seat });
};
const make = (at: State, seat: number, { trump, alone }: Move, ctx: PlayCtx): void => {
  at.trump = trump!;
  at.maker = seat;
  at.bids[seat] = trump!;
  at.own.alone = !!alone;
  at.own.thrown = 0;
  // Their partner's cards lie face down until the next deal.
  if (alone) at.hands.forEach((hand, one) => partners(at, one, seat) && at.rest.push(...hand.splice(0)));
  ctx.note('bid', { seat, trump });
};
const asked = (at: State): number[] => (at.trump < 0 && at.bids[at.turn] === null ? [at.turn] : []);
const making = (at: State, trump: number): Move[] => [{ trump }, ...(at.o.alone ? [{ trump, alone: true as const }] : [])];

const steps: Step<State, Move>[] = [
  {
    // A joker has no suit. The dealer says which it stands for, and has not seen their cards.
    name: 'name',
    turn: (at) => (at.own.up < 0 ? [at.dealer] : []),
    moves: () => SUITS.map((_, up) => ({ up })),
    play(at, seat, { up }, ctx) {
      at.own.up = up!;
      ctx.note('bid', { seat, up });
    },
    say: (_at, _seat, { up }) => `The joker stands for ${SUITS[up!]}`,
    quick: (_at, _seat, rng) => ({ up: rng.below(4) }),
    tries: () => [],
  },
  {
    name: 'order',
    turn: asked,
    moves: (at) => [{ bid: PASS }, ...making(at, at.own.up)],
    play: (at, seat, move, ctx) => (move.bid === PASS ? pass(at, seat, ctx) : make(at, seat, move, ctx)),
    say: (at, seat, move) => (move.bid === PASS ? 'Passes' : `${seat === at.dealer ? 'Takes up' : 'Orders up'} ${SUITS[move.trump!]}${move.alone ? ', alone' : ''}`),
    quick: quickMake,
    tries: tryMake,
  },
  {
    // The card that was ordered up is the dealer's, for another of their own.
    name: 'discard',
    begin(at, ctx) {
      const { dealer, turned } = at;
      if (at.trump < 0 || !at.hands[dealer]!.length) return;
      take(at.rest, turned);
      at.hands[dealer]!.push(turned);
      at.sure = [{ card: turned, seat: dealer, by: -1 }];
      ctx.note('draw', { seat: dealer });
    },
    // Everyone saw the card go into this hand, and counts on it being there: another one goes away.
    turn: (at) => (at.hands[at.dealer]!.length > HAND ? [at.dealer] : []),
    moves: (at, seat) => at.hands[seat]!.filter((card) => card !== at.turned).map((card) => ({ give: [card] })),
    play(at, seat, { give }, ctx) {
      const [card] = give!;
      take(at.hands[seat]!, card!);
      at.rest.push(card!);
      at.sure.push({ card: card!, seat: -1, by: seat });
      ctx.note('discard', { seat });
    },
    say: () => 'Puts a card away',
    quick(at, seat) {
      const rest = without(at, seat, at.hands[seat]!, at.trump);
      return { give: at.hands[seat]!.filter((card) => !rest.includes(card)) };
    },
    tries: () => [],
  },
  {
    name: 'call',
    begin(at, ctx) {
      if (at.trump >= 0) return;
      at.bids = at.bids.map(() => null);
      ctx.note('flip');
    },
    turn: asked,
    moves: (at, seat) => [...(seat === at.dealer && stuck(at) ? [] : [{ bid: PASS }]), ...SUITS.flatMap((_, trump) => (trump === at.own.up ? [] : making(at, trump)))],
    play(at, seat, move, ctx) {
      if (move.bid !== PASS) return make(at, seat, move, ctx);
      pass(at, seat, ctx);
      if (asked(at).length) return;
      at.own.thrown++;
      at.phase = 'deal';
    },
    say: (_at, _seat, move) => (move.bid === PASS ? 'Passes' : `Makes ${SUITS[move.trump!]} trump${move.alone ? ', alone' : ''}`),
    quick: quickMake,
    tries: tryMake,
  },
];

export const game = trickGame<typeof options, Own, Move>({
  options,
  seats: [4, 4],
  sides: () => [0, 1, 0, 1],
  pack: (o) => [...Array.from({ length: 52 }, (_, card) => card).filter((card) => high(card) >= (o.pack === 24 ? 9 : 7)), ...(o.joker ? [52] : [])],
  each: () => HAND,
  dealt(at) {
    at.turned = at.rest.at(-1)!;
    at.own = { up: isJoker(at.turned) ? -1 : suit(at.turned), alone: false, thrown: at.own.thrown ?? 0 };
    at.sure.push({ card: at.turned, seat: -1, by: -1 });
  },
  steps,
  suit: (at, card) => suitAs(card, at.trump),
  power: (at, card) => powerAs(card, at.trump),
  hide(view, at, seat) {
    if (at.phase === 'name' && seat === at.dealer) view.hand = [];
  },
  score(at) {
    const made = sideTricks(at, at.maker);
    const points = made < 3 ? 2 : made < HAND ? 1 : at.own.alone ? 4 : 2;
    return at.sides.map((side) => ((side === at.sides[at.maker]) === (made >= 3) ? points : 0));
  },
  ends: (at) => playedTo(at, { to: at.o.target }),
  likes,
});
