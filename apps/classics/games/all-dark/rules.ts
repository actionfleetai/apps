// All Dark: a tap switches a lamp and some of its neighbours, and the whole
// board has to end alike. How it is solved is in lamps.ts.
import { choice, defineGame, flag, puzzleGame, range, refuse, type BotAsk, type Puzzle, type Refusal, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { answer, fewest, reachOf, solve, tapsIn, type Pattern } from './lamps.ts';

type Length = 'short' | 'medium' | 'full';
type Spare = 'plenty' | 'five' | 'none';

const options = {
  size: range('Board', 3, 7, 5, 'Lights along each side.'),
  pattern: choice<Pattern>('A tap switches', [['plus', 'A plus'], ['cross', 'A cross'], ['knight', 'Knight’s jumps'], ['row', 'A row']], 'plus', 'The light itself, and those up, down and beside it; those at its corners; those a knight’s jump away; or those left and right.'),
  wrap: flag('Round the edges', false, 'What reaches past one edge comes in at the other.'),
  states: choice('Lights', [[2, 'On and off'], [3, 'Three states']], 2, 'Three: dark, amber, blue, and dark again.'),
  goal: choice('Goal', [['dark', 'All dark'], ['lit', 'All lit']], 'dark', 'All lit: with three states, all amber.'),
  length: choice<Length>('Puzzle', [['short', 'Short'], ['medium', 'Medium'], ['full', 'Long']], 'medium', 'How many taps it needs at least.'),
  spare: choice<Spare>('Taps you have', [['plenty', 'Plenty'], ['five', 'Five to spare'], ['none', 'Just enough']], 'plenty', 'Counted from the least that will do.'),
  restart: flag('Starting over', true, 'Back to the lights as they were, and no taps, at any time. Without it, no tap is taken back.'),
};
type O = Values<typeof options>;

export interface Board {
  size: number;
  pattern: Pattern;
  wrap: boolean;
  states: number;
  /** What every lamp has to be: 0 is dark, 1 lit, 2 lit in the other colour. */
  goal: number;
  /** Row by row. */
  lamps: number[];
  /** As they were at the start. */
  start: number[];
  /** The player may go back to the start. */
  restart: boolean;
  /** Since the start, or since going back to it. */
  taps: number;
  /** Taps there are, or 0 for no limit worth telling. */
  most: number;
  /** The fewest taps that solve it. */
  least: number;
  /** Everything done, going back included. */
  spent: number;
  last: number;
}
export interface Seen extends Board {
  /** Taps until the game ends whatever happens. */
  left: number;
}
export type Action = { at: number } | { again: true };

/** Many tries at the hardest board; without an end, tapping about could go on for ever. */
const MOST = 500;
/** Tries at a puzzle of the length asked for. Some boards have none so long, and get the longest found. */
const TRIES = 40;

const target = (o: O): number => (o.goal === 'lit' ? 1 : 0);
const solved = ({ lamps, goal }: Board): boolean => lamps.every((lamp) => lamp === goal);
const alike = ({ lamps, goal }: Board): number => lamps.filter((lamp) => lamp === goal).length;

/** Taps, the least that do what they do: about as many as the length asks for. */
function pick({ size, states, length }: O, reach: number[][], rng: Rng): number[] {
  const cells = reach.map((_, at) => at);
  const { idle } = solve(reach, states, cells.map(() => 0));
  const want = length === 'short' ? Math.min(size, 4) : size + 2;
  // One tap always does something, so there is a puzzle whatever chance brings.
  let best: number[] = cells.map((at) => (at === 0 ? 1 : 0));
  for (let n = 0; n < TRIES; n++) {
    const taps = cells.map(() => (length === 'full' ? rng.below(states) : 0));
    if (length !== 'full') for (const at of rng.shuffle([...cells]).slice(0, want)) taps[at] = 1;
    const least = fewest(taps, idle, states);
    if (tapsIn(least) > tapsIn(best)) best = least;
    if (tapsIn(best) >= want) break;
  }
  return best;
}

const allDark: Puzzle<typeof options, Board, Action, Seen> = {
  options,
  make(o, rng) {
    const reach = reachOf(o);
    const taps = pick(o, reach, rng);
    const goal = target(o);
    // Back from the end: each lamp as many states before the goal as the taps will turn it.
    const lamps = reach.map(() => goal);
    taps.forEach((times, at) => reach[at]!.forEach((lamp) => (lamps[lamp] = (lamps[lamp]! + (o.states - 1) * times) % o.states)));
    const least = tapsIn(taps);
    return {
      size: o.size, pattern: o.pattern, wrap: o.wrap, states: o.states, goal, lamps, start: [...lamps], restart: o.restart,
      taps: 0, most: o.spare === 'plenty' ? 0 : least + (o.spare === 'five' ? 5 : 0), least, spent: 0, last: -1,
    };
  },
  act(board, action, ctx): void | Refusal {
    if ('again' in action) {
      if (!board.restart) return refuse('again', 'Every tap counts in this one.');
      if (action.again !== true || !board.taps) return refuse('again', 'It is as it was at the start.');
      Object.assign(board, { lamps: [...board.start], taps: 0, last: -1 });
      ctx.note('undo');
    } else {
      const { at } = action;
      if (!Number.isInteger(at) || at < 0 || at >= board.lamps.length) return refuse('lamp', 'There is no such light.');
      for (const lamp of reachOf(board)[at]!) board.lamps[lamp] = (board.lamps[lamp]! + 1) % board.states;
      board.taps++;
      board.last = at;
      ctx.note('tick', { at });
    }
    board.spent++;
  },
  actions: ({ lamps, taps, restart }) => [...lamps.map((_, at) => ({ at })), ...(taps && restart ? [{ again: true } as const] : [])],
  state: (board) => (solved(board) ? 'solved' : board.spent >= MOST || (board.most && board.taps >= board.most) ? 'stuck' : null),
  view: (board) => ({ ...board, left: MOST - board.spent }),
  progress: (board) => ({ done: alike(board), of: board.lamps.length }),
  score: ({ taps }) => taps,
  lower: true,
  undo: ({ restart }) => restart,

  /** The next tap of the shortest way, from the top. The weaker ones tap a wrong lamp now and then. */
  next(board, { level, rng }: BotAsk<typeof options, Action>): Action | null {
    if (rng.chance([3, 1, 0][level - 1]!, 10)) return { at: rng.below(board.lamps.length) };
    const at = answer(reachOf(board), board.states, board.lamps, board.goal)?.findIndex(Boolean) ?? -1;
    return at < 0 ? null : { at };
  },
  /** Longer at the start, while the pattern is new. A person has to think where this one does sums, so it is slow. */
  pace: ({ taps }, level) => [12000, 7000, 2400][level - 1]! + (taps ? 0 : 5000) + ((taps * 37) % 11) * 120,
  say: ({ size }, action) => ('again' in action ? 'Started over' : `Row ${((action.at / size) | 0) + 1}, light ${(action.at % size) + 1}`),
  // The day's board compares taps, so none is given back.
  daily: { options: { restart: false }, best: 'lowest' },
};

const base = puzzleGame(allDark);
export const game = defineGame({
  ...base,
  // A race goes to whoever is done first; the kit would wait for all and compare points.
  over(state): Result | null {
    const { boards, shared, seats, done, out } = state;
    if (done.length) {
      const { taps, least } = boards[shared ? 0 : done[0]!]!;
      const how = `Solved with ${taps} ${taps === 1 ? 'tap' : 'taps'}`;
      const reason = `${taps === least ? 'Not one tap too many' : `The least is ${least}`}. ${how}`;
      // The taps of whoever is still at it are no result, and must not count as somebody's best.
      return shared ? { winners: [...done], reason, scores: Array<number>(seats).fill(taps) } : { winners: [done[0]!], reason };
    }
    if (out.length < seats) return null;
    return { winners: [], reason: boards.some(({ spent }) => spent >= MOST) ? `Not solved in ${MOST} taps` : 'Out of taps' };
  },
});
