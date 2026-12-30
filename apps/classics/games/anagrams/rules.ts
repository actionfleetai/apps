// Words out of a few letters, two ways. "Find them all": one set of letters and
// every common word they make. "Untangle": ten jumbled words, one after another.
// Both count a point for each letter that a player places without help.
import { choice, defineGame, div, puzzleGame, range, refuse, type Boards, type PlayCtx, type Puzzle, type PuzzleView, type Refusal, type Rng } from '../../kit/rules/index.ts';
import { answerWords, commonness, shortDictionary, wordsFrom } from '../../kit/words/index.ts';

const options = {
  mode: choice('Game', [['find', 'Find them all'], ['untangle', 'Untangle']], 'find', 'All the words in one set of letters, or ten jumbled words, one by one.'),
  letters: range('Letters', 5, 8, 7, 'How many letters there are. With eight, words have four or more.'),
  time: choice('Time', [[0, 'None'], [60, '1 min'], [120, '2 min']], 120, 'For the whole game.'),
};

/** How many jumbled words there are to untangle. */
export const JUMBLES = 10;
/** In a race without a clock, the others have this long once someone has untangled all. */
export const LAST_MS = 60_000;
/** A round has at least and at most so many words, by the number of letters: enough to look for, and few enough to see. */
const MANY: Record<number, readonly [number, number]> = { 5: [6, 16], 6: [9, 20], 7: [13, 24], 8: [13, 26] };
const shortestOf = (letters: number) => (letters === 8 ? 4 : 3);

export type Move =
  | { word: string }
  /** The next letter of a word, for a point. */
  | { help: true }
  /** Untangle: this word later. */
  | { pass: true }
  /** Find them all: enough. Round one board everyone has to say so. */
  | { done: true };

interface Common {
  points: number;
  /** When the last points came: between two with as many, the sooner wins. */
  at: number;
}
interface FindBoard extends Common {
  mode: 'find';
  letters: string;
  /** The words to find: the short ones first, then by the alphabet. */
  words: string[];
  /** For each of them, how many of its letters were given away. */
  helps: number[];
  /** What was found, in that order, rarer words too. */
  found: string[];
  /** The seats that have had enough, and how many it takes. */
  asked: number[];
  needs: number;
}
interface UntangleBoard extends Common {
  mode: 'untangle';
  jumbles: { answer: string; letters: string }[];
  helps: number[];
  /** What was played for each, or ''. */
  solved: string[];
  /** Those still to do, the one on the table first. */
  queue: number[];
  /** How many have been on the table: the player knows nothing of the others. */
  met: number;
}
export type Board = FindBoard | UntangleBoard;

export interface Slot {
  length: number;
  /** The letters given away. */
  given: string;
  /** Once it is found, or the game is over. */
  word: string | null;
  got: boolean;
}
export interface Seen {
  mode: 'find' | 'untangle';
  /** What there is to make words of now, as it lies on the table. '' when all is done. */
  letters: string;
  shortest: number;
  slots: Slot[];
  /** Untangle: which slot is on the table, or -1, and which were passed. */
  now: number;
  passed: number[];
  /** Rarer words found. */
  bonus: string[];
  points: number;
  /** Alone and together: as many points as it takes to win, and the most without rarer words. */
  goal: number;
  most: number;
  last: { word: string; points: number; bonus: boolean } | null;
  asked: number[];
}
export interface View extends PuzzleView<Seen> {
  /** Someone has untangled all, and the time runs for the others. */
  hurry: boolean;
  /** The words each player found, by seat, once a race is over. */
  everyone: string[][];
}

// ---------- points ----------

const worth = (length: number, all: number, helps: number) => (length - helps) * (length === all ? 2 : 1);
/** A rarer word gives half as much. */
const bonusOf = (length: number, all: number) => div(worth(length, all, 0), 2);
const fullPoints = (words: string[], all: number) => words.reduce((sum, word) => sum + worth(word.length, all, 0), 0);
const pointsOf = (board: FindBoard, word: string) => {
  const n = board.words.indexOf(word);
  return n >= 0 ? worth(word.length, board.letters.length, board.helps[n]!) : bonusOf(word.length, board.letters.length);
};

