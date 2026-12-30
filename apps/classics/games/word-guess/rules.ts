// Guess the hidden word. After each guess every letter is marked: in its
// place, elsewhere in the word, or not in it. With several words at once, one
// guess goes on all of them.
import { choice, defineGame, div, flag, puzzleGame, range, refuse, type Boards, type Puzzle, type PuzzleView, type Rng } from '../../kit/rules/index.ts';
import { answerWords, commonWords, shortDictionary, type Level } from '../../kit/words/index.ts';

const options = {
  letters: range('Letters', 4, 7, 5, 'How long the hidden word is.'),
  guesses: choice('Guesses', [[5, '5'], [6, '6'], [8, '8']], 6, 'For one word. Each word more adds one guess.'),
  boards: choice('Words at once', [[1, 'One'], [2, 'Two'], [4, 'Four']], 1, 'Every guess goes on all of them.'),
  strict: flag('Strict', false, 'A guess must use what you know: letters in place stay, and letters found are used.'),
};

/** 2 is in its place, 1 elsewhere in the word, 0 not in it. */
export type Mark = 0 | 1 | 2;
export interface Guess {
  word: string;
}
interface Board {
  /** The hidden words, one for each board. */
  answers: string[];
  words: string[];
  tries: number;
  strict: boolean;
}
/** A player's boards, as someone may see them. */
export interface Seen {
  letters: number;
  /** How many guesses there are in all. */
  tries: number;
  strict: boolean;
  /** The guesses, the first first. */
  words: string[];
  /** For each hidden word: the marks of each guess until it was found, and with which guess that was, or 0. */
  boards: { marks: Mark[][]; found: number; answer: string | null }[];
}
export interface View extends PuzzleView<Seen> {
  /** How many guesses are on each player's boards, by seat. */
  guesses: number[];
  /** Everyone's boards, by seat, once a race is over. Until then even their marks would tell of the word. */
  everyone: Seen[];
}

// ---------- marks ----------

const POWERS = [1, 3, 9, 27, 81, 243, 729, 2187];
const codeOf = (word: string, at: number) => word.charCodeAt(at) - 97;
const spare = new Int8Array(26);

/**
 * The marks of a guess as one number, a digit of base 3 for each letter. The
 * word gives each of its letters once: first to those in place, then to the
 * others from the left. So a second E is "not in it" when the word has one.
 */
function compare(guess: string, answer: string): number {
  let marks = 0;
  for (let at = 0; at < answer.length; at++) {
    if (guess[at] === answer[at]) marks += 2 * POWERS[at]!;
    else spare[codeOf(answer, at)]!++;
  }
  for (let at = 0; at < answer.length; at++) {
    const letter = codeOf(guess, at);
    if (guess[at] !== answer[at] && spare[letter]! > 0) {
      spare[letter]!--;
      marks += POWERS[at]!;
    }
  }
  spare.fill(0);
  return marks;
}
const digits = (marks: number, letters: number): Mark[] => Array.from({ length: letters }, (_, at) => (div(marks, POWERS[at]!) % 3) as Mark);
const number = (marks: readonly Mark[]): number => marks.reduce<number>((sum, mark, at) => sum + mark * POWERS[at]!, 0);
export const marksOf = (guess: string, answer: string): Mark[] => digits(compare(guess, answer), answer.length);

const count = (word: string, letter: string): number => word.split(letter).length - 1;
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

/** What an earlier guess found and `word` does not use, as something to tell the player; or null. */
function unused(word: string, guess: string, marks: readonly Mark[]): string | null {
  const gone = marks.findIndex((mark, at) => mark === 2 && word[at] !== guess[at]);
  if (gone >= 0) return `Strict: the ${NTH[gone]} letter must be ${guess[gone]!.toUpperCase()}.`;
  for (const letter of new Set(guess)) {
    const least = marks.filter((mark, at) => mark > 0 && guess[at] === letter).length;
    if (count(word, letter) < least) return `Strict: the word must have ${letter.toUpperCase()}${['', ' twice', ' three times'][least - 1] ?? ` ${least} times`}.`;
  }
  return null;
}

