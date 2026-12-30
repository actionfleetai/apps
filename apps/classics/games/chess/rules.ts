// Chess by the laws of FIDE, and the games that change one of them. The
// options say what wins, how the pieces start and how big the board is; the
// moves themselves are the same everywhere (position.ts).
import { choice, defineGame, div, gridOf, refuse, type Result, type Values } from '../../kit/rules/index.ts';
import { think, weigh } from './bot.ts';
import { asOf, CASTLE, colOf, fromOf, kindOf, letterOf, PASSING, PAWN, Position, rowOf, toOf, type Goal } from './position.ts';

const options = {
  goal: choice(
    'Goal',
    [['mate', 'Checkmate'], ['hill', 'King of the Hill'], ['checks', 'Three Checks'], ['give', 'Giveaway'], ['race', 'Racing Kings']],
    'mate',
    'What wins. Racing Kings has a start of its own.',
  ),
  start: choice('Start', [['usual', 'Usual'], ['random', 'Random']], 'usual', 'Random: the back row is drawn by lot, the same for both sides.'),
  size: choice('Board', [[8, '8 × 8'], [6, '6 × 6'], [5, '5 × 5']], 8, 'On a small board pawns go one step, and nobody castles.'),
};
export type O = Values<typeof options>;

export type Letter = 'q' | 'r' | 'b' | 'n' | 'k';
/**
 * Cells are counted row by row from the top left: 0 is a8, 63 is h1. Castling
 * is the king's own move, two cells to the side. After a random start that
 * could be read two ways, so there it is the king onto its own rook.
 */
export interface Move {
  from: number;
  to: number;
  /** What a pawn becomes on the last row. */
  as?: Letter;
}
export interface State {
  o: O;
  /** "K" is the white king, "k" the black one, "" nothing. */
  cells: string[];
  /** 0 is white, 1 is black. */
  turn: number;
  /** The positions since the last capture or pawn move, in the usual notation (FEN). The last one is now. */
  seen: string[];
  /** Moves by either side since a capture or a pawn move. */
  quiet: number;
  /** Checks each side has given, where three win. */
  checks: number[];
  /** What each side has taken, in order. */
  taken: string[][];
  last: { from: number; to: number } | null;
  /** The cell of a king in check, or -1. */
  check: number;
  end: Result | null;
}

const BACK: Record<number, string> = { 8: 'rnbqkbnr', 6: 'rnqknr', 5: 'rnbqk' };

/** One of the 960 back rows, by its usual number: bishops on both colours, the king between the rooks. 518 is the usual one. */
export function backRow(number: number): string {
  const row = Array<string>(8).fill('');
  const put = (piece: string, nth: number) => (row[row.flatMap((one, n) => (one ? [] : [n]))[nth]!] = piece);
  row[(number % 4) * 2 + 1] = 'b';
  row[(div(number, 4) % 4) * 2] = 'b';
  put('q', div(number, 16) % 6);
  // Ten ways to put two knights on the five squares left.
  let pair = div(number, 96);
  let first = 0;
  while (pair >= 4 - first) pair -= 4 - first++;
  put('n', first + 1 + pair);
  put('n', first);
  for (const piece of 'rkr') put(piece, 0);
  return row.join('');
}

function opening(o: O, number: number): string {
  if (o.goal === 'race') return '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - -';
  const back = o.start === 'random' ? backRow(number) : BACK[o.size]!;
  const pawns = 'p'.repeat(o.size);
  const empty = Array(o.size - 4).fill(o.size).join('/');
  // Giveaway knows no castling: its king is a piece like the others.
  const castle = o.size === 8 && o.goal !== 'give' ? 'KQkq' : '-';
  return `${back}/${pawns}/${empty}/${pawns.toUpperCase()}/${back.toUpperCase()} w ${castle} -`;
}

const read = (o: O, fen: string): Position => Position.read(fen, o.size, o.goal as Goal);
function now(state: State): Position {
  const at = read(state.o, state.seen.at(-1)!);
  at.quiet = state.quiet;
  return at;
}
const cellOf = (at: Position, square: number): number => rowOf(square) * at.size + colOf(square);

/** A game from any position, in the usual notation. */
export function stateOf(o: O, fen: string): State {
  const at = read(o, fen);
  return settle({ o, cells: [], turn: 0, seen: [], quiet: 0, checks: [0, 0], taken: [[], []], last: null, check: -1, end: null }, at);
}

