// The order of the cards and what they count: the rules, the computer player
// and the page all go by it.
import { ACE, JACK, KING, QUEEN, rank, type Card } from '../../kit/rules/cards.ts';

/** Best first: J 9 A 10 K Q 8 7. */
export const ORDER = [JACK, 8, ACE, 9, KING, QUEEN, 7, 6];
const COUNTS = [3, 2, 1, 1];

/** 8 for a jack, down to 1 for a seven. */
export const power = (card: Card): number => 8 - ORDER.indexOf(rank(card));
export const points = (card: Card): number => COUNTS[ORDER.indexOf(rank(card))] ?? 0;
/** What all cards count, with or without the point for the last trick. */
export const inAll = (o: { last: boolean }): number => (o.last ? 29 : 28);

/** The lowest bid. */
export const LEAST = 16;
/** No trump: not chosen yet, or none in this hand. */
export const NONE = -1;
/** The trump is chosen, and this seat may not know it. */
export const HIDDEN = -2;
