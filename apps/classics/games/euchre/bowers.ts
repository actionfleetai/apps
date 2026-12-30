// What the cards count as once a suit is trump. The rules and the view both ask.
import { high, isJoker, JACK, rank, suit, type Card } from '../../kit/rules/cards.ts';

/** The other suit of the same colour. */
export const twin = (trump: number): number => 3 - trump;
/** The jack of the other suit of the same colour: the left bower, which is a trump. */
export const isLeft = (card: Card, trump: number): boolean => trump >= 0 && !isJoker(card) && rank(card) === JACK && suit(card) === twin(trump);
/** A trump that does not look it: the left bower, or the joker. */
export const inDisguise = (card: Card, trump: number): boolean => trump >= 0 && (isJoker(card) || isLeft(card, trump));
export const suitAs = (card: Card, trump: number): number => (inDisguise(card, trump) ? trump : suit(card));
/** Joker, right bower, left bower, then ace, king, queen and down. */
export const powerAs = (card: Card, trump: number): number => (isJoker(card) ? 30 : isLeft(card, trump) ? 20 : rank(card) === JACK && suit(card) === trump ? 21 : high(card));