/** Writes the position into the state, and sees whether the game is over. */
function settle(state: State, at: Position): State {
  const legal = at.legal();
  state.cells = Array.from(at.squares, (square) => letterOf(at.board[square]!));
  state.turn = at.turn;
  state.checks = [...at.checks];
  state.check = at.checked ? cellOf(at, at.kings[at.turn]!) : -1;
  if (!state.quiet) state.seen = [];
  state.seen.push(at.write(state.o.start === 'random', legal.some((move) => kindOf(move) === PASSING)));
  state.end = result(state, at, legal);
  return state;
}

const sideOf = (piece: string): number => (piece === piece.toLowerCase() ? 1 : 0);

function result(state: State, at: Position, legal: number[]): Result | null {
  const { o, turn } = state;
  const drawn = (reason: string): Result => ({ winners: [], reason });
  const reached = at.reached();
  if (reached === 2) return drawn('Both kings got there');
  if (reached >= 0) return { winners: [reached], reason: o.goal === 'hill' ? 'The king is on the hill' : o.goal === 'checks' ? 'Three checks' : 'First to the far side' };
  if (!legal.length) {
    if (o.goal === 'give') return { winners: [turn], reason: state.cells.some((piece) => piece && sideOf(piece) === turn) ? 'No move left' : 'Every piece given away' };
    return state.check >= 0 ? { winners: [turn ^ 1], reason: 'Checkmate' } : drawn('Stalemate');
  }
  if (stuck(state)) return drawn(o.goal === 'give' ? 'The bishops can never meet' : 'Not enough pieces to win');
  if (state.seen.filter((one) => one === state.seen.at(-1)).length >= 3) return drawn('The same position three times');
  if (state.quiet >= 100) return drawn('50 moves without a capture or a pawn move');
  return null;
}

const shadeOf = (o: O, cell: number): number => (div(cell, o.size) + (cell % o.size)) % 2;

/** Whether any moves at all could still win for this side, with the other side helping. */
function couldWin({ o, cells }: State, side: number): boolean {
  if (o.goal !== 'mate' && o.goal !== 'checks') return true;
  const rest = cells.flatMap((piece, cell) => (piece && !/k/i.test(piece) ? [{ kind: piece.toLowerCase(), own: sideOf(piece) === side, shade: shadeOf(o, cell) }] : []));
  const own = rest.filter((one) => one.own);
  if (!own.length || o.goal === 'checks') return own.length > 0;
  // One knight mates only a king whose own men stand in its way, and a queen never has to.
  if (own.length === 1 && own[0]!.kind === 'n') return rest.some((one) => !one.own && one.kind !== 'q');
  if (own.every((one) => one.kind === 'b')) return rest.some((one) => one.kind === 'p' || one.kind === 'n') || new Set(rest.flatMap((one) => (one.kind === 'b' ? [one.shade] : []))).size > 1;
  return true;
}

/** Whether neither side could win any more, whatever they do. */
function stuck(state: State): boolean {
  const { o, cells } = state;
  if (o.goal !== 'give') return !couldWin(state, 0) && !couldWin(state, 1);
  // Only bishops, and each side's on a colour of their own: nobody can ever take.
  const men = cells.flatMap((piece, cell) => (piece ? [{ piece, shade: shadeOf(o, cell) ^ sideOf(piece) }] : []));
  return men.every(({ piece }) => /b/i.test(piece)) && new Set(men.map(({ shade }) => shade)).size === 1;
}

const outward = (state: State, at: Position, move: number): Move => {
  const from = fromOf(move);
  const to = kindOf(move) === CASTLE && state.o.start === 'usual' ? at.castled(toOf(move), from)[0] : toOf(move);
  return { from: cellOf(at, from), to: cellOf(at, to), ...(asOf(move) && { as: letterOf(asOf(move)).toLowerCase() as Letter }) };
};
const inward = (state: State, at: Position, legal: number[], move: Move): number | undefined =>
  legal.find((one) => {
    const { from, to, as } = outward(state, at, one);
    return from === move.from && to === move.to && as === move.as;
  });

