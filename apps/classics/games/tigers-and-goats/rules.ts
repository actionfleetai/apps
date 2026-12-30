// Tigers and Goats: Bagh-chal of Nepal, and Aadu Puli Attam of southern India
// on its hill. A few tigers hunt; many goats try to leave them nowhere to go.
import { choice, defineGame, refuse, type Values } from '../../kit/rules/index.ts';
import { between, BOARDS, GOAT, prowl, shutIn, TIGER, type BoardName, type Cell, type Move } from './board.ts';
import { think } from './bot.ts';

const options = {
  board: choice<BoardName>('Board', [['square', 'Square'], ['hill', 'Hill']], 'square', 'Square: 4 tigers and 20 goats on 25 points. Hill: 3 tigers and 15 goats on 23.'),
  need: choice('Goats to take', [[3, 'Three'], [5, 'Five'], [7, 'Seven']], 5, 'How many goats the tigers must take to win.'),
  first: choice('First move', [['goats', 'Goats'], ['tigers', 'Tigers']], 'goats'),
};
type O = Values<typeof options>;
export type { Move } from './board.ts';

export const GOATS = 0;
export const TIGERS = 1;
/** Moves without a goat taken, both sides counted, once all goats are on the board. */
const QUIET = 100;

export interface State {
  o: O;
  /** What stands on each point: 0 nothing, 1 a goat, 2 a tiger. */
  cells: Cell[];
  /** Goats still to be put down. */
  hand: number;
  taken: number;
  turn: number;
  /** The boards the goats have left behind since the last one was taken, once all are down. */
  seen: string[];
  /** Goat moves that would bring one of them back. */
  barred: Move[];
  quiet: number;
  /** The move just played, and the goat it took, or -1. */
  last: { from: number; to: number; took: number } | null;
  end: { winners: number[]; reason: string } | null;
}

const same = (a: Move, b: Move) => a.from === b.from && a.to === b.to;
const keyOf = (cells: readonly Cell[]) => cells.join('');

function moved(cells: readonly Cell[], { from, to }: Move): Cell[] {
  const next = [...cells];
  next[to] = next[from!]!;
  next[from!] = 0;
  return next;
}
/** Every step the goats could take, those that repeat a board too. */
function steps({ o, cells }: State): Move[] {
  return cells.flatMap((cell, from) => (cell === GOAT ? BOARDS[o.board].near[from]!.filter((to) => !cells[to]).map((to) => ({ from, to })) : []));
}

function legal(state: State): Move[] {
  const { o, cells, hand, turn, barred } = state;
  if (turn === TIGERS) return cells.flatMap((cell, at) => (cell === TIGER ? prowl(BOARDS[o.board], cells, at) : []));
  if (hand) return cells.flatMap((cell, to) => (cell ? [] : [{ to }]));
  return steps(state).filter((move) => !barred.some((one) => same(one, move)));
}

const WORDS: Record<number, string> = { 3: 'Three', 5: 'Five', 7: 'Seven' };

/** What the move just played has ended, if anything. */
function ending(state: State): State['end'] {
  if (state.taken >= state.o.need) return { winners: [TIGERS], reason: `${WORDS[state.o.need]} goats taken` };
  if (state.turn === TIGERS) return legal(state).length ? quietEnd(state) : { winners: [GOATS], reason: 'Every tiger is shut in' };
  // As for the tigers: whoever has to move and cannot has lost.
  return legal(state).length ? quietEnd(state) : { winners: [TIGERS], reason: 'The goats have no move left' };
}
/** The tigers may go back and forth, so without this it could last for ever. */
const quietEnd = (state: State) => (state.quiet >= QUIET ? { winners: [], reason: `No goat taken in ${QUIET / 2} moves` } : null);

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o) {
    const board = BOARDS[o.board];
    const cells = Array.from({ length: board.size }, (_, at): Cell => (board.tigers.includes(at) ? TIGER : 0));
    return { o, cells, hand: board.goats, taken: 0, turn: o.first === 'tigers' ? TIGERS : GOATS, seen: [], barred: [], quiet: 0, last: null, end: null };
  },
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    const board = BOARDS[state.o.board];
    const wish: Move = move.from === undefined ? { to: move.to } : { from: move.from, to: move.to };
    if (!legal(state).some((one) => same(one, wish))) {
      if (seat === GOATS && state.hand && wish.from !== undefined) return refuse('hand', 'Put every goat on the board before you move one.');
      if (seat === GOATS && state.barred.some((one) => same(one, wish))) return refuse('repeat', 'Goats may not go back to a board they made before.');
      return refuse('move', seat === GOATS ? 'A goat cannot go there.' : 'A tiger cannot go there.');
    }
    const { from = -1, to } = wish;
    const shut = shutIn(board, state.cells).length;
    let took = -1;
    if (from < 0) {
      state.cells[to] = GOAT;
      state.hand--;
      ctx.note('place', { at: to });
    } else {
      took = seat === TIGERS ? between(board, wish) : -1;
      state.cells = moved(state.cells, wish);
      if (took >= 0) {
        state.cells[took] = 0;
        state.taken++;
      }
      ctx.note(took >= 0 ? 'capture' : 'place', { from, to });
    }
    if (took >= 0) {
      state.quiet = 0;
      state.seen = [];
    } else if (from >= 0 && !state.hand) state.quiet++;
    if (seat === GOATS) {
      if (!state.hand) state.seen.push(keyOf(state.cells));
      if (shutIn(board, state.cells).length > shut) ctx.note('check', { at: to });
    }
    state.turn = 1 - seat;
    state.barred = state.turn === GOATS && !state.hand ? steps(state).filter((one) => state.seen.includes(keyOf(moved(state.cells, one)))) : [];
    state.last = { from, to, took };
    state.end = ending(state);
  },
  over: (state) => state.end,
  bot: (state, { level, moves, rng }) => think(state, moves ?? legal(state), level, rng),
  say(state, seat, move) {
    const board = BOARDS[state.o.board];
    const to = board.names[move.to]!;
    if (move.from === undefined) return to;
    return `${board.names[move.from]}${seat === TIGERS && between(board, move) >= 0 ? '×' : '–'}${to}`;
  },
  undo: 'ask',
  draws: true,
  /** Two goats in five are about what the tigers take in a level game. */
  agrees({ o, taken, quiet }, seat) {
    const ahead = taken * 5 - o.need * 2;
    return quiet >= 40 && (seat === TIGERS ? ahead <= 0 : ahead >= 0);
  },
  clock: true,
});
