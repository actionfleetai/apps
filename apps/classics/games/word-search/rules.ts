// Word search: words hidden in a grid of letters, each in a straight line.
// Making the grid is in lay.ts; here is what a player may do and see.
import { choice, defineGame, div, flag, gridOf, puzzleGame, refuse, type Boards, type Game, type Puzzle, type PuzzleView, type Refusal, type Values } from '../../kit/rules/index.ts';
import { CATEGORIES, QUOTES, wordsIn } from '../../kit/words/index.ts';
import { colsOf, lay, lineOf, mostWords, readAll, type Directions, type Laid } from './lay.ts';

const options = {
  size: choice('Grid', [[8, '6 × 8'], [10, '8 × 10'], [12, '10 × 12'], [14, '12 × 14']], 12),
  directions: choice<Directions>('Directions', [['straight', 'Across, down'], ['slant', 'Slanting too'], ['all', 'Backwards too']], 'slant', 'Which ways the words may run.'),
  words: choice('Words', [[6, '6'], [8, '8'], [10, '10'], [12, '12'], [15, '15'], [18, '18']], 12),
  category: choice<string>('About', [['any', 'A surprise'], ...CATEGORIES.map(({ id, name }) => [id, name] as const)], 'any', 'What the words have to do with each other.'),
  list: choice<List>('The list', [['words', 'Words'], ['first', 'First letters'], ['lengths', 'Only lengths']], 'words', 'How much it tells of the words that are not found yet.'),
  saying: flag('A saying', false, 'The letters left over spell a saying, row by row.'),
};
type O = Values<typeof options>;
export type List = 'words' | 'first' | 'lengths';

/** A sweep, from either end of a word to the other. */
export interface Sweep {
  from: number;
  to: number;
}
interface Board extends Laid {
  list: List;
  /** Which words are found, the first first, and by which seat. */
  found: { word: number; seat: number }[];
}
/** A word on the list, as far as it may be known. */
export interface Clue {
  length: number;
  /** Its first letter, or ''. */
  first: string;
  /** The word itself, or '' while it is hidden. */
  word: string;
}
export interface Line extends Sweep {
  /** Its place on the list. */
  clue: number;
}
/** A grid and its list, as a player may see them. */
export interface Seen {
  cols: number;
  rows: number;
  letters: string;
  /** What the words are about: one of the kit's categories. */
  category: string;
  about: string;
  clues: Clue[];
  found: (Line & { seat: number })[];
  /** Once it is over for everyone: where the others were. */
  missed: Line[];
  /** The same: what the letters left over spell. */
  saying: { text: string; by: string } | null;
}

const gridFor = ({ cols, rows }: { cols: number; rows: number }) => gridOf(cols, rows);
const readAs = (board: { cols: number; rows: number; letters: string }, { from, to }: Sweep): string => (lineOf(gridFor(board), from, to) ?? []).map((cell) => board.letters[cell]).join('');
const wordAt = ({ lines }: Board, { from, to }: Sweep): number => lines.findIndex(([a, b]) => (a === from && b === to) || (a === to && b === from));

/** The order of the list. Hidden words are in one that tells nothing more: the order they were drawn in, by length. */
function listed({ words, list }: Board): number[] {
  const order = words.map((_, n) => n);
  if (list === 'words') return order.sort((a, b) => (words[a]! < words[b]! ? -1 : 1));
  return order.sort((a, b) => words[a]!.length - words[b]!.length || (list === 'first' ? words[a]!.charCodeAt(0) - words[b]!.charCodeAt(0) : 0) || a - b);
}

