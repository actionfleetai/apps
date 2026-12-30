// Five in a row, and the family of games about it. They share one board and
// one idea; the options say how long a line must be, what is barred, how a fair
// start is made, how many stones a turn has and whether stones can be taken.
import { choice, defineGame, flag, gridOf, refuse, type Values } from '../../kit/rules/index.ts';
import { leads, think } from './bot.ts';
import { DARK, judge, lineAt, makes, LIGHT, takenBy, WAYS, type Stone, type Verdict } from './lines.ts';

const options = {
  size: choice('Board', [[13, '13 × 13'], [15, '15 × 15'], [19, '19 × 19']], 15),
  exact: choice('A line is', [[false, 'Five or more'], [true, 'Exactly five']], false, 'Exactly five: six together win nothing.'),
  limits: flag('Limits for dark', false, 'Dark starts in the middle, and may not make two open threes, two fours or a line of six at once.'),
  opening: choice('Opening', [['free', 'Free'], ['far', 'Far'], ['swap', 'Swap'], ['swap2', 'Swap twice']], 'free', 'Far: dark starts in the middle, and its second stone goes three or more points away. Swap: one player lays three stones, the other picks a colour.'),
  six: flag('Six in a row', false, 'Two stones a turn after the first, and six in a row wins.'),
  captures: flag('Captures', false, 'Shut in two stones between two of yours to take them. Five pairs win too.'),
};
export type O = Values<typeof options>;

/** Pairs to take to win. */
export const PAIRS = 5;

export type Move = { at: number } | { take: 'dark' | 'light' | 'more' } | { pass: true };
export interface State {
  o: O;
  /** Points, row by row: 0 free, 1 dark, 2 light. */
  cells: Stone[];
  /** The seat with the dark stones. A swap changes it. */
  dark: number;
  /** Laying the opening for the other to judge, choosing a colour, or playing. */
  phase: 'lay' | 'choose' | 'play';
  /** The seat to play, and the stone it puts down. */
  turn: number;
  stone: 1 | 2;
  /** Stones still to come before the other seat plays. */
  left: number;
  /** Stones put down so far. */
  count: number;
  /** Pairs taken by dark and by light. */
  pairs: [number, number];
  /** The stones of the last turn, and the points where it took some. */
  last: number[];
  gone: number[];
  /** With limits: the points barred to dark now. */
  barred: number[];
  won: { seat: number; line: number[] } | null;
  /** No line can be made any more. */
  dead: boolean;
}

const need = (o: O) => (o.six ? 6 : 5);
/** Whether a line that is too long is worth nothing to this stone. */
export const exactFor = (o: O, stone: number): boolean => o.exact || (o.limits && stone === DARK);
export const seatOf = (state: State, stone: number): number => (stone === DARK ? state.dark : 1 - state.dark);
const middle = (size: number) => (size * size - 1) / 2;

const WHY: Record<Exclude<Verdict, null | 'five'>, string> = {
  long: 'Dark may not make a line longer than five.',
  fours: 'Dark may not make two fours at once.',
  threes: 'Dark may not make two open threes at once.',
};

/** Why a free point cannot be played now, or null. */
function closed(state: State, at: number): string | null {
  const { o, count, stone } = state;
  const mid = middle(o.size);
  if (count === 0 && (o.limits || o.opening === 'far') && at !== mid) return 'The first stone goes in the middle.';
  if (count === 2 && o.opening === 'far' && near(at, mid, o.size)) return 'Dark’s second stone goes three or more points from the middle.';
  if (o.limits && stone === DARK && state.barred.includes(at)) return WHY[judge([...state.cells], o.size, at) as keyof typeof WHY];
  return null;
}
const near = (at: number, mid: number, size: number) => Math.max(Math.abs((at % size) - (mid % size)), Math.abs(((at / size) | 0) - ((mid / size) | 0))) < 3;

function free(state: State): number[] {
  const { o, count, cells } = state;
  if (count === 0 && (o.limits || o.opening === 'far')) return [middle(o.size)];
  const shut = o.limits && state.stone === DARK ? new Set(state.barred) : null;
  const all = cells.flatMap((stone, at) => (stone || shut?.has(at) ? [] : [at]));
  return count === 2 && o.opening === 'far' ? all.filter((at) => !near(at, middle(o.size), o.size)) : all;
}

export function legal(state: State): Move[] {
  if (state.phase === 'choose') {
    const more = state.o.opening === 'swap2' && state.count === 3;
    return [{ take: 'dark' }, { take: 'light' }, ...(more ? [{ take: 'more' } as const] : [])];
  }
  const points = free(state);
  // Every point left may be barred to dark. Then light goes on alone.
  return points.length ? points.map((at) => ({ at })) : [{ pass: true }];
}

/** The cells of the line that a stone completes, or null. */
function lineOf(state: State, at: number): number[] | null {
  const { o, cells } = state;
  const stone = cells[at]!;
  for (const [way, [dx, dy]] of WAYS.entries()) {
    if (!makes(lineAt(cells, o.size, at, way, stone), need(o), exactFor(o, stone))) continue;
    const grid = gridOf(o.size);
    const own = (dirs: number) => {
      const run = grid.ray(at, dx * dirs, dy * dirs);
      const end = run.findIndex((cell) => cells[cell] !== stone);
      return end < 0 ? run : run.slice(0, end);
    };
    return [...own(-1).reverse(), at, ...own(1)];
  }
  return null;
}

