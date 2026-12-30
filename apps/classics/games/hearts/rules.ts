// Hearts: every heart is a point, the queen of spades is thirteen, and the
// fewest points win. The tricks themselves are the engine's.
import { cardOf, choice, CLUBS, DIAMONDS, div, flag, HEARTS, high, JACK, QUEEN, SPADES, suit, type Card, type Values } from '../../kit/rules/index.ts';
import { open, passing, playedTo, trickGame, unbroken, type Look, type Move as Any, type State as At, type View as Seen } from '../../kit/engines/tricks/rules.ts';

const options = {
  pass: choice('Passing', [['turns', 'Each way in turn'], ['left', 'Always left'], ['none', 'None']], 'turns', 'Three cards to the left, then to the right, then across, then none.'),
  queen: choice('Queen of spades', [[13, '13 points'], [5, '5 points']], 13),
  jack: flag('Jack of diamonds', false, 'Whoever takes it has ten points less.'),
  moon: choice('Take every point', [['others', 'The others score them'], ['you', 'They come off yours'], ['none', 'You score them']], 'others', 'Shooting the moon: every heart and the queen of spades in one hand.'),
  first: flag('Points on the first trick', false, 'Off: no heart and no queen of spades falls on the first trick, if there is another card.'),
  target: choice('Play to', [[0, 'One hand'], [50, '50 points'], [100, '100 points']], 100, 'Once someone has that many, the fewest points win.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Cards go to the seat this many places to the left; 0 for no passing. */
  to: number;
  /** Who took every point, or -1. */
  moon: number;
}
export type Move = Any;
export type State = At<O, Own>;
export type View = Seen<O, Own>;

const TWO_OF_CLUBS = cardOf(CLUBS, 1), THE_QUEEN = cardOf(SPADES, QUEEN), THE_JACK = cardOf(DIAMONDS, JACK);

/** What a card counts for whoever takes it. The jack of diamonds is apart: it has no part in shooting the moon. */
const points = (o: O, card: Card): number => (suit(card) === HEARTS ? 1 : card === THE_QUEEN ? o.queen : 0);

/** Left, right, across, none, as far as the table has them. */
function towards(at: State): number {
  if (at.o.pass === 'none') return 0;
  if (at.o.pass === 'left') return 1;
  const ways = [1, at.seats - 1, ...(at.seats % 2 ? [] : [at.seats / 2]), 0];
  return ways[at.no % ways.length]!;
}

// ---------- the computer player ----------

// The numbers below are tenths of a point, and were tried against each other over many thousand hands.

/** How glad it is to pass a card on: high ones that will take tricks, and the last of a short suit. */
function burden(at: State, hand: Card[], card: Card): number {
  const s = suit(card), power = high(card);
  const same = hand.filter((one) => suit(one) === s).length;
  // Low spades keep the queen company, and drive her out when someone else has her.
  if (s === SPADES) return power < QUEEN + 1 ? -10 : same > 4 ? 5 : card === THE_QUEEN ? 95 : 60 + power;
  if (s === HEARTS) return power > 8 ? power * 3 : power - 10;
  // The jack of diamonds, and what catches him.
  if (at.o.jack && s === DIAMONDS && power >= JACK + 1) return -20;
  return power * 2 + Math.max(0, 4 - same) * 10;
}
const byBurden = (at: State, seat: number): Card[] => {
  const hand = at.hands[seat]!;
  return [...hand].sort((a, b) => burden(at, hand, b) - burden(at, hand, a) || a - b);
};

function likes(look: Look, at: State): (card: Card) => number {
  const { o } = at;
  const all = at.taken.reduce((a, b) => a + b, 0);
  /** Who has every point so far, once that is half of them. */
  const alone = all * 2 >= 13 + o.queen && o.moon !== 'none' ? at.taken.indexOf(all) : -1;
  /** Someone else holds the queen of spades, or the jack of diamonds. */
  const queen = look.left(SPADES, 11) > look.left(SPADES, 12);
  const jack = o.jack && look.left(DIAMONDS, 10) > look.left(DIAMONDS, 11);
  const spades = look.mine(SPADES);
  const drives = look.led < 0 && queen && spades.every((card) => high(card) < 12);
  // Every point so far is yours: go on, if the cards for it are there.
  const shoots = alone === look.seat && look.hand.filter((one) => look.above(one) === 0).length * 3 >= look.hand.length * 2;
  /** What holding on to a card may still cost. */
  const danger = (card: Card): number => {
    const s = suit(card), power = high(card);
    if (card === THE_QUEEN) return spades.length > 4 ? 40 : 120;
    if (s === SPADES && power > 12 && queen) return spades.length > 4 ? 20 : 70;
    if (o.jack && card === THE_JACK) return -60;
    if (jack && s === DIAMONDS && power > 11) return 0;
    const left = look.left(s);
    // The last of a short suit: without it, anything can be thrown.
    const last = s === SPADES ? 0 : Math.max(0, 4 - look.mine(s).length) * 5;
    return div((left - look.above(card)) * (s === HEARTS ? 34 : 24), left + 1) + power + last;
  };
  const prize = o.jack && look.led >= 0 && at.trick!.cards.includes(THE_JACK) ? 100 : 0;
  return (card) => {
    const chance = look.takes(card);
    if (shoots) return chance * 2 - look.keep(card);
    const rid = danger(card);
    // Take a heart from whoever is about to take them all.
    if (alone >= 0 && alone === look.by && alone !== look.seat && look.stake > 0 && look.stake < 6) return chance - div(rid, 4);
    const led = look.led < 0 ? suit(card) : look.led;
    let cost = (look.stake + points(o, card)) * 10 + div(rid * 6, 10) - (o.jack && card === THE_JACK ? 100 : prize);
    // What the seats still to play may throw on it.
    if (chance) for (const seat of look.after) cost += div(look.out(seat, led) * (queen ? 50 : 22), 100) + (led === HEARTS ? 8 : 0) + (led === SPADES && queen && high(card) > 12 ? 40 : 0);
    // A low spade makes whoever has the queen play her.
    return div(rid * (look.led < 0 ? 7 : 10), 10) + (drives && suit(card) === SPADES ? 25 : 0) - div(chance * cost, 100);
  };
}

export const game = trickGame<typeof options, Own>({
  options,
  seats: [3, 6],
  low: true,
  // Low cards that count nothing stay out, so that everyone has as many.
  pack: (_, seats) => {
    const out = { 3: [cardOf(DIAMONDS, 1)], 5: [cardOf(DIAMONDS, 1), cardOf(SPADES, 1)], 6: [cardOf(DIAMONDS, 1), cardOf(DIAMONDS, 2), cardOf(SPADES, 1), cardOf(SPADES, 2)] }[seats] ?? [];
    return Array.from({ length: 52 }, (_, card) => card).filter((card) => !out.includes(card));
  },
  each: (at) => div(52, at.seats),
  dealt: (at) => void (at.own = { to: towards(at), moon: -1 }),
  steps: [
    passing<State>({
      count: () => 3,
      to: (at, seat) => (at.own.to ? (seat + at.own.to) % at.seats : -1),
      quick: (at, seat) => byBurden(at, seat).slice(0, 3),
    }),
  ],
  leads: (at) => at.hands.findIndex((hand) => hand.includes(TWO_OF_CLUBS)),
  limit(at, _seat, cards) {
    if (at.piles.some((pile) => pile.length)) return unbroken(at, cards, HEARTS);
    if (!open(at)) return cards.filter((card) => card === TWO_OF_CLUBS);
    return at.o.first ? cards : cards.filter((card) => !points(at.o, card));
  },
  reason(at, _seat, card) {
    if (at.piles.some((pile) => pile.length)) return 'Hearts are not broken yet.';
    return open(at) ? `No ${suit(card) === HEARTS ? 'hearts' : 'queen of spades'} on the first trick.` : 'The two of clubs leads.';
  },
  played(at, _seat, ctx) {
    const card = at.trick!.cards.at(-1)!;
    if (card === THE_QUEEN) ctx.note('thud');
    // The first heart of the hand: hearts are broken.
    else if (suit(card) === HEARTS && [...at.piles.flat(), ...(open(at)?.cards ?? [])].filter((one) => suit(one) === HEARTS).length === 1) ctx.note('pop');
  },
  points: (at, card) => points(at.o, card),
  score(at) {
    const { o } = at;
    const all = 13 + o.queen;
    const moon = o.moon === 'none' ? -1 : at.taken.indexOf(all);
    at.own.moon = moon;
    return at.taken.map((own, seat) => (moon < 0 ? own : o.moon === 'others' ? (seat === moon ? 0 : all) : seat === moon ? -all : 0) - (o.jack && at.piles[seat]!.includes(THE_JACK) ? 10 : 0));
  },
  ends: (at) => playedTo(at, { to: at.o.target, low: true, ...(at.o.target && { hands: 40 }) }),
  likes,
});
