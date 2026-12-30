// The fifteen puzzle: tiles in a tray with one place free. A tile beside the gap
// slides into it, and so the tiles are put in order.
import { choice, defineGame, div, puzzleGame, refuse, type Puzzle, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { distance, solve } from './solver.ts';

const options = {
  size: choice<Size>('Tray', [['3x3', '3 × 3'], ['3x4', '3 × 4'], ['4x4', '4 × 4'], ['5x5', '5 × 5']], '4x4'),
  faces: choice<Faces>('Tiles', [['numbers', 'Numbers'], ['picture', 'Picture']], 'numbers'),
  goal: choice<Goal>('Order', [['rows', 'In rows'], ['spiral', 'Spiral'], ['first', 'Gap first']], 'rows', 'Row by row, round and round to the middle, or row by row with the gap in the first corner.'),
  mix: choice<Mix>('Mixed', [['short', 'A little'], ['long', 'Well'], ['full', 'Fully']], 'full', 'Every start can be solved.'),
  slide: choice<Slide>('One tap slides', [['line', 'The whole line'], ['one', 'One tile']], 'line', 'All tiles from the one you tap to the gap, or only a tile beside it.'),
  win: choice<Win>('A race is won by', [['first', 'The first home'], ['fewest', 'The fewest moves']], 'first'),
};
type O = Values<typeof options>;
export type Size = '3x3' | '3x4' | '4x4' | '5x5';
export type Faces = 'numbers' | 'picture';
export type Goal = 'rows' | 'spiral' | 'first';
export type Mix = 'short' | 'long' | 'full';
export type Slide = 'line' | 'one';
export type Win = 'first' | 'fewest';

export interface Board {
  cols: number;
  rows: number;
  /** The tile that belongs in each cell, row by row; 0 is the gap. */
  goal: number[];
  cells: number[];
  faces: Faces;
  slide: Slide;
  win: Win;
  /** Each tile that slides by one place counts as one. */
  moves: number;
  /** After this many moves it is given up. */
  most: number;
  /** Taps so far, whatever number of tiles they moved. */
  taps: number;
}
export interface Action {
  /** The tile here slides towards the gap, with all between them. */
  at: number;
  /** With a hint: the tiles it helps home, none for all of them, and how many moves that takes. */
  aim?: number[];
  left?: number;
}

/** The cells that end up one step nearer the gap: from beside it to `at`. Empty when they are not in line. */
export function sliding({ cols, cells }: Pick<Board, 'cols' | 'cells'>, at: number): number[] {
  const gap = cells.indexOf(0);
  const sameRow = div(at, cols) === div(gap, cols);
  if (at === gap || (!sameRow && at % cols !== gap % cols)) return [];
  const step = (sameRow ? 1 : cols) * Math.sign(at - gap);
  return Array.from({ length: div(at - gap, step) }, (_, n) => gap + (n + 1) * step);
}
/** The cells after that slide. */
export function slid(board: Pick<Board, 'cols' | 'cells'>, at: number): number[] {
  const cells = [...board.cells];
  let gap = cells.indexOf(0);
  for (const from of sliding(board, at)) {
    cells[gap] = cells[from]!;
    cells[from] = 0;
    gap = from;
  }
  return cells;
}
export const mayTap = (board: Pick<Board, 'cols' | 'cells' | 'slide'>, at: number): boolean => {
  const { length } = sliding(board, at);
  return length === 1 || (length > 1 && board.slide === 'line');
};

/** The tiles in the order they have when it is solved. */
export function goalOf(cols: number, rows: number, goal: Goal): number[] {
  const size = cols * rows;
  if (goal === 'first') return Array.from({ length: size }, (_, at) => at);
  if (goal === 'rows') return Array.from({ length: size }, (_, at) => (at + 1) % size);
  const out = Array<number>(size).fill(-1);
  const turn = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  let [x, y, way] = [0, 0, 0];
  for (let n = 1; n <= size; n++) {
    out[y * cols + x] = n % size;
    const free = () => {
      const [dx, dy] = turn[way]!;
      return x + dx >= 0 && x + dx < cols && y + dy >= 0 && y + dy < rows && out[(y + dy) * cols + x + dx] === -1;
    };
    if (!free()) way = (way + 1) % 4;
    x += turn[way]![0];
    y += turn[way]![1];
  }
  return out;
}

/** Thrown in at random with the gap in its own corner. Half of all orders can never be solved: two tiles change places in those. */
function thrown(goal: number[], rng: Rng): number[] {
  const tiles = goal.filter(Boolean);
  const order = rng.shuffle(tiles.map((_, n) => n));
  let swaps = 0;
  const seen = new Set<number>();
  for (let n = 0; n < order.length; n++) {
    for (let k = n; !seen.has(k); k = order[k]!) {
      seen.add(k);
      if (order[k] !== n) swaps++;
    }
  }
  if (swaps % 2) [order[0], order[1]] = [order[1]!, order[0]!];
  let n = 0;
  return goal.map((tile) => (tile ? tiles[order[n++]!]! : 0));
}
/** Slid about at random from the end, never straight back. */
function wandered(cols: number, goal: number[], steps: number, rng: Rng): number[] {
  let cells = [...goal];
  let was = -1;
  for (let n = 0; n < steps; n++) {
    const gap = cells.indexOf(0);
    const at = rng.pick(cells.map((_, one) => one).filter((one) => one !== was && sliding({ cols, cells }, one).length === 1));
    cells = slid({ cols, cells }, at);
    was = gap;
  }
  return cells;
}
function mixed(cols: number, rows: number, goal: number[], mix: Mix, rng: Rng): number[] {
  const size = cols * rows;
  // A walk may go in circles: the best of a few is far enough from home.
  const tries = Array.from({ length: 8 }, () => (mix === 'full' ? thrown(goal, rng) : wandered(cols, goal, mix === 'short' ? size : 2 * size, rng)));
  const far = tries.map((cells) => distance({ cols, rows, goal, cells }));
  return tries[mix === 'full' ? Math.max(0, far.findIndex((one) => one >= size)) : far.indexOf(Math.max(...far))]!;
}

const isHome = ({ cells, goal }: Board): boolean => cells.every((tile, at) => tile === goal[at]);

const fifteen: Puzzle<typeof options, Board, Action, Board> = {
  options,
  make({ size, faces, goal: order, mix, slide, win }: O, rng) {
    const [cols, rows] = size.split('x').map(Number) as [number, number];
    const goal = goalOf(cols, rows, order);
    return { cols, rows, goal, cells: mixed(cols, rows, goal, mix, rng), faces, slide, win, moves: 0, most: cols * rows * 125, taps: 0 };
  },
  act(board, { at }, ctx): void | Refusal {
    if (!Number.isInteger(at) || at < 0 || at >= board.cells.length) return refuse('cell', 'There is no such place.');
    if (!mayTap(board, at)) return refuse('blocked', board.slide === 'line' ? 'Only tiles in line with the gap can slide.' : 'Only a tile beside the gap can slide.');
    board.moves += sliding(board, at).length;
    board.cells = slid(board, at);
    board.taps++;
    ctx.note('slide');
  },
  actions: (board) => board.cells.flatMap((_, at) => (mayTap(board, at) ? [{ at }] : [])),
  state: (board) => (isHome(board) ? 'solved' : board.moves >= board.most ? 'stuck' : null),
  view: (board) => board,
  progress: ({ cells, goal }) => ({ done: cells.filter((tile, at) => tile && tile === goal[at]).length, of: cells.length - 1 }),
  score: (board) => board.moves,
  lower: true,

  /** Easy goes home tile by tile, with a slip now and then; medium without; hard sees the shortest way once it is near. */
  next(board, { level, moves, rng }) {
    if (level === 1 && moves?.length && rng.chance(1, 7)) return rng.pick(moves);
    const way = solve(board, level === 3);
    if (!way) return null;
    const { path, aim } = way;
    const gap = board.cells.indexOf(0);
    // As far as it goes on straight, one tap does it.
    let count = 1;
    if (board.slide === 'line') while (count < path.length && path[count]! - path[count - 1]! === path[0]! - gap) count++;
    return { at: path[count - 1]!, aim, left: path.length };
  },
  /** Like a hand: never quite the same twice. */
  pace: ({ taps }, level) => div([3000, 1300, 640][level - 1]! * (70 + ((taps * 37) % 61)), 100),

  say(before, { at }) {
    // The tiles of a picture have no names.
    if (before.faces === 'picture') return '';
    const gap = before.cells.indexOf(0);
    const way = div(at, before.cols) === div(gap, before.cols) ? (at > gap ? 'left' : 'right') : at > gap ? 'up' : 'down';
    return `${sliding(before, at).map((cell) => before.cells[cell]).join(' ')} ${way}`;
  },
  // A slide is taken back by sliding back, and counts.
  undo: false,
  daily: { best: 'lowest' },
};

const movesOf = (n: number): string => (n === 1 ? '1 move' : `${n} moves`);

const base = puzzleGame(fifteen);
export const game = defineGame({
  ...base,
  play(state, seat, action, ctx) {
    const said = base.play(state, seat, action, ctx);
    if (said || state.shared || state.boards[0]!.win !== 'fewest' || !state.done.length) return said;
    // Whoever needs as many moves as the best and is not home cannot win any more.
    const best = Math.min(...state.done.map((n) => state.boards[n]!.moves));
    state.boards.forEach((board, n) => {
      if (board.moves >= best && !state.done.includes(n) && !state.out.includes(n)) state.out.push(n);
    });
  },
  over({ boards, shared, seats, done, out }) {
    const { win, most } = boards[0]!;
    const all = done.length + out.length >= seats;
    if (!done.length) return all ? { winners: [], reason: `Not solved after ${most} moves` } : null;
    const moves = Array.from({ length: seats }, (_, n) => boards[shared ? 0 : n]!.moves);
    // The page keeps a player's lowest score: a tray that is not home must have none.
    const scores = done.length === seats ? { scores: moves } : {};
    if (shared) return { winners: [...done], reason: `Solved with ${movesOf(moves[0]!)}`, ...scores };
    if (win === 'first') return { winners: [done[0]!], reason: `First home, with ${movesOf(moves[done[0]!]!)}`, ...scores };
    if (!all) return null;
    const best = Math.min(...done.map((n) => moves[n]!));
    return { winners: done.filter((n) => moves[n] === best).sort((a, b) => a - b), reason: `Fewest moves: ${best}`, ...scores };
  },
});
