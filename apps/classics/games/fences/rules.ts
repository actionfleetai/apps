// Fences: one closed loop along the lines of the grid, and each number has that
// many of its sides on it. The reasoning is in logic.ts and the making of
// puzzles in make.ts; here is what a player may do.
import { choice, defineGame, div, puzzleGame, refuse, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { LEVEL, remember, type Mistakes } from '../../kit/engines/grids/rules.ts';
import { answerOf, breaks, CROSS, crosses, LINE, plotOf, RANK, show, type Mark, type Plot, type Rule } from './logic.ts';
import { make, shapeOf, type Size } from './make.ts';

const options = {
  size: choice<Size>('Garden', [['5x5', '5 × 5'], ['7x7', '7 × 7'], ['7x10', '7 × 10'], ['10x10', '10 × 10']], '7x7'),
  level: LEVEL,
  mistakes: choice<Mistakes>('Mistakes', [['ask', 'When you ask'], ['show', 'Shown at once'], ['three', 'Three and out']], 'ask', 'A broken rule always shows, such as a number with too many lines.'),
};

export interface Board {
  cols: number;
  rows: number;
  mistakes: Mistakes;
  /** -1 where there is no number. */
  clues: number[];
  /** Of every edge: a line or not. */
  answer: number[];
  marks: number[];
  /** Times that something wrong was drawn. */
  slips: number;
  /** What was wrong when the player last asked. */
  found: number[];
  /** For taking back: edge and mark before each change, two by two. */
  past: number[][];
}
/** Why a hint can be seen now, for the page to show. */
export interface Why {
  rule: Rule | 'wrong';
  cells: number[];
  posts: number[];
}
export type Action =
  /** One edge, or all that a finger was drawn along: 0 clears them. */
  | { do: 'draw'; edges: number[]; mark: Mark; why?: Why }
  /** Crosses wherever plainly nothing can go. */
  | { do: 'fill' }
  | { do: 'check' }
  | { do: 'back' };

export interface Sheet {
  cols: number;
  rows: number;
  mistakes: Mistakes;
  clues: number[];
  marks: number[];
  /** Cells whose number has all its lines. */
  met: number[];
  /** What breaks a rule for all to see. */
  broken: { cells: number[]; posts: number[]; loops: number[] };
  /** Edges known to be wrong. */
  wrong: number[];
  slips: number;
  back: boolean;
  /** Whether `fill` would do something. */
  fill: boolean;
  /** Once it is over for everyone. */
  answer: number[] | null;
}

const MOST_SLIPS = 3;
const plotFor = ({ cols, rows }: { cols: number; rows: number }): Plot => plotOf(cols, rows);
const right = ({ answer }: Board, edge: number, mark: number): boolean => !mark || (mark === LINE) === (answer[edge] === LINE);
const slipped = (board: Board): number[] => board.marks.flatMap((mark, edge) => (right(board, edge, mark) ? [] : [edge]));
const wrong = (board: Board): number[] => (board.mistakes === 'ask' ? board.found : slipped(board));
/** What the player has been told is right: it stays. */
const settled = (board: Board, edge: number): boolean => board.mistakes !== 'ask' && board.marks[edge] !== 0 && right(board, edge, board.marks[edge]!);
const linesRound = (plot: Plot, marks: readonly number[], cell: number): number => plot.sides[cell]!.filter((edge) => marks[edge] === LINE).length;
/** Crosses that `fill` puts. A line known to be wrong does not count. */
const plain = (board: Board): number[] => {
  const known = wrong(board);
  return crosses(plotFor(board), board.clues, board.marks.map((mark, edge) => (known.includes(edge) ? 0 : mark))).filter((edge) => !board.marks[edge]);
};

function change(board: Board, edges: number[], mark: Mark): void {
  remember(board.past, edges.flatMap((edge) => [edge, board.marks[edge]!]));
  for (const edge of edges) board.marks[edge] = mark;
  board.found = board.found.filter((edge) => !edges.includes(edge));
}

const fences: Puzzle<typeof options, Board, Action, Sheet> = {
  options,

  make({ size, level, mistakes }: Values<typeof options>, rng) {
    const [cols, rows] = shapeOf(size);
    const { clues, lines } = make(size, level, rng);
    return { cols, rows, mistakes, clues, answer: lines, marks: lines.map(() => 0), slips: 0, found: [], past: [] };
  },

  act(board, action, ctx): void | Refusal {
    const { marks, mistakes, past } = board;
    if (action.do === 'back') {
      const was = past.pop();
      if (!was) return refuse('back', 'There is nothing to take back.');
      for (let n = 0; n < was.length; n += 2) marks[was[n]!] = was[n + 1]!;
      board.found = board.found.filter((edge) => !was.some((one, n) => n % 2 === 0 && one === edge));
      return ctx.note('undo');
    }
    if (action.do === 'check') {
      if (mistakes !== 'ask') return refuse('check', 'Mistakes show by themselves in this one.');
      board.found = slipped(board);
      return board.found.length ? ctx.note('wrong') : ctx.note('right');
    }
    if (action.do === 'fill') {
      const edges = plain(board);
      if (!edges.length) return refuse('fill', 'Every plain cross is in already.');
      change(board, edges, CROSS);
      return ctx.note('mark', { edges });
    }
    if (action.do !== 'draw') return refuse('action', 'That is not something to do here.');
    const { edges, mark } = action;
    if (mark !== 0 && mark !== LINE && mark !== CROSS) return refuse('mark', 'There are only lines and crosses.');
    if (!Array.isArray(edges) || !edges.length || new Set(edges).size !== edges.length || !edges.every((edge) => Number.isInteger(edge) && edge >= 0 && edge < marks.length)) return refuse('edge', 'There is no such place for a line.');
    const other = edges.filter((edge) => marks[edge] !== mark);
    if (!other.length) return refuse('same', mark ? 'That is there already.' : 'There is nothing to clear.');
    const free = other.filter((edge) => !settled(board, edge));
    if (!free.length) return refuse('right', other.every((edge) => marks[edge] === LINE) ? 'That line is right.' : 'That cross is right.');
    change(board, free, mark);
    if (mark && mistakes !== 'ask' && free.some((edge) => !right(board, edge, mark))) {
      board.slips++;
      return ctx.note('wrong', { edges: free });
    }
    ctx.note(mark === LINE ? 'place' : mark ? 'mark' : 'fade', { edges: free });
  },
  // Any mark on any edge, and any stroke along them: far too many to list.
  actions: () => null,
  // Only the lines count. Crosses are for the player.
  state: (board) =>
    board.marks.every((mark, edge) => (mark === LINE) === (board.answer[edge] === LINE)) ? 'solved' : board.mistakes === 'three' && board.slips >= MOST_SLIPS ? 'stuck' : null,
  stuck: 'Three mistakes',

  view(board, over = false) {
    const { cols, rows, mistakes, clues, marks, slips, answer, past } = board;
    const plot = plotFor(board);
    return {
      cols, rows, mistakes, clues, marks, slips, back: past.length > 0,
      // A 0 has its lines from the start: it is done once it is crossed off.
      met: clues.flatMap((clue, cell) => (clue >= 0 && linesRound(plot, marks, cell) === clue && (clue > 0 || over || plot.sides[cell]!.every((edge) => marks[edge])) ? [cell] : [])),
      broken: breaks(plot, clues, marks),
      wrong: over ? slipped(board) : wrong(board),
      fill: plain(board).length > 0,
      answer: over ? answer : null,
    };
  },
  progress(board) {
    const { clues, marks } = board;
    const plot = plotFor(board);
    const all = clues.flatMap((clue, cell) => (clue > 0 ? [cell] : []));
    return { done: all.filter((cell) => linesRound(plot, marks, cell) === clues[cell]).length, of: all.length };
  },

  /** Reasons as a player does. For a hint, `why` says what there was to see. */
  next({ cols, rows, clues, marks }) {
    const plot = plotOf(cols, rows);
    const answer = answerOf(plot, clues);
    const slip = marks.findIndex((mark, edge) => mark && (mark === LINE) !== (answer[edge] === LINE));
    if (slip >= 0) return { do: 'draw', edges: [slip], mark: 0, why: { rule: 'wrong', cells: [], posts: [] } };
    const found = show(plot, clues, marks);
    return found && { do: 'draw', edges: [found.edge], mark: found.mark, why: { rule: found.rule, cells: found.cells, posts: found.posts } };
  },

  say(before, action) {
    if (action.do !== 'draw') return { fill: 'plain crosses', check: 'checked', back: 'took one back' }[action.do];
    const { edges, mark } = action;
    if (edges.length > 1) return `${edges.length} ${mark === LINE ? 'lines' : mark ? 'crosses' : 'cleared'}`;
    const plot = plotFor(before);
    const cell = plot.beside[edges[0]!]![0]!;
    const [row, col] = [div(cell, before.cols) + 1, (cell % before.cols) + 1];
    const place = [`above row ${row}, column ${col}`, `right of column ${col}, row ${row}`, `below row ${row}, column ${col}`, `left of column ${col}, row ${row}`][plot.sides[cell]!.indexOf(edges[0]!)];
    return `${mark === LINE ? 'line' : mark ? 'cross' : 'cleared'} ${place}`;
  },
  // The board takes back by itself: in a race too, and a mistake still counts.
  undo: false,
  daily: { best: 'fastest' },
};

export const game = defineGame({
  ...puzzleGame(fences),
  /** Most lines are seen at a glance, and some take a while: by what there is to see, and never the same for two at one table. */
  pace(state, seat, level) {
    const { cols, rows, clues, marks } = state.boards[state.shared ? 0 : seat]!;
    const found = show(plotOf(cols, rows), clues, marks);
    const rank = found ? RANK[found.rule] : 1;
    const seen = marks.filter(Boolean).length * 37 + seat * 23 + (found?.edge ?? 0);
    return div([7000, 4000, 2000][level - 1]! * [100, 220, 380, 500][rank - 1]! * (70 + (seen % 61)), 10_000);
  },
});
