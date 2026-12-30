// Tafl: the board games of the north before chess. A king in the middle of the
// board tries to get out, his men help him, and twice as many attackers try to
// catch him. The old boards and house rules differ in a few things, and each of
// those is an option.
import { choice, defineGame, flag, gridOf, refuse, type Result, type Values } from '../../kit/rules/index.ts';
import { gain, think } from './bot.ts';
import { ATTACKER, hallOf, hasStart, inDanger, inFort, isExit, KING, movesOf, setOut, shutIn, strike, waysOut, type Man, type Move } from './hall.ts';

export type { Man, Move };

const options = {
  board: choice('Board', [[7, '7 × 7'], [9, '9 × 9'], [11, '11 × 11']], 7),
  start: choice('Set-up', [['usual', 'Usual'], ['cross', 'Cross']], 'usual', 'How the king’s men stand at first. Cross is for 11 × 11.'),
  escape: choice('Way out', [['corner', 'Corners'], ['edge', 'Any edge']], 'corner', 'Where the king has to get to.'),
  king: choice('King is taken by', [['two', 'Two'], ['throne', 'Two, or four on the throne'], ['home', 'Two, or four at home'], ['four', 'Four']], 'two', 'At home is on the throne or beside it, where the throne closes one side.'),
  armed: flag('Armed king', true, 'The king helps to take attackers.'),
  hostile: flag('Enemy squares', true, 'A man can be taken against a corner or the empty throne, and the king against a corner.'),
  pass: flag('Cross the throne', true, 'Pieces may go over the empty throne. Only the king may stop on it.'),
  wall: flag('Shield walls', false, 'A row on the edge can be taken all at once.'),
  fort: flag('Edge forts', false, 'The king also wins on the edge, behind a wall that cannot be broken.'),
  ring: flag('Full ring', false, 'The attackers also win with a ring round the king and all his men.'),
  again: choice('Three times the same', [['defenders', 'Defenders lose'], ['draw', 'Draw'], ['mover', 'Who repeats loses']], 'defenders', 'When the same position comes a third time.'),
};
export type O = Values<typeof options>;

export interface State {
  o: O;
  /** Row by row from the top left: 0 nothing, 1 an attacker, 2 a defender, 3 the king. */
  cells: Man[];
  /** 0 the attackers, who begin; 1 the defenders. */
  turn: number;
  /** Every position since a piece was last taken. The last one is now. */
  seen: string[];
  last: Move | null;
  /** Where the last move took pieces. */
  taken: number[];
  /** Where the king could get out if he moved now. */
  ways: number[];
  /** Whether the attackers could take the king if they moved now. */
  danger: boolean;
  end: Result | null;
}

/** Moves in a row without a piece taken, by both sides together, that make a draw. */
export const QUIET = 100;
const keyOf = (cells: Man[], turn: number) => `${turn}${cells.join('')}`;
const timesSeen = (state: State): number => state.seen.filter((one) => one === state.seen.at(-1)).length;

/** How it ended with this move, or null. */
function endOf(state: State, seat: number, kingTaken: boolean): Result | null {
  const { o, cells } = state;
  const wins = (winner: number, reason: string): Result => ({ winners: [winner], reason });
  const king = cells.indexOf(KING);
  if (seat === 0) {
    if (kingTaken) return wins(0, 'The king is taken');
    if (o.ring && shutIn(o, cells)) return wins(0, 'The king and his men are shut in');
  } else {
    if (isExit(o, hallOf(o.board), king)) return wins(1, o.escape === 'edge' ? 'The king reached the edge' : 'The king reached a corner');
    if (!cells.includes(ATTACKER)) return wins(1, 'All attackers are taken');
    if (o.fort && inFort(o, cells)) return wins(1, 'The king is safe in a fort');
  }
  if (!movesOf(o, cells, state.turn).length) return wins(seat, state.turn ? 'The king and his men cannot move' : 'The attackers cannot move');
  if (timesSeen(state) >= 3) return o.again === 'draw' ? { winners: [], reason: 'The same position came three times' } : wins(o.again === 'mover' ? 1 - seat : 0, 'The same position came three times');
  if (state.seen.length > QUIET) return { winners: [], reason: `Nothing taken in ${QUIET} moves` };
  return null;
}
export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    !hasStart(o) ? 'The cross set-up is for the 11 × 11 board.'
    : o.fort && o.escape === 'edge' ? 'Edge forts need corners as the way out: on the edge the king has won already.'
    : null,
  seats: [2, 2],
  setup(o) {
    const cells = setOut(o);
    return { o, cells, turn: 0, seen: [keyOf(cells, 0)], last: null, taken: [], ways: [], danger: false, end: null };
  },
  turn: (state) => [state.turn],
  moves: (state, seat) => movesOf(state.o, state.cells, seat),
  play(state, seat, move, ctx) {
    const { o, cells } = state;
    const { from, to } = move;
    if (!movesOf(o, cells, seat).some((one) => one.from === from && one.to === to)) return refuse('move', 'That piece cannot go there.');
    const hit = strike(o, cells, { from, to });
    state.last = { from, to };
    state.taken = hit.taken;
    state.turn = 1 - seat;
    if (hit.taken.length) state.seen = [];
    state.seen.push(keyOf(cells, state.turn));
    state.ways = waysOut(o, cells);
    state.danger = !hit.king && inDanger(o, cells);
    ctx.note(hit.taken.length || hit.king ? 'capture' : 'place', { from, to });
    state.end = endOf(state, seat, hit.king);
    if (!state.end && (seat ? state.ways.length : state.danger)) ctx.note('check');
  },
  over: (state) => state.end,
  bot: (state, { level, rng }) => think(state.o, state.cells, state.turn, state.seen, level, rng),
  say({ o, cells }, _seat, move) {
    const { name } = gridOf(o.board);
    const { taken, king } = strike(o, [...cells], move);
    const count = taken.length + Number(king);
    return `${cells[move.from] === KING ? 'K' : ''}${name(move.from)}–${name(move.to)}${count ? `×${count > 1 ? count : ''}` : ''}`;
  },
  undo: 'ask',
  draws: true,
  /** It must be a man behind; the longer nothing has been taken, the less. */
  agrees: ({ o, cells, turn, seen }, seat) => gain(o, cells, turn) * (seat ? -1 : 1) <= 4 * seen.length - 200,
  clock: true,
});
