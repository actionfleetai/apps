// Number link: join each pair of equal marks with a line. Lines run from cell
// to cell, never through a mark, never across each other, and in the classic
// every cell is used. Puzzles are made in weave.ts and reasoned out in logic.ts.
import { choice, defineGame, div, flag, puzzleGame, refuse, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { draw, joined, type Pieces } from './lines.ts';
import { answers } from './logic.ts';
import { make, type Level } from './weave.ts';

const options = {
  board: choice('Board', [['5', '5 × 5'], ['6', '6 × 6'], ['7', '7 × 7'], ['8', '8 × 8'], ['9', '9 × 9'], ['10', '10 × 10'], ['7x10', '7 × 10']], '8', 'Columns by rows. 7 × 10 fills a phone.'),
  level: choice<Level>('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'medium', 'Harder puzzles have fewer lines, and longer ones.'),
  fill: flag('Use every cell', true, 'Off: joining every pair is enough, and a few cells stay empty.'),
};
type O = Values<typeof options>;

export interface Board {
  cols: number;
  rows: number;
  fill: boolean;
  /** The two cells of each pair. Pair 0 is marked 1. */
  ends: number[][];
  lines: Pieces[];
  answer: number[][];
  /** Lines drawn by a hint. */
  hints: number;
}
export type Action =
  /** The cells from a mark to where the line now ends, one step at a time. The mark alone: the line is pulled back in. */
  | { do: 'draw'; path: number[]; hint?: boolean }
  /** Takes away what is drawn for a pair. */
  | { do: 'clear'; pair: number }
  | { do: 'wipe' };
export interface Sheet extends Omit<Board, 'answer'> {
  /** Cells that no line and no mark is in. */
  empty: number;
}

const joinedOf = ({ lines, ends }: Pick<Board, 'lines' | 'ends'>): number => lines.filter((pieces, pair) => joined(pieces, ends[pair])).length;
const emptyOf = ({ cols, rows, lines, ends }: Board): number => cols * rows - new Set([...ends.flat(), ...lines.flat(2)]).size;
const solved = (board: Board): boolean => joinedOf(board) === board.ends.length && (!board.fill || emptyOf(board) === 0);

/** Why this is no line, or null. */
function wrong({ cols, rows, ends }: Board, path: unknown): Refusal | null {
  const size = cols * rows;
  if (!Array.isArray(path) || path.length < 1 || path.length > size || path.some((at) => !Number.isInteger(at) || at < 0 || at >= size)) return refuse('line', 'A line goes from cell to cell on the board.');
  const pair = ends.findIndex((two) => two.includes(path[0]));
  if (pair < 0) return refuse('start', 'A line begins at a mark.');
  if (new Set(path).size !== path.length) return refuse('twice', 'A line passes each cell once.');
  for (let n = 1; n < path.length; n++) {
    const [one, next] = [path[n - 1] as number, path[n] as number];
    const step = Math.abs(one - next);
    if (step !== cols && !(step === 1 && div(one, cols) === div(next, cols))) return refuse('step', 'A line goes up, down, left or right.');
    if (ends.some((two) => two.includes(next)) && !(n === path.length - 1 && ends[pair].includes(next))) return refuse('mark', 'A line cannot pass through a mark.');
  }
  return null;
}

const link: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  check: ({ board, level }) => (board === '5' && level === 'hard' ? 'A 5 × 5 is easy or medium.' : null),

  make({ board, level, fill }: O, rng) {
    const [cols, rows = cols] = board.split('x').map(Number);
    const { marks, answer } = make(cols, rows, fill, level, rng);
    return { ...marks, lines: marks.ends.map(() => []), answer, hints: 0 };
  },

  act(board, action, ctx): void | Refusal {
    const { ends, lines } = board;
    if (action.do === 'wipe') {
      if (!lines.some((pieces) => pieces.length)) return refuse('empty', 'There are no lines yet.');
      board.lines = ends.map(() => []);
      return ctx.note('fade');
    }
    if (action.do === 'clear') {
      const { pair } = action;
      if (!Number.isInteger(pair) || !ends[pair]) return refuse('pair', 'There is no such pair.');
      if (!lines[pair].length) return refuse('empty', 'There is no line at that mark yet.');
      lines[pair] = [];
      return ctx.note('fade', { pair });
    }
    if (action.do !== 'draw') return refuse('action', 'That is not something to do here.');
    const no = wrong(board, action.path);
    if (no) return no;

    const { path } = action;
    if (path.length === 1 && !lines.flat().some((piece) => piece.includes(path[0]))) return refuse('empty', 'There is no line at that mark yet.');
    const { lines: drawn, pair, crossed } = draw(lines, ends, path);
    board.lines = drawn;
    if (action.hint === true) board.hints++;
    if (crossed.length) ctx.note('capture', { pairs: crossed });
    if (path.length === 1) ctx.note('fade', { pair });
    else if (joined(drawn[pair], ends[pair])) ctx.note('place', { pair, ...(action.hint === true && { hint: true }) });
    else ctx.note('mark', { pair });
  },
  // Every way to draw a line: far too many to list.
  actions: () => null,
  state: (board) => (solved(board) ? 'solved' : null),

  view: ({ answer: _, ...board }) => ({ ...board, empty: emptyOf(board as Board) }),
  progress: (board) => ({ done: joinedOf(board), of: board.ends.length }),

  /** Finds the answer from the marks, as a player would, and draws the plainest line that is not right yet. */
  next({ cols, rows, fill, ends, lines }: Sheet): Action | null {
    const { found, order } = answers({ cols, rows, fill, ends });
    const right = (pair: number) => {
      const line = lines[pair][0] ?? [];
      const drawn = line[0] === ends[pair][0] ? line : [...line].reverse();
      return drawn.length === found[0][pair].length && drawn.every((at, n) => at === found[0][pair][n]);
    };
    const pair = order.find((n) => !right(n));
    return pair === undefined ? null : { do: 'draw', path: found[0][pair] };
  },

  say({ ends }, action) {
    if (action.do === 'draw') return `line ${ends.findIndex((two) => two.includes(action.path[0])) + 1}`;
    return action.do === 'clear' ? `line ${action.pair + 1} cleared` : 'all cleared';
  },
  daily: { options: { board: '9' }, best: 'fastest' },
};

export const game = defineGame({
  ...puzzleGame(link),
  /** By the cell, for long lines take longer to see; more to look at on a large board; never quite even, nor the same for two at one table. */
  pace(state, seat, level) {
    const board = state.boards[state.shared ? 0 : seat];
    const cells = board.cols * board.rows;
    const each = [2600, 1000, 600][level - 1];
    return div(div(each * cells * (cells + 60), board.ends.length * 120) * (70 + ((joinedOf(board) * 37 + board.ends[0][0] + seat * 23) % 61)), 100);
  },
});
