// Tic-tac-toe, and the games its small board grew into. Everything here is a
// line of marks on a grid: the options say how big, how long, and whose mark.
import { bestMove, choice, defineGame, flag, gridOf, refuse, WIN, type Values } from '../../kit/rules/index.ts';

const options = {
  size: choice('Board', [[3, '3 × 3'], [4, '4 × 4'], [5, '5 × 5']], 3),
  line: choice('In a row', [[3, 'Three'], [4, 'Four']], 3, 'How many marks make a line.'),
  marks: choice('Marks', [['own', 'Your own'], ['any', 'Either']], 'own', 'Either: play a cross or a nought each turn. Whoever completes a line wins.'),
  lose: flag('Line loses', false, 'Whoever makes a line loses.'),
  fade: flag('Fading marks', false, 'Each side keeps only as many marks as make a line: the oldest goes.'),
  nested: flag('Nine boards', false, 'Each square holds a small board. Your square sends the other side to that board.'),
};
type O = Values<typeof options>;

/** 1 is a cross, 2 a nought, 3 a board that nobody won. */
export type Mark = 0 | 1 | 2 | 3;
export interface Move {
  at: number;
  /** Which mark, when both may play either. */
  mark?: 1 | 2;
}
export interface State {
  o: O;
  /** Squares, row by row; in nine boards, board by board. */
  cells: Mark[];
  /** Nine boards: who won each. */
  boards: Mark[];
  /** Nine boards: the one to play in, or -1 for any. */
  into: number;
  turn: number;
  /** The squares played, the oldest first. */
  played: number[];
  last: number;
  won: { seat: number; line: number[] } | null;
}

const small = gridOf(3).lines(3);
const linesOf = (o: O) => (o.nested ? small : gridOf(o.size).lines(o.line));
const lineIn = (cells: Mark[], lines: number[][]) => lines.find((line) => cells[line[0]!]! % 3 > 0 && line.every((at) => cells[at] === cells[line[0]!])) ?? null;
const full = (state: State) => (state.o.nested ? state.boards.every(Boolean) : !state.o.fade && state.cells.every(Boolean));

function open(state: State): number[] {
  return state.cells.flatMap((mark, at) => {
    if (mark) return [];
    if (state.o.nested && (state.boards[(at / 9) | 0] || (state.into >= 0 && ((at / 9) | 0) !== state.into))) return [];
    return [at];
  });
}
function legal(state: State): Move[] {
  const at = open(state);
  return state.o.marks === 'any' ? at.flatMap((one): Move[] => [{ at: one, mark: 1 }, { at: one, mark: 2 }]) : at.map((one) => ({ at: one }));
}

/** Plays a legal move. The rules and the computer player both use it. */
function put(state: State, move: Move): { faded: number; board: number } {
  const seat = state.turn;
  const { o } = state;
  const mark = (o.marks === 'any' ? move.mark! : seat + 1) as 1 | 2;
  let faded = -1;
  let board = -1;
  state.cells[move.at] = mark;
  state.played.push(move.at);
  state.last = move.at;
  if (o.fade) {
    const mine = state.played.filter((at) => state.cells[at] === mark);
    if (mine.length > o.line) {
      faded = mine[0]!;
      state.cells[faded] = 0;
      state.played.splice(state.played.indexOf(faded), 1);
    }
  }
  if (o.nested) {
    const at = (move.at / 9) | 0;
    const cells = state.cells.slice(at * 9, at * 9 + 9);
    if (lineIn(cells, small)) state.boards[at] = mark;
    else if (cells.every(Boolean)) state.boards[at] = 3;
    if (state.boards[at]) board = at;
    state.into = state.boards[move.at % 9] ? -1 : move.at % 9;
  }
  const line = lineIn(o.nested ? state.boards : state.cells, linesOf(o));
  if (line) state.won = { seat: o.lose ? 1 - seat : seat, line };
  state.turn = 1 - seat;
  return { faded, board };
}

const next = (state: State, move: Move): State => {
  const after = { ...state, cells: [...state.cells], boards: [...state.boards], played: [...state.played] };
  put(after, move);
  return after;
};

/** How the lines stand for whoever is to move: each line only one side is in counts, more so the fuller it is. */
function worth(state: State): number {
  if (state.won) return state.won.seat === state.turn ? WIN : -WIN;
  if (full(state)) return 0;
  if (state.o.marks === 'any') return 0;
  const count = (cells: Mark[], lines: number[][], each: number) => {
    let sum = 0;
    for (const line of lines) {
      let mine = 0, theirs = 0;
      for (const at of line) {
        if (cells[at] === state.turn + 1) mine++;
        else if (cells[at]) theirs++;
      }
      if (mine && !theirs) sum += each * mine * mine;
      if (theirs && !mine) sum -= each * theirs * theirs;
    }
    return sum;
  };
  let sum = count(state.o.nested ? state.boards : state.cells, linesOf(state.o), state.o.nested ? 30 : 4);
  if (state.o.nested) for (let n = 0; n < 9; n++) if (!state.boards[n]) sum += count(state.cells.slice(n * 9, n * 9 + 9), small, n === 4 ? 3 : 2);
  return state.o.lose ? -sum : sum;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.line > o.size ? 'A line cannot be longer than the board.'
    : o.nested && (o.size !== 3 || o.line !== 3 || o.marks === 'any' || o.fade || o.lose) ? 'Nine boards is played with the usual rules on 3 × 3.'
    : o.fade && (o.marks === 'any' || o.lose) ? 'Fading marks need marks of your own, and a line that wins.'
    : null,
  seats: [2, 2],
  setup: (o) => ({ o, cells: Array(o.nested ? 81 : o.size * o.size).fill(0), boards: o.nested ? Array(9).fill(0) : [], into: -1, turn: 0, played: [], last: -1, won: null }),
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    if (!open(state).includes(move.at)) return refuse('square', 'That square is not free to play.');
    if (state.o.marks === 'any' ? move.mark !== 1 && move.mark !== 2 : move.mark !== undefined) return refuse('mark', 'Play a cross or a nought.');
    const { faded, board } = put(state, move);
    ctx.note('place', { at: move.at, seat });
    if (faded >= 0) ctx.note('fade', { at: faded });
    if (board >= 0) ctx.note('capture', { board });
  },
  over(state) {
    if (state.won) return { winners: [state.won.seat], reason: state.o.lose ? 'The other side made a line' : `${state.o.nested ? 'Three boards' : state.o.line === 3 ? 'Three' : 'Four'} in a row` };
    // Marks that fade could go round for ever.
    if (full(state) || (state.o.fade && state.played.length > 200)) return { winners: [], reason: 'No line' };
    return null;
  },
  bot(state, { level, rng }) {
    const wild = level === 1 ? rng.chance(1, 3) : level === 2 && rng.chance(1, 12);
    if (wild) return rng.pick(legal(state));
    return bestMove({ moves: legal, play: next, worth, over: (at) => at.won !== null || full(at) }, state, { nodes: [300, 2500, 9000][level - 1]!, depth: [1, 4, 12][level - 1]!, noise: [6, 2, 0][level - 1]! }, rng);
  },
  say: (state, seat, move) => {
    const mark = '✕◯'[state.o.marks === 'any' ? move.mark! - 1 : seat]!;
    return state.o.nested ? `${mark} ${((move.at / 9) | 0) + 1}·${(move.at % 9) + 1}` : `${mark} ${gridOf(state.o.size).name(move.at)}`;
  },
  undo: 'ask',
  clock: true,
});
