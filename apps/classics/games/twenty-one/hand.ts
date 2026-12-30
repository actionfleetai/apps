// What a hand of cards counts, and what its player may do with it. The rules,
// the computer player and the page all count by this.
import { div, rank, type Card, type Values } from '../../kit/rules/index.ts';
import type { options, Player } from './rules.ts';

/** Points on a hand. Even, so that three to two and half of one come out whole. */
export const STAKES = [4, 10, 20];
export const START = 100;

export type O = Values<typeof options>;

/** Points that are not on the table, be it as a stake or as insurance. */
export const free = ({ score, safe, hands }: Player): number => hands.reduce((left, hand) => left - hand.stake, score - (safe ?? 0));

export const pip = (card: Card): number => Math.min(10, rank(card) + 1);

/** A hand in numbers. `hard` counts every ace as 1; a soft hand counts one of them as 11. */
export interface Sum {
  hard: number;
  ace: boolean;
  size: number;
}
export const sumOf = (cards: readonly Card[]): Sum => ({ hard: cards.reduce((all, card) => all + pip(card), 0), ace: cards.some((card) => pip(card) === 1), size: cards.length });
export const isSoft = ({ hard, ace }: Sum): boolean => ace && hard <= 11;
export const total = (sum: Sum): number => sum.hard + (isSoft(sum) ? 10 : 0);
export const plus = (sum: Sum, value: number): Sum => ({ hard: sum.hard + value, ace: sum.ace || value === 1, size: sum.size + 1 });
/** An ace and a ten, jack, queen or king. After a split it is only 21. */
export const isNatural = (cards: readonly Card[]): boolean => cards.length === 2 && total(sumOf(cards)) === 21;
export const isTrick = (o: O, sum: Sum): boolean => o.five && sum.size >= 5 && total(sum) <= 21;

/** Nothing is left to decide: over, 21, or five cards where that is a trick. */
export const isDone = (o: O, sum: Sum): boolean => sum.hard > 21 || isTrick(o, sum) || (total(sum) === 21 && !(o.five && isSoft(sum)));
export const mayStand = (o: O, sum: Sum): boolean => total(sum) >= o.least;
/** Whether more may be put in for a card; `hit` says that a card was taken without. */
export function mayDouble(o: O, sum: Sum, hit: boolean): boolean {
  if (o.count === 'wins' || o.double === 'off') return false;
  // With four cards that cannot go over the fifth makes a trick for certain, and that is not for sale.
  if (o.double === 'buy') return !hit && sum.size <= 4 && !(o.five && sum.size === 4 && sum.hard <= 11);
  return sum.size === 2 && (o.double === 'any' || (total(sum) >= 9 && total(sum) <= 11));
}
export const dealerDraws = (o: O, sum: Sum): boolean => !isTrick(o, sum) && (total(sum) < 17 || (total(sum) === 17 && isSoft(sum) && o.soft === 'hit'));
/** What a natural wins with this stake. Stakes are even, so three to two comes out whole. */
export const forNatural = (o: O, stake: number): number => (o.natural === 'two' ? stake * 2 : o.natural === 'three' ? div(stake * 3, 2) : stake);
