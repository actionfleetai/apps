// Flag Dash: capture the flag on a small lawn. Two sides take turns to move one
// runner. Two rules keep it from locking up, both from the school yard: nobody
// guards their own flag from close by, and nobody dodges to and fro.
import { ALL8, bestMove, choice, copy, defineGame, flag, ORTHO, refuse, WIN, type Values } from '../../kit/rules/index.ts';
import { fieldOf, other, type Field, type Pair, type Side } from './field.ts';
import { why } from './why.ts';

const options = {
  field: choice('Field', [['small', '5 × 6'], ['big', '7 × 8']], 'small'),
  runners: choice('Runners', [[2, 'Two'], [3, 'Three']], 2, 'How many each side has.'),
  flags: choice('Flags to win', [[1, 'One'], [2, 'Two'], [3, 'Three']], 1, 'After each flag the runners go back, and the other side starts.'),
  hedges: choice('Hedges', [['none', 'None'], ['few', 'A few'], ['many', 'More']], 'none', 'Nobody steps on a hedge.'),
  steps: choice('Steps', [['all', 'Eight ways'], ['straight', 'Four ways']], 'all', 'Four ways: no steps from corner to corner. That helps whoever defends, so expect longer games.'),
  sprint: flag('Sprint', false, 'On their own half, runners without the flag may go two squares in a straight line.'),
  limit: choice('Turns', [[80, '80'], [120, '120'], [240, '240']], 120, 'Both sides together. After that, whoever has brought more flags home wins, or else took them more often.'),
};
type O = Values<typeof options>;

export interface Move {
  from: number;
  /** The same square when nobody can move: that side stands still. */
  to: number;
}
export interface State {
  o: O;
  /** Where the runners are: those of the first side, then those of the second. */
  at: number[];
  /** For each side's flag, the runner who carries it, or -1 while it stands. */
  taken: Pair<number>;
  score: Pair<number>;
  /** How often each side has taken the other's flag: it decides when the turns are up and the flags are level. */
  takes: Pair<number>;
  turn: Side;
  /** Turns played, by both sides together. */
  n: number;
  /** Each side's last step: that runner may not go straight back, unless it has just taken the flag. */
  step: Pair<Move | null>;
  /** What the last move did. */
  last: (Move & { did: 'step' | 'tag' | 'take' | 'home' | 'stay' }) | null;
  /** How they stood when the last move brought a flag home and all went back to their places. */
  was: { at: number[]; taken: Pair<number> } | null;
}

// ---------- the ground ----------

/** What the rules and the search look up over and over. */
interface Ground extends Field {
  /** From each cell: every step, and what is passed on the way when it is a sprint. */
  ways: { to: number; by: number }[][];
  /** Steps to each side's flag, and to its back row. */
  toFlag: Pair<number[]>;
  toHome: Pair<number[]>;
}
const FAR = 50;
const known = new Map<string, Ground>();
function groundOf(o: O): Ground {
  const key = [o.field, o.hedges, o.runners, o.steps, o.sprint].join();
  let ground = known.get(key);
  if (ground) return ground;
  const field = fieldOf(o);
  const { grid, hedges, flag } = field;
  const dirs = o.steps === 'all' ? ALL8 : ORTHO;
  const open = (cell: number) => cell >= 0 && !hedges.includes(cell);
  const ways = field.half.map((half, cell) =>
    dirs.flatMap(([dx, dy]) => {
      const by = grid.step(cell, dx, dy);
      if (!open(by)) return [];
      const to = grid.step(by, dx, dy);
      return [{ to: by, by: -1 }, ...(o.sprint && open(to) && field.half[to] === half ? [{ to, by }] : [])];
    }),
  );
  const steps = (goals: number[]) => {
    const far = Array<number>(grid.size).fill(FAR);
    for (const goal of goals) far[goal] = 0;
    for (let k = 0; k < goals.length; k++) {
      for (const { to, by } of ways[goals[k]!]!) {
        if (by >= 0 || far[to]! < FAR) continue;
        far[to] = far[goals[k]!]! + 1;
        goals.push(to);
      }
    }
    return far;
  };
  const row = (n: number) => Array.from({ length: grid.cols }, (_, col) => grid.at(col, n));
  ground = { ...field, ways, toFlag: [steps([flag[0]]), steps([flag[1]])], toHome: [steps(row(grid.rows - 1)), steps(row(0))] };
  known.set(key, ground);
  return ground;
}

