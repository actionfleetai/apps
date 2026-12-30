// Sudoku: every row, column and box holds each digit once. The reasoning, and
// the making of puzzles, is in logic.ts; here is what a player may do.
import { choice, defineGame, div, puzzleGame, refuse, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { bit, make, openIn, shapeOf, show, solve, step, type AreaKind, type Clues, type Extra, type Level, type Rule } from './logic.ts';

const options = {
  size: choice('Board', [[4, '4 × 4'], [6, '6 × 6'], [9, '9 × 9']], 9),
  level: choice<Level>('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['expert', 'Expert']], 'medium', 'By the reasoning it takes, not by the number of clues.'),
  mistakes: choice<Mistakes>('Mistakes', [['show', 'Shown at once'], ['ask', 'When you ask'], ['three', 'Three and out']], 'show'),
  extra: choice<Extra>('Extra areas', [['none', 'None'], ['diagonals', 'Diagonals'], ['windows', 'Windows']], 'none', 'They hold each digit once, too: both long diagonals, or four more boxes.'),
  clues: choice<Clues>('Clues', [['even', 'Even pattern'], ['any', 'Anywhere']], 'even', 'Even: the same when the board is turned half round.'),
};
type O = Values<typeof options>;
export type Mistakes = 'show' | 'ask' | 'three';

/** Who changed something, and what was in those cells before. */
interface Change {
  seat: number;
  was: [at: number, digit: number, notes: number][];
}
/** Cells count row by row. Notes are bits: 1 is bit 0. */
export interface Board {
  size: number;
  extra: Extra;
  mistakes: Mistakes;
  givens: number[];
  answer: number[];
  cells: number[];
  notes: number[];
  /** Wrong digits written so far, those cleared since too. */
  slips: number;
  /** What was wrong when the player last asked. */
  found: number[];
  /** For taking back, the oldest first. */
  past: Change[];
}
/** Why a hint can be solved now, for the page to show. */
export interface Why {
  kind: AreaKind | 'cell' | 'wrong';
  /** The area with one place left. */
  area: number[];
  last: boolean;
  rule: Rule | null;
  /** The cells that rule out the rest. */
  by: number[];
  /** They are not enough by themselves: other digits must be ruled out before. */
  more?: true;
}
export type Action =
  | { do: 'set'; at: number; digit: number; why?: Why }
  | { do: 'note'; at: number; digit: number }
  | { do: 'clear'; at: number; why?: Why }
  /** Every note that the digits on the board leave open. */
  | { do: 'notes' }
  | { do: 'check' }
  | { do: 'back' };

export interface Sheet {
  size: number;
  extra: Extra;
  mistakes: Mistakes;
  givens: number[];
  cells: number[];
  notes: number[];
  /** Which box each cell is in, and the areas besides rows, columns and boxes. */
  boxes: number[];
  extras: number[][];
  /** Cells known to be wrong. */
  wrong: number[];
  slips: number;
  /** The seats that have something to take back. */
  back: number[];
  /** Once it is over for everyone. */
  answer: number[] | null;
}

const MOST_SLIPS = 3;
/** Cells kept for taking back. */
const MOST_PAST = 200;

const shapeFor = ({ size, extra }: { size: number; extra: Extra }) => shapeOf(size, extra);
const slipped = ({ cells, answer }: Board): number[] => cells.flatMap((digit, at) => (digit && digit !== answer[at] ? [at] : []));
const wrong = (board: Board): number[] => (board.mistakes === 'ask' ? board.found : slipped(board));
/** A digit that the player has been told is right: it stays. */
const settled = (board: Board, at: number): boolean => board.mistakes !== 'ask' && board.cells[at] === board.answer[at];
const how = (board: Board): 'solved' | 'stuck' | null =>
  board.cells.every((digit, at) => digit === board.answer[at]) ? 'solved' : board.mistakes === 'three' && board.slips >= MOST_SLIPS ? 'stuck' : null;

/** Before a change to these cells: keeps them as they are. */
function keep(board: Board, seat: number, cells: number[]): void {
  board.past.push({ seat, was: cells.map((at) => [at, board.cells[at]!, board.notes[at]!]) });
  let sum = board.past.reduce((n, { was }) => n + was.length, 0);
  while (sum > MOST_PAST) sum -= board.past.shift()!.was.length;
  board.found = board.found.filter((at) => !cells.includes(at));
}
/** Takes back the last change by this seat. False if there is none. */
function takeBack(board: Board, seat: number): boolean {
  const n = board.past.map((one) => one.seat).lastIndexOf(seat);
  if (n < 0) return false;
  const [{ was }] = board.past.splice(n, 1) as [Change];
  const since = board.past.slice(n).flatMap((one) => one.was);
  for (const [at, digit, notes] of was) {
    // What someone else wrote there since stays, and this is what was under it.
    const theirs = since.find((one) => one[0] === at);
    if (theirs) theirs.splice(1, 2, digit, notes);
    else {
      board.cells[at] = digit;
      board.notes[at] = notes;
      board.found = board.found.filter((one) => one !== at);
    }
  }
  return true;
}

const sudoku: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  check: ({ size, level, extra }) =>
    size === 4 && level !== 'easy' ? 'A 4 × 4 is always easy.'
    : size === 6 && level !== 'easy' && level !== 'medium' ? 'A 6 × 6 is easy or medium.'
    : extra === 'windows' && size !== 9 ? 'Windows need the 9 × 9 board.'
    : extra === 'windows' && level === 'expert' ? 'With windows, hard is as hard as it gets.'
    : null,

  make({ size, level, mistakes, extra, clues }: O, rng) {
    const { givens, answer } = make(size, extra, level, clues, rng);
    return { size, extra, mistakes, givens, answer, cells: [...givens], notes: givens.map(() => 0), slips: 0, found: [], past: [] };
  },

  act(board, action, ctx, seat = 0): void | Refusal {
    const { size, cells, notes, answer, mistakes } = board;
    const shape = shapeFor(board);
    if (action.do === 'back') return takeBack(board, seat) ? ctx.note('undo') : refuse('back', 'There is nothing of yours to take back.');
    if (action.do === 'check') {
      if (mistakes !== 'ask') return refuse('check', 'Mistakes show by themselves in this one.');
      board.found = slipped(board);
      return board.found.length ? ctx.note('wrong') : ctx.note('right');
    }
    if (action.do === 'notes') {
      const known = wrong(board);
      const all = openIn(shape, cells.map((digit, at) => (known.includes(at) ? 0 : digit)));
      const change = cells.flatMap((digit, at) => (!digit && notes[at] !== all[at] ? [at] : []));
      if (!change.length) return refuse('notes', 'Every note is in already.');
      keep(board, seat, change);
      for (const at of change) notes[at] = all[at]!;
      return ctx.note('mark');
    }

    const { at } = action;
    if (!Number.isInteger(at) || at < 0 || at >= cells.length) return refuse('cell', 'There is no such cell.');
    if (board.givens[at]) return refuse('given', 'That digit is part of the puzzle.');
    if (action.do === 'clear') {
      if (!cells[at] && !notes[at]) return refuse('empty', 'There is nothing to clear.');
      if (settled(board, at)) return refuse('right', 'That digit is right.');
      keep(board, seat, [at]);
      cells[at] = 0;
      notes[at] = 0;
      return ctx.note('fade', { at });
    }

    const { digit } = action;
    if (!Number.isInteger(digit) || digit < 1 || digit > size) return refuse('digit', `Digits here are 1 to ${size}.`);
    if (action.do === 'note') {
      if (cells[at]) return refuse('full', 'Notes go in empty cells.');
      keep(board, seat, [at]);
      notes[at]! ^= bit(digit);
      return ctx.note('mark', { at });
    }
    if (action.do !== 'set') return refuse('action', 'That is not something to do here.');
    if (cells[at] === digit) return refuse('same', 'That digit is there already.');
    if (settled(board, at)) return refuse('right', 'That digit is right.');
    const slip = mistakes !== 'ask' && digit !== answer[at];
    // Other notes of it can no longer be true, unless it is known to be wrong. Taking the digit back brings them back.
    const noted = slip ? [] : shape.peers[at]!.filter((peer) => notes[peer]! & bit(digit));
    keep(board, seat, [at, ...noted]);
    cells[at] = digit;
    notes[at] = 0;
    for (const peer of noted) notes[peer]! &= ~bit(digit);
    if (slip) {
      board.slips++;
      return ctx.note('wrong', { at });
    }
    ctx.note('place', { at });
    const known = wrong(board);
    for (const { cells: area } of shape.areas) {
      const stand = area.filter((one) => cells[one] && !known.includes(one));
      if (area.includes(at) && new Set(stand.map((one) => cells[one])).size === size) ctx.note('score', { cells: area });
    }
  },
  // Any digit and any note in any cell: far too many to list.
  actions: () => null,
  state: how,
  stuck: 'Three mistakes',

  view(board, over = false) {
    const { size, extra, mistakes, givens, cells, notes, slips, answer } = board;
    const { boxes, extras } = shapeFor(board);
    return { size, extra, mistakes, givens, cells, notes, boxes, extras, wrong: over ? slipped(board) : wrong(board), slips, back: [...new Set(board.past.map((one) => one.seat))].sort(), answer: over ? answer : null };
  },
  progress(board) {
    const { givens, cells } = board;
    const known = wrong(board);
    return { done: cells.filter((digit, at) => digit && !givens[at] && !known.includes(at)).length, of: givens.filter((digit) => !digit).length };
  },

  /** Reasons as a player does. For a hint, `why` says what there was to see. */
  next({ size, extra, givens, cells }) {
    const shape = shapeOf(size, extra);
    const answer = solve(shape, givens).cells;
    const slip = cells.findIndex((digit, at) => digit && digit !== answer[at]);
    if (slip >= 0) return { do: 'clear', at: slip, why: { kind: 'wrong', area: [], last: false, rule: null, by: [] } };
    const found = show(shape, cells);
    if (!found) return null;
    const { at, digit, hard: _, ...why } = found;
    return { do: 'set', at, digit, why };
  },

  say(before, action) {
    const at = 'at' in action ? `r${div(action.at, before.size) + 1}c${(action.at % before.size) + 1}` : '';
    return action.do === 'set' ? `${at} is ${action.digit}` : action.do === 'clear' ? `${at} cleared` : action.do === 'check' ? 'checked' : action.do === 'back' ? 'took one back' : '';
  },
  // The board takes back by itself: in a race too, and a mistake still counts.
  undo: false,
  daily: { options: { mistakes: 'three' }, best: 'fastest' },
};

const plain = puzzleGame(sudoku);
export const game = defineGame({
  ...plain,
  /** Once all but one are out, that one has won: whoever made three mistakes need not wait for a race that is decided. */
  over(state) {
    const { seats, shared, out } = state;
    if (shared || out.length !== seats - 1) return plain.over(state);
    return plain.over(state) ?? { winners: Array.from({ length: seats }, (_, seat) => seat).filter((seat) => !out.includes(seat)), reason: 'Nobody else is left' };
  },
  /** Some digits jump out and some take a while: by what there is to see, and never the same for two at one table. */
  pace(state, seat, level) {
    const board = state.boards[state.shared ? 0 : seat]!;
    const { size, cells } = board;
    const found = step(shapeFor(board), openIn(shapeFor(board), cells));
    const seconds = [20, 10, 4][level - 1]!;
    const percent = [100, 150, 260, 450][(found?.hard ?? 1) - 1]!;
    const seen = cells.filter(Boolean).length * 37 + seat * 23 + (found?.at ?? 0);
    return div(seconds * percent * div(size * 11, 9) * (70 + (seen % 61)), 110);
  },
});
