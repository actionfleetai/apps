// FreeCell, and the patiences that share its table: Baker's Game, Eight Off
// and Sea Towers. All of it is values for the engine, and one deal of its own.
import { choice, flag, KING, rank } from '../../kit/rules/index.ts';
import { BUILDING, building, type Board, type Building } from '../../kit/engines/patience/building.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { knownFor } from './deals.ts';

const options = {
  cells: choice('Free cells', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [8, '8']], 4),
  columns: choice('Columns', [[8, '8'], [10, '10']], 8),
  filled: flag('Cards in the cells', false, 'All columns get the same number of cards, and the last few cards go to the free cells.'),
  build: choice('Build down in', [['colours', 'Red and black'], ['suit', 'One suit']], 'colours'),
  empty: choice('Empty columns', [['any', 'Any card'], ['king', 'Kings only']], 'any'),
  low: flag('Kings low', false, 'Kings begin at the bottom of their columns, in nobody’s way.'),
  auto: choice('Cards go home', [['off', 'By hand'], ['end', 'To finish'], ['safe', 'When safe']], 'safe', 'By themselves only when the rest is certain, or as soon as nothing can need them.'),
  winnable,
};

export const rules: Patience<typeof options, Building, Board> = {
  kind: BUILDING,
  options,
  check: ({ cells, columns, filled }) => (filled && 52 % columns > cells ? 'The last cards need more free cells than that.' : null),
  how: ({ cells, columns, filled, build, empty, auto }) => {
    const over = 52 % columns;
    const each = (52 - over) / columns;
    return building({ columns: Array.from({ length: columns }, (_, n) => [each + (!filled && n < over ? 1 : 0), 0]), cells, filled: filled ? over : 0, move: 'free', build, empty, auto });
  },
  dealt(board, { low }) {
    if (low) board.columns = board.columns.map((column) => [...column.filter((card) => rank(card) === KING), ...column.filter((card) => rank(card) !== KING)]);
  },
  known: knownFor,
  open: true,
  daily: { options: { winnable: true }, best: 'fastest' },
};
export const game = patience(rules);