/** The usual short notation: "Nbd2", "exd5", "O-O", "e8=Q+", "Qh7#". */
function notation(state: State, move: Move): string {
  const at = now(state);
  const legal = at.legal();
  const one = inward(state, at, legal, move)!;
  const from = fromOf(one), to = toOf(one);
  const kind = at.board[from]! & 7;
  const [file, rank] = at.nameOf(from);
  let text: string;
  if (kindOf(one) === CASTLE) text = to > from ? 'O-O' : 'O-O-O';
  else {
    const takes = at.takes(one) ? 'x' : '';
    if (kind === PAWN) text = `${takes && file}${takes}${at.nameOf(to)}${asOf(one) ? `=${letterOf(asOf(one)).toUpperCase()}` : ''}`;
    else {
      // Others of its kind that could go there too: say which, by column if that is enough.
      const twins = legal.filter((other) => toOf(other) === to && fromOf(other) !== from && kindOf(other) !== CASTLE && at.board[fromOf(other)] === at.board[from]).map((other) => at.nameOf(fromOf(other)));
      const which = !twins.length ? '' : twins.every((name) => name[0] !== file) ? file : twins.every((name) => name[1] !== rank) ? rank : `${file}${rank}`;
      text = `${letterOf(at.board[from]!).toUpperCase()}${which}${takes}${at.nameOf(to)}`;
    }
  }
  at.make(one);
  return `${text}${at.checked ? (at.legal().length ? '+' : '#') : ''}`;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.goal === 'race' && (o.size !== 8 || o.start !== 'usual') ? 'Racing Kings has a start of its own, on 8 × 8.'
    : o.start === 'random' && o.size !== 8 ? 'A random start needs the 8 × 8 board.'
    : null,
  seats: [2, 2],
  setup: (o, _seats, ctx) => stateOf(o, opening(o, o.start === 'random' ? ctx.rng.below(960) : 518)),
  turn: (state) => (state.end ? [] : [state.turn]),
  moves(state) {
    const at = now(state);
    return at.legal().map((move) => outward(state, at, move));
  },
  play(state, seat, move, ctx) {
    const at = now(state);
    const legal = at.legal();
    const one = inward(state, at, legal, move);
    if (one === undefined) {
      if (legal.some((other) => asOf(other) && fromOf(other) === at.squares[move.from] && toOf(other) === at.squares[move.to])) return refuse('as', 'Say what the pawn becomes.');
      if (state.check >= 0) return refuse('check', 'Your king is in check.');
      if (state.o.goal === 'give' && legal.some((other) => at.takes(other))) return refuse('take', 'You must take when you can.');
      return refuse('move', 'That piece cannot go there.');
    }
    const from = fromOf(one), to = toOf(one);
    const before = state.cells;
    at.make(one);
    state.quiet = at.quiet;
    if (kindOf(one) === CASTLE) {
      const [king, rook] = at.castled(to, from);
      ctx.note('place', { from: move.from, to: cellOf(at, king) });
      ctx.note('place', { from: cellOf(at, to), to: cellOf(at, rook) });
      state.last = { from: move.from, to: cellOf(at, king) };
    } else {
      const takenAt = kindOf(one) === PASSING ? cellOf(at, (from & 0xf0) | (to & 15)) : move.to;
      const took = before[takenAt]!;
      if (took) state.taken[seat]!.push(took);
      ctx.note(took ? 'capture' : 'place', { from: move.from, to: move.to });
      if (move.as) ctx.note('promote', { at: move.to });
      state.last = { from: move.from, to: move.to };
    }
    settle(state, at);
    if (state.check >= 0) ctx.note('check', { at: state.check });
  },
  over: (state) => state.end,
  bot(state, { level, rng }) {
    const at = now(state);
    const past = state.seen.slice(0, -1).map((fen) => read(state.o, fen));
    return outward(state, at, think(at, past, level, rng));
  },
  pace: (state) => 380 + (state.quiet % 3) * 140,
  say: (state, _seat, move) => notation(state, move),
  undo: 'ask',
  draws: true,
  /** It must be a pawn behind; the longer nothing has happened, the less. */
  agrees(state, seat) {
    const worth = weigh(now(state));
    return (seat === state.turn ? worth : -worth) <= 2 * state.quiet - 100;
  },
  clock: true,
  timeUp: (state, seat) => (couldWin(state, seat ^ 1) ? null : { winners: [], reason: 'Time ran out, but the other side has too few pieces to win' }),
});
