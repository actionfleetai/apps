// How the computer player bids, hands cards over, melds and plays, by rule of
// thumb. The engine's Hard tries moves out with everyone playing like this.
import { ACE, div, face, JACK, KING, QUEEN, rank, suit, type Card } from '../../kit/rules/index.ts';
import { PASS, type Look } from '../../kit/engines/tricks/rules.ts';
import { inTricks, meldIn, nextMelds, PINOCHLE, points, power, scale, sum } from './cards.ts';
import type { State } from './rules.ts';

const TRUMPS = [0, 1, 2, 3];
/** What is melded, in tenths of a point as they are counted in ones. */
const shown = (at: State, hand: Card[], trump: number): number => div(meldIn(hand, trump, at.o) * 10, scale(at.o));

/** What helps to take tricks: trumps, high trumps, and aces of the other suits. */
export const features = (hand: Card[], trump: number): [number, number, number] => {
  const trumps = hand.filter((card) => suit(card) === trump);
  return [trumps.length, trumps.filter((card) => power(card) > 3).length, hand.filter((card) => suit(card) !== trump && rank(card) === ACE).length];
};
/** By how the hand goes on: a start, and what a trump, a high trump and an ace add. Measured over many hands, in tenths of a point, and then less: a bid that is lost costs more than one that is not made. */
export const PLAY = { alone: [78, 16, 9, 14], partners: [92, 10, 9, 11], passing: [105, 30, 8, 25] };

/** What a hand should make with this trump, with its partner's help if it has one. */
function hope(at: State, hand: Card[], trump: number): number {
  const [start, ...each] = PLAY[at.seats === 3 ? 'alone' : at.o.passing ? 'passing' : 'partners'];
  const less = at.o.passing === 3 ? 25 : 0;
  return shown(at, hand, trump) + features(hand, trump).reduce((all, n, k) => all + n * each[k]!, start! - less);
}
export function bestTrump(at: State, seat: number): number {
  const hand = at.hands[seat]!;
  return TRUMPS.map((one) => ({ one, much: hope(at, hand, one) })).sort((a, b) => b.much - a.much)[0]!.one;
}

export function bidFor(at: State, seat: number): number {
  const by = scale(at.o), partner = at.seats === 4 ? (seat + 2) % 4 : -1;
  const next = at.maker < 0 ? at.o.least : div(at.bids[at.maker]!, by) + 1;
  const passed = at.bids.filter((bid) => bid === PASS).length === at.seats - 1;
  const much = Math.max(...TRUMPS.map((one) => hope(at, at.hands[seat]!, one)));
  // Over a partner only with much more than the bid needs.
  return (at.maker < 0 && passed) || much >= next * 10 + (at.maker === partner ? 40 : 0) ? next * by : PASS;
}

// ---------- cards that change hands ----------

/** For the bidder: what makes a run first, then aces, then what makes a pinochle. */
export function give(at: State, seat: number): Card[] {
  const like = (card: Card, n: number, hand: Card[]) => {
    const again = hand.indexOf(card) !== n || hand.some((one) => one < card && one % 64 === card % 64);
    if (suit(card) === at.trump) return 60 + power(card) * 8 - (again && power(card) < 4 ? 25 : 0);
    if (rank(card) === ACE) return 75;
    return isPinochle(card) ? 62 : power(card);
  };
  const hand = at.hands[seat]!;
  return hand.map((card, n) => ({ card, much: like(card, n, hand) })).sort((a, b) => b.much - a.much || a.card - b.card).slice(0, at.o.passing).map(({ card }) => card);
}
const isPinochle = (card: Card): boolean => PINOCHLE.includes(face(card));

/** What the bidder can best do without: the melds stay, and so does what takes tricks. */
export function putAway(at: State, seat: number): Card[] {
  const hand = [...at.hands[seat]!], out: Card[] = [];
  for (let k = at.seats === 3 ? 3 : at.o.passing; k > 0; k--) {
    const whole = shown(at, hand, at.trump);
    const loss = (card: Card) => {
      const less = whole - shown(at, hand.filter((one) => one !== card), at.trump);
      const high = suit(card) === at.trump ? 60 + power(card) * 6 : [0, 2, 3, 6, 9, 45][power(card)]!;
      // Three players: what is put away counts. And a suit that is short is soon gone.
      return less + high + hand.filter((one) => suit(one) === suit(card)).length * 4 - (at.seats === 3 && rank(card) !== ACE ? div(points(at.o, card) * 10, scale(at.o)) : 0);
    };
    const [worst] = hand.map((card) => ({ card, much: loss(card) })).sort((a, b) => a.much - b.much || a.card - b.card);
    hand.splice(hand.indexOf(worst!.card), 1);
    out.push(worst!.card);
  }
  return out;
}

