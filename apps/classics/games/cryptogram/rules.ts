// Cryptogram: a saying in which each letter is written as another one, always
// the same. Two letters never share a code, and no letter stands for itself.
import { choice, defineGame, div, flag, puzzleGame, refuse, type Boards, type Puzzle, type PuzzleView, type Rng, type Values } from '../../kit/rules/index.ts';
import { QUOTES, type Quote } from '../../kit/words/index.ts';
import { ENGLISH, nameOf, type Kind } from './code.ts';

const options = {
  given: choice('Letters given', [[0, 'None'], [2, 'Two'], [4, 'Four']], 2, 'They are filled in before you start.'),
  code: choice<Kind>('Code', [['letters', 'Letters'], ['numbers', 'Numbers']], 'letters', 'What is written in place of each letter.'),
  shown: flag('Wrong letters shown', true, 'Off: you find out when every letter is in.'),
  length: choice('Length', [['any', 'Any'], ['short', 'Short'], ['long', 'Long']], 'any', 'A short saying is harder: there is less to go by.'),
};
type O = Values<typeof options>;

export interface Move {
  /** 0 to 25, for a code that is in the text. */
  code: number;
  /** What it stands for, or '' to clear it. */
  letter: string;
}
/** The text, sign by sign: a code for each letter, and all else as it is. */
export type Cells = (number | string)[];

interface Board {
  kind: Kind;
  shown: boolean;
  cells: Cells;
  /** By code: the letter it stands for, or '' if it is not in the text. */
  answer: string[];
  /** By code: the letter a player wrote for it, or ''. */
  found: string[];
  given: number[];
  quote: Quote;
}
/** A board as someone may see it. */
export interface Seen {
  kind: Kind;
  shown: boolean;
  cells: Cells;
  found: string[];
  given: number[];
  /** Codes known to have the wrong letter. */
  wrong: number[];
  /** Whose words they are, once they are solved or it is over. */
  quote: Quote | null;
  /** Once it is over for everyone. */
  answer: string[] | null;
}

const SHORT = 55;
const LONG = 65;
/** The sayings of each length. */
export const sayings = (length: O['length']): Quote[] =>
  QUOTES.filter(({ text }) => length === 'any' || (length === 'short' ? text.length <= SHORT : text.length >= LONG));

/** Codes in the text, each once, those met first in front. */
const codesIn = (cells: Cells): number[] => [...new Set(cells)].filter((one): one is number => typeof one === 'number');
const count = (cells: Cells, code: number): number => cells.filter((one) => one === code).length;
const right = (board: Board, code: number): boolean => board.found[code] === board.answer[code];
/** A letter that the player knows to be right: it stays. */
const settled = (board: Board, code: number): boolean => board.given.includes(code) || (board.shown && board.found[code] !== '' && right(board, code));
const solved = (board: Board): boolean => codesIn(board.cells).every((code) => right(board, code));
const wrong = (board: Board): number[] => codesIn(board.cells).filter((code) => board.found[code] && !right(board, code));

/** The letters of the alphabet mixed, so that none is in its own place. */
function mixed(rng: Rng): string[] {
  for (;;) {
    const letters = rng.shuffle([...ENGLISH]);
    if (letters.every((letter, code) => letter.charCodeAt(0) - 97 !== code)) return letters;
  }
}
/** Letters to begin with. One that comes only once says little, so it is taken last. */
function gifts(cells: Cells, many: number, rng: Rng): number[] {
  const codes = rng.shuffle(codesIn(cells));
  return [...codes.filter((code) => count(cells, code) > 1), ...codes.filter((code) => count(cells, code) === 1)].slice(0, many).sort((a, b) => a - b);
}

/** Runs of letters: where each word begins, and how far it goes. An apostrophe is part of a word. */
function wordsIn(cells: Cells): number[][] {
  const words: number[][] = [[]];
  cells.forEach((one, at) => {
    if (typeof one === 'number') words.at(-1)!.push(at);
    else if (one !== "'") words.push([]);
  });
  return words.filter((word) => word.length > 0);
}

// ---------- the computer player ----------

/**
 * What each code stands for, by the saying whose letters fall like these: as
 * someone who has read a lot knows a line again. It looks at what is on the
 * page, and at the book the sayings are from.
 */
export function recognise(cells: Cells): string[] | null {
  for (const { text } of sayings('any')) {
    if (text.length !== cells.length) continue;
    const letters: string[] = Array(26).fill('');
    const fits = cells.every((one, at) => {
      const sign = text[at]!.toLowerCase();
      if (typeof one === 'string') return one === sign;
      if (!letters[one] && /[a-z]/.test(sign) && !letters.includes(sign)) letters[one] = sign;
      return letters[one] === sign;
    });
    if (fits) return letters;
  }
  return null;
}

