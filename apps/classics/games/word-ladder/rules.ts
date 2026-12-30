// Get from one word to another, a letter at a time, each step a real word. A
// ladder can be built from both ends: a side is the words from its end on, and
// the ladder stands once a single letter parts the two sides.
import { choice, defineGame, flag, puzzleGame, range, refuse, type Boards, type Puzzle, type PuzzleView, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { answerWords, shortDictionary } from '../../kit/words/index.ts';
import { differ, netOf, onward, shortest, stepsBetween, stepsFrom } from './words.ts';

const options = {
  letters: choice('Letters', [[3, '3'], [4, '4'], [5, '5']], 4, 'How long the words are.'),
  steps: range('Fewest steps', 3, 7, 5, 'The shortest way there is.'),
  spare: choice('Rungs to spare', [[0, 'None'], [2, 'Two'], [5, 'Five']], 5, 'How many steps more than the fewest the ladder has room for.'),
  left: flag('Steps left', false, 'After every word, see how many steps are left at best.'),
};

/** The end that a side is built from. */
export type End = 'start' | 'goal';
export type Move =
  /** The next word on a side: the last one with one letter changed. */
  | { end: End; word: string }
  /** Takes the last word off a side. */
  | { back: End }
  | { give: true };

/** The words of each side, its own end first. */
interface Sides {
  start: string[];
  goal: string[];
}
interface Board extends Sides {
  /** Fewest steps that lead from end to end, and most that the ladder has room for. */
  least: number;
  most: number;
  /** Fewest steps from side to side, the one that joins them with it. 0 once it stands. */
  left: number;
  /** Whether the players are told. */
  tell: boolean;
  gave: boolean;
  /** One shortest way, to show once it is over. */
  way: string[];
}
/** A ladder as someone may see it. */
export interface Seen extends Sides {
  least: number;
  most: number;
  /** null while the players are not told. */
  left: number | null;
  solved: boolean;
  gave: boolean;
  way: string[] | null;
}
export interface View extends PuzzleView<Seen> {
  /** Everyone's ladders, by seat, once a race is over. */
  everyone: Seen[];
}

const other = (end: End): End => (end === 'start' ? 'goal' : 'start');
const top = (board: Sides, end: End): string => board[end].at(-1)!;
const met = (board: Sides): boolean => differ(top(board, 'start'), top(board, 'goal')) === 1;
/** The step that joins the sides counts, too. */
export const stepsOf = (board: Sides): number => board.start.length + board.goal.length - (met(board) ? 1 : 2);

function see(board: Board, over = false): Seen {
  const { start, goal, least, most, left, tell, gave, way } = board;
  return { start, goal, least, most, left: tell || over ? left : null, solved: met(board), gave, way: over ? way : null };
}

/** A pair of words whose shortest way, by any words at all, can also be gone by common ones. */
function pair({ letters, steps }: Values<typeof options>, rng: Rng): [string, string] {
  const net = netOf(letters);
  const ends = answerWords(letters);
  // So few words of three letters are far apart that the way may be a little less common.
  const known = letters === 3 && steps > 5 ? 3 : 2;
  for (const start of rng.shuffle([...ends])) {
    const from = net.place.get(start)!;
    const common = stepsFrom(net, from, (n) => net.level[n]! > 0 && net.level[n]! <= known);
    const far = ends.filter((word) => common[net.place.get(word)!] === steps);
    if (!far.length) continue;
    const any = stepsFrom(net, from);
    const fit = far.filter((word) => any[net.place.get(word)!] === steps);
    // It is a better puzzle when no letter can simply stay.
    const best = fit.filter((word) => differ(start, word) === Math.min(letters, steps));
    if (fit.length) return [start, rng.pick(best.length ? best : fit)];
  }
  throw new Error(`no words of ${letters} letters are ${steps} steps apart`);
}

/** Puts a word on a side. One that is on the ladder already makes a loop, and the loop falls away. */
function step(board: Sides, end: End, word: string): Sides {
  const own = board[end];
  const far = board[other(end)];
  const [before, across] = [own.indexOf(word), far.indexOf(word)];
  const mine = before >= 0 ? own.slice(0, before + 1) : across >= 0 ? own : [...own, word];
  const theirs = across >= 0 ? far.slice(0, across + 1) : far;
  return end === 'start' ? { start: mine, goal: theirs } : { start: theirs, goal: mine };
}

// ---------- the computer player ----------

function choose(view: Seen, level: 1 | 2 | 3, rng: Rng): Move | null {
  const [from, to] = [top(view, 'start'), top(view, 'goal')];
  if (level === 3) {
    // The highest that both sides can stay and still make the shortest ladder.
    const net = netOf(from.length);
    let best = { sum: Infinity, start: 0, goal: 0 };
    for (const [start, word] of view.start.entries()) {
      const away = stepsFrom(net, net.place.get(word)!);
      for (const [goal, far] of view.goal.entries()) {
        const sum = start + goal + away[net.place.get(far)!]!;
        if (sum < best.sum || (sum === best.sum && start + goal > best.start + best.goal)) best = { sum, start, goal };
      }
    }
    // What led nowhere is taken back first.
    for (const end of ['start', 'goal'] as const) if (best[end] < view[end].length - 1) return { back: end };
    return { end: 'start', word: onward(from, to)! };
  }
  const steps = stepsOf(view);
  // The others wander at times, by words that everyone knows, as far as the ladder has room.
  const net = netOf(from.length);
  const left = stepsFrom(net, net.place.get(to)!);
  const here = net.place.get(from)!;
  if (steps + left[here]! > view.most) return { back: view.start.length > 1 ? 'start' : 'goal' };
  const known = (n: number) => net.level[n]! > 0 && net.level[n]! <= level && !view.start.includes(net.words[n]!);
  const astray = net.next[here]!.filter((n) => known(n) && left[n]! >= left[here]! && steps + 1 + left[n]! <= view.most);
  if (left[here]! > 1 && astray.length && rng.chance(level === 1 ? 5 : 2, 10)) return { end: 'start', word: net.words[rng.pick(astray)]! };
  return { end: 'start', word: onward(from, to)! };
}

// ---------- the puzzle ----------

const puzzle: Puzzle<typeof options, Board, Move, Seen> = {
  options,
  make(o, rng) {
    const [start, goal] = pair(o, rng);
    return { start: [start], goal: [goal], least: o.steps, most: o.steps + o.spare, left: o.steps, tell: o.left, gave: false, way: shortest(start, goal) };
  },
  act(board, move, ctx): void | Refusal {
    if ('give' in move) {
      if (move.give !== true) return refuse('give', 'Send give: true.');
      board.gave = true;
      return;
    }
    const end = 'back' in move ? move.back : move.end;
    if (end !== 'start' && end !== 'goal') return refuse('end', 'A side is start or goal.');
    if ('back' in move) {
      if (board[end].length < 2) return refuse('back', 'There is no step to take back.');
      board[end].pop();
    } else {
      if (typeof move.word !== 'string') return refuse('word', 'Send a word.');
      const word = move.word.toLowerCase();
      const from = top(board, end);
      if (word.length !== from.length || differ(word, from) !== 1) return refuse('letter', 'Change one letter, and only one.');
      if (!shortDictionary().isWord(word)) return refuse('list', `${word.toUpperCase()} is not in the word list.`);
      const next = step(board, end, word);
      const apart = differ(top(next, 'start'), top(next, 'goal'));
      // Going back down is always allowed.
      if (apart > 1 && stepsOf(next) + apart > board.most && stepsOf(next) > stepsOf(board)) return refuse('room', `${word.toUpperCase()} needs more rungs than are left.`);
      Object.assign(board, next);
    }
    // A step back can join the sides as well.
    ctx.note(met(board) ? 'chime' : 'back' in move ? 'undo' : 'place');
    board.left = met(board) ? 0 : stepsBetween(top(board, 'start'), top(board, 'goal'));
  },
  actions: () => null,
  state: (board) => (met(board) ? 'solved' : board.gave ? 'stuck' : null),
  view: see,
  // Someone who went astray may be further off than at the beginning.
  progress: ({ least, left }) => ({ done: Math.max(0, least - left), of: least }),
  score: stepsOf,
  lower: true,
  // Steps can be taken back, so a shortest ladder is never out of reach.
  best: ({ least }) => least,
  next: (view, { level, rng }) => choose(view, level, rng),
  say: (before, move) => ('give' in move ? 'gave up' : 'back' in move ? `back to ${before[move.back].at(-2)}` : move.word.toLowerCase()),
  // Stepping back is a move of the game's own, so that it works on the day's puzzle too.
  undo: false,
  daily: { best: 'lowest' },
};

// ---------- the game ----------

type State = Boards<Board>;
const base = puzzleGame(puzzle);
const boardOf = (state: State, seat: number): Board => state.boards[state.shared ? 0 : seat]!;
/** The page may add how long it took: "No shorter way: 5 steps in 40 s". */
const inSteps = (steps: number, least: number) => `${steps === least ? 'No shorter way' : `${steps - least} more than the fewest`}: ${steps} steps`;

export const game = defineGame<typeof base.options, State, Move, View>({
  ...base,
  over(state) {
    const over = base.over(state);
    if (!over) return null;
    const { winners, scores } = over;
    const { least } = state.boards[0]!;
    if (!winners.length) return { winners, reason: `${state.shared ? 'Given up' : 'Nobody got there'}: ${least} steps would do` };
    // Someone who did not get there has no number of steps, and a made-up one would read as theirs.
    return { winners, reason: inSteps(scores![winners[0]!]!, least), ...(state.done.length === state.seats && { scores }) };
  },
  view(state, seat, ended) {
    const over = ended || this.over(state) !== null;
    // Whoever watches a race could pass on what they read, so they see a ladder with nothing on it.
    const own = boardOf(state, seat ?? 0);
    const bare = seat === null && !state.shared && !over;
    const seen = base.view!(state, seat, ended);
    // How far along a ladder is would tell those who build it how many steps are left.
    const blind = (n: number) => !over && !own.tell && (state.shared || n === seat);
    return {
      ...seen,
      // Nor how many steps another has taken: that is for the end.
      progress: seen.progress.map((one, n) => ({ ...one, score: null, ...(blind(n) && { done: 0 }) })),
      board: see(bare ? { ...own, start: own.start.slice(0, 1), goal: own.goal.slice(0, 1), left: own.least, gave: false } : own, over),
      everyone: over && !state.shared ? state.boards.map((board) => see(board, true)) : [],
    };
  },
  // Once someone has finished, nobody should wait long for a computer player.
  pace: (state, _, level) => (state.done.length + state.out.length ? 2400 : [16_000, 12_000, 9000][level - 1]!),
});
