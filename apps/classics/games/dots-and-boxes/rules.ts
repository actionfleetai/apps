// Dots and boxes: draw a line between two dots, and own the box you close.
import { choice, defineGame, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { think } from './bot.ts';
import { dotsOf, sheetOf } from './sheet.ts';

const options = {
  size: choice('Boxes', [[3, '3 × 3'], [4, '4 × 4'], [5, '5 × 5'], [6, '6 × 6'], [7, '7 × 7']], 5),
  start: choice('Border', [['blank', 'Blank'], ['two', 'Two sides'], ['all', 'All round']], 'blank', 'Drawn before you begin: the left and lower sides (Icelandic), or all four (Swedish).'),
  again: flag('Go again', true, 'Closing a box gives you another turn.'),
  few: flag('Fewest win', false, 'Whoever has the fewest boxes wins.'),
};
export type O = Values<typeof options>;

/** Who drew a line, if it was there from the start. */
export const GIVEN = 9;

export interface Move {
  line: number;
}
export interface State {
  o: O;
  /** For each line: 0 if it is not drawn, else 1 + the seat that drew it, or GIVEN. */
  lines: number[];
  /** For each box: 0 while it is open, else 1 + the seat that closed it. */
  boxes: number[];
  /** How many boxes each seat has. */
  score: number[];
  turn: number;
  /** The lines whoever played last has drawn since their turn began. */
  run: number[];
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 4],
  setup(o, seats) {
    const { lines, edge } = sheetOf(o.size);
    const given = new Set(o.start === 'blank' ? [] : o.start === 'two' ? [...edge.left, ...edge.below] : Object.values(edge).flat());
    return {
      o, turn: 0, run: [],
      lines: Array.from({ length: lines }, (_, line) => (given.has(line) ? GIVEN : 0)),
      boxes: Array(o.size * o.size).fill(0), score: Array(seats).fill(0),
    };
  },
  turn: (state) => [state.turn],
  moves: (state) => state.lines.flatMap((by, line) => (by ? [] : [{ line }])),
  play(state, seat, { line }, ctx) {
    if (!Number.isInteger(line) || state.lines[line] !== 0) return refuse('line', 'That line is drawn already.');
    const { round, beside } = sheetOf(state.o.size);
    if (state.run.length && state.lines[state.run[0]!] !== seat + 1) state.run = [];
    state.lines[line] = seat + 1;
    state.run.push(line);
    ctx.note('place', { line, seat });
    const closed = beside[line]!.filter((box) => round[box]!.every((side) => state.lines[side]));
    for (const box of closed) {
      state.boxes[box] = seat + 1;
      state.score[seat]!++;
      ctx.note('score', { box, seat });
    }
    if (!closed.length || !state.o.again) state.turn = (seat + 1) % state.score.length;
  },
  over({ o, boxes, score }) {
    if (boxes.includes(0)) return null;
    const best = o.few ? Math.min(...score) : Math.max(...score);
    const winners = score.flatMap((many, seat) => (many === best ? [seat] : []));
    if (winners.length === score.length) return { winners: [], reason: `${best} boxes each`, scores: [...score] };
    if (score.length > 2) return { winners, reason: `${o.few ? 'Fewest' : 'Most'} boxes: ${best}`, scores: [...score] };
    return { winners, reason: `${best} ${best === 1 ? 'box' : 'boxes'} to ${boxes.length - best}${o.few ? ', and the fewest win' : ''}`, scores: [...score] };
  },
  bot: (state, { level, rng }) => ({ line: think(state, level, rng) }),
  // A run of boxes is quick, but slow enough to follow.
  pace: ({ run, lines, turn }) => (run.length && lines[run[0]!] === turn + 1 ? 480 : 850),
  say(state, _, { line }) {
    const { size } = state.o;
    const [x, y, x2, y2] = dotsOf(size, line);
    const name = (col: number, row: number) => `${'abcdefgh'[col]}${size + 1 - row}`;
    const { round, beside } = sheetOf(size);
    const closed = beside[line]!.filter((box) => round[box]!.every((side) => side === line || state.lines[side])).length;
    return `${name(x, y)}–${name(x2, y2)}${closed ? ` +${closed}` : ''}`;
  },
  undo: 'ask',
  clock: true,
});