// ---------- the puzzle ----------

const solved = (board: Board) => board.answers.every((answer) => board.words.includes(answer));

/** Its `answers` show once it is over. */
function see(board: Board, over = false): Seen {
  const size = board.answers[0]!.length;
  return {
    letters: size,
    tries: board.tries,
    strict: board.strict,
    words: board.words,
    boards: board.answers.map((answer) => {
      const found = board.words.indexOf(answer) + 1;
      return { marks: board.words.slice(0, found || undefined).map((word) => marksOf(word, answer)), found, answer: over ? answer : null };
    }),
  };
}

// ---------- the computer player ----------

/** At most `most` of a list, evenly spread over it. */
const some = <T>(list: readonly T[], most: number): readonly T[] => (list.length <= most ? list : Array.from({ length: most }, (_, n) => list[div(n * list.length, most)]!));
const buckets = new Int32Array(POWERS[7]!);

/** How many words are left on average, in thousandths, after a guess where any of `left` may be the word. */
function remaining(guess: string, left: readonly string[]): number {
  buckets.fill(0, 0, POWERS[guess.length]);
  let sum = 0;
  for (const word of left) {
    if (word === guess) continue;
    // One more word in a bucket of n makes its square 2n + 1 larger.
    sum += 2 * buckets[compare(guess, word)]!++ + 1;
  }
  return div(sum * 1000, left.length);
}

function choose(view: Seen, level: 1 | 2 | 3, rng: Rng): string {
  const { letters, words } = view;
  const open = view.boards.filter((board) => !board.found);
  /** The words a board may still hide. A weak player minds only what was found, not what was ruled out. */
  const fitting = (list: string[], { marks }: Seen['boards'][number]) => {
    const told = marks.map(number);
    return list.filter((word) => !words.includes(word) && words.every((guess, n) => (level === 1 ? unused(word, guess, marks[n]!) === null : compare(guess, word) === told[n])));
  };
  // Medium and hard know more words than are ever hidden, as a person does.
  const known = commonWords(letters, [1, 3, 2][level - 1] as Level);
  const left = open.map((board) => {
    const mine = fitting(known, board);
    return mine.length ? mine : fitting(answerWords(letters), board);
  });
  const sure = left.find((list) => list.length === 1);
  if (sure) return sure[0]!;
  if (level < 3) return rng.pick(level === 1 ? rng.pick(left) : left.reduce((best, list) => (list.length < best.length ? list : best)));
  // The guess that leaves the fewest words. One that cannot be right may still
  // tell more, while there are guesses to spare.
  const probes = !words.length || view.strict || view.tries - words.length <= open.length ? [] : some(rng.shuffle([...known]), 160);
  const spread = div(480, open.length);
  const samples = left.map((list) => some(list, spread));
  const pool = [...new Set([...left.flatMap((list) => some(rng.shuffle([...list]), 60)), ...probes])];
  let best = pool[0]!;
  let least = Infinity;
  for (const guess of pool) {
    const cost = samples.reduce((sum, list) => sum + remaining(guess, list), 0);
    if (cost < least) [best, least] = [guess, cost];
  }
  return best;
}

