// Reversi: a disc is put down so that it traps lines of the other side's discs,
// and they turn over. Every variant is this rule on another board, with another
// start or another way to count.
import { choice, defineGame, flag, gridOf, refuse, type Values } from '../../kit/rules/index.ts';
import { think } from './bot.ts';
import { middle, nameOf, turnsAt, type Cell } from './lines.ts';

const options = {
  size: choice('Board', [[6, '6 × 6'], [8, '8 × 8'], [10, '10 × 10']], 8),
  goal: choice('Who wins', [['most', 'Most discs'], ['least', 'Fewest discs']], 'most'),
  opening: choice('First four discs', [['fixed', 'Set out'], ['free', 'Placed by you']], 'fixed', 'Placed by you: take turns to fill the four middle squares. Nothing turns until they are full.'),
  blocked: choice('Blocked squares', [['none', 'None'], ['corners', 'Corners'], ['one', 'One, anywhere']], 'none', 'Nobody can play there, and no line goes across.'),
  counts: flag('Show how many turn', true, 'A number on each square you can play.'),
};
type O = Values<typeof options>;

export type Move = { at: number } | { pass: true };
export interface State {
  o: O;
  /** Squares row by row, from the top left. */
  cells: Cell[];
  turn: number;
  /** The square played last, or -1. A pass leaves it. */
  last: number;
  /** What turned over then, the nearest first. */
  turned: number[];
  /** Whoever played last had to pass. */
  passed: boolean;
  /** Neither side can play. */
  done: boolean;
}

/** The middle is still being filled, in a game that starts with an empty board. */
const placing = (state: State): boolean => state.o.opening === 'free' && middle(state.o.size).some((at) => !state.cells[at]);

/** The squares where a seat may play. */
function places(state: State, seat: number): number[] {
  if (placing(state)) return middle(state.o.size).filter((at) => !state.cells[at]);
  return state.cells.flatMap((_, at) => (turnsAt(state.cells, state.o.size, seat, at).length ? [at] : []));
}
function legal(state: State): Move[] {
  const at = places(state, state.turn);
  return at.length ? at.map((one) => ({ at: one })) : [{ pass: true }];
}

const count = (state: State, seat: number): number => state.cells.filter((cell) => cell === seat + 1).length;

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o, _seats, { rng }) {
    const { size } = o;
    const cells = Array<Cell>(size * size).fill(0);
    const mid = middle(size);
    if (o.opening === 'fixed') mid.forEach((at, n) => (cells[at] = n === 0 || n === 3 ? 2 : 1));
    const corners = [0, size - 1, size * (size - 1), size * size - 1];
    if (o.blocked === 'corners') for (const at of corners) cells[at] = 3;
    if (o.blocked === 'one') {
      // Beside the first four discs it could take away the first move, and a corner is a game of its own.
      const near = mid.flatMap((at) => gridOf(size).near(at, true));
      cells[rng.pick(cells.flatMap((_, at) => (mid.includes(at) || near.includes(at) || corners.includes(at) ? [] : [at])))] = 3;
    }
    return { o, cells, turn: 0, last: -1, turned: [], passed: false, done: false };
  },
  turn: (state) => (state.done ? [] : [state.turn]),
  moves: legal,
  play(state, seat, move, ctx) {
    if ('pass' in move) {
      if (move.pass !== true || Object.keys(move).length > 1) return refuse('move', 'Choose a square.');
      if (places(state, seat).length) return refuse('pass', 'You can play, so you may not pass.');
      state.passed = true;
      state.turned = [];
      ctx.note('pass');
    } else {
      const free = placing(state);
      if (!Number.isInteger(move.at) || state.cells[move.at] !== 0) return refuse('square', 'That square is not free.');
      if (!places(state, seat).includes(move.at)) return refuse('square', free ? 'The first four discs go in the middle.' : 'A disc there would turn nothing over.');
      state.turned = free ? [] : turnsAt(state.cells, state.o.size, seat, move.at);
      state.last = move.at;
      state.passed = false;
      for (const at of [move.at, ...state.turned]) state.cells[at] = (seat + 1) as Cell;
      ctx.note('place', { at: move.at });
      for (const at of state.turned) ctx.note('turn', { at });
    }
    state.turn = 1 - seat;
    state.done = !places(state, 0).length && !places(state, 1).length;
  },
  over(state) {
    if (!state.done) return null;
    const scores = [count(state, 0), count(state, 1)];
    const ahead = scores[0]! - scores[1]!;
    const winner = ahead > 0 === (state.o.goal === 'most') ? 0 : 1;
    const why = !scores[0] || !scores[1] ? 'Every disc is the same colour' : state.cells.includes(0) ? 'Neither side can play' : 'The board is full';
    return { winners: ahead ? [winner] : [], reason: state.o.goal === 'least' && ahead ? `${why}, and the fewest discs win` : why, scores };
  },
  bot(state, { level, rng, moves }) {
    const choices = moves ?? legal(state);
    if (choices.length === 1 || placing(state)) return rng.pick(choices);
    const { size, goal } = state.o;
    return { at: think({ size, cells: state.cells, seat: state.turn, least: goal === 'least' }, choices.map((move) => (move as { at: number }).at), level, rng) };
  },
  // The discs of the move before must have turned over first: the far ones come last.
  pace(state) {
    const { size } = state.o;
    const far = state.turned.at(-1);
    return 750 + (far === undefined ? 0 : 80 * Math.max(Math.abs((far % size) - (state.last % size)), Math.abs(Math.floor(far / size) - Math.floor(state.last / size))));
  },
  say: (state, _seat, move) => ('pass' in move ? 'pass' : nameOf(state.o.size, move.at)),
  undo: 'ask',
  clock: true,
});
