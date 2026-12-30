// Xiangqi by the rules of the Asian and world federations, but for one: of
// all the ways to repeat for ever, only checking for ever is forbidden, and
// hunting a piece for ever is a draw. The moves themselves are in position.ts.
import { choice, defineGame, gridOf, refuse, type Result, type Values } from '../../kit/rules/index.ts';
import { think, worth } from './bot.ts';
import { cellOf, fromOf, Position, squareOf, toOf } from './position.ts';

const options = {
  handicap: choice(
    'Red gives', [['none', 'Nothing'], ['horse', 'A horse'], ['horses', 'Both horses'], ['rook', 'A rook']], 'none',
    'A stronger player takes Red and starts without these.',
  ),
  first: choice('Goes first', [['red', 'Red'], ['black', 'Black']], 'red', 'By custom Red. To go first is worth a little.'),
};
export type O = Values<typeof options>;

/** Points are counted row by row from Black's corner at the top left: 0 to 89. */
export interface Move {
  from: number;
  to: number;
}
export interface State {
  o: O;
  /** By point: "K" is Red's general, "k" Black's, "" nothing. K general, A adviser, E elephant, H horse, R rook, C cannon, P soldier. */
  cells: string[];
  /** 0 is Red, 1 is Black. */
  turn: number;
  /** The positions since something was last taken, in the usual notation (FEN), with a "+" behind each check. The last one is now. */
  seen: string[];
  /** Moves by either side since something was taken. */
  quiet: number;
  /** What each side has taken, in order. */
  taken: string[][];
  last: Move | null;
  /** The point of a general in check, or -1, and the points of those who attack it. */
  check: number;
  by: number[];
  /**
   * This position came before, and once more ends the game: 2 is a draw, and
   * 0 or 1 is the side that would lose by it, for it has checked all the way.
   */
  repeat: number | null;
  end: Result | null;
}

const grid = gridOf(9, 10);
const NOBODY = 2;
const LIMIT = 120;
const START = 'rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR';
/** What Red leaves in the box, from its own left. */
const GIVEN: Record<string, number[]> = { none: [], horse: [82], horses: [82, 88], rook: [81] };

const now = (state: State): Position => Position.read(state.seen.at(-1)!);
const sideOf = (piece: string): number => (piece === piece.toLowerCase() ? 1 : 0);

/** A game from any position, in the usual notation. */
export function stateOf(o: O, fen: string): State {
  return settle({ o, cells: [], turn: 0, seen: [], quiet: 0, taken: [[], []], last: null, check: -1, by: [], repeat: null, end: null }, Position.read(fen));
}

/** Writes the position into the state, and sees whether the game is over. */
function settle(state: State, at: Position): State {
  const fen = at.write();
  state.cells = [...fen.split(' ')[0]!.replaceAll('/', '')].flatMap((one) => (one >= '1' && one <= '9' ? Array<string>(Number(one)).fill('') : [one]));
  state.turn = at.turn;
  state.check = at.checked ? cellOf(at.kings[at.turn]!) : -1;
  state.by = state.check < 0 ? [] : at.checkers().map(cellOf);
  if (!state.quiet) state.seen = [];
  state.seen.push(`${fen}${state.check < 0 ? '' : '+'}`);
  const times = state.seen.flatMap((one, n) => (one === state.seen.at(-1) ? [n] : []));
  state.repeat = times.length > 1 ? hound(state.seen.slice(times[0]! + 1)) : null;
  state.end = result(state, at, times.length);
  return state;
}

/** The side that gave check with every move of a round that led back to where it began, or NOBODY. */
function hound(round: string[]): number {
  const always = [0, 1].map((side) => round.every((one) => !one.includes(side ? ' r' : ' b') || one.endsWith('+')));
  return always[0] === always[1] ? NOBODY : always[0] ? 0 : 1;
}

/** Whether this side has anything left that can cross the river. */
const couldWin = ({ cells }: State, side: number): boolean => cells.some((piece) => piece && sideOf(piece) === side && /[hrcp]/i.test(piece));

function result(state: State, at: Position, times: number): Result | null {
  const other = state.turn ^ 1;
  if (!at.legal().length) return { winners: [other], reason: state.check < 0 ? 'No move left' : 'Checkmate' };
  if (!couldWin(state, 0) && !couldWin(state, 1)) return { winners: [], reason: 'Nothing left that can cross the river' };
  if (times >= 3) return state.repeat === NOBODY ? { winners: [], reason: 'The same position three times' } : { winners: [state.repeat! ^ 1], reason: 'Check without end is not allowed' };
  if (state.quiet >= LIMIT) return { winners: [], reason: '60 moves without a capture' };
  return null;
}