const puzzle: Puzzle<typeof options, Board, Guess, Seen> = {
  options,
  check: (o) => (o.strict && o.boards > 1 ? 'Strict goes with one word: several ask for different letters.' : null),
  make: (o, rng) => ({ answers: rng.shuffle(answerWords(o.letters)).slice(0, o.boards), words: [], tries: o.guesses + o.boards - 1, strict: o.strict }),
  act(board, action, ctx) {
    if (typeof action.word !== 'string') return refuse('word', 'Send a word.');
    const word = action.word.toLowerCase();
    const letters = board.answers[0]!.length;
    if (word.length !== letters) return refuse('length', `The word has ${letters} letters.`);
    if (!shortDictionary().isWord(word)) return refuse('list', `“${word}” is not in the word list.`);
    if (board.words.includes(word)) return refuse('again', `“${word}” is on the board already.`);
    if (board.strict) {
      for (const guess of board.words) {
        const why = unused(word, guess, marksOf(guess, board.answers[0]!));
        if (why) return refuse('strict', why);
      }
    }
    board.words.push(word);
    ctx.note('reveal', { row: board.words.length - 1 });
  },
  actions: () => null,
  state: (board) => (solved(board) ? 'solved' : board.words.length >= board.tries ? 'stuck' : null),
  view: see,
  progress: (board) => ({ done: board.answers.filter((answer) => board.words.includes(answer)).length, of: board.answers.length }),
  next: (view, { level, rng }) => ({ word: choose(view, level, rng) }),
  say: (_, { word }) => word.toLowerCase(),
  // Taking a guess back would keep what it told.
  undo: false,
  daily: { best: 'lowest' },
};

// ---------- the game ----------

type State = Boards<Board>;
const base = puzzleGame(puzzle);
const boardOf = (state: State, seat: number): Board => state.boards[state.shared ? 0 : seat]!;
const guesses = (n: number) => `${n} ${n === 1 ? 'guess' : 'guesses'}`;
const list = (words: string[]) => (words.length === 1 ? `the word was ${words[0]}` : `the words were ${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

export const game = defineGame<typeof base.options, State, Guess, View>({
  ...base,
  // The fewest guesses win a race, and the first of those who took as many. Not
  // found counts as one guess more than there are.
  over(state) {
    const { done, out, seats, shared } = state;
    if (done.length + out.length < seats) return null;
    const answers = list(state.boards[0]!.answers);
    const scores = Array.from({ length: seats }, (_, seat) => (done.includes(seat) ? boardOf(state, seat).words.length : boardOf(state, seat).tries + 1));
    if (shared) return done.length ? { winners: [...done], reason: `Solved with ${guesses(scores[0]!)}`, scores } : { winners: [], reason: `Out of guesses: ${answers}` };
    if (!done.length) return { winners: [], reason: `Nobody solved it: ${answers}`, scores };
    const best = done.filter((seat) => scores[seat] === Math.min(...scores));
    return { winners: [best[0]!], reason: `${best.length > 1 ? `First to solve it with ${guesses(Math.min(...scores))}` : 'Fewest guesses'}: ${answers}`, scores };
  },
  view(state, seat, ended = false) {
    const over = ended || this.over(state) !== null;
    const all = Array.from({ length: state.seats }, (_, n) => boardOf(state, n));
    // Whoever watches a race could pass on what they read, so they see an empty board.
    const own = seat === null && !state.shared && !over ? { ...all[0]!, words: [] } : all[seat ?? 0]!;
    return {
      ...base.view!(state, seat, ended),
      board: see(own, over),
      guesses: all.map((board) => board.words.length),
      everyone: over && !state.shared ? all.map((board) => see(board, over)) : [],
    };
  },
  // A race hides the same words from all, so they are dealt again as one, and
  // whoever had found a word still has.
  redeal(state, seat, rng) {
    const { answers, words } = boardOf(state, seat);
    const guessed = state.boards.flatMap((board) => board.words);
    const dealt = answers.map((was) => rng.pick(answerWords(was.length).filter((word) => word === was || (!guessed.includes(word) && words.every((guess) => compare(guess, word) === compare(guess, was))))));
    if (new Set(dealt).size < dealt.length) return state;
    return { ...state, boards: state.boards.map((board) => ({ ...board, answers: dealt, words: board.words.map((word) => dealt[answers.indexOf(word)] ?? word) })) };
  },
  // Once someone has finished, nobody should wait long for a computer player.
  pace: (state, seat, level) => (state.done.length + state.out.length ? 2200 : [12_000, 9_000, 7_000][level - 1]! + 400 * boardOf(state, seat).words.length),
});
