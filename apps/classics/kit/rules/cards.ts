// Playing cards. A card is one whole number that stays the same card all
// game, so the page can follow it from hand to table: `deck * 64 + face`.
// Faces 0 to 51 are clubs, diamonds, hearts, spades, each ace to king; 52 and
// 53 are the jokers.
import type { Rng } from './random.ts';

export type Card = number;
export const CLUBS = 0, DIAMONDS = 1, HEARTS = 2, SPADES = 3;
export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'] as const;
export const ACE = 0, JACK = 10, QUEEN = 11, KING = 12;

export const face = (card: Card): number => card & 63;
export const isJoker = (card: Card): boolean => face(card) >= 52;
/** 0 clubs, 1 diamonds, 2 hearts, 3 spades; 4 for a joker. */
export const suit = (card: Card): number => (face(card) / 13) | 0;
/** 0 ace, 1 two … 9 ten, 10 jack, 11 queen, 12 king. */
export const rank = (card: Card): number => face(card) % 13;
/** Aces high: 2 to 14. */
export const high = (card: Card): number => (rank(card) === ACE ? 14 : rank(card) + 1);
export const isRed = (card: Card): boolean => suit(card) === DIAMONDS || suit(card) === HEARTS;
export const cardOf = (suitOf: number, rankOf: number, deck = 0): Card => deck * 64 + suitOf * 13 + rankOf;

/** "7♥", "Q♠", "Joker". */
export function cardName(card: Card): string {
  if (isJoker(card)) return 'Joker';
  return `${['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][rank(card)]}${'♣♦♥♠'[suit(card)]}`;
}
/** "seven of hearts", for those who listen. */
export function cardWords(card: Card): string {
  if (isJoker(card)) return 'joker';
  const words = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king'];
  return `${words[rank(card)]} of ${SUITS[suit(card)]}`;
}
/** Its picture's name in a skin: "hearts-7", "spades-queen", "joker-red". */
export function cardPart(card: Card): string {
  if (isJoker(card)) return face(card) === 52 ? 'joker-red' : 'joker-black';
  return `${SUITS[suit(card)]}-${RANKS[rank(card)]}`;
}

/** A shuffled pack. `keep` drops faces, as for a short pack. */
export function pack(rng: Rng, { decks = 1, jokers = 0, keep = (_face: number) => true as boolean } = {}): Card[] {
  const cards: Card[] = [];
  for (let deck = 0; deck < decks; deck++) for (let f = 0; f < 52 + jokers; f++) if (keep(f)) cards.push(deck * 64 + f);
  return rng.shuffle(cards);
}
/** Deals `each` cards to `seats` hands, one at a time. The pack gets shorter: its end is its top. */
export function deal(cards: Card[], seats: number, each: number): Card[][] {
  const hands: Card[][] = Array.from({ length: seats }, () => []);
  for (let k = 0; k < each; k++) for (const hand of hands) if (cards.length) hand.push(cards.pop()!);
  return hands;
}
/** By suit, then rank, in alternating colours. `aceHigh` puts aces after kings. */
export function sortHand(hand: Card[], { aceHigh = true, trump = -1 } = {}): Card[] {
  const order = [CLUBS, DIAMONDS, SPADES, HEARTS];
  const place = (card: Card) => (isJoker(card) ? 1000 : (suit(card) === trump ? 100 : 0) + order.indexOf(suit(card)) * 20 + (aceHigh ? high(card) : rank(card)));
  return hand.sort((a, b) => place(a) - place(b) || a - b);
}
/** Takes one card out of a hand; false if it was not there. */
export function take(hand: Card[], card: Card): boolean {
  const at = hand.indexOf(card);
  if (at < 0) return false;
  hand.splice(at, 1);
  return true;
}

/** Who wins a trick: the highest trump, else the highest of the suit led. `cards[0]` was led by `leader`. */
export function trickWinner(cards: Card[], leader: number, seats: number, trump = -1, power: (card: Card) => number = high): number {
  let best = 0;
  for (let n = 1; n < cards.length; n++) {
    const a = cards[best]!, b = cards[n]!;
    if (suit(b) === suit(a) ? power(b) > power(a) : suit(b) === trump) best = n;
  }
  return (leader + best) % seats;
}
/** The cards of a hand that may follow: of the suit led if there are any, else all. */
export function follow(hand: Card[], led: number): Card[] {
  const same = hand.filter((card) => suit(card) === led);
  return same.length ? same : [...hand];
}
