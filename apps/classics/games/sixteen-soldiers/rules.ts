// Sixteen Soldiers, the sholo guti of Bengal, and its kin: soldiers on the
// points of a drawn board, who step along a line and take by jumping. The
// boards themselves are in boards.ts.
import { bestMove, choice, defineGame, div, flag, refuse, WIN, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { BOARDS, nameOf, overOf, QUIET, type Net } from './boards.ts';

const options = {
  board: choice('Board', [['soldiers', 'Sixteen each'], ['alquerque', 'Twelve each'], ['hourglass', 'Nine each']], 'soldiers', 'The square with two triangles, the square alone, or the two triangles alone.'),
  capture: choice('Taking', [['free', 'Free'], ['forced', 'Forced']], 'free', 'Forced: if you can jump, you must, and go on as long as you can.'),
  chain: flag('Chains', true, 'A soldier that has jumped may jump again in the same turn.'),
  blocked: choice('No move left', [['loses', 'Loses'], ['standstill', 'Standstill']], 'loses', 'What it means when a player cannot move.'),
  standstill: choice('At a standstill', [['draw', 'Draw'], ['most', 'Most taken wins']], 'most', 'After 40 moves with nothing taken, or the same position three times.'),
};
type O = Values<typeof options>;

export interface Go {
  from: number;
  to: number;
}
/** Or, between the jumps of a chain, end the turn. */
export type Move = Go | { stop: true };

/** The soldiers and who goes: all that the next move depends on. */
interface Place {
  /** By point: 0 for none, 1 for a soldier of seat 0, 2 for one of seat 1. */
  cells: number[];
  turn: number;
  /** The soldier in the middle of a chain, or -1. */
  jumping: number;
}
export interface State extends Place {
  o: O;
  /** How many each seat has taken. */
  taken: number[];
  /** Moves since one was taken. */
  quiet: number;
  /** Every position since one was taken: those before cannot come again. */
  seen: string[];
  /** The last turn: the points it went through, and those it took from. */
  last: { seat: number; path: number[]; took: number[] } | null;
  end: Result | null;
}

const netOf = (o: O): Net => BOARDS[o.board];
function count(cells: number[], seat: number): number {
  let sum = 0;
  for (const one of cells) if (one === seat + 1) sum++;
  return sum;
}

function jumpsOf(net: Net, { cells, turn }: Place, from: number): Go[] {
  const list: Go[] = [];
  for (const { over, to } of net.jumps[from]!) if (cells[over] === 2 - turn && !cells[to]) list.push({ from, to });
  return list;
}
/** Every legal move, jumps first. */
function legal(o: O, at: Place): Move[] {
  const net = netOf(o);
  if (at.jumping >= 0) return [...jumpsOf(net, at, at.jumping), ...(o.capture === 'free' ? [{ stop: true } as const] : [])];
  const jumps: Go[] = [], steps: Go[] = [];
  for (let from = 0; from < at.cells.length; from++) {
    if (at.cells[from] !== at.turn + 1) continue;
    jumps.push(...jumpsOf(net, at, from));
    for (const to of net.steps[from]!) if (!at.cells[to]) steps.push({ from, to });
  }
  return jumps.length && o.capture === 'forced' ? jumps : [...jumps, ...steps];
}
/** Plays a legal move on `at` itself, and gives back the point it took from, or -1. */
function make(o: O, at: Place, move: Move): number {
  let over = -1;
  if ('from' in move) {
    over = overOf(netOf(o), move);
    at.cells[move.to] = at.turn + 1;
    at.cells[move.from] = 0;
    if (over >= 0) {
      at.cells[over] = 0;
      if (o.chain && jumpsOf(netOf(o), at, move.to).length) {
        at.jumping = move.to;
        return over;
      }
    }
  }
  at.jumping = -1;
  at.turn = 1 - at.turn;
  return over;
}

function standstill(state: State, why: string): Result {
  const [a, b] = state.taken as [number, number];
  if (state.o.standstill === 'draw' || a === b) return { winners: [], reason: why };
  return { winners: [a > b ? 0 : 1], reason: `${why}: most taken wins`, scores: [a, b] };
}
const keyOf = ({ turn, cells }: Place): string => `${turn}${cells.join('')}`;

/** How often this position has come. */
const timesOf = ({ seen }: State): number => seen.filter((one) => one === seen.at(-1)).length;

function endOf(state: State): Result | null {
  if (!count(state.cells, state.turn)) return { winners: [1 - state.turn], reason: 'Every soldier taken' };
  if (!legal(state.o, state).length) return state.o.blocked === 'loses' ? { winners: [1 - state.turn], reason: 'No move left' } : standstill(state, 'No move left');
  if (timesOf(state) >= 3) return standstill(state, 'The same position three times');
  if (state.quiet >= QUIET) return standstill(state, 'Nothing taken in 40 moves');
  return null;
}

// ---------- the computer player ----------

/** How many steps it is from every point to every other. */
const farOf = (net: Net): number[][] =>
  net.steps.map((_, from) => {
    const far = net.steps.map(() => -1);
    far[from] = 0;
    for (const queue = [from]; queue.length; ) {
      const here = queue.shift()!;
      for (const to of net.steps[here]!) if (far[to]! < 0) queue.push(to), (far[to] = far[here]! + 1);
    }
    return far;
  });
/** What a level standstill costs who thinks, in hundredths of a soldier: else two careful players only shuffle. */
const DULL = 80;
const FAR = Object.fromEntries(Object.entries(BOARDS).map(([name, net]) => [name, farOf(net)])) as Record<O['board'], number[][]>;

interface Node extends Place {
  list: Move[];
  /** Moves since one was taken. */
  quiet: number;
  /** A standstill, or as good as one: a position that was on the board before. */
  still: boolean;
}

function think(o: O, state: State, nodes: number, depth: number, noise: number, rng: Rng): Move | null {
  const net = netOf(o);
  const far = FAR[o.board];
  const seen = new Set(state.seen);
  const node = (at: Place, quiet: number): Node => ({ ...at, list: legal(o, at), quiet, still: quiet >= QUIET || (quiet > 0 && seen.has(keyOf(at))) });
  const worth = ({ cells, turn, list, still }: Node): number => {
    const men = [count(cells, 0), count(cells, 1)];
    const mine = men[turn]!, theirs = men[1 - turn]!;
    const lead = mine - theirs;
    if (!mine || (!list.length && o.blocked === 'loses')) return -WIN;
    if (still || !list.length) {
      if (o.standstill === 'draw' || !lead) return turn === state.turn ? -DULL : DULL;
      // Who is behind must not go round in circles. Who leads may, but does better to play on.
      const behind = turn === state.turn ? lead < 0 : lead > 0;
      return behind || !list.length ? Math.sign(lead) * (WIN >> 2) : lead * 60;
    }
    // One up counts for more the fewer there are: whoever leads does well to swap.
    let sum = lead * 100 + div(lead * 400, mine + theirs) + 4;
    // Lines are strength: the more ways out of its point, the better a soldier stands.
    for (let point = 0; point < cells.length; point++) if (cells[point]) sum += (cells[point] === turn + 1 ? 1 : -1) * net.steps[point]!.length;
    // Late on, whoever leads must go and find the last ones.
    if (lead && mine + theirs <= 12) {
      const strong = lead > 0 ? turn + 1 : 2 - turn;
      let away = 0;
      for (let a = 0; a < cells.length; a++) if (cells[a] === strong) for (let b = 0; b < cells.length; b++) if (cells[b] === 3 - strong) away += far[a]![b]!;
      sum -= Math.sign(lead) * div(away * 12, mine * theirs);
    }
    return sum;
  };
  const moves = (at: Node) => at.list;
  const loud = (at: Node) => at.list.filter((move) => 'stop' in move || !net.steps[move.from]!.includes(move.to));
  const play = (at: Node, move: Move): Node => {
    const next: Place = { cells: [...at.cells], turn: at.turn, jumping: at.jumping };
    const over = make(o, next, move);
    return node(next, over < 0 && 'from' in move ? at.quiet + 1 : 0);
  };
  return bestMove<Node, Move>(
    { moves, play, worth, loud, over: (at) => at.still || !at.list.length, same: (before, after) => before.turn === after.turn },
    // Its own position has been seen, but the game goes on from it.
    { ...node(state, state.quiet), still: false }, { nodes, depth, noise }, rng,
  );
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 2],
  setup(o) {
    const net = netOf(o);
    const each = (net.at.length - net.empty) >> 1;
    const cells = net.at.map((_, point) => (point < each ? 2 : point < each + net.empty ? 0 : 1));
    const state: State = { o, cells, turn: 0, jumping: -1, taken: [0, 0], quiet: 0, seen: [], last: null, end: null };
    state.seen.push(keyOf(state));
    return state;
  },
  turn: (state) => (state.end ? [] : [state.turn]),
  moves: (state) => legal(state.o, state),
  play(state, seat, sent, ctx) {
    const list = legal(state.o, state);
    // From here on the move is the one from the list: what was sent may hold more than belongs in it.
    const move = list.find((one) => ('stop' in one ? 'stop' in sent && sent.stop === true : 'from' in sent && one.from === sent.from && one.to === sent.to));
    if (!move) {
      const forced = state.o.capture === 'forced';
      if (state.jumping >= 0) return refuse('chain', forced ? 'The soldier that jumped must jump on.' : 'The soldier that jumped goes on, or stops.');
      if (forced && list.some((one) => 'from' in one && overOf(netOf(state.o), one) >= 0)) return refuse('must', 'You must take when you can.');
      return refuse('move', 'A soldier steps to the next free point on a line, or jumps over an enemy on it.');
    }
    const on = state.jumping >= 0 ? state.last! : null;
    const over = make(state.o, state, move);
    if ('from' in move) {
      state.last = on ?? { seat, path: [move.from], took: [] };
      state.last.path.push(move.to);
      if (over >= 0) {
        state.last.took.push(over);
        state.taken[seat]!++;
        state.quiet = 0;
        state.seen = [];
      } else state.quiet++;
      ctx.note(over >= 0 ? 'capture' : 'stone', { from: move.from, to: move.to, over });
    } else ctx.note('stop', { at: state.last!.path.at(-1)! });
    if (state.jumping >= 0) return;
    state.seen.push(keyOf(state));
    state.end = endOf(state);
  },
  over: (state) => state.end,
  bot(state, { level, moves, rng }) {
    // A beginner now and then does the first thing that comes to mind.
    if (level === 1 && state.jumping < 0 && rng.chance(1, 4)) return rng.pick(moves!);
    // A grown-up now and then overlooks an exchange: else hard could hardly beat it on the small board, where careful play ends level.
    const slip = level === 2 && rng.chance(1, 12);
    return think(state.o, state, [120, 600, 30000][level - 1]!, [1, 3, 14][level - 1]!, slip ? 160 : [40, 25, 0][level - 1]!, rng);
  },
  pace: (state) => (state.jumping >= 0 ? 520 : 800),
  say: (state, _seat, move) => {
    if ('stop' in move) return '';
    const net = netOf(state.o);
    return `${nameOf(net, move.from)}${overOf(net, move) >= 0 ? ' × ' : '–'}${nameOf(net, move.to)}`;
  },
  undo: 'ask',
  draws: true,
  agrees: ({ cells, quiet }, seat) => {
    const lead = count(cells, seat) - count(cells, 1 - seat);
    return lead < 0 || (!lead && quiet >= QUIET >> 1);
  },
  clock: true,
});
