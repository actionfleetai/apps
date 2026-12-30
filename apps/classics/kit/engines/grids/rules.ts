// Number grids: `numberGame` makes a whole game of what is special to one,
// which is how its puzzles are made and what its clues say. README.md says
// how. A game's rules import all they need from here and from kit/rules.
import { choice, defineGame, div, puzzleGame, refuse, type BotAsk, type Daily, type Puzzle, type Refusal, type Rng, type Specs, type Values } from '../../rules/index.ts';
import { because, bit, notesIn, placeName, solve, step, WALL, type Field, type Why } from './logic.ts';
import { remember } from './make.ts';

export * from './logic.ts';
export * from './make.ts';

export type Level = 'easy' | 'medium' | 'hard';
/** The option every maker takes: how hard the reasoning is. `HARD[level]` is what `solve` calls it. */
export const LEVEL = choice<Level>('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'medium', 'By the reasoning it takes. You never need to guess.');
export const HARD = { easy: 1, medium: 2, hard: 3 } as const;

export type Mistakes = 'show' | 'ask' | 'three';
const MISTAKES = choice<Mistakes>('Mistakes', [['show', 'Shown at once'], ['ask', 'When you ask'], ['three', 'Three and out']], 'show');
const MOST_SLIPS = 3;

/** What a game of numbers says of itself. `P` is its clues, as plain data: everyone sees them. */
export interface NumberGrid<O extends Specs, P> {
  options: O;
  check?(options: Values<O>): string | null;
  /** A puzzle with one answer. Cells count row by row; in `givens` 0 is empty and WALL is no cell at all. */
  make(options: Values<O>, rng: Rng): { cols: number; puzzle: P; givens: number[]; answer: number[] };
  /** What the clues say. */
  field(puzzle: P, givens: number[]): Field;
  daily?: Daily<O & { mistakes: typeof MISTAKES }>;
}

export interface Board<P> {
  cols: number;
  puzzle: P;
  mistakes: Mistakes;
  givens: number[];
  answer: number[];
  cells: number[];
  /** Bits: 1 is bit 0. Under a digit known to be wrong they wait for it to go. */
  notes: number[];
  /** Wrong digits written so far, those cleared since too. */
  slips: number;
  /** What was wrong when the player last asked. */
  found: number[];
  /** For taking back: cell, digit and notes before each change, three by three. */
  past: number[][];
}
export type Action =
  /** `why` comes with a hint. */
  | { do: 'set'; at: number; digit: number; why?: Why }
  | { do: 'note'; at: number; digit: number }
  | { do: 'clear'; at: number; why?: Why }
  /** Every note that the digits on the board and each clue by itself leave open. */
  | { do: 'notes' }
  | { do: 'check' }
  | { do: 'back' };

/** What a player sees. */
export interface Sheet<P> {
  cols: number;
  puzzle: P;
  /** Digits are 1 to `top`. */
  top: number;
  /** Cells that hold no digit twice. */
  areas: number[][];
  mistakes: Mistakes;
  givens: number[];
  cells: number[];
  notes: number[];
  /** Cells known to be wrong. */
  wrong: number[];
  slips: number;
  /** There is something to take back. */
  back: boolean;
  /** Once it is over for everyone. */
  answer: number[] | null;
}

const slipped = ({ cells, answer }: Board<unknown>): number[] => cells.flatMap((digit, at) => (digit && digit !== answer[at] ? [at] : []));
const wrong = (board: Board<unknown>): number[] => (board.mistakes === 'ask' ? board.found : slipped(board));
/** A digit that the player has been told is right: it stays. */
const settled = (board: Board<unknown>, at: number): boolean => board.mistakes !== 'ask' && board.cells[at] === board.answer[at];
const how = (board: Board<unknown>): 'solved' | 'stuck' | null =>
  board.cells.every((digit, at) => digit === board.answer[at]) ? 'solved' : board.mistakes === 'three' && board.slips >= MOST_SLIPS ? 'stuck' : null;

/** Before a change to these cells: keeps them as they are. */
function keep(board: Board<unknown>, cells: number[]): void {
  remember(board.past, cells.flatMap((at) => [at, board.cells[at]!, board.notes[at]!]));
}
/** Writes a digit, or 0. What was found wrong there says nothing of another digit. */
function put(board: Board<unknown>, at: number, digit: number): void {
  if (board.cells[at] !== digit) board.found = board.found.filter((one) => one !== at);
  board.cells[at] = digit;
}

function numbers<O extends Specs, P>(grid: NumberGrid<O, P>): Puzzle<O & { mistakes: typeof MISTAKES }, Board<P>, Action, Sheet<P>> {
  const fieldOf = ({ puzzle, givens }: { puzzle: P; givens: number[] }): Field => grid.field(puzzle, givens);
  /** Whether an area is full and, as far as its digits and the clues inside it tell, right. */
  const finished = ({ laws }: Field, area: number[], cells: number[]): boolean =>
    area.every((at) => cells[at]) && new Set(area.map((at) => cells[at])).size === area.length &&
    laws.every((law) => !law.cells.every((at) => area.includes(at)) || law.narrow(law.cells.map((at) => bit(cells[at]!))).every(Boolean));

  return {
    options: { ...grid.options, mistakes: MISTAKES },
    ...(grid.check && { check: grid.check as (options: never) => string | null }),

    make(options, rng) {
      const { cols, puzzle, givens, answer } = grid.make(options as Values<O>, rng);
      return { cols, puzzle, mistakes: options.mistakes as Mistakes, givens, answer, cells: [...givens], notes: givens.map(() => 0), slips: 0, found: [], past: [] };
    },

    act(board, action, ctx): void | Refusal {
      const { cells, notes, answer, givens, mistakes } = board;
      if (action.do === 'back') {
        const last = board.past.pop();
        if (!last) return refuse('back', 'There is nothing to take back.');
        for (let k = 0; k < last.length; k += 3) {
          put(board, last[k]!, last[k + 1]!);
          notes[last[k]!] = last[k + 2]!;
        }
        return ctx.note('undo');
      }
      if (action.do === 'check') {
        if (mistakes !== 'ask') return refuse('check', 'Mistakes show by themselves in this one.');
        board.found = slipped(board);
        return ctx.note(board.found.length ? 'wrong' : 'right');
      }
      const field = fieldOf(board);
      if (action.do === 'notes') {
        // A digit known to be wrong rules nothing out, and its cell gets notes too, for when it goes.
        const known = wrong(board);
        const kept = cells.map((digit, at) => (known.includes(at) ? 0 : digit));
        const all = notesIn(field, kept);
        const change = kept.flatMap((digit, at) => (!digit && notes[at] !== all[at] ? [at] : []));
        // Notes under a digit are not seen: alone they would look like a tap that did nothing.
        if (change.every((at) => cells[at])) return refuse('notes', 'Every note is in already.');
        keep(board, change);
        for (const at of change) notes[at] = all[at]!;
        return ctx.note('mark');
      }

      const { at } = action;
      if (!Number.isInteger(at) || at < 0 || at >= cells.length || givens[at] === WALL) return refuse('cell', 'There is no such cell.');
      if (givens[at]) return refuse('given', 'That digit is part of the puzzle.');
      if (action.do === 'clear') {
        if (!cells[at] && !notes[at]) return refuse('empty', 'There is nothing to clear.');
        if (settled(board, at)) return refuse('right', 'That digit is right.');
        keep(board, [at]);
        if (cells[at]) put(board, at, 0);
        else notes[at] = 0;
        return ctx.note('fade', { at });
      }

      const { digit } = action;
      if (!Number.isInteger(digit) || digit < 1 || digit > field.top) return refuse('digit', `Digits here are 1 to ${field.top}.`);
      if (action.do === 'note') {
        if (cells[at]) return refuse('full', 'Notes go in empty cells.');
        keep(board, [at]);
        notes[at]! ^= bit(digit);
        return ctx.note('mark', { at });
      }
      if (action.do !== 'set') return refuse('action', 'That is not something to do here.');
      if (cells[at] === digit) return refuse('same', 'That digit is there already.');
      if (settled(board, at)) return refuse('right', 'That digit is right.');
      if (mistakes !== 'ask' && digit !== answer[at]) {
        // The player is told, so no note is ruled out by it.
        keep(board, [at]);
        put(board, at, digit);
        board.slips++;
        return ctx.note('wrong', { at });
      }
      // Other notes of it can no longer be true. Taking the digit back brings them back.
      const noted = field.peers[at]!.filter((peer) => notes[peer]! & bit(digit));
      keep(board, [at, ...noted]);
      put(board, at, digit);
      notes[at] = 0;
      for (const peer of noted) notes[peer]! &= ~bit(digit);
      ctx.note('place', { at });
      for (const { cells: area } of field.areas) if (area.includes(at) && finished(field, area, cells)) ctx.note('score', { cells: area });
    },
    // Any digit and any note in any cell: far too many to list.
    actions: () => null,
    state: how,
    stuck: 'Three mistakes',

    view(board, over) {
      const { cols, puzzle, mistakes, givens, cells, notes, slips } = board;
      const { top, areas } = fieldOf(board);
      return { cols, puzzle, top, areas: areas.map((area) => area.cells), mistakes, givens, cells, notes: notes.map((bits, at) => (cells[at] ? 0 : bits)), wrong: wrong(board), slips, back: board.past.length > 0, answer: over ? board.answer : null };
    },
    progress(board) {
      const { givens, cells } = board;
      const known = wrong(board);
      return { done: cells.filter((digit, at) => digit && !givens[at] && !known.includes(at)).length, of: givens.filter((digit) => !digit).length };
    },

    /** Reasons as a player does, a mistake first. `why` says what there was to see. */
    next(sheet: Sheet<P>, _ask: BotAsk<never, Action>): Action | null {
      const field = fieldOf(sheet);
      const { cells, givens } = sheet;
      const answer = solve(field, givens)!.cells;
      const slip = cells.findIndex((digit, at) => digit && digit !== answer[at]);
      if (slip >= 0) return { do: 'clear', at: slip, why: { kind: 'wrong', area: [], rule: null, by: [] } };
      const found = step(field, cells);
      if (!found) return null;
      return { do: 'set', at: found.at, digit: found.digit, why: because(field, cells, found) };
    },
    /** Some digits jump out and some take a while: by what there is to see, never quite the same. */
    pace(board, level) {
      const found = slipped(board).length ? null : step(fieldOf(board), board.cells);
      const seconds = [14, 8, 4][level - 1]!;
      const percent = [100, 170, 300][(found?.hard ?? 1) - 1]!;
      const filled = board.cells.filter((digit) => digit > 0).length;
      return div(seconds * percent * (70 + ((filled * 37) % 61)), 10);
    },

    say(before, action) {
      const at = 'at' in action ? placeName(before.givens, before.cols, action.at) : '';
      return action.do === 'set' ? `${at} is ${action.digit}` : action.do === 'clear' ? `Cleared ${at}` : action.do === 'check' ? 'Checked' : action.do === 'back' ? 'Took one back' : '';
    },
    // The board takes back by itself: in a race too, and a mistake still counts.
    undo: false,
    ...(grid.daily && { daily: grid.daily }),
  };
}

export function numberGame<O extends Specs, P>(grid: NumberGrid<O, P>) {
  const base = puzzleGame(numbers(grid));
  // In a race, where someone writes is their own business. Alone, a list of what you wrote tells you nothing.
  return defineGame({ ...base, say: (before, seat, action) => (before.shared && before.seats > 1 ? base.say(before, seat, action) : '') });
}
