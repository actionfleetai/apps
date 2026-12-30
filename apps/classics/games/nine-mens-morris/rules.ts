// Nine men's morris and its family: put your men down, then slide them along
// the lines. Three in a row are a mill, and a mill takes a man.
import { choice, defineGame, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { boardOf, nameOf } from './boards.ts';
import { think } from './bot.ts';

const options = {
  men: choice('Men', [[3, 'Three'], [6, 'Six'], [9, 'Nine'], [10, 'Ten'], [12, 'Twelve']], 9, 'For each side. With three, the first mill wins.'),
  diagonals: flag('Diagonals', false, 'Lines join the corners too.'),
  fly: flag('Flying', true, 'With only three men, move to any free point.'),
  each: flag('One for each mill', false, 'Two mills closed at once take two men, not one.'),
  early: flag('Moving early', false, 'Slide a man before all are on the board.'),
};
type O = Values<typeof options>;

/** Put a man down, slide or fly one, or take one: each is a move of its own. */
export type Move = { at: number } | { from: number; to: number } | { take: number };
export type Side = 0 | 1;
export interface State {
  o: O;
  /** By point: 0 free, 1 a light man, 2 a dark one. */
  cells: (0 | 1 | 2)[];
  /** Men not yet on the board, by side. */
  hand: [number, number];
  /** Men each side has taken. */
  taken: [number, number];
  turn: Side;
  /** How many men the side to move has yet to take. */
  take: number;
  /** The mills closed by the last man that moved. */
  closed: number[][];
  /** Where the last man came from, and went: `from` is -1 out of the hand. */
  last: { from: number; to: number } | null;
  /** Moves since a mill was closed or a man put down. */
  quiet: number;
  /** The positions since then: the same one three times is a draw. */
  seen: string[];
  end: { winner: Side | -1; why: string } | null;
}

/** 50 moves by each side. */
const QUIET = 100;

const enemy = (side: Side) => (1 - side) as Side;
export const board = (state: State) => boardOf(state.o.men, state.o.diagonals);
export const inMill = (state: State, at: number): boolean => board(state).at[at]!.some((mill) => mill.every((one) => state.cells[one] === state.cells[at]));
const menOf = (state: State, side: Side) => state.cells.flatMap((man, at) => (man === side + 1 ? [at] : []));
export const menLeft = (state: State, side: Side): number => menOf(state, side).length + state.hand[side];
/** All its men are down and three are left: they may go anywhere. */
export const flies = (state: State, side: Side): boolean => state.o.fly && !state.hand[side] && menLeft(state, side) === 3;

/** Men who may be taken: those in a mill only when all are. */
function open(state: State): number[] {
  const men = menOf(state, enemy(state.turn));
  const loose = men.filter((at) => !inMill(state, at));
  return loose.length ? loose : men;
}

function legal(state: State): Move[] {
  if (state.take) return open(state).map((take) => ({ take }));
  const free = state.cells.flatMap((man, at) => (man ? [] : [at]));
  const down: Move[] = state.hand[state.turn] ? free.map((at) => ({ at })) : [];
  if (down.length && !state.o.early) return down;
  const wings = flies(state, state.turn);
  const { near } = board(state);
  return [...down, ...menOf(state, state.turn).flatMap((from) => (wings ? free : near[from]!.filter((to) => !state.cells[to])).map((to) => ({ from, to })))];
}

/** The turn is over: the other side may be beaten, stuck, or going round in circles. */
function pass(state: State): void {
  const side = state.turn;
  state.turn = enemy(side);
  if (state.cells.every(Boolean)) state.end = { winner: -1, why: 'The board is full' };
  else if (!legal(state).length) state.end = { winner: side, why: 'No man can move' };
  else if (state.quiet >= QUIET) state.end = { winner: -1, why: 'No mill in 50 moves' };
  else {
    const now = `${state.cells.join('')}${state.turn}`;
    state.seen.push(now);
    if (state.seen.filter((one) => one === now).length === 3) state.end = { winner: -1, why: 'The same position three times' };
  }
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup: (o) => ({
    o, cells: boardOf(o.men, o.diagonals).points.map(() => 0 as const), hand: [o.men, o.men], taken: [0, 0], turn: 0, take: 0,
    closed: [], last: null, quiet: 0, seen: [], end: null,
  }),
  turn: (state) => (state.end ? [] : [state.turn]),
  moves: legal,
  play(state, seat, move, ctx) {
    const side = seat as Side;
    // As a place in a list, '4' or [4] would do as well as 4, and then stay in the state.
    if (!Object.values(move).every(Number.isInteger)) return refuse('move', 'That is not a move.');
    const keys = Object.keys(move).join();
    if (state.take) {
      const { take } = move as { take: number };
      if (keys !== 'take' || state.cells[take] !== enemy(side) + 1) return refuse('take', 'You closed a mill: take one of their men.');
      if (!open(state).includes(take)) return refuse('mill', 'A man in a mill is safe while another stands free.');
      state.cells[take] = 0;
      ctx.note('capture', { from: take, to: `took${side}-${state.taken[side]}` });
      state.taken[side]++;
      state.take--;
      if (menLeft(state, enemy(side)) < 3) state.end = { winner: side, why: 'Only two men left' };
      else if (!state.take) pass(state);
      return;
    }
    let from = -1;
    let to: number;
    if (keys === 'at') {
      to = (move as { at: number }).at;
      if (!state.hand[side]) return refuse('hand', 'All your men are on the board: move one.');
      if (state.cells[to] !== 0) return refuse('point', 'That point is not free.');
      state.hand[side]--;
      state.quiet = 0;
      state.seen = [];
      ctx.note('place', { from: `hand${side}-${state.hand[side]}`, to });
    } else {
      ({ from, to } = move as { from: number; to: number });
      if (keys !== 'from,to' || state.cells[from] !== side + 1) return refuse('man', 'Move one of your own men.');
      if (state.hand[side] && !state.o.early) return refuse('hand', 'Put all your men on the board first.');
      if (state.cells[to] !== 0) return refuse('point', 'That point is not free.');
      if (!flies(state, side) && !board(state).near[from]!.includes(to)) return refuse('far', 'A man slides one step along a line.');
      state.cells[from] = 0;
      state.quiet++;
      ctx.note('slide', { from, to });
    }
    state.cells[to] = (side + 1) as 1 | 2;
    state.last = { from, to };
    state.closed = board(state).at[to]!.filter((mill) => mill.every((one) => state.cells[one] === side + 1));
    if (!state.closed.length) return pass(state);
    ctx.note('score', { mill: state.closed });
    if (state.o.men === 3) {
      state.end = { winner: side, why: 'Three in a row' };
      return;
    }
    state.quiet = 0;
    state.seen = [];
    state.take = Math.min(state.o.each ? state.closed.length : 1, menOf(state, enemy(side)).length);
  },
  over: ({ end }) => end && { winners: end.winner < 0 ? [] : [end.winner], reason: end.why },
  bot: (state, { level, rng }) => think(state, legal(state), level, rng),
  pace: (state) => (state.take ? 900 : 650),
  say(state, _seat, move) {
    const name = (at: number) => nameOf(board(state), at);
    return 'take' in move ? `× ${name(move.take)}` : 'at' in move ? name(move.at) : `${name(move.from)}–${name(move.to)}`;
  },
  undo: 'ask',
  draws: true,
  /** All men are down and it is not ahead, with those it is about to take, or to lose. */
  agrees(state, seat) {
    const side = seat as Side;
    const lead = menLeft(state, side) - menLeft(state, enemy(side)) + (side === state.turn ? state.take : -state.take);
    return !state.hand.some(Boolean) && lead <= 0;
  },
  clock: true,
});
