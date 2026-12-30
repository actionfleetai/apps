// The sowing games: kalah, oware and a relay game like the congkak of Malaysia. One
// turn of sowing is in sow.ts; here is whose turn it is, and how a game ends.
import { bestMove, choice, defineGame, flag, range, refuse, WIN, type TwoSided, type Values } from '../../kit/rules/index.ts';
import { lasts, legal, rowOf, sow, storeOf } from './sow.ts';

const options = {
  game: choice('Game', [['kalah', 'Kalah'], ['oware', 'Oware'], ['relay', 'Relay']], 'kalah', 'Kalah: sow round to your store. Oware: take twos and threes. Relay: go on from every pit that is not empty.'),
  pits: choice('Pits', [[4, '4'], [6, '6'], [7, '7'], [9, '9']], 6, 'On each side.'),
  seeds: range('Seeds', 3, 7, 4, 'In each pit at the start.'),
  capture: flag('Captures', true, 'Off: seeds are won only by sowing them into your store.'),
  slam: choice('Grand slam', [['none', 'Takes nothing'], ['take', 'Takes all']], 'none', 'Oware: what a move does that would take every seed of the other side.'),
  again: choice('Go again', [['yes', 'Yes'], ['later', 'Not in the first turn'], ['no', 'No']], 'yes', 'Whether you play again when your last seed falls in your own store.'),
  swap: flag('Swap sides', false, 'The second player may change sides after the first turn, so that a strong start is no gift.'),
};
type O = Values<typeof options>;

export type Move = { pit: number } | { swap: true };
/** Seeds that go somewhere together: one, as it is sown, or all that are taken. */
export interface Step {
  seeds: number[];
  to: number;
}
export interface Last {
  seat: number;
  /** The pit sown, or -1 for a change of sides. */
  pit: number;
  /** Where the last seed fell, or -1. */
  end: number;
  drops: number;
  /** Pits lifted on the way: more than one in a relay. */
  lifts: number;
  again: boolean;
  /** Seeds taken from the other side's sowing, not those swept up at the end. */
  took: number;
  /** All that moved, in order. */
  steps: Step[];
}
export interface State {
  o: O;
  /** The seeds in each place, by number, the oldest first. Places are as in sow.ts. */
  at: number[][];
  turn: number;
  last: Last | null;
  /** The second player has not played yet, and may still swap. */
  fresh: boolean;
  /** Oware: every position since the last capture. */
  seen: string[];
  /** Why it ended, or ''. */
  end: string;
}

/** Oware can go round for ever with a few seeds. */
const QUIET = 100;

/** Whether a last seed in the store plays again now. `first`: this is the first turn of the game. */
const goesOn = (o: O, first: boolean): boolean => o.again === 'yes' || (o.again === 'later' && !first);

const count = (state: State): number[] => state.at.map((seeds) => seeds.length);

function movesOf(state: State): Move[] {
  const pits: Move[] = legal(state.o, count(state), state.turn).map((pit) => ({ pit }));
  return state.o.swap && state.fresh && state.turn === 1 ? [...pits, { swap: true }] : pits;
}

/** Moves the seeds themselves the way `sow` moved their counts. */
function carry(state: State, seat: number, pit: number, path: number[], takes: number[]): Step[] {
  const steps: Step[] = [];
  let hand: number[] = [];
  let place = pit;
  for (const to of path) {
    if (!hand.length) hand = state.at[place]!.splice(0);
    const seed = hand.shift()!;
    state.at[to]!.push(seed);
    steps.push({ seeds: [seed], to });
    place = to;
  }
  if (takes.length) steps.push(gather(state, takes, storeOf(state.o, seat)));
  return steps;
}
function gather(state: State, from: number[], to: number): Step {
  const seeds = from.flatMap((pit) => state.at[pit]!.splice(0));
  state.at[to]!.push(...seeds);
  return { seeds, to };
}

