// Yukon and its relatives Russian, Australian, Alaska and Scorpion: patiences
// where any open card moves with all that lies on it. All of it is values for
// the engine.
import { choice, flag } from '../../kit/rules/index.ts';
import { BUILDING, building, type Board, type Building } from '../../kit/engines/patience/building.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { known } from './deals.ts';

const options = {
  layout: choice('Deal', [['all', 'No stock'], ['stock', 'With a stock'], ['scorpion', 'Scorpion']], 'all', 'No stock: every card is in the columns. With a stock: four open cards in each column, the rest drawn one by one. Scorpion: seven in each, three dealt later, and whole suits are built in the columns.'),
  build: choice('Build in', [['colours', 'Red and black'], ['suit', 'One suit']], 'colours'),
  both: flag('Up as well', false, 'A card also goes on one that is next below it, not only on the next above.'),
  empty: choice('Empty columns', [['king', 'Kings only'], ['any', 'Any card']], 'king'),
  open: flag('All face up', false, 'No card in the columns is hidden.'),
  passes: choice('Through the stock', [[1, 'Once'], [2, 'Twice'], [0, 'No limit']], 1, 'Where there is a stock to draw from.'),
  back: flag('Back from home', true, 'The top card of a foundation may be played to a column again.'),
  auto: choice('Cards go home', [['off', 'By hand'], ['end', 'To finish'], ['safe', 'When safe']], 'end', 'By themselves only when the rest is certain, or as soon as nothing can need them.'),
  winnable,
};

/** By deal: how many cards each of the seven columns has, and how many lie face down. */
const COLUMNS = {
  all: Array.from({ length: 7 }, (_, n) => (n ? ([n + 5, n] as const) : ([1, 0] as const))),
  stock: Array.from({ length: 7 }, () => [4, 0] as const),
  scorpion: Array.from({ length: 7 }, (_, n) => [7, n < 4 ? 3 : 0] as const),
};

export const rules: Patience<typeof options, Building, Board> = {
  kind: BUILDING,
  options,
  check: ({ layout, build, both }) => (layout === 'scorpion' && (build !== 'suit' || both) ? 'In Scorpion the columns are built down in one suit.' : null),
  how: ({ layout, build, both, empty, open, passes, back, auto }) =>
    building({
      columns: COLUMNS[layout].map(([cards, closed]) => [cards, open ? 0 : closed]),
      move: 'group', build, both, empty, auto,
      // A suit that went off as a whole stays off.
      ...(layout === 'scorpion' ? { draw: 'row' as const, goal: 'runs' as const } : { back }),
      ...(layout === 'stock' && { draw: 1, passes }),
    }),
  // What is won with kings only, once through the stock and without a card from
  // home, is won with less strict rules too.
  known: ({ layout, build, both }) => known[`${layout}-${build}${both && layout === 'all' && build === 'suit' ? '-both' : ''}`],
  // One card at a time, once: a wrong step costs the game.
  weighs: ({ layout }) => layout === 'stock',
  daily: { options: { winnable: true }, best: 'fastest' },
};
const played = patience(rules);
export const game: typeof played = {
  ...played,
  // Even at random much goes home here, so an easy computer player looks away more often than in other patiences.
  bot: (view, ask) => (ask.level === 1 && ask.rng.chance(3, 5) && !ask.moves!.some((move) => 'give' in move) ? ask.rng.pick(ask.moves!) : played.bot(view, ask)),
};