const puzzle: Puzzle<typeof options, Board, Move, Seen> = {
  options,

  make({ given, code, shown, length }, rng) {
    const quote = { ...rng.pick(sayings(length)) };
    const alphabet = mixed(rng);
    const cells: Cells = [...quote.text.toLowerCase()].map((sign) => (/[a-z]/.test(sign) ? alphabet.indexOf(sign) : sign));
    const answer = alphabet.map((letter, n) => (cells.includes(n) ? letter : ''));
    const gift = gifts(cells, given, rng);
    return { kind: code, shown, cells, answer, found: answer.map((letter, n) => (gift.includes(n) ? letter : '')), given: gift, quote };
  },

  act(board, { code, letter }, ctx) {
    const { cells, found, kind, shown } = board;
    if (!Number.isInteger(code) || !cells.includes(code)) return refuse('code', 'That is not in the text.');
    if (typeof letter !== 'string' || !/^[a-z]?$/.test(letter)) return refuse('letter', 'Write a letter from A to Z.');
    const name = nameOf(kind, code);
    if (board.given.includes(code)) return refuse('given', `${name} was given: it is ${found[code]!.toUpperCase()}.`);
    if (settled(board, code)) return refuse('right', `${name} is right as it is.`);
    if (!letter) {
      if (!found[code]) return refuse('empty', 'There is nothing to clear.');
      found[code] = '';
      return ctx.note('fade', { code });
    }
    if (found[code] === letter) return refuse('same', 'That letter is there already.');
    // Two codes never stand for the same letter, so it goes from the one to the other.
    const from = found.indexOf(letter);
    if (from >= 0 && settled(board, from)) return refuse('used', `${letter.toUpperCase()} is in its place already: it is ${nameOf(kind, from)}.`);
    if (from >= 0) found[from] = '';
    found[code] = letter;
    const slip = shown && !right(board, code);
    ctx.note(slip ? 'wrong' : 'letter', { code, letter, from });
    if (!shown || slip) return;
    const whole = wordsIn(cells).filter((word) => word.some((at) => cells[at] === code) && word.every((at) => right(board, cells[at] as number)));
    if (whole.length) ctx.note('score', { cells: whole.flat() });
  },
  // Any letter for any code: too many to list.
  actions: () => null,
  state: (board) => (solved(board) ? 'solved' : null),

  view(board, over = false) {
    const { kind, shown, cells, found, given, answer, quote } = board;
    return { kind, shown, cells, found, given, wrong: shown || over ? wrong(board) : [], quote: over || solved(board) ? quote : null, answer: over ? answer : null };
  },
  // Where wrong letters are not shown, all that are written count, or this would tell.
  progress(board) {
    const codes = codesIn(board.cells).filter((code) => !board.given.includes(code));
    return { done: codes.filter((code) => (board.shown ? right(board, code) : board.found[code] !== '')).length, of: codes.length };
  },

  next({ cells, found, wrong }, { level, rng }) {
    const truth = recognise(cells);
    if (!truth) return null;
    const codes = codesIn(cells).sort((a, b) => count(cells, b) - count(cells, a) || a - b);
    const open = codes.filter((code) => !found[code]);
    const slip = codes.find((code) => found[code] && found[code] !== truth[code]);
    // A weak player takes a while to see that something is not right.
    if (slip !== undefined && (level === 3 || wrong.length || !open.length || rng.chance(level, 3))) return { code: slip, letter: truth[slip]! };
    // It goes by how often a letter is used, which is right only now and then.
    if (open.length > 3 && level < 3 && rng.chance(1, [4, 9][level - 1]!)) {
      const most = open[0]!;
      const own = nameOf('letters', most).toLowerCase();
      return { code: most, letter: [...ENGLISH].find((letter) => letter !== own && !found.includes(letter))! };
    }
    const code = level === 1 ? rng.pick(open) : open[0]!;
    return { code, letter: truth[code]! };
  },
  say: ({ kind }, { code, letter }) => `${nameOf(kind, code)} ${letter ? `is ${letter.toUpperCase()}` : 'cleared'}`,
  // With wrong letters shown, whoever tries every letter in turn would be the fastest.
  daily: { options: { shown: false }, best: 'fastest' },

  /** The codes that are not known get other letters: none that the player was told is wrong. */
  redeal(board, rng) {
    if (solved(board)) return board;
    const codes = codesIn(board.cells).filter((code) => !settled(board, code));
    const free = [...ENGLISH].filter((letter) => !board.answer.some((one, code) => one === letter && !codes.includes(code)));
    const was = board.answer;
    for (let k = 0; k < 200; k++) {
      const letters = rng.shuffle([...free]);
      board.answer = was.map((letter, code) => (codes.includes(code) ? letters[codes.indexOf(code)]! : letter));
      if (!solved(board) && (!board.shown || codes.every((code) => !right(board, code)))) return { ...board, quote: rng.pick(QUOTES) };
    }
    return { ...board, answer: was };
  },
};

type State = Boards<Board>;
const base = puzzleGame(puzzle);

export const game = defineGame<typeof base.options, State, Move, PuzzleView<Seen>>({
  ...base,
  view(state, seat, ended) {
    const seen = base.view!(state, seat, ended);
    if (seat !== null || state.shared || ended || this.over(state)) return seen;
    // Whoever watches a race could pass on what they read, so they see only what was given.
    const first = state.boards[0]!;
    return { ...seen, board: puzzle.view({ ...first, found: first.found.map((letter, code) => (first.given.includes(code) ? letter : '')) }) };
  },
  /** The first letters take the longest: with every one, the words are easier to read. */
  pace(state, seat, level) {
    const board = state.boards[state.shared ? 0 : seat]!;
    const { done, of } = puzzle.progress(board);
    return div([28_000, 14_000, 6_000][level - 1]! * (145 - div(80 * done, of) + ((done * 37 + seat * 23) % 21)), 110);
  },
});
