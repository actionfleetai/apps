// Mini Crossword: every square holds one letter, and every word reads right
// across and down. The grids are made ahead by make.ts; the clues for them are
// chosen here, by how hard the puzzle is to be.
import { choice, defineGame, flag, isRefusal, puzzleGame, refuse, type Boards, type Puzzle, type PuzzleView, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { CLUES } from '../../kit/words/index.ts';
import { SLY } from './clues.ts';
import { GRIDS } from './grids.ts';
import { slotsOf, type Slot } from './grid.ts';

const options = {
  size: choice('Grid', [[5, '5 × 5'], [6, '6 × 6'], [7, '7 × 7']], 5),
  clues: choice<Level>('Clues', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'medium', 'Easy ones say it straight. Most hard ones have a twist.'),
  check: choice<Check>('Mistakes', [['show', 'Shown at once'], ['ask', 'When you ask'], ['none', 'Not shown']], 'ask'),
  start: flag('Letters to start', false, 'A few squares are filled in for you.'),
  help: flag('Show a letter', true, 'Stuck? Have one square filled in. Not in a race.'),
};
export type Level = 'easy' | 'medium' | 'hard';
export type Check = 'show' | 'ask' | 'none';

/** Squares count row by row. In `grid`, `cells` and `answer` # is a black one and . an empty one. */
export interface Board {
  size: number;
  check: Check;
  help: boolean;
  answer: string;
  cells: string;
  /** The clue of each word, across first, in the order of slotsOf. */
  clues: string[];
  /** Squares filled in from the start. */
  given: number[];
  /** Squares filled in because the player asked. */
  told: number[];
  /** Squares known to be right: those two, and what was found right. They stay. */
  sure: number[];
  /** What was wrong when the player last asked. */
  found: number[];
  /** Who wrote each letter: a seat, or -1. */
  by: number[];
  /** The square each seat wrote in last, or -1. */
  hand: number[];
  gaveUp: boolean;
}
export type Action =
  | { do: 'set'; at: number; letter: string }
  | { do: 'clear'; at: number }
  /** Marks what is wrong. */
  | { do: 'check' }
  /** Fills in one square. */
  | { do: 'tell'; at: number }
  | { do: 'give' };

export interface Word extends Slot {
  clue: string;
}
export interface Paper {
  size: number;
  check: Check;
  help: boolean;
  cells: string;
  words: Word[];
  told: number[];
  sure: number[];
  /** Squares known to be wrong. */
  wrong: number[];
  by: number[];
  hand: number[];
  /** Once it is over for everyone. */
  answer: string | null;
}
export interface View extends PuzzleView<Paper> {
  /** Letters written by each seat, when all share one grid. */
  written: number[];
}

const SEATS = 4;
const spots = (text: string): number[] => [...text].flatMap((one, at) => (one === '#' ? [] : [at]));
const wordIn = (text: string, { cells }: Slot): string => cells.map((at) => text[at]).join('');
const wrongIn = ({ cells, answer }: Board): number[] => spots(cells).filter((at) => cells[at] !== '.' && cells[at] !== answer[at]);
const solved = (board: Board): boolean => board.cells === board.answer;

function write(board: Board, at: number, letter: string, seat: number): void {
  board.cells = board.cells.slice(0, at) + letter + board.cells.slice(at + 1);
  board.by[at] = letter === '.' ? -1 : seat;
  board.found = board.found.filter((one) => one !== at);
}
const settle = (board: Board, cells: number[]): void => {
  board.sure = [...new Set([...board.sure, ...cells])].sort((a, b) => a - b);
};

// ---------- the clues ----------

/** A clue with a gap to fill all but says the word. */
const gap = (clue: string): boolean => clue.includes('___');
function clueFor(word: string, level: Level, rng: Rng): string {
  const own = CLUES[word]!;
  if (level === 'medium') return rng.pick(own);
  if (level === 'hard') return SLY[word] ?? own.find((clue) => !gap(clue)) ?? own[0]!;
  return own.find(gap) ?? own[0]!;
}
/** Which word each clue is for, as a well-read player knows. */
let known: Map<string, string> | null = null;
function wordFor(clue: string): string | undefined {
  known ??= new Map([...Object.entries(CLUES).flatMap(([word, clues]) => clues.map((one) => [one, word] as const)), ...Object.entries(SLY).map(([word, one]) => [one, word] as const)]);
  return known.get(clue);
}

// ---------- the puzzle ----------

const crossword: Puzzle<typeof options, Board, Action, Paper> = {
  options,

  make({ size, clues, check, start, help }: Values<typeof options>, rng) {
    const answer = rng.pick(GRIDS[size]!.split(' '));
    const given = start ? rng.shuffle(spots(answer)).slice(0, size).sort((a, b) => a - b) : [];
    return {
      size, check, help, answer,
      cells: [...answer].map((one, at) => (one === '#' || given.includes(at) ? one : '.')).join(''),
      clues: slotsOf(answer, size).map((slot) => clueFor(wordIn(answer, slot), clues, rng)),
      given, told: [], sure: [...given], found: [], by: [...answer].map(() => -1), hand: Array<number>(SEATS).fill(-1), gaveUp: false,
    };
  },

  act(board, action, ctx, seat = 0): void | Refusal {
    const { cells, answer, check } = board;
    if (action.do === 'give') {
      board.gaveUp = true;
      return;
    }
    if (action.do === 'check') {
      if (check === 'show') return refuse('check', 'Mistakes show by themselves in this one.');
      if (check === 'none') return refuse('check', 'Mistakes are not shown in this one.');
      const full = spots(cells).filter((at) => cells[at] !== '.');
      if (!full.some((at) => !board.sure.includes(at) && !board.found.includes(at))) return refuse('check', 'There is nothing new to check.');
      board.found = wrongIn(board);
      settle(board, full.filter((at) => !board.found.includes(at)));
      return ctx.note(board.found.length ? 'wrong' : 'right');
    }

    const { at } = action;
    if (!Number.isInteger(at) || at < 0 || at >= cells.length || cells[at] === '#') return refuse('square', 'No letter goes there.');
    if (board.sure.includes(at)) return refuse('sure', 'That letter is right.');
    if (action.do === 'clear') {
      if (cells[at] === '.') return refuse('empty', 'There is nothing to rub out.');
      write(board, at, '.', seat);
      board.hand[seat] = at;
      return ctx.note('fade', { at });
    }
    if (action.do === 'tell') {
      if (!board.help) return refuse('help', 'No letters are shown in this one.');
      write(board, at, answer[at]!, -1);
      board.told.push(at);
      settle(board, [at]);
      return finished(board, at, ctx.note);
    }
    if (action.do !== 'set') return refuse('action', 'That is not something to do here.');
    const { letter } = action;
    if (typeof letter !== 'string' || !/^[a-z]$/.test(letter)) return refuse('letter', 'Write one letter, A to Z.');
    if (cells[at] === letter) return refuse('same', 'That letter is there already.');
    write(board, at, letter, seat);
    board.hand[seat] = at;
    if (check !== 'show') return finished(board, at, ctx.note);
    if (letter !== answer[at]) return ctx.note('wrong', { at });
    settle(board, [at]);
    finished(board, at, ctx.note);
  },
  // Any letter in any square: too many to list.
  actions: () => null,
  state: (board) => (board.gaveUp ? 'stuck' : solved(board) ? 'solved' : null),
  stuck: 'Given up',

  view(board, over = false) {
    const { size, check, help, cells, clues, told, sure, found, by, hand, answer } = board;
    return {
      size, check, help, cells, told, sure, by, hand,
      words: slotsOf(answer, size).map((slot, n) => ({ ...slot, clue: clues[n]! })),
      wrong: over || check === 'show' ? wrongIn(board) : found,
      answer: over ? answer : null,
    };
  },
  progress(board) {
    // A letter known to be wrong is no progress.
    const known = board.check === 'show' ? wrongIn(board) : board.found;
    const open = spots(board.cells).filter((at) => !board.given.includes(at));
    return { done: open.filter((at) => board.cells[at] !== '.' && !known.includes(at)).length, of: open.length };
  },

  /** Goes on with the word it was writing, then takes one it can think of. */
  next({ cells, words, hand, sure }, { seat, level, rng }) {
    const read = words.map(({ clue, cells: at }) => {
      const word = wordFor(clue)!;
      const empty = at.flatMap((one, n) => (cells[one] === '.' ? [{ do: 'set' as const, at: one, letter: word[n]! }] : []));
      const wrong = at.flatMap((one, n) => (cells[one] !== '.' && cells[one] !== word[n] && !sure.includes(one) ? [{ do: 'set' as const, at: one, letter: word[n]! }] : []));
      return { at, empty, wrong, crossed: at.length - empty.length };
    });
    const open = read.filter((one) => one.empty.length);
    // A full grid with a mistake in it: read it again.
    if (!open.length) return read.flatMap((one) => one.wrong)[0] ?? null;
    const same = open.filter((one) => one.at.includes(hand[seat] ?? -1));
    if (same.length) return same.reduce((best, one) => (one.empty.length < best.empty.length ? one : best)).empty[0]!;
    // The weaker the player, the more letters it wants to see first.
    if (level < 3) {
      const helped = open.filter((one) => one.crossed * (level === 1 ? 2 : 3) >= one.at.length);
      if (helped.length) return rng.pick(helped).empty[0]!;
    }
    return rng.pick(open).empty[0]!;
  },

  say(before, action) {
    if (action.do === 'check') return 'checked';
    if (action.do === 'give') return 'gave up';
    if (action.do === 'clear') return '';
    const { cells, answer, size } = before;
    const after = cells.slice(0, action.at) + (action.do === 'tell' ? answer[action.at] : action.letter) + cells.slice(action.at + 1);
    const full = slotsOf(answer, size).filter((slot) => slot.cells.includes(action.at) && !wordIn(after, slot).includes('.'));
    if (full.length) return full.map((slot) => `${slot.number} ${slot.down ? 'down' : 'across'} ${wordIn(after, slot).toUpperCase()}`).join(', ');
    return action.do === 'tell' ? 'a letter shown' : '';
  },
  // A letter shown could be taken back, and then written as if it had been thought of.
  undo: ({ help }) => !help,
  /** Other letters wherever the player cannot be sure: any but those known to be wrong there. */
  redeal(board, rng) {
    if (solved(board)) return board;
    const wrong = board.check === 'show' ? wrongIn(board) : board.found;
    const was = board.answer;
    do {
      board.answer = [...was].map((one, at) => {
        if (one === '#' || board.sure.includes(at)) return one;
        return rng.pick([...'abcdefghijklmnopqrstuvwxyz'].filter((letter) => !wrong.includes(at) || letter !== board.cells[at]));
      }).join('');
    } while (solved(board));
    return board;
  },
  daily: { options: { clues: 'easy', check: 'none', help: false }, best: 'fastest' },
};

/** After a letter: says which words are done, as far as the player may know it. */
function finished(board: Board, at: number, note: (kind: string, data?: unknown) => void): void {
  note('letter', { at });
  const { answer, size, sure } = board;
  for (const { cells } of slotsOf(answer, size)) if (cells.includes(at) && cells.every((one) => sure.includes(one))) note('score', { cells });
}

// ---------- the game ----------

const base = puzzleGame(crossword);
export const game = defineGame<typeof base.options, Boards<Board>, Action, View>({
  ...base,
  play(state, seat, action, ctx) {
    // What helps one alone would win a race.
    if (action?.do === 'tell' && !state.shared) return refuse('race', 'No letters are shown in a race.');
    if (action?.do === 'give' && state.seats > 1) return refuse('give', 'The others are still at it.');
    const said = base.play.call(this, state, seat, action, ctx);
    return isRefusal(said) ? said : undefined;
  },
  /** Thinks before a word, and then writes it down. */
  pace(state, seat, level) {
    const board = state.boards[state.shared ? 0 : seat]!;
    const here = slotsOf(board.answer, board.size).filter(({ cells }) => cells.includes(board.hand[seat]!));
    // Once a word is full, the next one has to be thought of.
    if (here.length && here.every((slot) => wordIn(board.cells, slot).includes('.'))) return [1500, 1100, 700][level - 1]!;
    // Never the same for two at one table.
    return [24_000, 11_000, 5000][level - 1]! + ((seat * 37 + board.cells.split('.').length * 53) % 60) * [120, 70, 30][level - 1]!;
  },
  over(state) {
    const over = base.over.call(this, state);
    const shown = state.boards[0]!.told.length;
    return over?.winners.length && shown ? { ...over, reason: `Solved, with ${shown} ${shown === 1 ? 'letter' : 'letters'} shown` } : over;
  },
  view(state, seat, ended = false) {
    const over = ended || this.over(state) !== null;
    const seen = base.view!.call(this, state, seat, over);
    const written = Array.from({ length: state.seats }, (_, n) => (state.shared ? state.boards[0]!.by.filter((one) => one === n).length : 0));
    // Whoever watches a race could pass on what they read, so they see an empty grid.
    if (seat === null && !state.shared && !over) {
      const { given } = state.boards[0]!;
      const { cells } = seen.board;
      seen.board = { ...seen.board, cells: [...cells].map((one, at) => (one === '#' || given.includes(at) ? one : '.')).join(''), sure: given, wrong: [], by: [...cells].map(() => -1), hand: seen.board.hand.map(() => -1) };
    }
    return { ...seen, written };
  },
});