/** Nothing is left to win once the tricks cannot make up for it. */
export function givesUp(at: State, seat: number): boolean {
  if (seat !== at.maker) return false;
  const meld = at.sides.reduce((all, side, n) => all + (side === at.sides[seat] ? sum(at.own.melds[n]!) : 0), 0);
  return at.bids[seat]! - meld > inTricks(at.o);
}

/** Two players: the most now. */
export function chooseMeld(at: State, seat: number): Card[] {
  return nextMelds(at.hands[seat]!, at.own.melds[seat]!, at.trump, at.o).sort((a, b) => b.points - a.points)[0]?.cards ?? [];
}

// ---------- the tricks ----------

/** While two players draw: what each card may still be good for in a meld, in tenths of a point. */
function promises(look: Look, at: State): (card: Card) => number {
  const { trump, own } = at, mine = own.melds[look.seat]!;
  const have = new Uint8Array(52);
  for (const card of look.hand) have[face(card)]!++;
  const done = (card: Card, ...kinds: string[]) => mine.some((one) => kinds.includes(one.kind) && one.cards.includes(card));
  return (card) => {
    const r = rank(card), s = suit(card), high = power(card), trumps = s === trump;
    let much = [0, 1, 3, 5, 3, 9][high]! + (trumps ? 6 + high * 3 : 0);
    if (trumps && high && !done(card, 'run')) much += 10;
    if (r >= QUEEN && !done(card, 'run', 'marriage')) much += (have[s * 13 + (r === KING ? QUEEN : KING)] ? 14 : 5) * (trumps ? 2 : 1);
    if (isPinochle(card) && !done(card, 'pinochle')) much += 16;
    if ((r === ACE || r >= JACK) && !done(card, 'around')) {
      const suits = TRUMPS.filter((one) => have[one * 13 + r]).length;
      much += suits * suits;
    }
    // The other one of its kind does as well.
    return have[face(card)] === 2 ? div(much, 2) : much;
  };
}

export function likes(look: Look, at: State): (card: Card) => number {
  const by = scale(at.o);
  const worth = (card: Card) => div(points(at.o, card) * 10, by);
  const stake = div(look.stake * 10, by);
  const left = look.hand.length;
  if (at.seats === 2 && at.rest.length) {
    // Whoever takes a trick may lay down a meld.
    const waits = nextMelds(look.hand, at.own.melds[look.seat]!, at.trump, at.o).reduce((most, one) => Math.max(most, div(one.points * 10, by)), 0);
    const wish = 4 + Math.min(60, waits);
    const promise = promises(look, at);
    return (card) => {
      // Leading, the other may play anything: only few can be bothered to beat a low card.
      const chance = look.led >= 0 ? look.takes(card) : 35 + power(card) * 5 + (suit(card) === at.trump ? 15 : 0) - Math.min(30, look.above(card) * 3);
      return div((2 * chance - 100) * (stake + worth(card)) + chance * wish, 100) - promise(card);
    };
  }
  /** The last trick counts, and so does every trick for whoever has melds and none yet. */
  const bare = at.seats > 2 && !at.sides.some((side, n) => side === at.sides[look.seat] && at.tricks[n]);
  const base = stake + (left === 1 ? 10 : 2) + look.after.length * 4 + (bare ? 15 : 0);
  return (card) => {
    const chance = look.wins(card), above = look.above(card), mine = worth(card);
    const gain = div((2 * chance - 100) * (base + mine), 100);
    // What it is worth to keep: a high card wins later, and a trump may.
    const later = (above === 0 ? 8 : above < 3 ? 4 : 0) + power(card) + (suit(card) === at.trump ? 14 + power(card) * 3 : 0);
    return gain - later;
  };
}
