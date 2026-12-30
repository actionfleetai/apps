// Shogi by the rules of the Japanese professional players, on the full board
// and on five by five. Which moves there are is position.ts; here is what they
// mean: who holds what, and the ways a game ends.
import { choice, defineGame, refuse, type Refusal, type Result, type Values } from '../../kit/rules/index.ts';
import { ahead, think } from './bot.ts';
import { BLACK, colOf, fromOf, isDrop, kindFrom, kindOf, letterOf, PAWN, plain, Position, rowOf, toOf, upOf } from './position.ts';

const options = {
  size: choice('Board', [[9, '9 × 9'], [5, '5 × 5']], 9, 'On 5 × 5 each side has six pieces, and only the last row promotes.'),
  handicap: choice(
    'White plays without',
    [['none', 'Nothing'], ['lance', 'A lance'], ['bishop', 'The bishop'], ['rook', 'The rook'], ['two', 'Rook and bishop']],
    'none',
    'For a stronger player against a weaker one. White then moves first.',
  ),
};
export type O = Values<typeof options>;

/** "P" is a pawn, "+P" a promoted one, and so on: P L N S G B R K. */
export type Letter = string;
/** One piece. It stays the same one all game, whoever holds it. */
export interface Man {
  kind: Letter;
  /** 0 is black, 1 is white. */
  side: number;
  /** Its cell, or -1 when it is in hand. */
  at: number;
}
/**
 * Cells are counted row by row from the top left, as black sees the board. A
 * move goes from a cell, or drops a piece from the hand; `up` promotes. With
 * `claim` a player whose king has got through ends the game.
 */
export type Move = { from: number; to: number; up?: true } | { drop: Letter; to: number } | { claim: true };

export interface State {
  o: O;
  men: Man[];
  /** 0 is black, 1 is white. */
  turn: number;
  /** Every position so far in the usual notation (SFEN), the last one now. */
  seen: string[];
  last: { from: number; to: number } | null;
  /** The cell of a king in check, or -1. */
  check: number;
  end: Result | null;
}

