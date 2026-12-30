// What a hand is worth, and what a seat has left: the rules, the computer
// player and the page all count with this.
import { cardLaw } from '../../kit/engines/melds/sets.ts';
import { rank, suit, type Card } from '../../kit/rules/cards.ts';

export const LAW = cardLaw({ worth: (card) => (rank(card) === 0 ? 11 : Math.min(rank(card) + 1, 10)) });

/** Every card. The short pack has sevens to aces. */
export const packOf = ({ pack }: { pack: string }): Card[] => Array.from({ length: 52 }, (_, card) => card).filter((card) => pack === 'full' || rank(card) === 0 || rank(card) >= 6);

/** Points are counted in halves, so that 30½ is a whole number too. */
export const FULL = 62, TRIO = 61;

export interface Best {
  /** In halves. */
  points: number;
  /** The cards that make it. */
  cards: Card[];
}
/** The best that three cards of this hand are worth: one suit, or three of a rank where `trio` counts. */
export function best(hand: readonly Card[], trio: boolean): Best {
  let most: Best = { points: 0, cards: [] };
  for (let of = 0; of < 4; of++) {
    const cards = hand.filter((card) => suit(card) === of);
    // Of four in one suit, the least does not count.
    if (cards.length > 3) cards.sort((a, b) => LAW.worth(b) - LAW.worth(a)).pop();
    const points = 2 * cards.reduce((sum, card) => sum + LAW.worth(card), 0);
    if (points > most.points) most = { points, cards };
  }
  if (trio && most.points < TRIO && hand.length > 2) {
    for (const one of hand.slice(0, 2)) {
      const cards = hand.filter((card) => rank(card) === rank(one));
      if (cards.length > 2) return { points: TRIO, cards: cards.slice(0, 3) };
    }
  }
  return most;
}
/** "24", or "30½". */
export const written = (points: number): string => `${points >> 1}${points % 2 ? '½' : ''}`;

interface Lives {
  o: { lives: number; chance: boolean; double: boolean; trio: boolean };
  /** Lives lost so far, by seat: 0 or less. */
  scores: number[];
}
/** Lives left. With a last chance, 0 is still in the game, and less is not. */
export const livesOf = (at: Lives, seat: number): number => at.o.lives + at.scores[seat]!;
export const isIn = (at: Lives, seat: number): boolean => livesOf(at, seat) >= (at.o.chance ? 0 : 1);

/** How many lives each seat loses with these hands. Who is out has none. `knocker` is -1 when nobody knocked. */
export function losses(at: Lives, hands: readonly Card[][], knocker: number): number[] {
  const points = hands.map((hand) => (hand.length ? best(hand, at.o.trio).points : FULL));
  const least = Math.min(...points), alone = points.filter((one) => one === least).length === 1;
  const full = hands.some((hand, seat) => hand.length && points[seat] === FULL);
  // With no knock, a tie of all saves all.
  const same = knocker < 0 && hands.every((hand, seat) => !hand.length || points[seat] === least);
  return points.map((mine, seat) => {
    let lost = 0;
    if (full) lost = mine === FULL ? 0 : 1;
    else if (mine === least && !same) lost = seat !== knocker ? 1 : !alone ? 0 : at.o.double ? 2 : 1;
    // Nobody loses more than it has.
    return Math.min(lost, livesOf(at, seat) + (at.o.chance ? 1 : 0));
  });
}
