// Powers of Two: every tile slides as far as it can, and tiles that match join
// into one worth more. The options say how big the board is, what matches, and
// how far to go. A race is the same new tiles in the same order for everyone.
import { choice, copy, div, puzzleGame, refuse, rngOver, seeded, type Puzzle, type PuzzleView, type Values } from '../../kit/rules/index.ts';
import { best as think } from './think.ts';
import { fuse, highest, lines, stepOf, value, WAYS, type Join, type Way } from './tiles.ts';

const options = {
  size: choice('Board', [[3, '3 × 3'], [4, '4 × 4'], [5, '5 × 5'], [6, '6 × 6']], 4),
  join: choice('Joining', [['twos', 'By twos'], ['threes', 'By threes'], ['fibonacci', 'Fibonacci']], 'twos', 'Two alike double. Three alike in a line triple. Or neighbours in 1, 2, 3, 5, 8, 13 add up.'),
  goal: choice('Goal', [[128, '128'], [256, '256'], [512, '512'], [1024, '1024'], [2048, '2048'], [4096, '4096'], [8192, '8192'], [0, 'Endless']], 2048, 'Make the first tile worth this much or more.'),
  undo: choice('Take back', [[0, 'Never'], [3, 'Three times'], [-1, 'Freely']], 3, 'Freely is 500 times in a game, and 40 in a row.'),
  moves: choice('Moves', [[0, 'No limit'], [100, '100'], [200, '200'], [500, '500']], 0, 'After this many moves it is over and the score stands. Without a limit that is after 20,000.'),
};
export type O = Values<typeof options>;

export interface Tile {
  /** The same as long as the tile lasts, so that it can be followed. */
  id: number;
  /** How far up the ladder it is, from 1. `value` says what that is worth. */
  step: number;
}
export interface Move {
  to: Way | 'back' | 'stop';
}
/** What is told about a board: all but its seed and its past. */
export interface Seen {
  o: O;
  cells: (Tile | null)[];
  /** The tiles that joined in the last move, and where. */
  joined: (Tile & { at: number })[];
  /** The newest tile, or 0. */
  fresh: number;
  score: number;
  /** Points the last move made. */
  gained: number;
  made: number;
  /** Times left to take back. */
  left: number;
  /** There is something to take back, and it may be. */
  back: boolean;
  /** The step to reach, or 0. */
  goal: number;
  best: number;
  stopped: boolean;
  race: boolean;
}
interface Board extends Omit<Seen, 'back' | 'best'> {
  /** New tiles come from this and their number alone, so a race is fair and taking back changes no luck. */
  seed: number;
  next: number;
  /** The boards before this one, the oldest first, each in one string: it is copied often, and read seldom. */
  past: string[];
}
/** `others`: the boards of the rest in a race, for whoever may see them. */
type View = PuzzleView<Seen> & { others: Seen[] };

/** How often "Freely" is, so that nobody goes to and fro for ever, and how far back it goes. */
const FREELY = 500;
const PAST = 40;
/** With this many moves even the largest board has shown who is best. */
const LONGEST = 20_000;
/** A race without a goal or a limit of its own. */
const RACE = 500;
/** From this tile on, whoever plays without a goal may finish. */
const ENOUGH = 512;

const steps = (board: Pick<Seen, 'cells'>): number[] => board.cells.map((tile) => tile?.step ?? 0);
const bestOf = (board: Pick<Seen, 'cells'>): number => Math.max(...steps(board));
export const limitOf = (board: Pick<Seen, 'o' | 'race'>): number => board.o.moves || (board.race && !board.o.goal ? RACE : 0);
/** Moves still to come. */
export const leftOf = (board: Pick<Seen, 'o' | 'race' | 'made'>): number => (limitOf(board) || LONGEST) - board.made;
const canGo = (board: Pick<Seen, 'o' | 'cells'>): Way[] => {
  const now = steps(board);
  return WAYS.filter((way) => lines(board.o.size, way).some((line) => {
    const full = line.filter((at) => now[at]);
    return full.some((at, k) => at !== line[k]) || full.some((_, k) => fuse(board.o.join, full.map((at) => now[at]!), k) > 1);
  }));
};
const mayGoBack = (board: Board): boolean => board.left !== 0 && board.past.length > 0;
const reached = (board: Pick<Seen, 'o' | 'cells' | 'goal'>): boolean => bestOf(board) >= (board.goal || stepOf(board.o.join, ENOUGH));

