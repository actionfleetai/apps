// Spider and Spiderette: columns that build down in any suit, runs that move
// and go off only in one. All of it is values for the engine.
import { choice, flag } from '../../kit/rules/index.ts';
import { BUILDING, building, type Board, type Building } from '../../kit/engines/patience/building.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { known } from './deals.ts';

const options = {
  suits: choice('Suits', [[1, 'One'], [2, 'Two'], [4, 'Four']], 1, 'With fewer suits there are as many cards, and more of them go together.'),
  layout: choice('Layout', [['spider', 'Spider'], ['spiderette', 'Spiderette']], 'spider', 'Spider has two packs and ten columns, Spiderette one pack and seven, and its last row has only three cards.'),
  gaps: flag('Deal over gaps', false, 'A row may be dealt while a column is empty.'),
  open: flag('All face up', false, 'No card in the columns is hidden. Those in the stock are.'),
  winnable,
};

/** By layout: how many cards each column has, and how many lie face down. */
const COLUMNS = {
  spider: Array.from({ length: 10 }, (_, n) => (n < 4 ? ([6, 5] as const) : ([5, 4] as const))),
  spiderette: Array.from({ length: 7 }, (_, n) => [n + 1, n] as const),
};

export const rules: Patience<typeof options, Building, Board> = {
  kind: BUILDING,
  options,
  how: ({ suits, layout, gaps, open }) =>
    building({
      decks: layout === 'spider' ? 2 : 1, suits,
      columns: COLUMNS[layout].map(([cards, closed]) => [cards, open ? 0 : closed]),
      build: 'any', run: 'suit', shift: true, draw: 'row', full: gaps ? false : 'able', goal: 'runs',
    }),
  // What is won without a row over a gap is won with it too, and so is what is won with cards face down.
  known: ({ suits, layout }) => known[`${layout}-${suits}`],
  plans: 100,
  daily: { options: { suits: 2 }, best: 'fastest' },
};
export const game = patience(rules);