/** Whether it is over now, and why. */
function ending(state: State): { why: string; sweep: boolean } | null {
  const { o } = state;
  const at = count(state);
  const all = 2 * o.pits * o.seeds;
  if (o.game !== 'oware') return rowOf(o, at, 0) && rowOf(o, at, 1) ? null : { why: 'One side has no seeds left', sweep: true };
  if (at.slice(-2).some((seeds) => 2 * seeds > all)) return { why: 'More than half the seeds taken', sweep: false };
  if (!legal(o, at, state.turn).length) return { why: rowOf(o, at, state.turn) ? 'The other side cannot be given seeds' : 'One side has no seeds left', sweep: true };
  if (state.seen.includes(position(state))) return { why: 'The same position came again', sweep: true };
  return state.seen.length >= QUIET ? { why: `No capture in ${QUIET} moves`, sweep: true } : null;
}
const position = (state: State): string => `${state.turn}:${count(state).join(' ')}`;

// ---------- the computer player ----------

interface Thought {
  at: number[];
  turn: number;
  over: boolean;
  /** Nobody has played yet. */
  first: boolean;
}
const LEVELS = [
  { nodes: 200, depth: 1, noise: 60 },
  { nodes: 1500, depth: 3, noise: 12 },
  // A little luck, far less than the 20 a stored seed is worth: or it would lose to the same line every time.
  { nodes: 400_000, depth: 40, noise: 5 },
] as const;

const thinking = (o: O): TwoSided<Thought, number> => {
  const half = o.pits * o.seeds;
  return {
    // The pits nearest the store first: they give the extra turns.
    moves: ({ at, turn }) => legal(o, at, turn).reverse(),
    play({ at, turn, first }, pit) {
      const now = [...at];
      const { home } = sow(o, now, turn, pit);
      const to = home && goesOn(o, first) ? turn : 1 - turn;
      const [mine, theirs] = [now[storeOf(o, 0)]!, now[storeOf(o, 1)]!];
      const stuck = o.game === 'oware' ? !legal(o, now, to).length : !rowOf(o, now, 0) || !rowOf(o, now, 1);
      if (stuck) for (const seat of [0, 1]) now[storeOf(o, seat)]! += rowOf(o, now, seat);
      return { at: now, turn: to, first: false, over: stuck || mine > half || theirs > half };
    },
    worth({ at, turn, over }) {
      const lead = at[storeOf(o, turn)]! - at[storeOf(o, 1 - turn)]!;
      if (over) return lead > 0 ? WIN + 100 * lead : lead < 0 ? 100 * lead - WIN : 0;
      // What still lies on your own side is half yours; in oware it is also what can be taken.
      return 20 * lead + (o.game === 'oware' ? 1 : 4) * (rowOf(o, at, turn) - rowOf(o, at, 1 - turn)) + legal(o, at, turn).length;
    },
    over: (state) => state.over,
    same: (before, after) => before.turn === after.turn,
  };
};

