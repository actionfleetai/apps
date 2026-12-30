// Pyramid: 28 cards in seven rows, taken two by two. All of it is values for
// the engine.
import { choice, flag } from '../../kit/rules/index.ts';
import { clearing, CLEARING, spread, type Board, type Clearing } from '../../kit/engines/patience/clearing.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { known } from './deals.ts';

const options = {
  match: choice('A pair', [['thirteen', 'Makes 13'], ['next', 'Neighbours']], 'thirteen', 'Two cards that add up to thirteen, and kings alone. Or two next to each other in rank, ace and king too.'),
  passes: choice('Through the stock', [[0, 'No limit'], [3, 'Three times'], [1, 'Once']], 0),
  relaxed: flag('Only the pyramid', false, 'Won as soon as the pyramid is gone, whatever is left of the stock.'),
  cells: choice('Spare cells', [[0, 'None'], [1, 'One'], [2, 'Two']], 0, 'Each holds one card, put aside until it finds its partner.'),
  winnable,
};

/** Row `y` has one card more than the one above it, half a card further out. */
const places = spread(Array.from({ length: 7 }, (_, y) => Array.from({ length: y + 1 }, (_, k) => 6 - y + 2 * k)));

export const rules: Patience<typeof options, Clearing, Board> = {
  kind: CLEARING,
  options,
  how: ({ match, passes, relaxed, cells }) => clearing({ places, take: 'pairs', match, wrap: true, start: 0, hold: true, passes, cells, all: !relaxed }),
  // What is won in three times through is won without a limit, and what is won with no spare cell, or with every card gone, is won with less strict rules too.
  known: ({ match, passes, cells }) => known[`${match}-${passes || 3}-${passes === 1 && match === 'thirteen' && cells ? 1 : 0}`],
  guesses: true,
  daily: { options: { passes: 3, winnable: true }, best: 'fastest' },
};
export const game = patience(rules);
