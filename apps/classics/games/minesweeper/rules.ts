// Minesweeper: open every square that has no mine. A number says how many of
// the squares that touch it have one. Mines are laid at the first tap, so that
// it always opens an area; in a race and on the day's field that area is open
// already, for then everyone has to have the same field.
import { choice, copy, defineGame, div, flag, puzzleGame, refuse, type PlayCtx, type Puzzle, type PuzzleView, type Refusal, type Rng } from '../../kit/rules/index.ts';
import { chances, COVERED, edges, FLAG, HIT, layouts, nearOf, scatter, sureField, told, type Near, type Shape, type Why } from './logic.ts';
import { until } from '../../kit/engines/grids/make.ts';

const FIELDS = {
  small: { cols: 9, rows: 9, mines: 10 },
  tall: { cols: 10, rows: 16, mines: 25 },
  middle: { cols: 16, rows: 16, mines: 40 },
  large: { cols: 30, rows: 16, mines: 99 },
} as const;

const options = {
  field: choice<keyof typeof FIELDS>('Field', [['small', '9 × 9, 10 mines'], ['tall', '10 × 16, 25 mines'], ['middle', '16 × 16, 40 mines'], ['large', '30 × 16, 99 mines']], 'small'),
  shape: choice<'square' | 'hex'>('Shape', [['square', 'Squares'], ['hex', 'Hexagons']], 'square', 'A hexagon touches six others, a square eight.'),
  sure: flag('No guessing', false, 'The numbers always tell enough to go on.'),
  lives: choice<1 | 3>('Lives', [[1, 'One'], [3, 'Three']], 1, 'Each mine you touch costs one.'),
  wrap: flag('Round the edges', false, 'Squares at one edge touch those at the other.'),
  start: choice<'tap' | 'given'>('First area', [['tap', 'Where you tap'], ['given', 'Open already']], 'tap', 'In a race it is always open already.'),
};

export interface Board extends Shape {
  count: number;
  lives: number;
  sure: boolean;
  /** 1 where a mine is. Empty until the first square is opened. */
  mines: number[];
  /** What is seen: mines around an open square, or COVERED, FLAG or HIT. */
  cells: number[];
}
export type Action =
  /** `why` comes with a hint. */
  | { do: 'open'; at: number; why?: Why }
  /** Puts a flag there, or takes it away. */
  | { do: 'flag'; at: number; why?: Why }
  /** Opens all around a number that has its flags. */
  | { do: 'chord'; at: number };

/** What a player sees. */
export interface Sheet extends Shape {
  count: number;
  lives: number;
  sure: boolean;
  cells: number[];
  /** Mines there are, less flags and mines touched. */
  left: number;
  /** Every mine, once it is over for everyone. */
  mines: number[] | null;
}

const touched = ({ cells }: { cells: number[] }): number => cells.filter((cell) => cell === HIT).length;
const open = (board: Board): number => board.cells.filter((cell) => cell >= 0).length;
const how = (board: Board): 'solved' | 'stuck' | null => (open(board) === board.cells.length - board.count ? 'solved' : touched(board) >= board.lives ? 'stuck' : null);

function lay(board: Board, start: number, rng: Rng): void {
  const near = nearOf(board);
  board.mines = board.sure ? sureField(near, board.count, start, rng) : scatter(near, board.count, start, rng);
}
/** Opens a square, and all around it when none of those has a mine. A flag stays, right or wrong. */
function uncover(board: Board, near: Near, first: number): void {
  const waiting = [first];
  while (waiting.length) {
    const at = waiting.pop()!;
    if (board.cells[at] !== COVERED) continue;
    if (board.mines[at]) board.cells[at] = HIT;
    else {
      const around = near[at]!.reduce((sum, one) => sum + board.mines[one]!, 0);
      board.cells[at] = around;
      if (!around) waiting.push(...near[at]!);
    }
  }
}
/** Opens the first area by itself: wide enough to go on from, and not half the game. */
function give(board: Board, rng: Rng): void {
  const near = nearOf(board);
  const { mines, cells } = until(
    12,
    () => {
      const one = copy(board);
      const start = rng.below(near.length);
      lay(one, start, rng);
      uncover(one, near, start);
      return one;
    },
    (one) => Math.max(0, div(near.length, 10) - open(one), open(one) - div(near.length, 3)),
  );
  Object.assign(board, { mines, cells });
}

