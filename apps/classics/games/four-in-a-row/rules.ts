// Four in a row: discs fall down a standing rack and rest on what is there.
// The options say how big the rack is, how long a line, and whether a disc may
// be taken out again at the bottom.
import { choice, defineGame, flag, gridOf, refuse, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import { think } from './bot.ts';

const options = {
  size: choice('Rack', [['7x6', '7 × 6'], ['6x5', '6 × 5'], ['8x7', '8 × 7'], ['9x7', '9 × 7']], '7x6', 'Columns and rows.'),
  line: choice('In a row', [[4, 'Four'], [5, 'Five']], 4, 'How many discs make a line.'),
  pop: flag('Take out', false, 'Instead of dropping a disc, take one of your own out at the bottom. Those above it fall.'),
  lose: flag('Line loses', false, 'Whoever has a line of their own discs loses.'),
  blocks: choice('Blocks', [[0, 'None'], [3, 'Three'], [5, 'Five']], 0, 'Blocks that belong to nobody, at the foot of some columns.'),
};
export type O = Values<typeof options>;

/** 0 is a free hole, 1 and 2 are the discs of the first and second seat, 3 is a block. */
export type Hole = 0 | 1 | 2 | 3;
export interface Move {
  col: number;
  /** Take the lowest disc out, instead of dropping one. */
  pop?: true;
}
export interface State {
  o: O;
  /** Row by row, from the top left. */
  cells: Hole[];
  /** Which disc is in each hole, 0 for none: two of one colour change places when a column falls. */
  ids: number[];
  turn: number;
  /** Moves played. */
  n: number;
  /** The hole filled last, or -1. */
  last: number;
  won: { seat: number; line: number[] } | null;
  /** Taking out: every position so far, the start too, since the third time it is a draw. */
  seen: string[];
}

/** With discs going in and out, a game could last for ever. */
const LONGEST = 200;

export const sizeOf = (o: Pick<O, 'size'>) => {
  const [cols, rows] = o.size.split('x').map(Number) as [number, number];
  return gridOf(cols, rows);
};

/** The hole a disc would fall to, or -1 if the column is full. */
export function landing(state: State, col: number): number {
  const grid = sizeOf(state.o);
  for (let row = grid.rows - 1; row >= 0; row--) if (!state.cells[grid.at(col, row)]) return grid.at(col, row);
  return -1;
}
/** Whose move it is may take the lowest disc of this column out. */
const mayPop = (state: State, col: number): boolean => state.o.pop && state.cells[state.cells.length - sizeOf(state.o).cols + col] === state.turn + 1;

function legal(state: State): Move[] {
  const cols = Array.from({ length: sizeOf(state.o).cols }, (_, col) => col);
  return [...cols.filter((col) => landing(state, col) >= 0).map((col): Move => ({ col })), ...cols.filter((col) => mayPop(state, col)).map((col): Move => ({ col, pop: true }))];
}

/** Every hole of every line this seat has. */
function linesOf(state: State, seat: number): number[] {
  const lines = sizeOf(state.o).lines(state.o.line).filter((line) => line.every((at) => state.cells[at] === seat + 1));
  return [...new Set(lines.flat())].sort((a, b) => a - b);
}

function setBlocks(state: State, rng: PlayCtx['rng']): void {
  const { cols } = sizeOf(state.o);
  // Two high at the most, so that no column is lost.
  for (const foot of rng.shuffle(Array.from({ length: cols * 2 }, (_, n) => n % cols)).slice(0, state.o.blocks)) state.cells[landing(state, foot)] = 3;
}

/** Only where discs come out again can a position come back. */
function remember(state: State): void {
  if (state.o.pop) state.seen.push(`${state.turn}${state.cells.join('')}`);
}

const words: Record<number, string> = { 4: 'Four', 5: 'Five' };

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o, _seats, { rng }) {
    const { size } = sizeOf(o);
    const state: State = { o, cells: Array(size).fill(0), ids: Array(size).fill(0), turn: 0, n: 0, last: -1, won: null, seen: [] };
    setBlocks(state, rng);
    remember(state);
    return state;
  },
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    const { cols, rows, at } = sizeOf(state.o);
    const { col } = move;
    if (!Number.isInteger(col) || col < 0 || col >= cols) return refuse('column', 'There is no such column.');
    if (move.pop !== undefined && move.pop !== true) return refuse('move', 'Drop a disc, or take one out.');
    state.n++;
    if (move.pop) {
      if (!state.o.pop) return refuse('pop', 'Discs stay where they fall in this game.');
      if (!mayPop(state, col)) return refuse('pop', 'You can only take out a disc of your own, from the lowest row.');
      ctx.note('pop', { col });
      for (let row = rows - 1; row >= 0; row--) {
        state.cells[at(col, row)] = row ? state.cells[at(col, row - 1)]! : 0;
        state.ids[at(col, row)] = row ? state.ids[at(col, row - 1)]! : 0;
      }
      state.last = -1;
    } else {
      const to = landing(state, col);
      if (to < 0) return refuse('full', 'That column is full.');
      state.cells[to] = (seat + 1) as Hole;
      state.ids[to] = state.n;
      state.last = to;
      ctx.note('fall', { at: to, id: state.n });
    }
    // Taking one out can make a line for both: then it counts for whoever did it.
    const mine = linesOf(state, seat);
    const line = mine.length ? mine : linesOf(state, 1 - seat);
    if (line.length) {
      const owner = mine.length ? seat : 1 - seat;
      state.won = { seat: state.o.lose ? 1 - owner : owner, line };
    }
    state.turn = 1 - seat;
    remember(state);
  },
  over(state) {
    if (state.won) return { winners: [state.won.seat], reason: `${words[state.o.line]} in a row${state.o.lose ? ' loses' : ''}` };
    if (!legal(state).length) return { winners: [], reason: state.o.pop ? 'No move left' : 'The rack is full' };
    const now = state.seen.at(-1);
    if (state.seen.filter((one) => one === now).length >= 3) return { winners: [], reason: 'The same position three times' };
    if (state.o.pop && state.n >= LONGEST) return { winners: [], reason: `No line in ${LONGEST} moves` };
    return null;
  },
  bot(state, { level, rng }) {
    const { cols, rows, lines } = sizeOf(state.o);
    const { line, pop, lose } = state.o;
    const chosen = think({ cols, rows, lines: lines(line), line, pop, lose, cells: state.cells, turn: state.turn }, level, rng);
    return chosen < cols ? { col: chosen } : { col: chosen - cols, pop: true };
  },
  pace: (state) => (state.n < 2 ? 800 : 1000),
  say: (_state, _seat, move) => (move.pop ? `out of ${move.col + 1}` : `column ${move.col + 1}`),
  undo: 'ask',
  draws: true,
  clock: true,
});
