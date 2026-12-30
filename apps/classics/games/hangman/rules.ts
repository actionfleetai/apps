// Guess the hidden word letter by letter before the misses run out. The page
// draws the misses as something that comes to its end bit by bit: a flower, a
// snowman, a sandcastle. Played alone, as a race for one word, together on one
// board, or with a word that each of two gives the other.
import { choice, copy, defineGame, div, flag, refuse, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { CATEGORIES, commonWords, dictionary, wordsIn } from '../../kit/words/index.ts';

/** How long a word is, from and to. */
const SPAN = { any: [5, 14], short: [3, 5], medium: [6, 7], long: [8, 14] } as const;

const options = {
  category: choice('Words', [['any', 'Of every kind'], ...CATEGORIES.map(({ id, name }) => [id, name] as const)] as [string, string][], 'any', 'What the hidden word is about.'),
  clue: flag('Show the category', true, 'It is written above the word.'),
  misses: choice('Misses', [[6, '6'], [8, '8'], [10, '10']], 8, 'With the last of them the word is lost.'),
  length: choice('Length', [['any', 'Any'], ['short', '3 to 5'], ['medium', '6 or 7'], ['long', '8 or more']], 'any', 'How many letters the word has. Any is 5 or more, and 3 or more for a word of your own.'),
  given: choice('Letters given', [['none', 'None'], ['vowels', 'Vowels'], ['ends', 'First and last']], 'none', 'They are in their places from the start, wherever the word has them.'),
  play: choice('With others', [['race', 'Race'], ['together', 'Together'], ['words', 'Your words']], 'race', 'Race: the same word for each. Together: one board for all. Your words: two players, and each gives the other a word.'),
};
type O = Values<typeof options>;

export type Move = { letter: string } | { word: string };

interface Board {
  /** '' until the other player has given it. */
  word: string;
  /** What the word is about, for whoever guesses; '' if that is not told. */
  clue: string;
  /** Letters known from the start, whether the word has them or not. */
  given: string;
  /** Letters guessed, the first first. */
  tried: string;
  /** With this many misses it is lost. */
  tries: number;
}
export interface State {
  o: O;
  seats: number;
  /** One for each seat, or a single one for all. */
  boards: Board[];
}

/** A board as someone may see it. */
export interface Seen {
  /** The word, a letter for each place, and null where it is not known. */
  letters: (string | null)[];
  clue: string;
  /** Letters that are in the word, and letters that are not: guessed or given. */
  right: string;
  wrong: string;
  /** The last letter guessed, or ''. */
  last: string;
  /** Misses so far, and how many there may be. */
  missed: number;
  tries: number;
  /** The whole word, once it may be told; or null. */
  word: string | null;
}
export interface View {
  /** The seat that sees this, or null for someone who only watches. */
  seat: number | null;
  /** 'give' while the players choose words for each other. */
  phase: 'give' | 'guess';
  /** How long a word may be that you give, from and to. */
  span: readonly [number, number];
  /** Null while words are chosen. Empty for someone who watches a race, for they could pass on what they read. */
  board: Seen | null;
  /** The word you gave the other player, and what they have found of it. */
  mine: Seen | null;
  /** How far each seat is. */
  progress: { found: number; of: number; left: number; done: boolean }[];
  /** All play on one board. */
  shared: boolean;
}

// ---------- a board ----------

const VOWELS = 'aeiou';
const givenOf = (word: string, how: O['given']): string => (how === 'vowels' ? VOWELS : how === 'ends' && word ? [...new Set([word[0]!, word.at(-1)!])].join('') : '');
const boardFor = (word: string, clue: string, o: O): Board => ({ word, clue, given: givenOf(word, o.given), tried: '', tries: o.misses });

const knows = (board: Board, letter: string) => board.tried.includes(letter) || board.given.includes(letter);
const foundIn = (board: Board) => [...board.word].filter((letter) => knows(board, letter)).length;
const missedOn = (board: Board) => [...board.tried].filter((letter) => !board.word.includes(letter)).length;
const solved = (board: Board) => board.word !== '' && foundIn(board) === board.word.length;
const ended = (board: Board) => solved(board) || missedOn(board) >= board.tries;
/** What counts: the misses that are left, or nothing if the word was not found. */
const scoreOf = (board: Board) => (solved(board) ? board.tries - missedOn(board) : 0);

function see(board: Board, tell: boolean): Seen {
  const known = [...new Set(board.given + board.tried)];
  return {
    letters: [...board.word].map((letter) => (knows(board, letter) ? letter : null)),
    clue: board.clue,
    right: known.filter((letter) => board.word.includes(letter)).join(''),
    wrong: known.filter((letter) => !board.word.includes(letter)).join(''),
    last: board.tried.at(-1) ?? '',
    missed: missedOn(board), tries: board.tries, word: tell ? board.word : null,
  };
}

// ---------- the words ----------

const fits = (word: string, [least, most]: readonly [number, number]) => word.length >= least && word.length <= most;
const listOf = (id: string, length: O['length']) => wordsIn(CATEGORIES.find((one) => one.id === id)!).filter((word) => fits(word, SPAN[length]));
const nameOf = (id: string) => CATEGORIES.find((one) => one.id === id)!.name;

/** How long a word may be that a player gives. A short one is hard to guess, but it is theirs to choose. */
const spanOf = (length: O['length']): readonly [number, number] => (length === 'any' ? [3, 14] : SPAN[length]);

const cache = new Map<string, readonly string[]>();
/** The words a player might think of: of one length, about one thing if they were told what. */
function known(length: number, clue: string, common: boolean): readonly string[] {
  const key = `${length} ${clue} ${common}`;
  let words = cache.get(key);
  if (!words) {
    const about = CATEGORIES.filter(({ name }) => !clue || name === clue).flatMap((one) => wordsIn(one)).filter((word) => word.length === length);
    cache.set(key, (words = [...new Set([...about, ...(common ? commonWords(length) : [])])]));
  }
  return words;
}

// ---------- the computer player ----------

/** The letters of English, the commonest first. */
const COMMON = 'etaoinshrdlucmfwypvbgkqjxz';

function guess(board: Seen, level: 1 | 2 | 3, given: boolean, rng: Rng): string {
  const { letters, right, wrong } = board;
  const free = [...COMMON].filter((letter) => !right.includes(letter) && !wrong.includes(letter));
  // Easy often picks any letter that comes to mind, medium now and then.
  if (level === 1 && rng.chance(3, 5)) return rng.pick(free.slice(0, 18));
  if (level === 2 && rng.chance(1, 4)) return rng.pick(free.slice(0, 9));
  // Only hard thinks of what the word is about.
  const left = known(letters.length, level === 3 ? board.clue : '', given).filter((word) => letters.every((letter, at) => (letter ? word[at] === letter : free.includes(word[at]!))));
  const times = (letter: string) => left.reduce((sum, word) => sum + Number(word.includes(letter)), 0);
  let best = free[0]!;
  let most = 0;
  for (const letter of free) {
    const count = times(letter);
    if (count > most) [best, most] = [letter, count];
  }
  return best;
}

/** A word for the other player: easy ones have common letters, hard ones do not. */
function give(length: O['length'], level: 1 | 2 | 3, rng: Rng): string {
  const some = Array.from({ length: 12 }, () => rng.pick(listOf(rng.pick(CATEGORIES).id, length)));
  const rare = (word: string) => div([...new Set(word)].reduce((sum, letter) => sum + COMMON.indexOf(letter), 0) * 100, new Set(word).size);
  some.sort((a, b) => rare(a) - rare(b));
  return some[[1, 6, 10][level - 1]!]!;
}

// ---------- the game ----------

const boardOf = (state: State, seat: number): Board => state.boards[state.boards.length === 1 ? 0 : seat]!;
const giving = (state: State) => state.boards.some((board) => !board.word);
const finished = (state: State, seat: number) => ended(boardOf(state, seat));
const everyone = (state: State) => Array.from({ length: state.seats }, (_, seat) => seat);
const leftText = (n: number) => `${n} ${n === 1 ? 'miss' : 'misses'} left`;

function over(state: State): Result | null {
  if (!state.boards.every(ended)) return null;
  const scores = everyone(state).map((seat) => scoreOf(boardOf(state, seat)));
  const best = Math.max(...scores);
  const { word } = state.boards[0]!;
  // Alone, the page has the misses left for a heading.
  if (state.boards.length === 1) return best ? { winners: everyone(state), reason: state.seats === 1 ? 'Solved' : `Solved with ${leftText(best)}`, scores } : { winners: [], reason: `Out of misses: the word was ${word}`, scores };
  // Who is level shares it: on one device they play one after the other, so nobody can be sooner.
  const winners = everyone(state).filter((seat) => best && scores[seat] === best);
  if (state.o.play === 'words') {
    const reason = !best ? 'Neither word was found' : winners.length > 1 ? `Both had ${leftText(best)}` : scores.includes(0) ? 'Only one word was found' : 'Most misses left';
    return { winners, reason, scores };
  }
  return { winners, reason: `${best ? 'Most misses left' : 'Out of misses'}: the word was ${word}`, scores };
}

/** Another word for these boards that shows the same on `open`, and counts the same on the others; or the same word if there is none. */
function another(boards: Board[], open: Board, pool: readonly string[], o: O, rng: Rng): string {
  const was = boards[0]!.word;
  const alike = (word: string) => {
    if (word.length !== was.length) return false;
    const given = givenOf(word, o.given);
    return boards.every((board) => {
      const now = { ...board, word, given };
      if ([...given].some((letter) => board.tried.includes(letter)) || foundIn(now) !== foundIn(board) || missedOn(now) !== missedOn(board)) return false;
      return board !== open || JSON.stringify(see(now, false)) === JSON.stringify(see(board, false));
    });
  };
  const others = pool.filter((word) => word !== was && alike(word));
  return others.length ? rng.pick(others) : was;
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.play === 'words' && o.category !== 'any' ? 'Your words can be about anything, so set “Words” to “Of every kind”.' : null),
  seats: (o) => (o.play === 'words' ? [2, 2] : o.play === 'together' ? [2, 4] : [1, 4]),
  sides: (o, seats) => Array.from({ length: seats }, (_, seat) => (o.play === 'together' ? 0 : seat)),
  setup(o, seats, { rng }) {
    const own = o.play === 'words';
    const id = o.category === 'any' ? rng.pick(CATEGORIES).id : o.category;
    const first = own ? boardFor('', '', o) : boardFor(rng.pick(listOf(id, o.length)), o.clue ? nameOf(id) : '', o);
    return { o, seats, boards: Array.from({ length: o.play === 'together' ? 1 : seats }, () => copy(first)) };
  },
  turn: (state) => (giving(state) ? everyone(state).filter((seat) => !state.boards[1 - seat]!.word) : everyone(state).filter((seat) => !finished(state, seat))),
  moves(state, seat) {
    if (giving(state)) return null;
    const board = boardOf(state, seat);
    return [...'abcdefghijklmnopqrstuvwxyz'].filter((letter) => !knows(board, letter)).map((letter) => ({ letter }));
  },
  play(state, seat, move, ctx) {
    if (giving(state)) {
      if (!('word' in move) || typeof move.word !== 'string') return refuse('word', 'Give the other player a word.');
      const word = move.word.toLowerCase();
      const [least, most] = spanOf(state.o.length);
      if (!fits(word, [least, most])) return refuse('length', `The word needs ${least} to ${most} letters.`);
      if (!dictionary().isWord(word)) return refuse('list', `“${word}” is not in the word list.`);
      const board = boardFor(word, '', state.o);
      if (solved(board)) return refuse('given', 'Every letter of that word is given.');
      state.boards[1 - seat] = board;
      return ctx.note('slide', undefined, [seat]);
    }
    if (!('letter' in move) || typeof move.letter !== 'string' || !/^[a-z]$/.test(move.letter)) return refuse('letter', 'Pick a letter.');
    const board = boardOf(state, seat);
    if (knows(board, move.letter)) return refuse('again', `${move.letter.toUpperCase()} is known already.`);
    board.tried += move.letter;
    // In a race nobody hears how another is doing.
    ctx.note(board.word.includes(move.letter) ? 'place' : 'wrong', { letter: move.letter }, state.boards.length > 1 ? [seat] : undefined);
  },
  over,
  view(state, seat, stopped = false) {
    const told = stopped || over(state) !== null;
    const phase = giving(state) ? 'give' : 'guess';
    const shared = state.boards.length === 1;
    const hides = seat === null && !shared && !told;
    const { o } = state;
    return {
      seat,
      phase,
      span: spanOf(o.length),
      board: phase === 'give' ? null : hides ? see({ word: '', clue: '', given: '', tried: '', tries: o.misses }, false) : see(boardOf(state, seat ?? 0), told),
      mine: o.play === 'words' && seat !== null && state.boards[1 - seat]!.word ? see(state.boards[1 - seat]!, true) : null,
      progress: everyone(state).map((n) => {
        const board = boardOf(state, n);
        return phase === 'give' ? { found: 0, of: 0, left: o.misses, done: state.boards[1 - n]!.word !== '' } : { found: foundIn(board), of: board.word.length, left: o.misses - missedOn(board), done: finished(state, n) };
      }),
      shared,
    };
  },
  bot(view, { level, options: o, rng }) {
    return view.phase === 'give' ? { word: give(o.length, level, rng) } : { letter: guess(view.board!, level, o.play === 'words', rng) };
  },
  // On one board the others get time to think. Once someone has finished, nobody should wait long.
  pace: (state, seat, level) => (giving(state) ? 2500 : state.boards.length === 1 ? 7000 : state.boards.some(ended) ? 1500 : [6000, 4500, 3600][level - 1]!),
  say(before, _, move) {
    // Everyone reads the list, so in a race it stays empty.
    if (!('letter' in move) || before.boards.length > 1 || giving(before)) return '';
    return `${move.letter.toUpperCase()}${before.boards[0]!.word.includes(move.letter) ? '' : ' ✕'}`;
  },
  // Taking a letter back would keep what it told.
  undo: 'never',
  // Also once a shared board is lost: the page then says that nobody solved it, and not that it is a draw.
  apart: (state) => state.boards.length > 1 || over(state)?.winners.length === 0,
  hidden: true,
  redeal(state, seat, rng) {
    const { o, boards } = state;
    if (o.play === 'words') {
      const own = boards[seat]!;
      if (!own.word) return state;
      const word = giving(state) ? rng.pick(known(6, '', false)) : another([own], own, known(own.word.length, '', true), o, rng);
      boards[seat] = { ...own, word, given: givenOf(word, o.given) };
      return state;
    }
    const word = another(boards, boardOf(state, seat), known(boards[0]!.word.length, o.clue ? boards[0]!.clue : '', false), o, rng);
    // What the others guessed is hidden as well: at least in which order.
    return { ...state, boards: boards.map((board, n) => ({ ...board, word, given: givenOf(word, o.given), tried: boards.length === 1 || n === seat ? board.tried : rng.shuffle([...board.tried]).join('') })) };
  },
  daily: { best: 'highest' },
});