// ---------- making one ----------

const sorted = (text: string) => [...text].sort().join('');
/** The British spelling where the letters make the American one as well: "centre", "colour". Nobody has to find both. */
const spelledTwice = (word: string) => (/[^aeiou]re$/.test(word) && commonness(`${word.slice(0, -2)}er`) > 0) || (/.{2}our$/.test(word) && commonness(`${word.slice(0, -2)}r`) > 0);
/** Counted as common, but hardly anyone thinks of it, and children should not have to. It is a bonus. */
const UNASKED = ['pis'];
const common = (letters: string, shortest: number) => wordsFrom(letters, shortDictionary(), shortest).filter((word) => (commonness(word) === 1 || commonness(word) === 2) && !spelledTwice(word) && !UNASKED.includes(word));

/** The letters of a word in another order, which is not a word itself. */
function jumble(word: string, rng: Rng): string {
  const letters = [...word];
  for (let tries = 0; ; tries++) {
    const text = rng.shuffle(letters).join('');
    if (!shortDictionary().isWord(text) || tries > 40) return text;
  }
}

function makeFind(size: number, rng: Rng): FindBoard {
  const [least, most] = MANY[size]!;
  const shortest = shortestOf(size);
  const long = rng.shuffle(answerWords(size));
  const fits = (word: string) => {
    const { length } = common(word, shortest);
    return length >= least && length <= most;
  };
  const word = long.find(fits)!;
  const words = common(word, shortest).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  return { mode: 'find', letters: jumble(word, rng), words, helps: words.map(() => 0), found: [], asked: [], needs: 1, points: 0, at: 0 };
}

/** Only one common word lies in the letters of each. */
const single = (word: string) => common(word, word.length).length === 1;
function makeUntangle(size: number, rng: Rng): UntangleBoard {
  const picked: string[] = [];
  for (const word of rng.shuffle(answerWords(size))) {
    if (single(word)) picked.push(word);
    if (picked.length === JUMBLES) break;
  }
  return {
    mode: 'untangle', jumbles: picked.map((answer) => ({ answer, letters: jumble(answer, rng) })), helps: picked.map(() => 0), solved: picked.map(() => ''),
    queue: picked.map((_, n) => n), met: 1, points: 0, at: 0,
  };
}

// ---------- playing ----------

const quoted = (word: string) => `“${word}”`;

function findWord(board: FindBoard, word: string, ctx: PlayCtx): void | Refusal {
  const { letters, found } = board;
  const shortest = shortestOf(letters.length);
  if (word.length < shortest) return refuse('short', `Words have ${shortest} letters or more.`);
  const rest = [...letters];
  for (const letter of word) {
    const at = rest.indexOf(letter);
    if (at < 0) return refuse('letters', `${quoted(word)} does not fit the letters.`);
    rest.splice(at, 1);
  }
  if (!shortDictionary().isWord(word)) return refuse('list', `${quoted(word)} is not in the word list.`);
  if (found.includes(word)) return refuse('again', `${quoted(word)} is found already.`);
  found.push(word);
  board.points += pointsOf(board, word);
  board.at = ctx.now;
  ctx.note(!board.words.includes(word) || word.length === letters.length ? 'chime' : 'good');
}

function untangleWord(board: UntangleBoard, word: string, ctx: PlayCtx): void | Refusal {
  const n = board.queue[0]!;
  const { letters } = board.jumbles[n]!;
  if (word.length !== letters.length) return refuse('all', 'Use all the letters.');
  if (sorted(word) !== sorted(letters)) return refuse('letters', `${quoted(word)} does not fit the letters.`);
  if (!shortDictionary().isWord(word)) return refuse('list', `${quoted(word)} is not in the word list.`);
  board.solved[n] = word;
  board.points += letters.length - board.helps[n]!;
  board.at = ctx.now;
  board.queue.shift();
  meet(board);
  ctx.note('good');
}
/** The first in the queue lies on the table now. */
const meet = (board: UntangleBoard) => void (board.met = Math.max(board.met, (board.queue[0] ?? 0) + 1));

