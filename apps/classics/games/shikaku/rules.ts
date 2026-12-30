// Shikaku: divide the grid into rectangles, each with exactly one number that
// is its area. The reasoning, and the making of puzzles, is in logic.ts; here
// is what a player may do. A rectangle on the board is called a patch.
import { choice, defineGame, div, puzzleGame, refuse, type BotAsk, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { cellsOf, holds, make, overlap, same, solve, type Clue, type Level, type Rect, type Why } from './logic.ts';

const SIZES = { '5x5': [5, 5], '7x7': [7, 7], '7x10': [7, 10], '10x10': [10, 10] } as const;

const options = {
  size: choice<keyof typeof SIZES>('Board', [['5x5', '5 × 5'], ['7x7', '7 × 7'], ['7x10', '7 × 10'], ['10x10', '10 × 10']], '7x7'),
  level: choice<Level>('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'easy', 'By the reasoning it takes. Never a guess.'),
  mistakes: choice<Mistakes>('Mistakes', [['ask', 'When you ask'], ['show', 'Shown at once']], 'ask'),
};
type O = Values<typeof options>;
export type Mistakes = 'ask' | 'show';

export interface Patch extends Rect {
  /** The player has been told that it is wrong. */
  bad: boolean;
}
/** Cells count row by row. */
interface Board {
  cols: number;
  rows: number;
  clues: Clue[];
  answer: Rect[];
  mistakes: Mistakes;
  patches: Patch[];
}
export type Action =
  /** A patch from one corner cell to the other. It takes the place of those it lies over. */
  | { do: 'lay'; from: number; to: number; why?: Why }
  /** Away with the patch on this cell. */
  | { do: 'lift'; at: number; why?: { kind: 'wrong'; cells: number[] } }
  | { do: 'check' };

export type Sheet = Omit<Board, 'answer'>;

/** The numbers on a patch. */
export const cluesOn = ({ cols, clues }: Pick<Sheet, 'cols' | 'clues'>, rect: Rect): Clue[] => clues.filter(({ at }) => holds(rect, cols, at));
/** Whether a patch has one number, and its size: all that can be seen without the answer. */
export function fitting(sheet: Pick<Sheet, 'cols' | 'clues'>, rect: Rect): boolean {
  const on = cluesOn(sheet, rect);
  return on.length === 1 && on[0]!.area === rect.w * rect.h;
}
/** The patch between two corner cells. */
export function between(cols: number, from: number, to: number): Rect {
  const [a, b, c, d] = [from % cols, to % cols, div(from, cols), div(to, cols)];
  return { x: Math.min(a, b), y: Math.min(c, d), w: Math.abs(a - b) + 1, h: Math.abs(c - d) + 1 };
}
const right = ({ answer }: Board, rect: Rect): boolean => answer.some((one) => same(one, rect));

const shikaku: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  check: ({ size, level }) => (size === '5x5' && level === 'hard' ? 'A 5 × 5 is easy or medium.' : null),

  make({ size, level, mistakes }: O, rng) {
    const [cols, rows] = SIZES[size];
    const { clues, answer } = make(cols, rows, level, rng);
    return { cols, rows, clues, answer, mistakes, patches: [] };
  },

  act(board, action, ctx): void | Refusal {
    const { cols, rows, mistakes } = board;
    // Shown at once, a patch that is not marked is known to be right.
    const stays = (patch: Patch): boolean => mistakes === 'show' && !patch.bad;
    const isCell = (at: unknown): at is number => Number.isInteger(at) && (at as number) >= 0 && (at as number) < cols * rows;

    if (action.do === 'check') {
      if (mistakes !== 'ask') return refuse('check', 'Mistakes show by themselves in this one.');
      if (!board.patches.length) return refuse('check', 'There is nothing to check yet.');
      for (const patch of board.patches) patch.bad = !right(board, patch);
      return ctx.note(board.patches.some(({ bad }) => bad) ? 'wrong' : 'right');
    }
    if (action.do === 'lift') {
      if (!isCell(action.at)) return refuse('cell', 'There is no such cell.');
      const patch = board.patches.find((one) => holds(one, cols, action.at));
      if (!patch) return refuse('empty', 'There is nothing here to take away.');
      if (stays(patch)) return refuse('right', 'That one is right.');
      board.patches.splice(board.patches.indexOf(patch), 1);
      return ctx.note('fade', { at: action.at });
    }
    if (action.do !== 'lay') return refuse('action', 'That is not something to do here.');

    const { from, to } = action;
    if (!isCell(from) || !isCell(to)) return refuse('cell', 'There is no such cell.');
    if (from === to) return refuse('one', 'Every number here is more than 1: drag over more cells.');
    const rect = between(cols, from, to);
    if (board.patches.some((patch) => same(patch, rect))) return refuse('same', 'That one is there already.');
    const under = board.patches.filter((patch) => overlap(patch, rect));
    if (under.some(stays)) return refuse('right', 'It lies over one that is right, and that one stays.');
    const patch: Patch = { ...rect, bad: mistakes === 'show' && !right(board, rect) };
    board.patches = [...board.patches.filter((one) => !under.includes(one)), patch];
    ctx.note(patch.bad ? 'wrong' : fitting(board, rect) ? 'place' : 'mark', { at: rect.y * cols + rect.x });
  },
  // A patch from any cell to any other: thousands on a large board.
  actions: () => null,
  // There is one answer, so a board filled with patches that fit is it.
  state: (board) => (board.patches.length === board.answer.length && board.patches.every((patch) => right(board, patch)) ? 'solved' : null),

  view: ({ cols, rows, clues, mistakes, patches }) => ({ cols, rows, clues, mistakes, patches }),
  progress(board) {
    const { cols, rows, patches } = board;
    return { done: patches.filter((patch) => !patch.bad && fitting(board, patch)).reduce((sum, { w, h }) => sum + w * h, 0), of: cols * rows };
  },

  /** Reasons as a player does. For a hint, `why` says what there was to see. */
  next(sheet: Sheet, _ask: BotAsk<typeof options, Action>): Action | null {
    const { cols, patches } = sheet;
    const answer = solve(sheet).steps.map(({ rect }) => rect);
    const slip = patches.find((patch) => !answer.some((one) => same(one, patch)));
    if (slip) return { do: 'lift', at: slip.y * cols + slip.x, why: { kind: 'wrong', cells: cellsOf(slip, cols) } };
    const step = solve(sheet, { laid: patches, first: true }).steps[0];
    if (!step) return null;
    const { rect: { x, y, w, h }, why } = step;
    return { do: 'lay', from: y * cols + x, to: (y + h - 1) * cols + x + w - 1, why };
  },
  /** Some patches jump out and some take a while: by what there is to see, never quite the same. */
  pace(board, level) {
    const seconds = [15, 9, 5][level - 1]!;
    const kind = solve(board, { laid: board.patches, first: true }).steps[0]?.why.kind;
    const percent = kind === 'room' || kind === 'steps' ? 240 : kind === 'taken' || kind === 'reach' ? 150 : 90;
    return div(seconds * percent * (70 + ((board.patches.length * 37) % 61)), 10);
  },

  say({ cols }, action) {
    if (action.do !== 'lay') return action.do === 'lift' ? 'took one away' : 'checked';
    const { w, h } = between(cols, action.from, action.to);
    return `${w} × ${h} = ${w * h}`;
  },
  daily: { options: { size: '7x10', level: 'medium' }, best: 'fastest' },
};

const base = puzzleGame(shikaku);
export const game = defineGame({
  ...base,
  // In a race, what someone lays is their own business.
  say: (before, seat, action) => (before.shared ? base.say(before, seat, action) : ''),
});
