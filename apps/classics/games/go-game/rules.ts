// Go: put stones on the points, keep them breathing, and hold more of the
// board than the other side. Points are counted in halves, so that a komi of
// 7½ is the whole number 15. The board itself is in goban.ts.
import { choice, defineGame, flag, gridOf, refuse, type Refusal, type Result, type Values } from '../../kit/rules/index.ts';
import { choose } from './computer.ts';
import { deadStones, Goban, SUICIDE, TAKES } from './goban.ts';

const options = {
  size: choice('Board', [[9, '9 × 9'], [13, '13 × 13'], [19, '19 × 19']], 9),
  goal: choice('To win', [[0, 'Most points'], [1, 'First capture'], [5, 'Five captured']], 0, 'Captures: whoever has taken that many stones wins at once.'),
  scoring: choice('Counting', [['area', 'Area'], ['territory', 'Territory']], 'area', 'Area: your stones and the points they surround. Territory: surrounded points and prisoners.'),
  komi: choice('Komi', [[0, 'None'], [1, '½'], [11, '5½'], [13, '6½'], [15, '7½']], 15, 'Points White gets for going second.'),
  handicap: choice('Handicap', [[0, 'None'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7'], [8, '8'], [9, '9']], 0, 'Black stones on the star points before White begins.'),
  superko: flag('No repeats at all', false, 'Superko: no move may bring back any earlier position, not only the last one.'),
  warn: flag('Show danger', false, 'Marks stones with one liberty left.'),
};
type O = Values<typeof options>;

export type Move =
  | { at: number }
  | { pass: true }
  /** While counting: this stone and those with it are dead, or are not after all. */
  | { dead: number }
  | { agree: true }
  /** While counting: we do not agree, so play on. */
  | { resume: true };

/** How one side's points add up, in half points. */
export interface Tally {
  /** Points surrounded, dead stones on them included. */
  land: number;
  /** Area: living stones. Territory: prisoners, dead stones included. */
  stones: number;
  /** Komi, and what area counting gives back for handicap stones. */
  extra: number;
  total: number;
}
export interface State {
  o: O;
  /** 0 empty, 1 black, 2 white, row by row. */
  cells: number[];
  turn: number;
  /** The point that may not be taken back at once, or -1. */
  ko: number;
  last: number;
  passes: number;
  /** Stones each side has taken. */
  taken: [number, number];
  /** Every position so far, by its number in Goban. */
  seen: number[];
  played: number;
  phase: 'play' | 'count' | 'over';
  /** While counting, and after. */
  dead: number[];
  agreed: number[];
  /** Whose each surrounded point is: 0 nobody's, 1 Black's, 2 White's. */
  owner: number[];
  tally: [Tally, Tally] | null;
  /** Stones with one liberty, if they are to be shown. */
  danger: number[];
  result: Result | null;
}

/** The star points, in the order in which handicap stones go on them. */
export function stars(size: number): number[] {
  const near = size > 9 ? 3 : 2;
  const [far, mid] = [size - 1 - near, (size - 1) / 2];
  return [[far, near], [near, far], [far, far], [near, near], [near, mid], [far, mid], [mid, near], [mid, far], [mid, mid]].map(([col, row]) => row! * size + col!);
}
function handicap(size: number, stones: number): number[] {
  const points = stars(size);
  // Five, seven and nine have one in the middle.
  return stones >= 5 && stones % 2 ? [...points.slice(0, stones - 1), points[8]!] : points.slice(0, stones);
}

const boardOf = (state: State) => Goban.of(state.o.size, state.cells, state.ko);
/** Every cell that can be reached from one over cells that `through` lets pass. */
function flood(size: number, from: number, through: (cell: number) => boolean): number[] {
  const grid = gridOf(size);
  const found = [from];
  const known = new Set(found);
  for (const cell of found) for (const next of grid.near(cell)) if (!known.has(next) && through(next)) found.push(next) && known.add(next);
  return found;
}

/** Counts the board as it stands, with `dead` stones taken off. */
export function count(o: O, cells: readonly number[], dead: readonly number[], taken: readonly number[]): { owner: number[]; tally: [Tally, Tally] } {
  const grid = gridOf(o.size);
  const gone = new Set(dead);
  const alive = cells.map((colour, cell) => (gone.has(cell) ? 0 : colour));
  const owner = cells.map(() => 0);
  const neutral: number[][] = [];
  const done = new Set<number>();
  for (const cell of cells.keys()) {
    if (alive[cell] || done.has(cell)) continue;
    const region = flood(o.size, cell, (next) => !alive[next]);
    for (const one of region) done.add(one);
    const beside = new Set(region.flatMap((one) => grid.near(one)).map((one) => alive[one]).filter(Boolean));
    if (beside.size === 1) for (const one of region) owner[one] = [...beside][0]!;
    else if (beside.size === 2) neutral.push(region);
  }
  if (o.scoring === 'territory') {
    // Two groups that live only because neither can take the other have no territory: the one eye of such a group does not count.
    const oneEye = (land: number[]) => land.length <= 3 && (!land.length || flood(o.size, land[0]!, (next) => land.includes(next)).length === land.length);
    const group = (cell: number) => flood(o.size, cell, (next) => alive[next] === alive[cell] || owner[next] === alive[cell]);
    for (const region of neutral) {
      const sides = [1, 2].map((colour) => [...new Set(region.flatMap((one) => grid.near(one)).filter((one) => alive[one] === colour))].map(group));
      const weak = sides.map((groups) => groups.filter((cells) => oneEye(cells.filter((one) => owner[one]))));
      if (weak[0]!.length && weak[1]!.length) for (const cells of weak.flat()) for (const one of cells) owner[one] = 0;
    }
  }
  const tally = [1, 2].map((colour) => {
    const land = owner.filter((one) => one === colour).length * 2;
    const stones = 2 * (o.scoring === 'area' ? alive.filter((one) => one === colour).length : taken[colour - 1]! + dead.filter((cell) => cells[cell] === 3 - colour).length);
    // On a board counted by area each handicap stone is a point too: all but the first are given back.
    const extra = colour === 1 ? 0 : o.komi + (o.scoring === 'area' && o.handicap ? 2 * (o.handicap - 1) : 0);
    return { land, stones, extra, total: land + stones + extra };
  }) as [Tally, Tally];
  return { owner, tally };
}
/** Half points, as they are written: 15 is "7½". */
export const points = (halves: number): string => `${halves === 1 ? '' : halves >> 1}${halves & 1 ? '½' : ''}`;

function resultOf([black, white]: [Tally, Tally]): Result {
  const lead = black.total - white.total;
  if (!lead) return { winners: [], reason: `${points(black.total)} points each` };
  const by = Math.abs(lead);
  return { winners: [lead > 0 ? 0 : 1], reason: `Black ${points(black.total)}, White ${points(white.total)}: ahead by ${points(by)} ${by <= 2 ? 'point' : 'points'}` };
}

function mark(state: State, dead: number[]): void {
  state.dead = dead.sort((a, b) => a - b);
  Object.assign(state, count(state.o, state.cells, state.dead, state.taken));
}
/** The count with the dead stones that the rules find themselves, whatever was marked. */
const fair = (state: State): [Tally, Tally] => count(state.o, state.cells, deadStones(state.o.size, state.cells), state.taken).tally;
function finish(state: State): void {
  state.phase = 'over';
  state.result = resultOf(state.tally!);
}
function noteDanger(state: State, board: Goban): void {
  if (state.o.warn) state.danger = state.cells.flatMap((colour, cell) => (colour && board.short(board.chain(board.point(cell))) ? [cell] : []));
}

/** Why a stone may not go there, or null. */
function wrong(state: State, board: Goban, seen: Set<number>, cell: number): Refusal | null {
  if (!Number.isInteger(cell) || state.cells[cell] !== 0) return refuse('point', 'Put your stone on a free point.');
  const p = board.point(cell);
  const colour = state.turn + 1;
  if (cell === state.ko) return refuse('ko', 'Ko: you cannot take that stone back at once. Play elsewhere first.');
  if (board.after(p, colour) === SUICIDE) return refuse('suicide', 'That stone would have no liberties.');
  if (state.o.superko && seen.has(board.nameAfter(p, colour))) return refuse('superko', 'That would bring back an earlier position.');
  return null;
}
function open(state: State): number[] {
  const board = boardOf(state);
  const seen = new Set(state.seen);
  return state.cells.flatMap((_, cell) => (wrong(state, board, seen, cell) ? [] : [cell]));
}
/** More moves than anyone needs. Players who fill their own eyes could go on for ever. */
const most = (o: O) => o.size * o.size * 3;

/** The stone and all of its colour that nothing but the other side parts from it. */
const together = (state: State, cell: number) => flood(state.o.size, cell, (next) => state.cells[next] !== 3 - state.cells[cell]!).filter((one) => state.cells[one]);

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o) {
    const cells: number[] = Array(o.size * o.size).fill(0);
    for (const cell of handicap(o.size, o.handicap)) cells[cell] = 1;
    return {
      o, cells, turn: o.handicap ? 1 : 0, ko: -1, last: -1, passes: 0, taken: [0, 0], seen: [Goban.of(o.size, cells).name], played: 0,
      phase: 'play', dead: [], agreed: [], owner: [], tally: null, danger: [], result: null,
    };
  },
  turn: (state) => (state.phase === 'play' ? [state.turn] : [0, 1].filter((seat) => !state.agreed.includes(seat))),
  moves(state) {
    if (state.phase === 'play') return [...open(state).map((at) => ({ at })), { pass: true }];
    return [{ agree: true }, { resume: true }, ...state.cells.flatMap((colour, cell) => (colour ? [{ dead: cell }] : []))];
  },
  play(state, seat, move, ctx) {
    const { o } = state;
    if (Object.keys(move).length !== 1) return refuse('move', 'That is not a move.');
    if (state.phase === 'count') {
      if ('agree' in move && move.agree === true) {
        state.agreed.push(seat);
        ctx.note('agree');
        if (state.agreed.length === 2) finish(state);
      } else if ('dead' in move && Number.isInteger(move.dead) && state.cells[move.dead]) {
        const all = together(state, move.dead);
        const was = state.dead.includes(move.dead);
        mark(state, was ? state.dead.filter((cell) => !all.includes(cell)) : [...new Set([...state.dead, ...all])]);
        state.agreed = [];
        ctx.note('mark', { at: move.dead });
      } else if ('resume' in move && move.resume === true) {
        Object.assign(state, { phase: 'play', dead: [], agreed: [], owner: [], tally: null, passes: 0 });
        noteDanger(state, boardOf(state));
        ctx.note('resume');
      } else return refuse('count', 'Mark dead stones, agree, or play on.');
    } else if ('pass' in move && move.pass === true) {
      state.passes++;
      state.ko = -1;
      state.last = -1;
      state.turn = 1 - seat;
      ctx.note('pass');
      if (state.passes === 2) {
        state.phase = 'count';
        state.danger = [];
        mark(state, deadStones(o.size, state.cells));
      }
    } else if ('at' in move) {
      const board = boardOf(state);
      const no = wrong(state, board, new Set(state.seen), move.at);
      if (no) return no;
      const colour = seat + 1;
      const p = board.point(move.at);
      const before = state.cells;
      const took = board.after(p, colour) === TAKES;
      board.play(p, colour);
      state.cells = before.map((_, cell) => board.cells[board.point(cell)]!);
      const gone = before.flatMap((one, cell) => (one && !state.cells[cell] ? [cell] : []));
      state.taken[seat]! += gone.length;
      state.ko = board.ko ? board.cell(board.ko) : -1;
      state.last = move.at;
      state.passes = 0;
      state.turn = 1 - seat;
      state.seen.push(board.name);
      noteDanger(state, board);
      ctx.note('stone', { at: move.at });
      if (took) ctx.note('capture', { at: gone });
      if (o.goal && state.taken[seat]! >= o.goal) {
        state.phase = 'over';
        state.result = { winners: [seat], reason: o.goal === 1 ? (gone.length > 1 ? `${gone.length} stones captured` : 'A stone captured') : `${state.taken[seat]} stones captured` };
      } else if (!o.superko && took && state.seen.filter((one) => one === board.name).length === 3) {
        state.phase = 'over';
        state.result = { winners: [], reason: 'No result: the same position came three times' };
      }
    } else return refuse('move', 'Play a point, or pass.');
    if (++state.played >= most(o) && state.phase !== 'over') {
      mark(state, deadStones(o.size, state.cells));
      finish(state);
      state.result!.reason = `Counted after ${state.played} moves. ${state.result!.reason}`;
    }
  },
  over: (state) => state.result,
  // Once both have passed the board is decided: a clock that runs out then costs nothing.
  // Marks that not both have agreed to do not stand, or one could mark away the other's stones and wait.
  timeUp: (state) => (state.phase === 'count' ? resultOf(fair(state)) : null),
  bot(state, { seat, level, rng }) {
    const wins = ([black, white]: [Tally, Tally]) => (seat ? white.total - black.total : black.total - white.total) > 0;
    // It lets you mark as you like, as long as that does not turn a won game.
    if (state.phase === 'count') return !wins(state.tally!) && wins(fair(state)) ? { resume: true } : { agree: true };
    // A capture game that the other side has given up on is won by the count.
    if (state.o.goal && state.passes && wins(fair(state))) return { pass: true };
    const { size, komi, goal, handicap } = state.o;
    const at = choose({ n: size, cells: state.cells, colour: seat + 1, last: state.last, ko: state.ko, taken: state.taken, bar: komi + (handicap ? 2 * (handicap - 1) : 0), goal, open: open(state), level }, rng);
    return at < 0 ? { pass: true } : { at };
  },
  pace: (state) => (state.phase === 'count' ? 1500 : 500),
  say(state, _seat, move) {
    const name = (cell: number) => `${'ABCDEFGHJKLMNOPQRST'[cell % state.o.size]}${state.o.size - Math.floor(cell / state.o.size)}`;
    return 'at' in move ? name(move.at) : 'pass' in move ? 'Pass' : 'dead' in move ? `Marks ${name(move.dead)}` : 'agree' in move ? 'Agrees' : 'Plays on';
  },
  undo: 'ask',
  clock: true,
});