function addTile(board: Board, count: number): void {
  const luck = rngOver(seeded(board.seed, count, count * 7 + 3, 11));
  const step = luck.chance(1, 10) ? 2 : 1;
  const free = board.cells.flatMap((tile, at) => (tile ? [] : [at]));
  board.fresh = board.next++;
  board.cells[free[luck.below(free.length)]!] = { id: board.fresh, step };
}

/** Slides everything one way. False when nothing can move. */
function slide(board: Board, way: Way): boolean {
  const { size, join } = board.o;
  const before = board.cells;
  const after: Board['cells'] = before.map(() => null);
  const joined: Board['joined'] = [];
  let gained = 0;
  let next = board.next;
  for (const line of lines(size, way)) {
    const full = line.flatMap((at) => before[at] ?? []);
    const worth = full.map((tile) => tile.step);
    for (let k = 0, to = 0; k < full.length; to++) {
      const many = fuse(join, worth, k);
      const at = line[to]!;
      if (many === 1) after[at] = full[k]!;
      else {
        const step = Math.max(...worth.slice(k, k + many)) + 1;
        for (const tile of full.slice(k, k + many)) joined.push({ ...tile, at });
        after[at] = { id: next++, step };
        gained += value(join, step);
      }
      k += many;
    }
  }
  if (!joined.length && after.every((tile, at) => tile?.id === before[at]?.id)) return false;
  Object.assign(board, { cells: after, joined, gained, next, score: board.score + gained });
  return true;
}

const puzzle: Puzzle<typeof options, Board, Move, Seen> = {
  options,
  check(o) {
    if (!o.goal) return null;
    const step = stepOf(o.join, o.goal);
    const worth = value(o.join, step);
    if (step > highest(o.join, o.size * o.size)) return `A tile of ${worth} never fits on this board. Choose a lower goal.`;
    // All that lands in so many moves, nine small ones for each larger one, is less than the goal.
    const ten = 9 * value(o.join, 1) + value(o.join, 2);
    return o.moves && worth * 10 > (o.moves + 2) * ten ? `A tile of ${worth} takes more than ${o.moves} moves. Choose a lower goal, or more moves.` : null;
  },
  make(o, rng) {
    const board: Board = {
      o, cells: Array(o.size * o.size).fill(null), joined: [], fresh: 0, score: 0, gained: 0, made: 0, left: o.undo < 0 ? FREELY : o.undo, goal: o.goal && stepOf(o.join, o.goal),
      stopped: false, race: false, seed: rng.next(), next: 1, past: [],
    };
    addTile(board, 0);
    addTile(board, 1);
    board.fresh = 0;
    return board;
  },
  act(board, move, ctx) {
    if (move.to === 'stop') {
      if (!this.actions(board)!.some((one) => one.to === 'stop')) return refuse('stop', 'You cannot finish yet.');
      board.stopped = true;
      return;
    }
    if (move.to === 'back') {
      if (!mayGoBack(board)) return refuse('back', board.left ? 'There is nothing to take back.' : 'You have no moves left to take back.');
      const [score, ...cells] = board.past.pop()!.split(' ').map((one) => one.split('.').map(Number));
      board.score = score![0]!;
      board.cells = cells.map(([id, step]) => (step ? { id: id!, step } : null));
      board.left--;
      board.made--;
      Object.assign(board, { joined: [], fresh: 0, gained: 0 });
      ctx.note('undo');
      return;
    }
    if (!WAYS.includes(move.to)) return refuse('way', 'Slide up, down, left or right.');
    const past = [board.score, ...board.cells.map((tile) => (tile ? `${tile.id}.${tile.step}` : 0))].join(' ');
    const best = bestOf(board);
    if (!slide(board, move.to)) return refuse('still', 'Nothing can slide that way.');
    if (board.o.undo) board.past = [...board.past, past].slice(-(board.o.undo < 0 ? PAST : board.o.undo));
    board.made++;
    const now = bestOf(board);
    ctx.note(board.joined.length ? 'stone' : 'slide');
    // The first few come too quickly to ring for each.
    if (now > best && now === board.goal) ctx.note('good');
    else if (now > best && value(board.o.join, now) >= 100) ctx.note('chime');
    addTile(board, board.made + 1);
  },
  actions(board) {
    const ways = canGo(board);
    return [
      ...ways,
      ...(mayGoBack(board) ? (['back'] as const) : []),
      ...(!ways.length || (!board.race && reached(board)) ? (['stop'] as const) : []),
    ].map((to) => ({ to }));
  },
  state(board) {
    if (board.race && board.goal && reached(board)) return 'solved';
    if (!board.stopped && leftOf(board) > 0 && (canGo(board).length || mayGoBack(board))) return null;
    return !board.goal || reached(board) ? 'solved' : 'stuck';
  },
  view: ({ seed, next, past, ...seen }) => ({ ...seen, back: seen.left !== 0 && past.length > 0, best: bestOf(seen) }),
  progress: (board) => ({ done: bestOf(board), of: board.goal || highest(board.o.join, board.cells.length) }),
  score: (board) => board.score,
  next(view, { level, rng }) {
    const ways = canGo(view);
    return { to: ways.length ? think(steps(view), view.o.size, view.o.join, ways, leftOf(view), level, rng) : 'stop' };
  },
  say(before, { to }) {
    if (to === 'back') return 'Took one back';
    if (to === 'stop') return 'Finished';
    const after = copy(before);
    slide(after, to);
    return `${{ up: '↑', down: '↓', left: '←', right: '→' }[to]}${after.gained ? ` +${after.gained}` : ''}`;
  },
  // Taking back is a move here: it is counted, and works in a race too.
  undo: false,
  redeal: (board, rng) => ({ ...board, seed: rng.next() }),
  // The board of the day compares points, so moves stand there. Without a limit
  // a good player would sit an hour over the one try there is.
  daily: { options: { goal: 0, undo: 0, moves: 500 }, best: 'highest' },
};

