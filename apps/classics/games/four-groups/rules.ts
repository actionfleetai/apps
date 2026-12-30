// Find the groups: every word on the board belongs to one of them, and some
// look at home in two. The boards are in boards.ts.
import { choice, defineGame, div, flag, isRefusal, puzzleGame, refuse, type Boards, type Puzzle, type PuzzleView, type Rng } from '../../kit/rules/index.ts';
import { boardsOf, kinds, LEVELS, type Hard } from './boards.ts';

const options = {
  size: choice('Board', [[4, '4 × 4'], [3, '3 × 3']], 4, 'Four groups of four words, or three of three.'),
  level: choice('Words', [['gentle', 'Gentle'], ['fair', 'Fair'], ['tricky', 'Tricky'], ['any', 'Any']], 'fair', 'Tricky has rhymes, hidden words and more traps.'),
  mistakes: choice('Mistakes', [[4, '4'], [6, '6'], [0, 'Not counted']], 4, 'The last one ends the game.'),
  away: flag('Say “one away”', true, 'Tells you when all but one of your words belong together.'),
};

export interface Group {
  name: string;
  words: string[];
}
/** `words` are a group, or `stop` gives up and shows the answer. */
export interface Move {
  words?: string[];
  stop?: true;
}
interface Try {
  words: string[];
  /** All but one belong together. */
  away: boolean;
}
interface Board {
  /** The answer: it leaves this file one found group at a time. */
  groups: Group[];
  /** Every word, as they were dealt. */
  words: string[];
  /** Which groups are found, the first first. */
  found: number[];
  /** The mistakes. */
  tries: Try[];
  /** How many mistakes end it, or 0. */
  limit: number;
  /** Whether "one away" is said. */
  says: boolean;
  stopped: boolean;
}
/** A board as a player may see it. */
export interface Seen {
  size: number;
  /** The words not yet in a found group. */
  left: string[];
  found: Group[];
  /** The groups nobody found, once the game is over. */
  rest: Group[];
  /** `away` is null when it is not said. */
  tries: { words: string[]; away: boolean | null }[];
  limit: number;
}
export type View = PuzzleView<Seen>;

// ---------- the board ----------

/** A small board is part of a large one. The words that look at home elsewhere on it are kept. */
function deal(size: number, level: Hard, rng: Rng): Group[] {
  const board = rng.pick(boardsOf(level));
  const lines = rng.shuffle(board.map((_, n) => n)).slice(0, size);
  return lines.map((line) => {
    const { name, words, also } = board[line]!;
    const order = rng.shuffle(words.map((_, n) => n));
    const traps = order.filter((n) => also[n]!.some((other) => lines.includes(other)));
    return { name, words: [...traps, ...order.filter((n) => !traps.includes(n))].slice(0, size).map((n) => words[n]!) };
  });
}

const shared = (a: readonly string[], b: readonly string[]) => a.filter((word) => b.includes(word)).length;
const groupOf = (board: Board, words: readonly string[]) => board.groups.findIndex((group) => shared(group.words, words) === words.length);
const isAway = (board: Board, words: readonly string[]) => board.groups.some((group) => shared(group.words, words) === words.length - 1);
const leftOf = (board: Board) => board.words.filter((word) => !board.found.some((n) => board.groups[n]!.words.includes(word)));

function see(board: Board, over: boolean): Seen {
  const rest = over ? board.groups.filter((_, n) => !board.found.includes(n)) : [];
  return {
    size: board.groups.length,
    left: over ? [] : leftOf(board),
    found: board.found.map((n) => board.groups[n]!),
    rest,
    tries: board.tries.map(({ words, away }) => ({ words, away: board.says ? away : null })),
    limit: board.limit,
  };
}

// ---------- the computer player ----------

/** Whether these words can still be a group, after all that was tried. */
const possible = (view: Seen, words: readonly string[]) => view.tries.every((one) => shared(one.words, words) < view.size - (one.away === false ? 1 : 0));

