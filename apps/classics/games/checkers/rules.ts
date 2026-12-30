// Checkers and its family. The options say how men and kings go, what has to
// be taken and when it is a draw; one move generator plays them all
// (position.ts). Each jump of a chain is a move of its own.
import { choice, defineGame, div, flag, refuse, type Result, type Values } from '../../kit/rules/index.ts';
import { think, worth } from './bot.ts';
import { DARK, isKing, LIGHT, Position, sideOf, squaresOf, type Step, type Ways } from './position.ts';

const options = {
  size: choice('Board', [[6, '6 × 6'], [8, '8 × 8'], [10, '10 × 10'], [12, '12 × 12']], 8, 'Men start on all but the two middle rows.'),
  flying: flag('Flying kings', false, 'Kings go as far as they like along a clear diagonal, and jump from afar.'),
  back: flag('Men jump backwards', false, 'Men still step forwards only.'),
  take: choice('Jumping', [['any', 'You must'], ['most', 'The most'], ['free', 'If you like']], 'any', 'The most: the way that takes the most pieces. A chain, once begun, goes on to its end.'),
  crown: choice(
    'Crowned while jumping',
    [['stop', 'Turn ends'], ['man', 'Goes on as a man'], ['king', 'Goes on as a king']],
    'stop',
    'When a man jumps onto the last row and could jump on. A man that goes on as a man is not crowned.',
  ),
  first: choice('Goes first', [['dark', 'Dark'], ['light', 'Light']], 'dark'),
  lose: flag('Give away', false, 'Whoever has no piece or no move left wins.'),
  quiet: choice('Draw after', [[15, '15 moves'], [20, '20 moves'], [25, '25 moves'], [40, '40 moves']], 40, 'Moves each without a jump and without a man moving.'),
  few: flag('Lone king draws', false, 'One king holds out for 16 moves each against three pieces, or for 5 against two or one. There must be a king among those.'),
  corner: choice('Dark corner', [['left', 'At your left'], ['right', 'At your right']], 'left', 'Which corner of the board nearest to you is dark.'),
};
export type O = Values<typeof options>;

/** Squares have their usual numbers: 1 is at the top left, on the dark side's back row. */
export interface Move {
  from: number;
  to: number;
}
export interface State {
  o: O;
  /** By square: 1 a dark man, 2 a light one, 5 a dark king, 6 a light one, 0 nothing; 8 more for one that was jumped and is lifted off when the chain ends. Square 0 is not on the board. */
  cells: number[];
  /** 0 is dark, 1 is light. */
  turn: number;
  /** The square of the piece that has to go on jumping, or 0. */
  chain: number;
  /** The last turn, or this one's jumps so far: every square the piece stood on, and those it jumped. */
  last: { path: number[]; taken: number[] } | null;
  /** The positions since the last jump or man's move, and whose turn it was. The last one began this turn. */
  seen: string[];
  /** Moves by either side since a jump or a man's move. */
  quiet: number;
  /** Moves by either side since one king has been alone against so few, and how many make a draw. 0 of 0 if it is not so. */
  alone: { moves: number; most: number };
  end: Result | null;
}

const waysOf = (o: O): Ways => o as Ways;
const now = ({ o, cells, turn, chain, quiet }: State): Position => {
  const at = new Position(waysOf(o), cells, turn, chain);
  at.quiet = quiet;
  return at;
};
const write = (cells: number[], turn: number): string => `${turn}${cells.join('')}`;
const read = (o: O, text: string): Position => new Position(waysOf(o), [...text.slice(1)].map(Number), Number(text[0]));

/** A game from any position. */
export function stateOf(o: O, cells: number[], turn: number): State {
  const state: State = { o, cells, turn, chain: 0, last: null, seen: [], quiet: 0, alone: { moves: 0, most: 0 }, end: null };
  settle(state);
  return state;
}

/** How many moves by either side a lone king has to hold out, or 0 if there is none, or it is against more. */
function siege(cells: number[]): number {
  const sides = [DARK, LIGHT].map((side) => cells.filter((piece) => piece && sideOf(piece) === side));
  const least = sides.some((one, side) => one.length === 1 && isKing(one[0]!) && sides[side ^ 1]!.some(isKing));
  const all = sides[0]!.length + sides[1]!.length;
  return !least || all > 4 ? 0 : all === 4 ? 32 : 10;
}

