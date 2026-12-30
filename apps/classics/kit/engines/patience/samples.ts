// Every game of the family in a few values, for the tests to play. A place to
// look when you make one of them; the game itself keeps its own.
import { building, type Building } from './building.ts';
import { clearing, spread, type Clearing } from './clearing.ts';

const columns = (count: number, how: (n: number) => [cards: number, closed: number]) => Array.from({ length: count }, (_, n) => how(n));
const stairs = columns(7, (n) => [n + 1, n]);
const yukon = columns(7, (n) => (n ? [n + 5, n] : [1, 0]));
const eight = columns(8, (n) => [n < 4 ? 7 : 6, 0]);
const forty = { decks: 2, columns: columns(10, () => [4, 0]), draw: 1, passes: 1 };
const spider = { decks: 2, columns: columns(10, (n) => (n < 4 ? [6, 5] : [5, 4])), build: 'any', run: 'suit', draw: 'row', goal: 'runs' } as const;
const free = { move: 'free', auto: 'safe' } as const;

export const BUILDS: Record<string, Building> = {
  klondike: building({ columns: stairs, empty: 'king', draw: 1, back: true }),
  'klondike, three passes': building({ columns: stairs, empty: 'king', draw: 3, passes: 3 }),
  double: building({ decks: 2, columns: columns(9, (n) => [n + 1, n]), empty: 'king', draw: 1 }),
  yukon: building({ columns: yukon, move: 'group', empty: 'king' }),
  russian: building({ columns: yukon, move: 'group', empty: 'king', build: 'suit' }),
  alaska: building({ columns: yukon, move: 'group', empty: 'king', build: 'suit', both: true }),
  australian: building({ columns: columns(7, () => [4, 0]), move: 'group', empty: 'king', build: 'suit', draw: 1, passes: 1 }),
  freecell: building({ columns: eight, cells: 4, ...free }),
  'baker’s game': building({ columns: eight, cells: 4, ...free, build: 'suit' }),
  'eight off': building({ columns: columns(8, () => [6, 0]), cells: 8, filled: 4, ...free, build: 'suit', empty: 'king' }),
  'sea towers': building({ columns: columns(10, () => [5, 0]), cells: 4, filled: 2, ...free, build: 'suit', empty: 'king' }),
  'spider, one suit': building({ ...spider, suits: 1, full: true }),
  'spider, four suits': building({ ...spider, full: true }),
  spiderette: building({ ...spider, decks: 1, columns: stairs }),
  scorpion: building({ columns: columns(7, (n) => [7, n < 4 ? 3 : 0]), move: 'group', empty: 'king', build: 'suit', draw: 'row', goal: 'runs' }),
  'forty thieves': building({ ...forty, build: 'suit', move: 'one' }),
  josephine: building({ ...forty, build: 'suit' }),
  streets: building({ ...forty, move: 'one' }),
  limited: building({ ...forty, columns: columns(12, () => [3, 0]), build: 'suit', move: 'one' }),
};

/** Rows of a layout: `count` cards beside each other, the first with its middle at `from`, in halves of a card. */
const row = (from: number, count: number) => Array.from({ length: count }, (_, k) => from + 2 * k);
const pyramid = spread(columns(7, (n) => [n, 0]).map(([n]) => row(6 - n, n + 1)));
const peaks = spread([row(3, 1).concat(9, 15), [2, 4, 8, 10, 14, 16], row(1, 9), row(0, 10)], 3);
/** Under each other: each card is covered by the one below it. */
const golf = spread(columns(5, () => [0, 0]).map(() => row(0, 7)));

export const CLEARS: Record<string, Clearing> = {
  pyramid: clearing({ places: pyramid, take: 'pairs', match: 'thirteen', start: 0, all: true }),
  'pyramid, the drawn card beside the waste': clearing({ places: pyramid, take: 'pairs', match: 'thirteen', start: 0, hold: true, passes: 3, cells: 1, all: true }),
  'pyramid, relaxed, a cell': clearing({ places: pyramid, take: 'pairs', match: 'thirteen', start: 0, cells: 1, passes: 3 }),
  'pyramid, neighbours': clearing({ places: pyramid, take: 'pairs', wrap: true, start: 0, passes: 0 }),
  tripeaks: clearing({ places: peaks, wrap: true, streaks: true }),
  'tripeaks, jokers': clearing({ places: peaks, wrap: true, streaks: true, jokers: 2 }),
  'tripeaks, a short stock, points': clearing({ places: peaks, streaks: true, stock: 12, top: 15, cost: 5 }),
  golf: clearing({ places: golf }),
  'golf, strict, a cell': clearing({ places: golf, kings: true, cells: 1 }),
};
