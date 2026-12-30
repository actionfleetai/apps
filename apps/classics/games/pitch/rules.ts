// Pitch: four points in a hand, for high, low, the jack and game. The highest
// bidder says how many of them they will make, and the first card they lead
// makes its suit trump. The tricks themselves are the engine's.
import { choice, div, flag, high, isJoker, JACK, cardOf, rank, suit, type Card, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { bidding, open, PASS, trickGame, type Look, type Move as Any, type Open, type State as At, type View as Seen } from '../../kit/engines/tricks/rules.ts';

const options = {
  partners: flag('Partners', false, 'Four players. Partners sit across from each other and score together.'),
  target: choice('Play to', [[7, '7 points'], [11, '11 points'], [21, '21 points']], 11, 'If more than one gets there in the same hand, the bidder counts first.'),
  low: choice('Low goes to', [['held', 'Who played it'], ['taken', 'Who takes it']], 'held', 'The point for the lowest trump.'),
  off: flag('Off jack', false, 'The other jack of the trump’s colour is trump too, just under the jack, and a point for whoever takes it.'),
  jokers: choice('Jokers', [[0, 'None'], [1, 'One'], [2, 'Two']], 0, 'The lowest trumps, under the two. Each is a point for whoever takes it.'),
  stick: flag('Stick the dealer', false, 'When everyone else passes, the dealer must bid. Off: the cards are dealt again.'),
};
export type O = Values<typeof options>;

/** One point of a hand: what it is for, and who has it so far. */
export interface Mark {
  of: 'high' | 'low' | 'jack' | 'off' | 'joker' | 'game';
  /** The card it is about. Game has none: -1. */
  card: Card;
  /** Who played that card, or -1 while nobody has. */
  from: number;
  /** Who has the point as things stand, or -1 when nobody does. */
  seat: number;
}
export interface Own {
  /** In the order they are counted. Empty until there is trump. */
  marks: Mark[];
  /** Everyone passed, and these are new cards. */
  again: boolean;
}
export type Move = Any;
export type State = At<O, Own>;
export type View = Seen<O, Own>;

/** Hands dealt before it ends as it stands: seven players to 21 often need more than forty. */
const LAST = 60;
/** The least and the most that can be bid: every point there may be. */
const LEAST = 2;
export const most = (o: O): number => 4 + o.jokers + (o.off ? 1 : 0);

/** The other jack of the same colour, once there is trump. */
const isOff = (at: Open<O>, card: Card): boolean => at.o.off && at.trump >= 0 && rank(card) === JACK && suit(card) === 3 - at.trump && !isJoker(card);
const suitOf = (at: Open<O>, card: Card): number => (at.trump >= 0 && (isJoker(card) || isOff(at, card)) ? at.trump : suit(card));
/** Twice the usual order, so that the off jack fits under the jack. */
const power = (at: Open<O>, card: Card): number => (isJoker(card) ? 1 : high(card) * 2 - (isOff(at, card) ? 1 : 0));
/** What a card counts towards game. */
export const pips = (card: Card): number => (isJoker(card) ? 0 : ([4, 0, 0, 0, 0, 0, 0, 0, 0, 10, 1, 2, 3][rank(card)] ?? 0));

/** The card points of each side, given to every seat on it. */
export const together = (at: Pick<Open, 'taken' | 'sides'>): number[] => at.sides.map((side) => at.taken.reduce((sum, n, seat) => sum + (at.sides[seat] === side ? n : 0), 0));

/** Trump is made: what there is to win. */
function begin(at: State, card: Card, seat: number): void {
  const { o } = at;
  const trump = (at.trump = suit(card));
  const wanted = (of: Mark['of'], card: Card): Mark => ({ of, card, from: -1, seat: -1 });
  at.own.marks = [
    { of: 'high', card, from: seat, seat }, { of: 'low', card, from: seat, seat: o.low === 'held' ? seat : -1 }, wanted('jack', cardOf(trump, JACK)),
    ...(o.off ? [wanted('off', cardOf(3 - trump, JACK))] : []), ...Array.from({ length: o.jokers }, (_, n) => wanted('joker', 52 + n)), wanted('game', -1),
  ];
  at.own.again = false;
}

/** A card was played: who has which point now. */
function follow(at: State, seat: number): void {
  const { trick, own, o, taken, sides } = at;
  const card = trick!.cards.at(-1)!;
  if (at.trump < 0) begin(at, card, seat);
  const trump = suitOf(at, card) === at.trump;
  for (const mark of own.marks) {
    if (mark.of === 'high' ? trump && power(at, card) > power(at, mark.card) : mark.of === 'low' && trump && !isJoker(card) && power(at, card) < power(at, mark.card)) {
      Object.assign(mark, { card, from: seat, seat: mark.of === 'high' || o.low === 'held' ? seat : -1 });
    } else if (mark.card === card) mark.from = seat;
    if (trick!.won < 0) continue;
    if (mark.of === 'game') {
      const all = together(at);
      const best = Math.max(...all);
      const first = taken.reduce((top, n, one) => (all[one] === best && (top < 0 || n > taken[top]!) ? one : top), -1);
      // As many on two sides: nobody has it.
      mark.seat = best > 0 && all.every((n, one) => n < best || sides[one] === sides[first]) ? first : -1;
    } else if (mark.of !== 'high' && (mark.of !== 'low' || o.low === 'taken') && trick!.cards.includes(mark.card)) mark.seat = trick!.won;
  }
}

/** How many of the points a seat's side has. */
export const made = (at: Pick<Open<O, Own>, 'own' | 'sides'>, seat: number): number => at.own.marks.filter((mark) => mark.seat >= 0 && at.sides[mark.seat] === at.sides[seat]).length;

/** Whoever gets to the target first wins. The bidder counts first; then the points in their order. */
function ends(at: Open<O, Own>): Result | null {
  const { o, scores, sides, maker, sheet } = at;
  const side = (seat: number) => scores.flatMap((_, n) => (sides[n] === sides[seat] ? [n] : []));
  const there = scores.flatMap((score, seat) => (score >= o.target ? [seat] : []));
  if (there.length) {
    let first = maker;
    if (!there.includes(maker)) {
      const count = scores.map((score, seat) => score - sheet.at(-1)![seat]!);
      first = at.own.marks.find((mark) => mark.seat >= 0 && sides[mark.seat] !== sides[maker] && side(mark.seat).map((n) => ++count[n]!)[0]! >= o.target)!.seat;
    }
    const tied = there.some((seat) => sides[seat] !== sides[first]);
    return { winners: side(first), reason: !tied ? `Played to ${o.target} points` : `More than one got to ${o.target}, and ${first === maker ? 'the bidder counts first' : 'high counts first, then the points in their order'}`, scores };
  }
  if (at.no < LAST - 1) return null;
  const best = Math.max(...scores);
  return { winners: scores.flatMap((score, seat) => (score === best ? [seat] : [])), reason: `${LAST} hands dealt`, scores };
}

// ---------- the computer player ----------

/** What a hand should make, in hundredths of a point, with this suit as trump. */
export function hopes(now: State, hand: Card[], trump: number): number {
  const at = { ...now, trump };
  const { o, seats } = at;
  const mine = hand.filter((card) => suitOf(at, card) === trump);
  const own = mine.filter((card) => !isJoker(card)).map((card) => power(at, card));
  if (!own.length) return 0;
  /** The chance, in a hundred, that a card you do not hold was not dealt at all. */
  const idle = 100 - div(600 * (seats - 1), 46 + o.jokers);
  const has = (rank: number) => own.includes(rank * 2);
  let top = 100, low = 100;
  for (let k = 14; !has(k) && k > 2; k--) top = div(top * idle, 100);
  for (let k = 2; !has(k) && k < 14; k++) low = div(low * idle, 100);
  const lead = (has(14) ? 3 : 0) + (has(13) ? 2 : 0) + (has(12) ? 1 : 0);
  /** Whether you get a prize that is yours to keep, or the others' to lose. */
  const prize = (held: boolean) => (held ? Math.min(96, 38 + mine.length * 7 + lead * 6) : div((100 - idle) * Math.min(80, lead * 11 + mine.length * 5), 100));
  let sum = top + (o.low === 'held' ? low : prize(low === 100)) + prize(has(11));
  if (o.off) sum += prize(own.includes(21));
  for (let n = 0; n < o.jokers; n++) sum += prize(hand.includes(52 + n));
  // Game: trumps and aces take the tricks that count. With fewer players it is easier to have the most.
  const count = div(80, seats) - 20 + mine.length * 7 + lead * 6 + hand.reduce((all, card) => all + (rank(card) === 0 ? 5 : pips(card) === 10 ? 4 : 0), 0);
  // A partner has some of it too.
  return sum + Math.min(92, count) + (o.partners ? 60 : 0);
}

/** The suit to make trump, and what to hope for from it. */
function best(at: State, hand: Card[]): [suit: number, hopes: number] {
  return [0, 1, 2, 3].map((s): [number, number] => [s, hopes(at, hand, s)]).reduce((a, b) => (b[1] > a[1] ? b : a));
}

function likes(look: Look, at: State): (card: Card) => number {
  if (at.trump < 0) {
    const [trump] = best(at, look.hand);
    const strong = look.hand.filter((card) => suit(card) === trump && high(card) > 12).length;
    // From the top; without an ace or king, a middling card leaves the jack at home.
    return (card) => (suit(card) !== trump ? -100 : strong ? high(card) : rank(card) === JACK ? 0 : 20 - high(card));
  }
  const { own, sides, maker, o } = at;
  /** What it is to win a card, in hundredths of a point. */
  const value = (card: Card): number => {
    let sum = pips(card) * 3;
    for (const mark of own.marks) if (mark.card === card && (mark.of === 'low' ? o.low === 'taken' : mark.of !== 'high')) sum += 100;
    return sum;
  };
  const table = look.led < 0 ? 0 : at.trick!.cards.reduce((sum, card) => sum + value(card), 0);
  const attack = sides[maker] === sides[look.seat];
  return (card) => {
    const chance = look.wins(card), worth = value(card);
    const lost = attack || sides[look.by] === sides[maker] ? 100 : 60;
    return div(chance * (table + worth + 6) - div((100 - chance) * worth * lost, 100), 100) - div(look.keep(card), 2);
  };
}

/** What may be bid now. */
function able(at: State): number[] {
  const more = Array.from({ length: most(at.o) - LEAST + 1 }, (_, n) => LEAST + n).filter((bid) => at.maker < 0 || bid > at.bids[at.maker]!);
  const last = at.maker < 0 && at.bids.filter((bid) => bid === null).length === 1;
  // The last hand of all is played whatever the dealer says.
  return last && (at.o.stick || at.no >= LAST - 1) ? more : [PASS, ...more];
}
const bids = bidding<State>({
  rounds: 'once',
  bids: able,
  done(at) {
    if (at.maker >= 0) return;
    at.own.again = true;
    at.phase = 'deal';
  },
  quick(at, seat) {
    const can = able(at);
    const hope = div(best(at, at.hands[seat]!)[1] + 50, 100);
    return can[0] !== PASS ? can[0]! : can.length > 1 && hope >= can[1]! ? can[1]! : PASS;
  },
  tries(at, seat) {
    const hope = div(best(at, at.hands[seat]!)[1] + 120, 100);
    return able(at).filter((bid, n) => bid <= hope || n === 0);
  },
});

export const game = trickGame<typeof options, Own>({
  options,
  seats: (o) => (o.partners ? [4, 4] : [2, 7]),
  sides: (o, seats) => Array.from({ length: seats }, (_, seat) => (o.partners ? seat % 2 : seat)),
  pack: (o) => Array.from({ length: 52 + o.jokers }, (_, card) => card),
  each: () => 6,
  dealt: (at) => void (at.own = { marks: [], again: at.own.again ?? false }),
  steps: [{
    ...bids,
    play(at, seat, move, ctx) {
      // Nobody can say more: the rest are not asked.
      if (move.bid === most(at.o)) at.bids = at.bids.map((bid) => bid ?? PASS);
      return bids.play(at, seat, move, ctx);
    },
  }],
  leads: (at) => at.maker,
  suit: suitOf,
  power,
  duty: { trump: 'may' },
  // A joker has no suit of its own, so it cannot make trump.
  limit: (at, _seat, cards) => (at.trump < 0 ? cards.filter((card) => !isJoker(card)) : cards),
  reason: () => 'A joker cannot make trump. Lead another card.',
  played: follow,
  points: (_, card) => pips(card),
  score(at) {
    const bid = at.bids[at.maker]!;
    return at.sides.map((side, seat) => {
      const points = made(at, seat);
      return side === at.sides[at.maker] && points < bid ? -bid : points;
    });
  },
  ends,
  likes,
});