/** At the end of a turn: remembers the position, and sees whether the game is over. */
function settle(state: State): void {
  const { o, cells, turn, alone } = state;
  if (!state.quiet) state.seen = [];
  state.seen.push(write(cells, turn));
  const most = o.few ? siege(cells) : 0;
  state.alone = { moves: most && most === alone.most ? alone.moves + 1 : 0, most };
  if (!now(state).steps().length) {
    const none = !cells.some((piece) => piece && sideOf(piece) === turn);
    state.end = { winners: [o.lose ? turn : turn ^ 1], reason: none ? (o.lose ? 'Every piece given away' : 'Every piece taken') : `${turn ? 'Light' : 'Dark'} has no move left` };
  } else if (state.seen.filter((one) => one === state.seen.at(-1)).length >= 3) state.end = { winners: [], reason: 'The same position three times' };
  else if (most && state.alone.moves >= most) state.end = { winners: [], reason: `A lone king held out for ${most / 2} moves` };
  else if (state.quiet >= o.quiet * 2) state.end = { winners: [], reason: `${o.quiet} moves each without a jump or a man's move` };
}

/** How many different chains lead from one square to the other. Two are enough to know. */
function routes(at: Position, from: number, to: number): number {
  let count = 0;
  for (const step of at.steps()) {
    if (step.from !== from || !step.over || count > 1) continue;
    at.make(step);
    count += at.chain ? routes(at, step.to, to) : Number(step.to === to);
    at.back();
  }
  return count;
}

const outward = ({ from, to }: Step): Move => ({ from, to });
const inward = (steps: Step[], move: Move): Step | undefined => steps.find(({ from, to }) => from === move.from && to === move.to);

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o) {
    const { count } = squaresOf(o.size, waysOf(o).corner);
    const men = (count - o.size) / 2;
    const cells = Array.from({ length: count + 1 }, (_, at) => (!at ? 0 : at <= men ? 1 : at > count - men ? 2 : 0));
    return stateOf(o, cells, o.first === 'dark' ? DARK : LIGHT);
  },
  turn: (state) => (state.end ? [] : [state.turn]),
  moves: (state) => now(state).steps().map(outward),
  play(state, seat, move, ctx) {
    const at = now(state);
    const steps = at.steps();
    const step = inward(steps, move);
    if (!step) {
      if (state.chain && move.from !== state.chain) return refuse('chain', 'Go on jumping with the same piece.');
      if (at.isJump(move)) return state.o.take === 'most' ? refuse('most', 'Jump the way that takes the most pieces.') : refuse('land', 'Land on a square from which your king can jump on.');
      if (state.chain) return refuse('chain', 'Go on jumping.');
      if (steps[0]!.over && state.o.take !== 'free') return refuse('jump', 'You must jump when you can.');
      return refuse('move', 'That piece cannot go there.');
    }
    const { from, to, over } = step;
    const was = state.cells[from]!;
    at.make(step);
    state.last = state.chain ? { path: [...state.last!.path, to], taken: [...state.last!.taken, over] } : { path: [from, to], taken: over ? [over] : [] };
    state.cells = [...at.cells];
    state.chain = at.chain;
    state.quiet = at.quiet;
    ctx.note(over ? 'capture' : 'place', { from, to });
    if (!isKing(was) && isKing(state.cells[to]!)) ctx.note('promote', { at: to });
    if (state.chain) return;
    state.turn = seat ^ 1;
    settle(state);
  },
  over: (state) => state.end,
  bot(state, { level, rng }) {
    const past = state.seen.slice(0, -1).map((text) => read(state.o, text));
    return outward(think(now(state), past, { lose: state.o.lose, quiet: state.o.quiet * 2 }, level, rng));
  },
  // A chain goes on at the speed of a hand; before it, a player thinks.
  pace: (state) => (state.chain ? 480 : 520 + (state.seen.length % 3) * 130),
  /** "11-15", or "22x8" once a chain has ended, with the squares between if another way leads there too. */
  say(state, _seat, move) {
    const at = now(state);
    const step = inward(at.steps(), move)!;
    if (!step.over) return `${move.from}-${move.to}`;
    at.make(step);
    if (at.chain) return '';
    const path = [...(state.chain ? state.last!.path : [move.from]), move.to];
    const start = read(state.o, state.seen.at(-1)!);
    return routes(start, path[0]!, move.to) > 1 ? path.join('x') : `${path[0]}x${move.to}`;
  },
  undo: 'ask',
  draws: true,
  /** Not ahead, and the longer nothing has happened, the less behind it must be. While a jump is waiting, nobody can tell who is ahead. */
  agrees(state, seat) {
    const at = now(state);
    if (at.steps()[0]!.over) return false;
    const lead = worth(at, state.o);
    return (seat === state.turn ? lead : -lead) <= div(100 * state.quiet, state.o.quiet) - 100;
  },
  clock: true,
});
