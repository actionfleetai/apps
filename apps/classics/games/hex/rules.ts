// Hex: two players set stones in turn, and each wants a chain between its own
// two sides of the board. A full board always holds exactly one such chain, so
// there is never a draw. Y is the same on a triangle, where both want all three sides.
import { choice, defineGame, div, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { chainOf, shapeOf } from './board.ts';
import { think } from './bot.ts';

const options = {
  board: choice('Board', [['rhombus', 'Hex'], ['triangle', 'Y']], 'rhombus', 'Hex: join your own two sides. Y: a triangle, and both want all three sides.'),
  size: choice('Size', [[7, '7'], [9, '9'], [11, '11'], [13, '13']], 11, 'How many cells are along each side.'),
  swap: flag('Swap rule', true, 'The second player may take over the first stone, and its colour.'),
  lose: flag('Joining loses', false, 'Whoever makes the chain loses.'),
};
type O = Values<typeof options>;

/** 1 is a dark stone, 2 a light one. */
export type Stone = 0 | 1 | 2;
export type Move = { at: number } | { swap: true };
export interface State {
  o: O;
  /** Row by row. */
  cells: Stone[];
  turn: number;
  /** The seat that plays the dark stones. */
  dark: number;
  swapped: boolean;
  last: number;
  /** The chain, as its ways to each side from where they meet. */
  won: { seat: number; ways: number[][] } | null;
}

export const stoneOf = (state: State, seat: number): 1 | 2 => (seat === state.dark ? 1 : 2);
const stones = (state: State) => state.cells.filter(Boolean).length;
/** Only in answer to the first stone. */
const maySwap = (state: State) => state.o.swap && !state.swapped && state.turn === 1 && stones(state) === 1;
const free = (state: State) => state.cells.flatMap((stone, at) => (stone ? [] : [at]));
const NAMES = ['Dark', 'Light'];

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup: (o) => ({ o, cells: shapeOf(o).cells.map((): Stone => 0), turn: 0, dark: 0, swapped: false, last: -1, won: null }),
  turn: (state) => [state.turn],
  moves: (state) => [...(maySwap(state) ? [{ swap: true } as const] : []), ...free(state).map((at) => ({ at }))],
  play(state, seat, move, ctx) {
    if ('swap' in move) {
      if (move.swap !== true || !maySwap(state)) return refuse('swap', 'Only the first stone can be swapped, and only at once.');
      state.swapped = true;
      state.dark = seat;
      state.turn = 1 - seat;
      ctx.note('turn', { at: state.last });
      return;
    }
    if (!Number.isInteger(move.at) || state.cells[move.at] !== 0) return refuse('cell', 'That cell is not free.');
    const stone = stoneOf(state, seat);
    state.cells[move.at] = stone;
    state.last = move.at;
    state.turn = 1 - seat;
    ctx.note('stone', { at: move.at });
    const ways = chainOf(shapeOf(state.o), state.cells, stone);
    if (ways) state.won = { seat: state.o.lose ? 1 - seat : seat, ways };
  },
  over(state) {
    if (!state.won) return null;
    const joined = state.o.lose ? 1 - state.won.seat : state.won.seat;
    const what = `${NAMES[stoneOf(state, joined) - 1]} joined ${state.o.board === 'triangle' ? 'all three' : 'its two'} sides`;
    return { winners: [state.won.seat], reason: state.o.lose ? `${what}, and that loses` : what };
  },
  bot(state, { seat, level, rng }) {
    const shape = shapeOf(state.o);
    const { swap, lose } = state.o;
    const open = free(state);
    if (level === 1 && rng.chance(1, 5)) return { at: rng.pick(open) };
    // A strong first stone would only be taken over: one at the edge is about even.
    if (swap && open.length === state.cells.length) return { at: rng.pick(shape.cells.flatMap(([col, row], at) => (col === 0 && row > 0 && row < shape.size - 1 ? [at] : []))) };
    const colour = stoneOf(state, seat);
    // A won game is won now, not later in some prettier way.
    const end = lose ? undefined : open.find((at) => chainOf(shape, state.cells.map((stone, cell) => (cell === at ? colour : stone)), colour));
    if (end !== undefined) return { at: end };
    // Most first stones away from the edge are strong. When joining loses, only trying it out tells.
    const known = !lose && level > 1;
    if (known && maySwap(state) && shape.near[state.last]!.length === 6) return { swap: true };
    // The larger the board, the longer each quick game. Easy plays so few that a beginner can win on the smallest board too.
    const games = level === 1 ? 36 : div(level === 2 ? 24_000 : 420_000, state.cells.length);
    const { best, hope } = think({ shape, cells: state.cells, colour, lose, games, wise: level > 1 }, rng);
    if (!known && maySwap(state) && hope < 500) return { swap: true };
    return { at: best[0]! };
  },
  say(before, _seat, move) {
    if ('swap' in move) return 'Swap';
    const [col, row] = shapeOf(before.o).cells[move.at]!;
    return `${'abcdefghijklm'[col]}${row + 1}`;
  },
  undo: 'ask',
  clock: true,
});