/**
 * The usual short notation, in which each side counts the columns from its own
 * right: "C2=5" is the cannon of column 2 going across to column 5, "H8+7" the
 * horse of column 8 going forward to column 7, and "R9-1" the rook of column 9
 * going back by one.
 */
function notation({ cells, turn }: State, { from, to }: Move): string {
  const piece = cells[from]!;
  const kind = piece.toUpperCase();
  const column = (cell: number) => (turn ? grid.col(cell) + 1 : 9 - grid.col(cell));
  const ahead = (cell: number) => (turn ? grid.row(cell) : 9 - grid.row(cell));
  const steps = ahead(to) - ahead(from);
  const way = steps > 0 ? '+' : steps < 0 ? '-' : '=';
  // Those that go straight say how far, the others where.
  const end = steps && !'AEH'.includes(kind) ? Math.abs(steps) : column(to);
  const twins = cells.flatMap((one, cell) => (one === piece ? [cell] : [])).sort((a, b) => column(a) - column(b) || ahead(b) - ahead(a));
  const file = twins.filter((cell) => column(cell) === column(from));
  // Of two advisers or elephants in one column, only one can go that way.
  if (file.length < 2 || 'AE'.includes(kind)) return `${kind}${column(from)}${way}${end}`;
  const crowd = twins.filter((cell) => twins.some((other) => other !== cell && column(other) === column(cell)));
  // Two in one column: "+" is the front one. More soldiers than that are lettered, from the right and from the front.
  const which = crowd.length === 2 ? (from === file[0] ? '+' : '-') : 'abcde'[crowd.indexOf(from)]!;
  return `${kind}${which}${way}${end}`;
}

/** Why a piece may not go there, for the one who asks. */
function why(state: State, at: Position, move: Move): string {
  if (state.check >= 0) return 'Your general is in check.';
  const { board } = at;
  const from = squareOf(move.from), to = squareOf(move.to);
  if (!Array.from(at.moves.subarray(0, at.list(0))).some((one) => fromOf(one) === from && toOf(one) === to)) return 'That piece cannot go there.';
  at.make(from | (to << 8));
  const [red, black] = at.kings;
  let between = 0;
  for (let square = black! + 16; square < red!; square += 16) between += board[square]!;
  return (red! & 15) === (black! & 15) && !between ? 'The two generals may not face each other.' : 'That would leave your general in check.';
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o) {
    const at = stateOf(o, `${START} r`);
    for (const cell of GIVEN[o.handicap]!) at.cells[cell] = '';
    const rows = Array.from({ length: 10 }, (_, row) => at.cells.slice(row * 9, row * 9 + 9).map((one) => one || '1').join(''));
    return stateOf(o, `${rows.join('/')} ${o.first === 'red' ? 'r' : 'b'}`);
  },
  turn: (state) => (state.end ? [] : [state.turn]),
  moves: (state) => now(state).legal().map((move) => ({ from: cellOf(fromOf(move)), to: cellOf(toOf(move)) })),
  play(state, seat, move, ctx) {
    const at = now(state);
    const { from, to } = move;
    if (![from, to].every((cell) => Number.isInteger(cell) && cell >= 0 && cell < 90)) return refuse('move', 'A move is from one point to another.');
    const one = at.legal().find((legal) => fromOf(legal) === squareOf(from) && toOf(legal) === squareOf(to));
    if (one === undefined) return refuse('move', why(state, at, move));
    const took = state.cells[to]!;
    at.make(one);
    state.quiet = took ? 0 : state.quiet + 1;
    if (took) state.taken[seat]!.push(took);
    ctx.note(took ? 'capture' : 'place', { from, to });
    state.last = { from, to };
    settle(state, at);
    if (state.check >= 0) ctx.note('check', { at: state.check });
  },
  over: (state) => state.end,
  bot(state, { level, rng }) {
    const at = now(state);
    at.quiet = state.quiet;
    const move = think(at, state.seen.slice(0, -1).map((fen) => Position.read(fen)), level, rng);
    return { from: cellOf(fromOf(move)), to: cellOf(toOf(move)) };
  },
  pace: (state) => 380 + (state.quiet % 3) * 140,
  say: (state, _seat, move) => notation(state, move),
  undo: 'ask',
  draws: true,
  /** It must be a soldier behind; the longer nothing was taken, the less. */
  agrees(state, seat) {
    const ahead = worth(now(state));
    return (seat === state.turn ? ahead : -ahead) <= 2 * state.quiet - 100;
  },
  clock: true,
  timeUp: (state, seat) => (couldWin(state, seat ^ 1) ? null : { winners: [], reason: 'Time ran out, but the other side has nothing left to win with' }),
});
