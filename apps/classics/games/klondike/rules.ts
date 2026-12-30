// Klondike, and the patiences that share its table: Yukon, without a stock,
// and Double Klondike, with two packs. All of it is values for the engine.
import { choice, flag } from '../../kit/rules/index.ts';
import { BUILDING, building, type Board, type Building } from '../../kit/engines/patience/building.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { known } from './deals.ts';

const options = {
  layout: choice('Layout', [['klondike', 'Klondike'], ['yukon', 'Yukon'], ['double', 'Double']], 'klondike', 'Yukon has no stock, and any open card moves with all that lies on it. Double has two packs and nine columns.'),
  draw: choice('Draw', [[1, 'One'], [3, 'Three']], 1, 'Cards from the stock at a time. Only the top one can be played.'),
  passes: choice('Through the stock', [[0, 'No limit'], [3, 'Three times'], [1, 'Once']], 0),
  empty: choice('Empty columns', [['king', 'Kings only'], ['any', 'Any card']], 'king'),
  open: flag('All face up', false, 'No card in the columns is hidden.'),
  back: flag('Back from home', true, 'The top card of a foundation may be played to a column again.'),
  auto: choice('Cards go home', [['off', 'By hand'], ['end', 'To finish'], ['safe', 'When safe']], 'end', 'By themselves only when the rest is certain, or as soon as nothing can need them.'),
  winnable,
};

/** By layout: how many cards each column has, and how many lie face down. */
const COLUMNS = {
  klondike: Array.from({ length: 7 }, (_, n) => [n + 1, n] as const),
  yukon: Array.from({ length: 7 }, (_, n) => (n ? ([n + 5, n] as const) : ([1, 0] as const))),
  double: Array.from({ length: 9 }, (_, n) => [n + 1, n] as const),
};

export const rules: Patience<typeof options, Building, Board> = {
  kind: BUILDING,
  options,
  how: ({ layout, draw, passes, empty, open, back, auto }) =>
    building({
      columns: COLUMNS[layout].map(([cards, closed]) => [cards, open ? 0 : closed]),
      ...(layout === 'double' && { decks: 2 }),
      ...(layout === 'yukon' ? { move: 'group' as const } : { draw, passes }),
      empty, back, auto,
    }),
  // What is won with kings only, and without a card from home, is won with less strict rules too.
  known: ({ layout, draw, passes }) => known[layout === 'yukon' ? 'yukon' : `${layout}-${draw}-${passes}`],
  daily: { options: { winnable: true }, best: 'fastest' },
};
export const game = patience(rules);