const SWAP_DEPTH = 5;
/** How good a position is for whoever is to move, a few moves ahead. */
function outlook(mind: TwoSided<Thought, number>, state: Thought, depth: number, alpha: number, beta: number): number {
  if (!depth || state.over) return mind.worth(state);
  let best = -Infinity;
  for (const pit of mind.moves(state)) {
    const next = mind.play(state, pit);
    const worth = next.turn === state.turn ? outlook(mind, next, depth - 1, Math.max(alpha, best), beta) : -outlook(mind, next, depth - 1, -beta, -Math.max(alpha, best));
    best = Math.max(best, worth);
    if (best >= beta) break;
  }
  return best;
}
/** The first turn when the other side may swap: the more even it leaves the board, the better. */
function evenly(mind: TwoSided<Thought, number>, state: Thought, depth: number): { pit: number; worth: number } {
  let best = { pit: -1, worth: -Infinity };
  for (const pit of mind.moves(state)) {
    const next = mind.play(state, pit);
    const goes = next.turn === state.turn && !next.over;
    const worth = goes && depth ? evenly(mind, next, depth - 1).worth : -Math.abs(outlook(mind, next, 3, -Infinity, Infinity));
    if (worth > best.worth) best = { pit, worth };
  }
  return best;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) => (o.game === 'oware' && !o.capture ? 'Oware is won by captures alone: leave them on.' : null),
  seats: [2, 2],
  setup(o) {
    const at = Array.from({ length: 2 * o.pits + 2 }, (_, pit) => (pit < 2 * o.pits ? Array.from({ length: o.seeds }, (_, k) => pit * o.seeds + k) : []));
    return { o, at, turn: 0, last: null, fresh: true, seen: [], end: '' };
  },
  turn: (state) => [state.turn],
  moves: movesOf,
  play(state, seat, move, ctx) {
    const { o } = state;
    if ('swap' in move) {
      if (move.swap !== true || !o.swap || !state.fresh || seat !== 1) return refuse('swap', 'Sides can only be changed after the first turn.');
      const { pits } = o;
      // The board is turned round: each player now has what was the other's.
      state.at = state.at.map((_, place) => state.at[place < 2 * pits ? (place + pits) % (2 * pits) : 4 * pits + 1 - place]!);
      state.fresh = false;
      state.turn = 0;
      state.last = { seat, pit: -1, end: -1, drops: 0, lifts: 0, again: false, took: 0, steps: [] };
      ctx.note('slide');
      return;
    }
    const { pit } = move;
    const before = count(state);
    if (!Number.isInteger(pit) || pit < seat * o.pits || pit >= (seat + 1) * o.pits) return refuse('pit', 'Sow from a pit on your own side.');
    if (!before[pit]) return refuse('empty', 'That pit is empty.');
    if (!legal(o, before, seat).includes(pit)) return refuse('feed', 'The other side has no seeds: play a pit that gives it some.');

    const path: number[] = [];
    const { end, takes, took, lifts, home } = sow(o, [...before], seat, pit, path);
    const again = home && goesOn(o, state.last === null);
    state.last = { seat, pit, end, drops: path.length, lifts, again, took, steps: carry(state, seat, pit, path, takes) };
    ctx.note('sow', { pit, end });
    if (takes.length) ctx.note('taken', { from: takes, seeds: took });
    if (seat === 1) state.fresh = false;
    if (!again) state.turn = 1 - seat;

    if (takes.length) state.seen = [];
    const over = ending(state);
    if (o.game === 'oware') state.seen.push(position(state));
    if (!over) return;
    state.end = over.why;
    state.last.again = false;
    if (!over.sweep) return;
    for (const side of [0, 1]) {
      const left = Array.from({ length: o.pits }, (_, k) => side * o.pits + k).filter((one) => state.at[one]!.length);
      if (left.length) state.last.steps.push(gather(state, left, storeOf(o, side)));
    }
  },
  over(state) {
    if (!state.end) return null;
    const scores = count(state).slice(-2);
    const lead = scores[0]! - scores[1]!;
    return { winners: lead > 0 ? [0] : lead < 0 ? [1] : [], reason: state.end, scores };
  },
  bot(state, { seat, level, rng }) {
    const { o } = state;
    const start: Thought = { at: count(state), turn: seat, over: false, first: state.last === null };
    if (level === 1 && rng.chance(1, 4)) return { pit: rng.pick(legal(o, start.at, seat)) };
    const mind = thinking(o);
    if (level > 1 && o.swap && state.fresh && seat === 0) return { pit: evenly(mind, start, 2).pit };
    const pit = bestMove(mind, start, LEVELS[level - 1]!, rng);
    if (pit === null) return null;
    if (level > 1 && o.swap && state.fresh && seat === 1) {
      // After a swap the other player has this same choice of moves. Whoever would lose by it is glad to give it away.
      if (outlook(mind, start, SWAP_DEPTH, -Infinity, Infinity) < 0) return { swap: true };
    }
    return { pit };
  },
  pace: ({ last }) => 650 + (last ? lasts(last.drops, last.lifts, last.steps.length - last.drops) : 0),
  say(state, seat, move) {
    if ('swap' in move) return 'Swap';
    const { home, took } = sow(state.o, count(state), seat, move.pit);
    return `${(move.pit % state.o.pits) + 1}${home && goesOn(state.o, state.last === null) ? '+' : took ? ` ×${took}` : ''}`;
  },
  undo: 'ask',
  clock: true,
});
