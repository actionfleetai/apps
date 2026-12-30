// TriPeaks: clear the peaks card by card onto the waste, one up or one down.
// A row of cards without a draw is worth more with each. All of it is values
// for the engine; the layouts are rows of numbers.
import { choice, flag } from '../../kit/rules/index.ts';
import { clearing, CLEARING, spread, type Board, type Clearing, type Place } from '../../kit/engines/patience/clearing.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { known } from './deals.ts';

const options = {
  layout: choice('Layout', [['peaks', 'Three peaks'], ['great', 'Great peak'], ['towers', 'Two towers'], ['garden', 'Garden'], ['hills', 'Three hills']], 'peaks', 'The garden is seven flowers, every card face up. The hills are low and quick.'),
  wrap: flag('Ace and king join', true, 'A king goes on an ace, and an ace on a king.'),
  jokers: choice('Jokers', [[0, 'None'], [1, 'One'], [2, 'Two']], 0, 'A joker goes on any card, and any card goes on a joker.'),
  cost: choice('A draw', [[0, 'Is free'], [5, 'Costs 5 points']], 0),
  winnable,
};

/** `count` cards beside each other, the first with its middle at `from`, in halves of a card. */
const row = (from: number, count: number): number[] => Array.from({ length: count }, (_, k) => from + 2 * k);

/** The layouts, from the top row down. `stock` is given where the rest of the pack would be too many cards. */
const LAYOUTS: Record<string, { places: Place[]; stock?: number; wild?: boolean }> = {
  peaks: { places: spread([[3, 9, 15], [2, 4, 8, 10, 14, 16], row(1, 9), row(0, 10)], 3) },
  great: { places: spread([[7], [6, 8], [5, 7, 9], row(4, 4), row(3, 5), row(0, 8)], 5) },
  towers: { places: spread([[2, 10], [1, 3, 9, 11], [0, 2, 4, 8, 10, 12], [1, 3, 9, 11], row(0, 7)], 4) },
  // A flower is a bud under two petals, and a leaf on both. The rows of flowers reach into one another.
  garden: { places: spread([[4, 10], [3, 5, 9, 11], [1, 4, 7, 10, 13], [0, 2, 6, 8, 12, 14], [1, 4, 7, 10, 13], [3, 5, 9, 11], [4, 10]]) },
  hills: { places: spread([[2, 6, 10], row(1, 6), row(0, 7)], 2), stock: 16, wild: true },
};

export const rules: Patience<typeof options, Clearing, Board> = {
  kind: CLEARING,
  options,
  how: ({ layout, wrap, jokers, cost }) => clearing({ ...LAYOUTS[layout]!, wrap, jokers, cost, streaks: true, top: 15 }),
  known: ({ layout, jokers }) => known[`${layout}-${jokers}`],
  points: (board) => board.points,
  daily: { options: { winnable: true }, best: 'highest' },
};
export const game = patience(rules);