/** Moves by both sides after which nobody wins any more: an even number, so that the count of positions is odd after the last. */
const LONGEST = 500;
const START: Record<number, string> = { 9: 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL', 5: 'rbsgk/4p/5/P4/KGSBR' };
/** The cells white leaves empty. On 9 × 9 it is the lance on its left. */
const WITHOUT: Record<string, Letter[]> = { none: [], lance: ['l'], bishop: ['b'], rook: ['r'], two: ['r', 'b'] };

function opening({ size, handicap }: O): string {
  let rows = START[size]!;
  for (const letter of WITHOUT[handicap]!) {
    const at = rows.lastIndexOf(letter, rows.indexOf('P'));
    rows = `${rows.slice(0, at)}1${rows.slice(at + 1)}`;
  }
  // Two gaps side by side are written as one.
  rows = rows.replace(/\d{2,}/g, (gap) => String([...gap].reduce((sum, one) => sum + Number(one), 0)));
  return `${rows} ${handicap === 'none' ? 'b' : 'w'} -`;
}

const read = (o: O, text: string): Position => Position.read(text, o.size);
const now = (state: State): Position => read(state.o, state.seen.at(-1)!);
const cellOf = (at: Position, square: number): number => rowOf(square) * at.size + colOf(square);

/** A game from any position, in the usual notation. */
export function stateOf(o: O, text: string): State {
  const at = read(o, text);
  const men: Man[] = [...at.squares].flatMap((square, cell) => {
    const piece = at.board[square]!;
    return piece ? [{ kind: letterOf(kindOf(piece)), side: piece & BLACK ? 0 : 1, at: cell }] : [];
  });
  at.hands.forEach((count, n) => {
    for (let k = 0; k < count; k++) men.push({ kind: letterOf(n & 7), side: n >> 3, at: -1 });
  });
  return settle({ o, men, turn: at.turn, seen: [], last: null, check: -1, end: null }, at);
}

/** Writes the new position into the state, and sees whether the game is over. */
function settle(state: State, at: Position): State {
  state.turn = at.turn;
  state.check = at.checked ? cellOf(at, at.kings[at.turn]!) : -1;
  state.seen.push(at.write());
  state.end = result(state, at);
  return state;
}

function result(state: State, at: Position): Result | null {
  const { seen, turn, o } = state;
  const checked = state.check >= 0;
  if (!at.canMove()) return { winners: [turn ^ 1], reason: checked ? 'Checkmate' : 'No move left' };
  const same = seen.flatMap((one, n) => (one === seen.at(-1) ? [n] : []));
  if (same.length >= 4) {
    // Whoever gave check with every move since the first time loses.
    const round = seen.slice(same[0]!).map((one) => read(o, one).checked);
    const every = (from: number) => round.every((one, n) => n % 2 !== from || one);
    if (every(0)) return { winners: [turn], reason: 'The same position four times, by check after check' };
    if (every(1)) return { winners: [turn ^ 1], reason: 'The same position four times, by check after check' };
    return { winners: [], reason: 'The same position four times' };
  }
  // A mate that has begun may still be finished: whoever made the last move plays on for as long as each move is check.
  if (seen.length > LONGEST && seen.length % 2 && !checked) return { winners: [], reason: `${LONGEST} moves, and no mate` };
  return null;
}

/**
 * Whether the side to move may end the game because its king has got through:
 * the 27 point rule. The king is on the far three rows and not in check, with
 * ten more pieces there; those and the hand count five for a rook or a bishop
 * and one for any other. Who moved first needs 28 points, the other 27.
 */
function mayClaim(state: State): boolean {
  const { o, turn, men, check } = state;
  if (o.size !== 9 || check >= 0) return false;
  const through = (man: Man) => man.at >= 0 && (turn ? man.at >= 54 : man.at < 27);
  const mine = men.filter((man) => man.side === turn);
  const there = mine.filter(through);
  if (!there.some((man) => man.kind === 'K') || there.length < 11) return false;
  const worth = (kind: Letter) => (/[RB]/.test(kind) ? 5 : 1);
  let points = -1;
  for (const man of mine) if (man.at < 0 || through(man)) points += worth(man.kind);
  // What white gave away before the game counts for white.
  if (turn) for (const letter of WITHOUT[o.handicap]!) points += worth(letter.toUpperCase());
  const first = o.handicap === 'none' ? 0 : 1;
  return points >= (turn === first ? 28 : 27);
}

type Played = Exclude<Move, { claim: true }>;
const outward = (at: Position, move: number): Played => {
  const to = cellOf(at, toOf(move));
  if (isDrop(move)) return { drop: letterOf(fromOf(move)), to };
  return { from: cellOf(at, fromOf(move)), to, ...(upOf(move) && { up: true as const }) };
};
const same = (a: Played, b: any): boolean =>
  a.to === b.to && ('drop' in a ? a.drop === b.drop && b.from === undefined && b.up === undefined : a.from === b.from && b.drop === undefined && a.up === b.up);

/** Why a move that is not in the list is refused: the rules of dropping are the ones that surprise. */
function why(state: State, at: Position, legal: number[], move: any): Refusal {
  const to = at.squares[move?.to];
  const kind = typeof move?.drop === 'string' && /^[PLNSBRG]$/.test(move.drop) ? kindFrom(move.drop) : 0;
  if (to !== undefined && kind && at.hands[state.turn * 8 + kind]) {
    if (at.board[to]) return refuse('drop', 'A piece from your hand goes on an empty square.');
    if (at.stuck(kind, to, state.turn)) return refuse('drop', 'There it could never move again.');
    if (kind === PAWN && at.pawnIn(colOf(to), state.turn)) return refuse('two', 'You already have a pawn in that column.');
  }
  if (legal.some((one) => !isDrop(one) && fromOf(one) === at.squares[move?.from] && toOf(one) === to)) return refuse('up', move.up ? 'That piece cannot promote there.' : 'There it could never move again: it must promote.');
  // What the board would let it do, but the kings do not.
  const end = at.list(0, 'all', state.check >= 0);
  const from = kind || at.squares[move?.from];
  if (at.moves.subarray(0, end).some((one) => fromOf(one) === from && toOf(one) === to)) {
    if (kind) return refuse('mate', 'You may not give mate by dropping a pawn.');
    if (state.check < 0) return refuse('open', 'That would leave your king open to be taken.');
  }
  if (state.check >= 0) return refuse('check', 'Your king is in check.');
  return refuse('move', 'That piece cannot go there.');
}

/** Columns are counted from black's right, rows are letters from the top: "7f". */
export const nameOf = (size: number, cell: number): string => `${size - (cell % size)}${'abcdefghi'[Math.floor(cell / size)]}`;

/** The notation used in the West: "P-7f", "Bx3c+", "P*5e", "S-4c=" for a piece that stays as it is. */
function notation(state: State, move: Move): string {
  if ('claim' in move) return 'King through';
  const { size } = state.o;
  if ('drop' in move) return `${move.drop}*${nameOf(size, move.to)}`;
  const at = now(state);
  const legal = at.legal();
  const from = at.squares[move.from]!, to = at.squares[move.to]!;
  const piece = at.board[from]!;
  const rivals = legal.some((one) => !isDrop(one) && toOf(one) === to && fromOf(one) !== from && at.board[fromOf(one)] === piece);
  const choices = legal.filter((one) => fromOf(one) === from && toOf(one) === to).length;
  return `${letterOf(kindOf(piece))}${rivals ? nameOf(size, move.from) : ''}${at.board[to] ? 'x' : '-'}${nameOf(size, move.to)}${move.up ? '+' : choices > 1 ? '=' : ''}`;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) => (o.size === 5 && o.handicap === 'lance' ? 'There are no lances on the 5 × 5 board.' : null),
  seats: [2, 2],
  setup: (o) => stateOf(o, opening(o)),
  turn: (state) => (state.end ? [] : [state.turn]),
  moves(state) {
    const at = now(state);
    const moves: Move[] = at.legal().map((move) => outward(at, move));
    return mayClaim(state) ? [...moves, { claim: true }] : moves;
  },
  play(state, seat, move, ctx) {
    if (typeof move === 'object' && move !== null && 'claim' in move) {
      if (move.claim !== true || !mayClaim(state)) return refuse('claim', 'Your king has not got through yet.');
      state.end = { winners: [seat], reason: 'The king got through to the far side' };
      return;
    }
    const at = now(state);
    const legal = at.legal();
    const one = legal.find((each) => typeof move === 'object' && move !== null && same(outward(at, each), move));
    if (one === undefined) return why(state, at, legal, move);
    const from = 'drop' in move ? -1 : move.from;
    const man = 'drop' in move ? state.men.filter((each) => each.at < 0 && each.side === seat && each.kind === move.drop).at(-1)! : state.men.find((each) => each.at === from)!;
    const taken = state.men.find((each) => each.at === move.to);
    if (taken) {
      taken.kind = letterOf(plain(kindFrom(taken.kind)));
      taken.side = seat;
      taken.at = -1;
    }
    man.at = move.to;
    if (upOf(one)) man.kind = `+${man.kind}`;
    ctx.note(taken ? 'capture' : from < 0 ? 'stone' : 'place', { from, to: move.to });
    if (upOf(one)) ctx.note('promote', { at: move.to });
    at.make(one);
    state.last = { from, to: move.to };
    settle(state, at);
    if (state.check >= 0) ctx.note('check', { at: state.check });
  },
  over: (state) => state.end,
  bot(state, { level, rng, moves }) {
    if (moves?.some((move) => 'claim' in move)) return { claim: true };
    return outward(now(state), think(state.seen, state.o.size, level, rng));
  },
  pace: (state) => 420 + (state.seen.length % 3) * 140,
  say: (state, _seat, move) => notation(state, move),
  undo: 'ask',
  draws: true,
  /** It must be two pawns behind at the start; the longer the game, the less. */
  agrees(state, seat) {
    const worth = ahead(state.seen.at(-1)!, state.o.size);
    return (seat === state.turn ? worth : -worth) <= state.seen.length - 200;
  },
  clock: true,
});