/** Which word the next letter goes to: the one that has some already, else the shortest that is not found. The last letter is left to the player. */
function helped(board: Board): number {
  if (board.mode === 'untangle') return board.helps[board.queue[0]!]! < board.jumbles[0]!.answer.length - 1 ? board.queue[0]! : -1;
  const open = board.words.flatMap((word, n) => (board.found.includes(word) || board.helps[n]! >= word.length - 1 ? [] : [n]));
  return open.find((n) => board.helps[n]! > 0) ?? open[0] ?? -1;
}

const finished = (board: Board): boolean => (board.mode === 'find' ? board.words.every((word) => board.found.includes(word)) : board.queue.length === 0);
const goalOf = (most: number) => div(most * 2 + 4, 5);

function see(board: Board, over = false): Seen {
  const shared = { mode: board.mode, points: board.points };
  if (board.mode === 'untangle') {
    const size = board.jumbles[0]!.answer.length;
    const now = board.queue[0] ?? -1;
    const played = board.solved.filter(Boolean).length;
    return {
      ...shared, letters: over || now < 0 ? '' : board.jumbles[now]!.letters, shortest: size, now: over ? -1 : now, bonus: [], asked: [], last: null, goal: 0, most: played,
      passed: board.queue.slice(1).filter((n) => n < board.met),
      slots: board.jumbles.map(({ answer }, n) => {
        const got = board.solved[n] !== '';
        return { length: size, given: answer.slice(0, board.helps[n]), word: got ? board.solved[n]! : over ? answer : null, got };
      }),
    };
  }
  const { letters, words, helps, found } = board;
  const most = fullPoints(words, letters.length);
  const last = found.at(-1);
  return {
    ...shared, letters, shortest: shortestOf(letters.length), now: -1, passed: [], asked: board.asked, most, goal: goalOf(most),
    bonus: found.filter((word) => !words.includes(word)),
    last: last === undefined ? null : { word: last, points: pointsOf(board, last), bonus: !words.includes(last) },
    slots: words.map((word, n) => {
      const got = found.includes(word);
      return { length: word.length, given: word.slice(0, helps[n]), word: got || over ? word : null, got };
    }),
  };
}

const puzzle: Puzzle<typeof options, Board, Move, Seen> = {
  options,
  make: (o, rng) => (o.mode === 'find' ? makeFind(o.letters, rng) : makeUntangle(o.letters, rng)),
  act(board, action, ctx, seat = 0) {
    if ('word' in action) {
      if (typeof action.word !== 'string' || !/^[a-z]{1,8}$/i.test(action.word)) return refuse('word', 'Send a word.');
      const word = action.word.toLowerCase();
      return board.mode === 'find' ? findWord(board, word, ctx) : untangleWord(board, word, ctx);
    }
    if ('help' in action && action.help === true) {
      const n = helped(board);
      if (n < 0) return refuse('help', board.mode === 'find' ? 'Every word has all the letters it can get.' : 'Only the last letter is left.');
      board.helps[n]!++;
      return ctx.note('flip');
    }
    if ('pass' in action && action.pass === true && board.mode === 'untangle') {
      if (board.queue.length < 2) return refuse('pass', 'This is the last one.');
      board.queue.push(board.queue.shift()!);
      meet(board);
      return ctx.note('slide');
    }
    if ('done' in action && action.done === true && board.mode === 'find') {
      if (board.asked.includes(seat)) return refuse('done', 'The others have to say so too.');
      board.asked.push(seat);
      return;
    }
    return refuse('move', 'That is not a move.');
  },
  actions: () => null,
  state: (board) => (finished(board) ? 'solved' : board.mode === 'find' && board.asked.length >= board.needs ? 'stuck' : null),
  view: see,
  progress: (board) => (board.mode === 'find' ? { done: board.found.length, of: board.words.length } : { done: board.solved.filter(Boolean).length, of: JUMBLES }),
  score: (board) => board.points,
  next(view, { seat, level, rng }) {
    const { letters, slots, bonus } = view;
    /** Easy knows the words of every day, medium and hard all that count here. */
    const known = common(letters, view.shortest).filter((word) => level > 1 || (commonness(word) === 1 && (view.mode === 'untangle' || word.length < letters.length)));
    if (view.mode === 'untangle') {
      const word = known.find((one) => one.startsWith(slots[view.now]!.given));
      if (word) return { word };
      return slots[view.now]!.given.length < letters.length - 1 ? { help: true } : { word: common(letters, letters.length)[0]! };
    }
    const have = slots.flatMap(({ got, word }) => (got ? [word] : []));
    const left = known.filter((word) => !have.includes(word) && !bonus.includes(word)).sort((a, b) => a.length - b.length);
    // Only a hard one looks until it has them all: without a clock nobody could beat the others otherwise.
    const enough = level === 1 ? div(slots.length, 3) : level === 2 ? div(slots.length * 3, 4) : slots.length;
    // Nobody waits for one who has run dry, nor stays when the others have had enough.
    if (have.length >= enough || !left.length || view.asked.length) return view.asked.includes(seat) ? null : { done: true };
    // Short words come to mind first. A good player sees the long ones as soon.
    return { word: left[rng.below(Math.min(left.length, level === 1 ? 3 : level === 2 ? 7 : left.length))]! };
  },
  say(before, action) {
    if ('word' in action) return action.word.toLowerCase();
    return 'help' in action ? 'a letter' : 'pass' in action ? 'passed' : 'enough';
  },
  // Taking back would keep the letters that were given.
  undo: false,
  daily: { best: 'highest' },
  most: 6,
};