const minesweeper: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  check: ({ field, shape, wrap }) => (shape === 'hex' && wrap && FIELDS[field].rows % 2 ? 'Hexagons go round the edges only on a field with an even number of rows.' : null),

  make({ field, shape, wrap, lives, sure, start }, rng) {
    const { cols, rows, mines } = FIELDS[field];
    const board: Board = { cols, rows, hex: shape === 'hex', wrap, count: mines, lives, sure, mines: [], cells: Array<number>(cols * rows).fill(COVERED) };
    if (start === 'given') give(board, rng);
    return board;
  },

  act(board, action, ctx): void | Refusal {
    const { cells } = board;
    const { at } = action;
    if (!Number.isInteger(at) || at < 0 || at >= cells.length) return refuse('square', 'There is no such square.');
    const now = cells[at]!;
    const near = nearOf(board);
    if (action.do === 'flag') {
      if (now !== COVERED && now !== FLAG) return refuse('open', 'That square is open already.');
      cells[at] = now === FLAG ? COVERED : FLAG;
      return ctx.note(now === FLAG ? 'undo' : 'place', { at });
    }
    if (action.do === 'chord') {
      if (now <= 0) return refuse('number', 'Choose an open number.');
      const around = near[at]!.filter((one) => cells[one] === COVERED);
      if (!around.length) return refuse('done', 'All around it is open.');
      const more = now - near[at]!.filter((one) => cells[one] === FLAG || cells[one] === HIT).length;
      if (more) return refuse('flags', more < 0 ? 'There are too many flags around it.' : `First put ${more} more ${more === 1 ? 'flag' : 'flags'} around it.`);
      return opened(board, near, around, at, ctx);
    }
    if (action.do !== 'open') return refuse('action', 'That is not something to do here.');
    if (now === FLAG) return refuse('flag', 'A flag is on it. Take that away first.');
    if (now !== COVERED) return refuse('open', 'That square is open already.');
    if (!board.mines.length) lay(board, at, ctx.rng);
    opened(board, near, [at], at, ctx);
  },
  // Any covered square, opened or flagged: too many to list.
  actions: () => null,
  state: how,
  stuck: 'Touched a mine',

  view(board, over) {
    const { cols, rows, hex, wrap, count, lives, sure, mines, cells } = board;
    return { cols, rows, hex, wrap, count, lives, sure, cells, left: count - cells.filter((cell) => cell === FLAG || cell === HIT).length, mines: over && mines.length ? mines : null };
  },
  progress: (board) => ({ done: open(board), of: board.cells.length - board.count }),

  next(sheet, { level, rng }): Action | null {
    const { cells, count } = sheet;
    const near = nearOf(sheet);
    const covered = cells.flatMap((cell, at) => (cell === COVERED || cell === FLAG ? [at] : []));
    if (!cells.some((cell) => cell >= 0)) {
      // The first one is safe wherever it is. Near the middle it opens more.
      const free = covered.filter((at) => cells[at] === COVERED);
      const middle = free.filter((at) => near[at]!.every((one) => near[one]!.length === near[at]!.length));
      return free.length ? { do: 'open', at: rng.pick(middle.length ? middle : free) } : { do: 'flag', at: covered[0]! };
    }
    // A medium player overlooks at times what two numbers tell together.
    const deep = level === 3 || (level === 2 && !rng.chance(1, 4));
    const { told: all, state } = told(near, cells, count, deep ? 2 : 1);
    const wrong = all.find((one) => !one.mine && cells[one.at] === FLAG);
    if (wrong) return { do: 'flag', at: wrong.at, why: { kind: 'flag', by: wrong.why.by } };
    const marked = (at: number) => cells[at] === FLAG || cells[at] === HIT;
    const seen = all.filter((one) => !one.mine && one.from.every(marked));
    if (seen.length) {
      // Any of the plainest, so that two who race do not walk in step.
      const safe = rng.pick(seen.filter((one) => one.why.kind === seen[0]!.why.kind));
      return { do: 'open', at: safe.at, why: safe.why };
    }
    // Something is safe, but only once a mine is known: so that one first, with a flag.
    const mine = all.some((one) => !one.mine) && all.find((one) => one.mine && !marked(one.at));
    if (mine) return { do: 'flag', at: mine.at, why: mine.why };

    const left = covered.filter((at) => state[at] !== 2);
    if (level === 1) return unflagged(rng.pick(left), cells);
    const { risk, edges: every } = chances(near, cells, count, state);
    const least = left.reduce((best, at) => ((risk.get(at) ?? 1) < (risk.get(best) ?? 1) ? at : best));
    const chance = risk.get(least) ?? 1;
    if (chance === 0 && level === 3) return unflagged(least, cells, { kind: 'edge', by: every.find((edge) => edge.cells.includes(least))?.numbers ?? [] });
    // A medium player sees that a square is unlikely, not which is the least.
    const good = level === 3 ? least : rng.pick(left.filter((at) => (risk.get(at) ?? 1) <= Math.max(0.24, chance)));
    return unflagged(good, cells, { kind: 'chance', by: [], risk: Math.max(1, Math.min(99, Math.round((risk.get(good) ?? 1) * 100))) });
  },
  /** What is plain comes quickly, and a guess takes a while. Never quite the same. */
  pace(board, level) {
    const ms = [2600, 1500, 850][level - 1]!;
    const { told: all } = told(nearOf(board), board.cells, board.count, 2);
    const percent = all.some((one) => !one.mine && one.why.kind === 'one') ? 80 : all.some((one) => !one.mine) ? 160 : 260;
    return div(ms * percent * (70 + ((open(board) * 37) % 61)), 10_000);
  },

  say(before, action) {
    const at = `row ${div(action.at, before.cols) + 1}, column ${(action.at % before.cols) + 1}`;
    return action.do === 'open' ? `opened ${at}` : action.do === 'chord' ? `opened around ${at}` : before.cells[action.at] === FLAG ? `took the flag off ${at}` : `flag on ${at}`;
  },
  // What was seen cannot be unseen. A flag comes off with another tap.
  undo: false,
  daily: { options: { field: 'tall', sure: true, lives: 3, start: 'given' }, best: 'fastest' },

  redeal(board, rng) {
    if (!board.mines.length) return board;
    const near = nearOf(board);
    const { cells, mines } = board;
    const state = cells.map((cell) => (cell === HIT ? 2 : 0));
    const all = edges(near, cells, state);
    const met = new Set(all.flatMap((edge) => edge.cells));
    const far = cells.flatMap((cell, at) => (cell < 0 && !state[at] && !met.has(at) ? [at] : []));
    let left = far.filter((cell) => mines[cell]).length;
    for (const edge of all) {
      const now = edge.cells.reduce((sum, cell) => sum + mines[cell]!, 0);
      let kept: { mines: Uint8Array; count: number } | null = null;
      let seen = 0;
      // Another way that fits what is seen. The squares far off make up for more mines here, or fewer.
      layouts(near, cells, state, edge, 20_000, (one, count) => {
        const rest = left + now - count;
        if (rest < 0 || rest > far.length || edge.cells.every((cell, n) => mines[cell] === one[n])) return;
        if (rng.below(++seen) === 0) kept = { mines: one.slice(), count };
      });
      if (!kept) continue;
      const { mines: laid, count } = kept as { mines: Uint8Array; count: number };
      left += now - count;
      edge.cells.forEach((cell, n) => (mines[cell] = laid[n]!));
    }
    rng.shuffle(far).forEach((cell, n) => (mines[cell] = Number(n < left)));
    return board;
  },
};

function unflagged(at: number, cells: number[], why?: Why): Action {
  return { do: cells[at] === FLAG ? 'flag' : 'open', at, ...(why && { why }) };
}

/** Opens these squares, from the one that was tapped, and says what came of it. */
function opened(board: Board, near: Near, these: number[], at: number, ctx: PlayCtx): void {
  const lost = touched(board);
  const before = open(board);
  for (const one of these) uncover(board, near, one);
  if (touched(board) > lost) return ctx.note('thud', { at });
  ctx.note(open(board) - before > 1 ? 'turn' : 'tap', { at });
}

const base = puzzleGame(minesweeper);
export const game = defineGame({
  ...base,
  setup(options, seats, ctx) {
    const state = base.setup(options, seats, ctx);
    const [first] = state.boards;
    if (!state.shared && !first!.mines.length) {
      give(first!, ctx.rng);
      state.boards = state.boards.map(() => copy(first!));
    }
    return state;
  },
  // In a race each has a way of their own: now one is quicker, now another.
  pace: (state, seat, level) => div(base.pace!(state, seat, level) * (80 + ((open(state.boards[state.shared ? 0 : seat]!) * 13 + seat * 29) % 50)), 100),
});
export type View = PuzzleView<Sheet>;
