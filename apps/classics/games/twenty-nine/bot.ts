// How the computer player bids and plays, by rule of thumb. The numbers did best
// in many thousand hands against others. The engine's Hard tries out moves on
// likely deals, with everyone playing like this.
import { div, KING, QUEEN, rank, suit, type Card } from '../../kit/rules/index.ts';
import { PASS, type Look } from '../../kit/engines/tricks/rules.ts';
import { LEAST, points, power } from './cards.ts';
import type { State } from './rules.ts';

const JACKS = 8, NINES = 7;
/** What a side takes beyond what its four cards say, in tenths of a point, for a bid that is worth its risk. */
const BRAVE = 15;

const of = (hand: Card[], one: number): Card[] => hand.filter((card) => suit(card) === one);
const has = (hand: Card[], much: number): number => hand.filter((card) => power(card) === much).length;
const royals = (hand: Card[], one: number): number => of(hand, one).filter((card) => rank(card) === KING || rank(card) === QUEEN).length;
/** Tenths of a point that a side should take with four of its cards known and this trump. */
function strength(hand: Card[], one: number): number {
  const trumps = of(hand, one);
  return 115 + 20 * has(hand, JACKS) + 3 * has(hand, NINES) + 12 * trumps.length + 8 * has(trumps, JACKS) + 12 * has(trumps, NINES) + 4 * has(trumps, 6) + 3 * has(trumps, 5);
}
export const bestSuit = (hand: Card[]): number => [0, 1, 2, 3].sort((a, b) => strength(hand, b) - strength(hand, a))[0]!;

/** The lowest bid that is left. */
const next = (at: State): number => (at.maker < 0 ? LEAST : at.bids[at.maker]! + 1);
/** How far the next bid is over what this hand is good for, in tenths of a point. */
function over(at: State, seat: number): number {
  const hand = at.hands[seat]!, partner = (seat + 2) % 4;
  const bid = next(at), best = bestSuit(hand);
  // The royal pair takes four off a bid, though never below the lowest.
  const less = at.o.pair && royals(hand, best) === 2 ? Math.min(4, bid - LEAST) : 0;
  const helped = at.bids[partner] !== null && at.bids[partner] !== PASS;
  // Over a partner only with much more than the bid needs.
  return (bid - less) * 10 + (at.maker === partner ? 25 : 0) - strength(hand, best) - BRAVE - (helped ? 10 : 0) + (at.o.last ? 0 : 5);
}
export function bidFor(at: State, seat: number): number {
  const last = at.maker < 0 && at.bids.filter((bid) => bid === PASS).length === at.seats - 1;
  return last || over(at, seat) <= 0 ? next(at) : PASS;
}
/** What is worth a second thought. Never a bid far over what the hand is good for: a partner counts on it. */
export const bidsFor = (at: State, seat: number): number[] => (over(at, seat) <= 15 ? [PASS, next(at)] : [PASS]);

export function doubles(at: State, seat: number): boolean {
  const hand = at.hands[seat]!, high = at.bids[at.maker]! - 18;
  // Jacks stop a bid. Little else in four cards tells how it will go.
  if (at.sides[seat] !== at.sides[at.maker]) return 12 * has(hand, JACKS) + 3 * has(hand, NINES) + 5 * high >= 22;
  if (seat === at.maker) return strength(hand, at.own.chosen) + BRAVE - at.own.need * 10 >= 5;
  return 14 * has(hand, JACKS) + 4 * has(hand, NINES) - 8 * high >= 17;
}

/** Whether a hand should take all eight tricks. */
export function sweeps(hand: Card[]): boolean {
  return [0, 1, 2, 3].every((one) => {
    const mine = of(hand, one).map(power).sort((a, b) => b - a);
    // Each round of the best cards draws about three of the suit from the others.
    return mine.every((much, n) => much === JACKS - n || n * 3 >= 8 - mine.length);
  });
}

/** Whether to ask for the trump: with one to play, unless a partner has the trick already. */
export function wantsTrump(at: State, seat: number): boolean {
  const { cards, seats, led } = at.trick!;
  let top = 0;
  cards.forEach((card, n) => {
    if (suit(card) === led && power(card) > power(cards[top]!)) top = n;
  });
  const ours = at.sides[seats[top]!] === at.sides[seat] && (cards.length === 3 || power(cards[top]!) === JACKS);
  return !ours && of(at.hands[seat]!, at.own.chosen).length > 0;
}

export function likes(look: Look, at: State): (card: Card) => number {
  const { trump } = look.at;
  // The players still to come add something too.
  const stake = look.stake * 10 + look.after.length * 3 + 5;
  const pair = at.o.pair && at.own.pair < 0 && at.own.alone < 0 && royals(look.hand, trump) === 2;
  return (card) => {
    const mine = points(card) * 10;
    const above = look.above(card);
    // What it may still take later: points that nothing beats, or only one card does.
    let later = above === 0 ? div(mine * 40, 100) + 8 : above === 1 ? div(mine * 70, 100) : 0;
    if (suit(card) === trump) later += 16 + power(card) * 6 + (pair && (rank(card) === KING || rank(card) === QUEEN) ? 10 : 0);
    return div((2 * look.wins(card) - 100) * (stake + mine), 100) - later;
  };
}