// ---------- the game ----------

type State = Boards<Board> & {
  /** Whether it is played against the clock. */
  timed: boolean;
  up: boolean;
  hurry: boolean;
};
const base = puzzleGame(puzzle);
const boardOf = (state: State, seat: number): Board => state.boards[state.shared ? 0 : seat]!;
const seatsOf = (state: State) => Array.from({ length: state.seats }, (_, seat) => seat);
/** How many of the words to find were found. */
const hits = (board: Board) => (board.mode === 'find' ? board.words.filter((word) => board.found.includes(word)) : board.solved.filter(Boolean)).length;

/** The points of a board to untangle, if all that is left on it goes well. */
const mostFor = (board: Board): number => (board.mode === 'untangle' ? board.queue.reduce((sum, n) => sum + board.jumbles[n]!.letters.length - board.helps[n]!, board.points) : Infinity);

/** As it was before anyone touched it. */
function untouched(board: Board): Board {
  const clean = { helps: board.helps.map(() => 0), points: 0, at: 0 };
  return board.mode === 'find' ? { ...board, ...clean, found: [], asked: [] } : { ...board, ...clean, solved: board.solved.map(() => ''), queue: board.solved.map((_, n) => n), met: 1 };
}

export const game = defineGame<typeof base.options, State, Move, View>({
  ...base,
  setup(o, seats, ctx) {
    const state: State = { ...(base.setup(o, seats, ctx) as Boards<Board>), timed: o.time > 0, up: false, hurry: false };
    if (state.shared) for (const board of state.boards) if (board.mode === 'find') board.needs = seats;
    if (o.time) ctx.wake(o.time * 1000);
    return state;
  },
  play(state, seat, move, ctx) {
    const said = base.play.call(this, state, seat, move, ctx);
    if (said) return said;
    // Some jumbles are never solved. Whoever has done all ten need not wait for ever.
    if (!state.shared && !state.timed && !state.hurry && state.boards[0]!.mode === 'untangle' && state.done.length) {
      state.hurry = true;
      ctx.wake(LAST_MS);
    }
  },
  wake(state) {
    state.up = true;
    state.out.push(...seatsOf(state).filter((seat) => !state.done.includes(seat) && !state.out.includes(seat)));
  },
  over(state) {
    const { done, out, seats, shared } = state;
    const all = seatsOf(state);
    const find = state.boards[0]!.mode === 'find';
    if (shared) {
      if (!done.length && !out.length) return null;
      const board = state.boards[0]!;
      const scores = all.map(() => board.points);
      if (done.length) return { winners: all, reason: find ? 'Every word found' : 'All ten untangled', scores };
      const count = `${hits(board)} of ${board.helps.length} words`;
      if (board.mode === 'find' && board.points >= goalOf(fullPoints(board.words, board.letters.length))) return { winners: all, reason: `Goal reached, with ${count}`, scores };
      return { winners: [], reason: `${state.up ? 'Time is up' : 'Finished'}: ${count}`, scores };
    }
    const scores = state.boards.map((board) => board.points);
    const best = Math.max(...scores);
    // Once every word is found there is nothing left to race for, nor when nobody still at it can do better: level, the sooner wins.
    const settled = done.length > 0 && (find || all.every((seat) => done.includes(seat) || out.includes(seat) || mostFor(boardOf(state, seat)) <= Math.max(...done.map((one) => scores[one]!))));
    if (done.length + out.length < seats && !settled) return null;
    if (!best) return { winners: [], reason: 'Nobody found a word', scores };
    const level = all.filter((seat) => scores[seat] === best).sort((a, b) => boardOf(state, a).at - boardOf(state, b).at);
    return { winners: [level[0]!], reason: level.length > 1 ? 'As many points, and sooner' : 'Most points', scores };
  },
  view(state, seat) {
    const over = this.over(state) !== null;
    const { shared } = state;
    // Whoever watches a race could pass on what they read, so they see it as it began.
    const board = seat === null && !shared && !over ? untouched(state.boards[0]!) : boardOf(state, seat ?? 0);
    return {
      ...base.view!(state, seat),
      board: see(board, over),
      hurry: state.hurry,
      everyone: over && !shared ? state.boards.map((one) => (one.mode === 'find' ? one.found : one.solved.filter(Boolean))) : [],
    };
  },
  // The words follow from the letters, so for those who find them all only what
  // the others found is hidden. To untangle, the jumbles still to come are too.
  redeal(state, seat, rng) {
    if (state.shared && state.boards[0]!.mode === 'find') return state;
    const own = boardOf(state, seat);
    if (own.mode === 'untangle') {
      const { jumbles } = makeUntangle(own.jumbles[0]!.answer.length, rng);
      const old = own.jumbles.map(({ answer }) => answer);
      const fresh = own.jumbles.map((was, n) => (n < own.met || old.includes(jumbles[n]!.answer) ? was : jumbles[n]!));
      return { ...state, boards: state.boards.map((board) => (board.mode === 'untangle' ? { ...board, jumbles: fresh, solved: board.solved.map((word, n) => (word && fresh[n]!.answer !== old[n] ? fresh[n]!.answer : word)) } : board)) };
    }
    const rare = wordsFrom(own.letters, shortDictionary(), shortestOf(own.letters.length)).filter((word) => !own.words.includes(word));
    return {
      ...state,
      boards: state.boards.map((board, n) => {
        if (n === seat || board.mode !== 'find') return board;
        const swap = new Map<string, string>();
        for (const list of [board.words, rare]) for (const length of new Set(list.map((word) => word.length))) {
          const some = list.filter((word) => word.length === length && !(board.helps[board.words.indexOf(word)]! > 0));
          const mixed = rng.shuffle([...some]);
          some.forEach((word, k) => swap.set(word, mixed[k]!));
        }
        return { ...board, found: board.found.map((word) => swap.get(word) ?? word) };
      }),
    };
  },
  pace(state, seat, level) {
    // The game may only wait for this one: then it hurries. Not in the last minute, or it would do more in that than in all the time before.
    if (!state.timed && !state.hurry && state.done.length + state.out.length) return 900;
    const board = boardOf(state, seat);
    // Later words are harder to see, and no two players find one at the same moment.
    const found = hits(board);
    const uneven = ((seat * 5 + found * 3) % 7) * 350;
    return uneven + (board.mode === 'find' ? [9000, 5500, 3000][level - 1]! + found * [500, 350, 250][level - 1]! : [14_000, 10_000, 6000][level - 1]!);
  },
});