// ---------- the moves ----------

const sideOf = (state: State, runner: number): Side => (runner < state.o.runners ? 0 : 1);

function legal(state: State): Move[] {
  const { o, at, taken, turn, step } = state;
  const { ways, half, flag, box } = groundOf(o);
  const mine = box[turn];
  const all: Move[] = [];
  /** Out of our own box, or a tag from inside it: that comes first. */
  const out: Move[] = [];
  for (let k = 0; k < o.runners; k++) {
    const runner = turn * o.runners + k;
    const from = at[runner]!;
    const carries = taken[other(turn)] === runner;
    const inside = mine[from]! && !carries;
    for (const { to, by } of ways[from]!) {
      if (step[turn]?.to === from && step[turn]!.from === to) continue;
      // Whoever waits on an empty stand would have the flag under their feet when it comes back.
      if (to === flag[other(turn)] && taken[other(turn)] >= 0) continue;
      const there = at.indexOf(to);
      if (by >= 0 && (carries || half[from] !== turn || there >= 0 || at.includes(by) || by === flag[turn] || (mine[by] && !inside))) continue;
      const tag = there >= 0;
      if (tag ? sideOf(state, there) === turn || half[to] !== turn : mine[to] && !carries && (!inside || to === flag[turn])) continue;
      const move = { from, to };
      all.push(move);
      // From the flag itself every way out leads through the box.
      if (inside && (tag || !mine[to] || from === flag[turn])) out.push(move);
    }
  }
  if (out.length) return out;
  const stay = at[turn * o.runners]!;
  return all.length ? all : [{ from: stay, to: stay }];
}

/** Where a tagged runner goes: its own starting place, or the nearest that is free. */
function backTo(state: State, runner: number): number {
  const { start, grid, half, box, hedges } = groundOf(state.o);
  const side = sideOf(state, runner);
  const own = start[side][runner % state.o.runners]!;
  const far = (cell: number) => Math.max(Math.abs(grid.col(cell) - grid.col(own)), Math.abs(grid.row(cell) - grid.row(own)));
  let best = -1;
  for (let k = 0; k < grid.size; k++) {
    // From its own back row on, so that both sides are treated alike.
    const cell = side ? k : grid.size - 1 - k;
    if (half[cell] !== side || box[side][cell] || hedges.includes(cell) || state.at.includes(cell)) continue;
    if (best < 0 || far(cell) < far(best)) best = cell;
  }
  return best;
}

/** Plays a legal move. The rules and the computer player both use it. Gives back the runner that was tagged, or -1. */
function put(state: State, { from, to }: Move): number {
  const { o, at, taken, turn } = state;
  const rival = other(turn);
  const { flag, toHome } = groundOf(o);
  state.turn = rival;
  state.n++;
  state.was = null;
  state.last = { from, to, did: 'stay' };
  if (from === to) {
    // Or a runner that can only go back would stand there for ever.
    state.step[turn] = null;
    return -1;
  }
  const runner = at.indexOf(from);
  const tagged = at.indexOf(to);
  state.last.did = tagged >= 0 ? 'tag' : 'step';
  state.step[turn] = { from, to };
  at[runner] = to;
  if (tagged >= 0) {
    if (taken[turn] === tagged) taken[turn] = -1;
    at[tagged] = -1;
    at[tagged] = backTo(state, tagged);
  }
  if (to === flag[rival] && taken[rival] < 0) {
    taken[rival] = runner;
    state.last.did = 'take';
    state.takes[turn]++;
    // It may run off the way it came.
    state.step[turn] = null;
  }
  if (taken[rival] === runner && toHome[turn][to] === 0) {
    state.last.did = 'home';
    state.score[turn]++;
  }
  return tagged;
}

/** All back to their places, for the next flag. */
function restart(state: State): void {
  state.was = { at: state.at, taken: state.taken };
  state.at = groundOf(state.o).start.flat();
  state.taken = [-1, -1];
  state.step = [null, null];
}

const won = ({ score, o }: State) => Math.max(...score) >= o.flags;
/** The side that is ahead, or -1: by flags brought home, then by flags taken. */
function ahead({ score, takes }: State): number {
  const by = score[0] - score[1] || takes[0] - takes[1];
  return by > 0 ? 0 : by < 0 ? 1 : -1;
}
const spent = ({ n, o }: State) => n >= o.limit;

// ---------- the computer player ----------