/** Whether a line can still be made somewhere: a stretch with room, and stones of one colour at most. */
function alive({ o, cells }: State): boolean {
  const long = need(o);
  for (let at = 0; at < cells.length; at++) {
    const col = at % o.size, row = (at / o.size) | 0;
    for (const [dx, dy] of WAYS) {
      const x = col + dx * (long - 1), y = row + dy * (long - 1);
      if (x >= o.size || y < 0 || y >= o.size) continue;
      let seen = 0, room = false;
      for (let k = 0; k < long; k++) {
        const stone = cells[at + (dx + dy * o.size) * k]!;
        seen |= stone;
        room ||= stone === 0;
      }
      if (room && seen < 3) return true;
    }
  }
  return false;
}

const barredNow = (state: State): number[] => {
  const cells = [...state.cells];
  return cells.flatMap((stone, at) => (stone || [null, 'five'].includes(judge(cells, state.o.size, at)) ? [] : [at]));
};

/** The other colour's turn, after the last stone of this one. */
function pass(state: State): void {
  state.stone = state.stone === DARK ? LIGHT : DARK;
  state.turn = seatOf(state, state.stone);
  state.left = state.o.six ? 2 : 1;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.six && (o.exact || o.limits || o.captures || o.opening !== 'free') ? 'Six in a row is fair as it is: it goes with no other rule.'
    : o.captures && o.limits ? 'Captures and the limits for dark do not go together.'
    : null,
  seats: [2, 2],
  setup(o) {
    const lays = o.opening === 'swap' || o.opening === 'swap2';
    return { o, cells: Array<Stone>(o.size * o.size).fill(0), dark: 0, phase: lays ? 'lay' : 'play', turn: 0, stone: DARK, left: lays ? 3 : 1, count: 0, pairs: [0, 0], last: [], gone: [], barred: [], won: null, dead: false };
  },
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    const { o } = state;
    if (state.phase === 'choose') {
      const take = 'take' in move ? move.take : '';
      if (!legal(state).some((one) => 'take' in one && one.take === take)) return refuse('choose', 'Choose a colour first.');
      if (take === 'more') {
        Object.assign(state, { phase: 'lay', stone: LIGHT, left: 2, last: [] });
      } else {
        Object.assign(state, { phase: 'play', dark: take === 'dark' ? seat : 1 - seat, stone: DARK });
        // The opening always ends with a dark stone.
        pass(state);
      }
      return ctx.note('bid', { take });
    }
    if ('pass' in move) {
      if (free(state).length) return refuse('pass', 'There is a point you can play.');
      state.last = [];
      pass(state);
      return ctx.note('pass');
    }
    const { at } = move as { at: number };
    // A number written as text would find its point, and slip past the limits.
    if (!Number.isInteger(at)) return refuse('point', 'That is not a point on the board.');
    if (state.cells[at] !== 0) return refuse('point', 'There is a stone on that point.');
    const why = closed(state, at);
    if (why) return refuse('barred', why);

    const { stone } = state;
    const fresh = state.phase === 'lay' ? state.last.length === 0 : !o.six || state.left === 2;
    state.cells[at] = stone;
    state.count++;
    state.last = fresh ? [at] : [...state.last, at];
    state.gone = [];
    ctx.note('stone', { at, seat });
    if (state.phase === 'lay') {
      state.left--;
      state.stone = stone === DARK ? LIGHT : DARK;
      if (state.left === 0) {
        state.phase = 'choose';
        state.turn = 1 - seat;
      }
    } else {
      if (o.captures) {
        state.gone = takenBy(state.cells, o.size, at, stone);
        for (const one of state.gone) state.cells[one] = 0;
        state.pairs[stone - 1]! += state.gone.length / 2;
        if (state.gone.length) ctx.note('capture', { at, taken: state.gone });
      }
      const line = lineOf(state, at);
      if (line) state.won = { seat, line };
      else if (state.pairs[stone - 1]! >= PAIRS) state.won = { seat, line: [] };
      else if (o.exact && state.gone.length) {
        // Taking a stone off the end of a longer line can leave exactly five.
        const five = state.cells.findIndex((one, cell) => one === 3 - stone && lineOf(state, cell) !== null);
        if (five >= 0) state.won = { seat: 1 - seat, line: lineOf(state, five)! };
      }
      if (--state.left === 0) pass(state);
    }
    // Stones that are taken make room again, so with captures only a full board ends it.
    state.dead = o.captures ? !state.cells.includes(0) : !alive(state);
    if (o.limits) state.barred = barredNow(state);
  },
  over(state) {
    if (state.won) return { winners: [state.won.seat], reason: !state.won.line.length ? 'Five pairs taken' : state.o.six ? 'Six in a row' : 'Five in a row' };
    if (state.dead) return { winners: [], reason: state.o.captures ? 'The board is full' : 'No line can be made any more' };
    return null;
  },
  bot: (state, { level, rng }) => think(state, legal(state), level, rng),
  pace: (state, _seat, level) => (state.phase === 'choose' ? 1400 : state.phase === 'lay' || (state.o.six && state.left === 1) ? 450 : 500 + 100 * level),
  say(state, _seat, move) {
    if ('take' in move) return move.take === 'more' ? 'two more' : `takes ${move.take}`;
    if ('pass' in move) return 'passes';
    const pairs = state.phase === 'play' && state.o.captures ? takenBy(state.cells, state.o.size, move.at, state.stone).length / 2 : 0;
    return `${gridOf(state.o.size).name(move.at)}${pairs ? ` ×${pairs}` : ''}`;
  },
  undo: 'ask',
  draws: true,
  agrees: (state, seat) => state.count >= 60 && !leads(state, seatOf(state, DARK) === seat ? DARK : LIGHT),
  clock: true,
});