const base = puzzleGame(puzzle);
const told = (board: Board): string => `Best tile ${value(board.o.join, bestOf(board))} after ${board.made} ${board.made === 1 ? 'move' : 'moves'}`;

export const game: typeof base = {
  ...base,
  setup(o, seats, ctx) {
    const state = base.setup(o, seats, ctx);
    for (const board of state.boards) board.race = !state.shared;
    return state;
  },
  over(state) {
    const scores = Array.from({ length: state.seats }, (_, n) => state.boards[state.shared ? 0 : n]!.score);
    if (state.shared) {
      const board = state.boards[0]!;
      if (state.done.length) return { winners: [...state.done].sort((a, b) => a - b), reason: told(board), scores };
      return state.out.length ? { winners: [], reason: `${leftOf(board) > 0 ? 'No moves left' : 'Every move is made'}. ${told(board)}`, scores } : null;
    }
    const { goal, o } = state.boards[0]!;
    if (goal && state.done.length) return { winners: [state.done[0]!], reason: `First to ${value(o.join, goal)}`, scores };
    const most = Math.max(...scores);
    const best = scores.flatMap((score, n) => (score === most ? [n] : []));
    const on = scores.flatMap((_, n) => (state.done.includes(n) || state.out.includes(n) ? [] : [n]));
    // Whoever plays on alone, and leads already, has nothing left to win.
    if (!on.length || (on.length === 1 && best.length === 1 && best[0] === on[0])) return { winners: best, reason: 'The highest score', scores };
    return null;
  },
  // The same tiles come to everyone, so another's board tells what is to come: whoever still plays does not see it.
  view(state, seat): View {
    const free = seat === null || !this.turn(state).includes(seat);
    return { ...base.view!(state, seat), others: state.shared || !free ? [] : state.boards.flatMap((board, n) => (n === (seat ?? 0) ? [] : [puzzle.view(board, false)])) };
  },
  // Round one board, the people decide whether to take one back or to finish.
  bot: (view, ask) => (view.shared && view.progress.length > 1 && view.board.back && !canGo(view.board).length ? null : base.bot(view, ask)),
  pace: (state, _seat, level) => div([1500, 1050, 700][level - 1]!, state.done.length + state.out.length ? 2 : 1),
};
export type { View };