const next = (state: State, move: Move): State => {
  const after: State = { ...state, at: [...state.at], taken: [...state.taken], score: [...state.score], takes: [...state.takes], step: [...state.step] };
  put(after, move);
  return after;
};

/** The search ends where a flag comes home: after it, everything starts anew. */
const settled = (state: State) => state.last?.did === 'home' || spent(state);

function worth(state: State): number {
  const { at, taken, turn, takes, o } = state;
  const { half, toFlag, toHome } = groundOf(o);
  if (state.last?.did === 'home') return -WIN;
  if (spent(state)) return ahead(state) < 0 ? 0 : ahead(state) === turn ? WIN : -WIN;
  let sum = 25 * (takes[turn] - takes[other(turn)]);
  for (const side of [0, 1] as const) {
    const flag = other(side);
    let good = 0;
    if (taken[flag] >= 0) {
      const cell = at[taken[flag]]!;
      good = 300 - 35 * toHome[side][cell]! + (half[cell] === side ? 250 : 0);
    } else {
      let near = FAR, next = FAR;
      for (let k = 0; k < o.runners; k++) {
        const far = toFlag[flag][at[side * o.runners + k]!]!;
        if (far < near) [near, next] = [far, near];
        else if (far < next) next = far;
      }
      good = -14 * near - 3 * next;
    }
    sum += side === turn ? good : -good;
  }
  // To move is worth a little.
  return sum + 4;
}

const PLAIN = { nodes: [150, 1200, 40_000], depth: [2, 5, 16], noise: [40, 12, 3] };

// ---------- the game ----------

const COUNT = ['', '', 'Two', 'Three'];

export const game = defineGame<typeof options, State, Move>({
  options,
  check: ({ field, hedges, steps }) => (field === 'small' && hedges === 'many' && steps === 'straight' ? 'On the small field, more hedges and four ways would shut a runner in.' : null),
  seats: [2, 2],
  setup: (o) => ({ o, at: groundOf(o).start.flat(), taken: [-1, -1], score: [0, 0], takes: [0, 0], turn: 0, n: 0, step: [null, null], last: null, was: null }),
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    const { from, to } = move;
    const list = legal(state);
    if (!list.some((one) => one.from === from && one.to === to)) return refuse('step', why(state, move, list));
    const tagged = put(state, { from, to });
    if (from !== to) ctx.note(tagged >= 0 ? 'capture' : 'place', { from, to });
    const { did } = state.last!;
    if (did === 'take') ctx.note('check', { at: to });
    if (did !== 'home') return;
    ctx.note('score', { seat });
    if (!won(state) && !spent(state)) restart(state);
  },
  over(state) {
    const { score, o } = state;
    const scores = o.flags > 1 ? { scores: [...score] } : {};
    if (won(state)) return { winners: [score[0] > score[1] ? 0 : 1], reason: o.flags > 1 ? `${COUNT[o.flags]} flags brought home` : 'The flag is home', ...scores };
    if (!spent(state)) return null;
    const best = ahead(state);
    if (best < 0) return { winners: [], reason: `Level after ${o.limit} turns`, ...scores };
    return { winners: [best], reason: `${score[0] === score[1] ? 'Took the flag more often' : 'More flags'} in ${o.limit} turns`, ...scores };
  },
  bot(state, { level, rng }) {
    const list = legal(state);
    if (level === 1 && rng.chance(1, 4)) return rng.pick(list);
    const of = level - 1;
    return bestMove({ moves: legal, play: next, worth, over: settled }, copy(state), { nodes: PLAIN.nodes[of]!, depth: PLAIN.depth[of]!, noise: PLAIN.noise[of]! }, rng);
  },
  // Longer when everyone has just walked back.
  pace: (state) => (state.was ? 2200 : 800),
  say(before, _seat, move) {
    const { grid } = groundOf(before.o);
    if (move.from === move.to) return 'stays';
    const after = next(before, move);
    const { did } = after.last!;
    return `${grid.name(move.from)}${did === 'tag' ? '×' : '–'}${grid.name(move.to)}${did === 'take' ? ' flag' : did === 'home' ? ' home' : ''}`;
  },
  undo: 'ask',
  draws: true,
  /** Not when it is ahead, nor before both sides have tried. */
  agrees(state, seat) {
    const { score, n, turn } = state;
    return n >= 30 && (score[seat]! - score[1 - seat]! || (seat === turn ? worth(state) : -worth(state))) <= 0;
  },
  clock: true,
});