/** Shares the words out among some of the kinds, `size` to each, or finds that it cannot be done. */
function shareOut(left: readonly string[], fits: readonly (readonly string[])[], size: number): string[][] | null {
  const use = div(left.length, size);
  const share = (at: number, taken: string[][], among: readonly number[]): string[][] | null => {
    if (at === left.length) return taken;
    for (let n = 0; n < among.length; n++) {
      if (taken[n]!.length === size || !fits[among[n]!]!.includes(left[at]!)) continue;
      const done = share(at + 1, taken.map((words, k) => (k === n ? [...words, left[at]!] : words)), among);
      if (done) return done;
    }
    return null;
  };
  const pick = (from: number, among: number[]): string[][] | null => {
    if (among.length === use) return share(0, among.map(() => []), among);
    for (let n = from; n < fits.length; n++) {
      const done = pick(n + 1, [...among, n]);
      if (done) return done;
    }
    return null;
  };
  return pick(0, []);
}

/**
 * It knows what words mean, as a person does, and not how this board was made.
 * Hard shares out the whole board before it plays. The others play the first
 * group that they see, and not every meaning comes to their mind.
 */
function choose(view: Seen, level: 1 | 2 | 3, rng: Rng): string[] {
  const { left, size } = view;
  const minds = level === 3 ? 100 : [62, 84][level - 1]!;
  const fits = [...kinds().values()].map((words) => left.filter((word) => words.has(word) && rng.chance(minds, 100))).filter((words) => words.length >= size - 1);
  const whole = fits.filter((words) => words.length >= size);
  if (level === 3) {
    const good = shareOut(left, whole, size)?.find((words) => possible(view, words));
    if (good) return good;
  }
  for (const words of [...rng.shuffle(whole), ...rng.shuffle(fits)]) {
    for (let k = 0; k < 8; k++) {
      const some = rng.shuffle([...words]).slice(0, size);
      if (some.length < size) some.push(rng.pick(left.filter((word) => !some.includes(word))));
      if (possible(view, some)) return some;
    }
  }
  for (;;) {
    const some = rng.shuffle([...left]).slice(0, size);
    if (possible(view, some)) return some;
  }
}

// ---------- the puzzle ----------

const puzzle: Puzzle<typeof options, Board, Move, Seen> = {
  options,
  make(o, rng) {
    // Every board as likely, however many each level has.
    const level = o.level === 'any' ? rng.pick(LEVELS.flatMap((one) => boardsOf(one).map(() => one))) : (o.level as Hard);
    const groups = deal(o.size, level, rng);
    return { groups, words: rng.shuffle(groups.flatMap((group) => group.words)), found: [], tries: [], limit: o.mistakes, says: o.away, stopped: false };
  },
  act(board, move, ctx) {
    if (move.stop !== undefined) {
      if (move.stop !== true || move.words) return refuse('stop', 'Give up or pick words, not both.');
      if (board.limit) return refuse('stop', 'Mistakes are counted here: play on.');
      board.stopped = true;
      return;
    }
    const size = board.groups.length;
    const { words } = move;
    const left = leftOf(board);
    if (!Array.isArray(words) || words.length !== size || new Set(words).size !== size) return refuse('words', `Pick ${size} words.`);
    if (!words.every((word) => left.includes(word))) return refuse('words', 'These words are not all on the board.');
    if (board.tries.some((one) => shared(one.words, words) === size)) return refuse('again', 'You have tried these.');
    const group = groupOf(board, words);
    if (group >= 0) {
      board.found.push(group);
      ctx.note('right');
    } else {
      board.tries.push({ words: [...words], away: isAway(board, words) });
      ctx.note('wrong');
    }
  },
  actions: () => null,
  state: (board) => (board.found.length === board.groups.length ? 'solved' : board.stopped || (board.limit > 0 && board.tries.length >= board.limit) ? 'stuck' : null),
  view: (board) => see(board, false),
  progress: (board) => ({ done: board.found.length, of: board.groups.length }),
  score: (board) => board.tries.length,
  lower: true,
  next: (view, { level, rng }) => ({ words: choose(view, level, rng) }),
  // Taking a mistake back would keep what it told.
  undo: false,
  daily: { options: { level: 'any' }, best: 'lowest' },
  redeal(board, rng) {
    // Other groups that would have answered every try in the same way.
    const { groups } = board;
    const open = groups.filter((_, n) => !board.found.includes(n));
    for (let k = 0; k < 200; k++) {
      const words = rng.shuffle(open.flatMap((group) => group.words));
      const next = { ...board, groups: groups.map((group) => (open.includes(group) ? { name: `Dealt again: ${group.name}`, words: words.splice(0, groups.length) } : group)) };
      if (board.tries.every((one) => groupOf(next, one.words) < 0 && isAway(next, one.words) === one.away)) return next;
    }
    return board;
  },
};

