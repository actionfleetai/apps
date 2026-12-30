// What a meld is in this game, and what cards count. The page uses it too, so it
// stands apart from the rules.
import type { Laid } from '../../kit/engines/melds/hand.ts';
import { cardLaw, type Law } from '../../kit/engines/melds/sets.ts';
import { isJoker, rank } from '../../kit/rules/cards.ts';

export interface LawOptions {
  points: 'left' | 'laid';
  aces: 'low' | 'high' | 'both';
  jokers: number;
}
/** Whether it takes a second pack: with one, too few cards would be left to draw. With points for melds, five players have two. */
export const packs = ({ jokers, points }: LawOptions, dealt: number): number => (52 + jokers - dealt < (points === 'laid' ? 20 : 12) ? 2 : 1);

export const lawOf = (o: LawOptions, twins: boolean): Law =>
  cardLaw({ aces: o.aces, twins, worth: (card) => (isJoker(card) ? 15 : rank(card) === 0 ? (o.aces === 'low' ? 1 : 15) : Math.min(rank(card) + 1, 10)) });

/** What each seat has on the table so far. An ace before a two counts 1; a joker there is still a joker. */
export function laidBy(table: Laid[], seats: number, { wild, worth }: Law): number[] {
  const sums: number[] = Array(seats).fill(0);
  for (const meld of table) meld.cards.forEach((card, n) => (sums[meld.by[n]!]! += meld.kind === 'run' && meld.low + n === 0 && !wild(card) ? 1 : worth(card)));
  return sums;
}