const puzzle: Puzzle<typeof options, Board, Sweep, Seen> = {
  options,
  check: ({ size, words, saying }: O) =>
    words > mostWords(size) ? `A ${colsOf(size)} × ${size} grid holds ${mostWords(size)} words at most.`
    // More letters are left over in the largest than most sayings have, and fewer in the smallest.
    : saying && (size === 8 || size === 14) ? 'A saying fits a grid of 8 × 10 or 10 × 12.'
    // Six leave so many letters over that now and then no saying is long enough.
    : saying && size === 12 && words === 6 ? 'A saying in a 10 × 12 grid takes eight words or more.'
    : null,
  make: (o, rng) => ({ ...lay(o, rng), list: o.list, found: [] }),

  act(board, { from, to }, ctx, seat = 0): void | Refusal {
    for (const cell of [from, to]) if (!Number.isInteger(cell) || cell < 0 || cell >= board.letters.length) return refuse('cell', 'There is no such letter.');
    if (!lineOf(gridFor(board), from, to)) return refuse('line', 'Mark letters in a straight line.');
    const word = wordAt(board, { from, to });
    if (word < 0) return refuse('word', `“${readAs(board, { from, to }).toUpperCase()}” is not on the list.`);
    if (board.found.some((one) => one.word === word)) return refuse('again', `“${board.words[word]!.toUpperCase()}” is marked already.`);
    board.found.push({ word, seat });
    ctx.note('score', { seat });
  },
  // Listing them would show everyone where the words are.
  actions: () => null,
  state: (board) => (board.found.length === board.words.length ? 'solved' : null),

  view(board, over = false) {
    const { cols, rows, letters, words, lines, category, list, found, saying } = board;
    const order = listed(board);
    const line = (word: number): Line => ({ from: lines[word]![0], to: lines[word]![1], clue: order.indexOf(word) });
    const known = (word: number) => over || list === 'words' || found.some((one) => one.word === word);
    const quote = over && saying >= 0 ? QUOTES[saying]! : null;
    return {
      cols, rows, letters, category,
      about: CATEGORIES.find((one) => one.id === category)!.name,
      clues: order.map((n) => ({ length: words[n]!.length, first: list === 'lengths' && !known(n) ? '' : words[n]![0]!, word: known(n) ? words[n]! : '' })),
      found: found.map(({ word, seat }) => ({ ...line(word), seat })),
      missed: over ? words.flatMap((_, word) => (found.some((one) => one.word === word) ? [] : [line(word)])) : [],
      saying: quote && { text: quote.text, by: quote.by },
    };
  },
  progress: (board) => ({ done: board.found.length, of: board.words.length }),

  /** Reads the grid as a player would, with nothing but the list. A hidden list it fills with the words it knows. */
  next(view, { level, rng }) {
    const grid = gridFor(view);
    const open = view.clues.filter((_, clue) => !view.found.some((one) => one.clue === clue));
    const shown = open.every((clue) => clue.word);
    const read = readAll(grid, view.letters, shown ? open.map((clue) => clue.word) : wordsIn(CATEGORIES.find((one) => one.id === view.category)!));
    const can = shown ? read : read.filter(({ word, cells }) =>
      open.some((clue) => clue.length === word.length && (!clue.first || clue.first === word[0]))
      && !view.found.some(({ from, to }) => cells.every((cell) => lineOf(grid, from, to)!.includes(cell)))
      // A short word inside a longer one is only a part of it.
      && !read.some((other) => other.cells.length > cells.length && cells.every((cell) => other.cells.includes(cell))));
    // An easy player sees first what runs across, then what runs down, as a child does.
    const plain = level > 1 ? [] : [1, view.cols].map((step) => can.filter(({ cells }) => cells[1]! - cells[0]! === step)).filter((some) => some.length);
    const all = plain[0] ?? can;
    if (!all.length) return null;
    const { cells } = rng.pick(all);
    return { from: cells[0]!, to: cells.at(-1)! };
  },

  say: (board, sweep) => readAs(board, sweep).toUpperCase(),
  // A word once seen cannot be unseen.
  undo: false,
  daily: { best: 'fastest' },
};

const base = puzzleGame(puzzle);
/** The kit's two ways to play with others, and a third. */
const all = {
  ...options,
  way: choice('Play', [['race', 'Race'], ['together', 'Together'], ['claim', 'Claim']], 'race', 'With others: each on their own grid, all on one, or on one where each word is its finder’s.'),
};
export interface State extends Boards<Board> {
  /** Each word belongs to who marks it. */
  claim: boolean;
}
export type View = PuzzleView<Seen>;

export const game = defineGame<typeof all, State, Sweep, View>({
  ...(base as unknown as Game<typeof all, State, Sweep, View>),
  options: all,
  // Nobody can claim words from themselves.
  seats: (o) => (o.way === 'claim' ? [2, 4] : [1, 4]),
  setup(o, seats, ctx) {
    const claim = o.way === 'claim';
    return { ...base.setup({ ...o, way: claim || o.way === 'together' ? 'together' : 'race' }, seats, ctx), claim };
  },
  over(state) {
    if (!base.over(state)) return null;
    if (!state.claim) return { winners: state.shared ? [...state.done] : [state.done[0]!], reason: state.shared ? 'Every word is found' : 'First to find every word' };
    const scores = Array.from({ length: state.seats }, (_, seat) => state.boards[0]!.found.filter((one) => one.seat === seat).length);
    const most = Math.max(...scores);
    const winners = scores.flatMap((score, seat) => (score === most ? [seat] : []));
    return winners.length === state.seats ? { winners: [], reason: 'Everyone found as many words', scores } : { winners, reason: winners.length > 1 ? `${most} words each` : `${most} of ${state.boards[0]!.words.length} words`, scores };
  },
  // Alone, the list of moves would only say again what the list of words shows.
  say: (before, seat, move) => (before.seats > 1 ? base.say(before, seat, move) : ''),
  /** Some words jump out and some take a while. The last few take longest, for a person too. */
  pace(state, seat, level) {
    const { found, words, letters, list } = state.boards[state.shared ? 0 : seat]!;
    const seconds = [15, 8, 4][level - 1]!;
    const left = words.length - found.length;
    const luck = 60 + ((found.length * 47 + seat * 31 + letters.charCodeAt(found.length) * 13) % 81);
    return div(seconds * 10 * luck * (60 + div(letters.length, 3) + div(90, left)) * (list === 'words' ? 2 : 3), 200);
  },
});