// ---------- the game ----------

type State = Boards<Board>;
const base = puzzleGame(puzzle);
const boardOf = (state: State, seat: number): Board => state.boards[state.shared ? 0 : seat]!;
const counted = (n: number) => (n === 0 ? 'without a mistake' : `with ${n} ${n === 1 ? 'mistake' : 'mistakes'}`);

export const game = defineGame<typeof base.options, State, Move, View>({
  ...base,
  play(state, seat, move, ctx) {
    if (move.stop && state.shared && state.seats > 1) return refuse('stop', 'You play this board together: one cannot give up for all.');
    const said = base.play(state, seat, move, ctx);
    if (isRefusal(said)) return said;
  },
  // The fewest mistakes win a race, and the first of those who made as many.
  over(state) {
    const { done, out, seats } = state;
    if (done.length + out.length < seats) return null;
    const made = Array.from({ length: seats }, (_, seat) => boardOf(state, seat).tries.length);
    const most = Math.max(...made);
    // Whoever gave up made more mistakes than anyone, whatever they had tried.
    const scores = made.map((n, seat) => (boardOf(state, seat).stopped ? most + 1 : n));
    if (state.shared) return done.length ? { winners: [...done], reason: `All groups found ${counted(most)}`, scores } : { winners: [], reason: state.boards[0]!.stopped ? 'Given up' : 'Out of mistakes', scores };
    if (!done.length) return { winners: [], reason: 'Nobody found every group', scores };
    const least = Math.min(...done.map((seat) => made[seat]!));
    const best = done.filter((seat) => made[seat] === least);
    return { winners: [best[0]!], reason: best.length > 1 ? 'As few mistakes, and sooner' : 'Fewest mistakes', scores };
  },
  view(state, seat, ended = false) {
    const over = ended || this.over(state) !== null;
    const view = base.view!(state, seat);
    if (over) return { ...view, board: see(boardOf(state, seat ?? 0), true) };
    // Whoever watches a race could pass on what they see: they get the words alone.
    return seat === null && !state.shared ? { ...view, board: see({ ...state.boards[0]!, found: [], tries: [] }, false) } : view;
  },
  // Everyone reads the list of moves, so a race says only whether it was a group.
  say(state, seat, { words, stop }) {
    if (stop) return 'Gives up';
    const board = boardOf(state, seat);
    const group = board.groups[groupOf(board, words!)];
    if (!state.shared) return group ? 'Found a group' : 'Not a group';
    return group ? group.name : `${words!.join(', ')}: ${board.says && isAway(board, words!) ? 'one away' : 'no'}`;
  },
  // A person needs a while for the first group. Once someone has finished, nobody should wait long.
  pace: (state, seat, level) => (state.done.length + state.out.length ? 2500 : [15_000, 14_000, 17_000][level - 1]! - 2500 * boardOf(state, seat).found.length),
});
