// Nim, and the games that are played like it: heaps to take from until nothing
// is left. The options say what lies on the table, how much may be taken, and
// whether the last one is good or bad to take.
import { choice, defineGame, flag, refuse, type Rng, type Values } from '../../kit/rules/index.ts';

const options = {
  heaps: choice('Heaps', [['3-4-5', '3 · 4 · 5'], ['1-3-5-7', '1 · 3 · 5 · 7'], ['5-8', '5 · 8'], ['21', '21'], ['1-11', '1 · 11'], ['chance', 'Surprise']], '3-4-5', 'How many lie in each heap or row at the start.'),
  from: choice('Take from', [['one', 'One heap'], ['both', 'One or both'], ['row', 'Rows of pins']], 'one', 'Both: the same number from each of two heaps. Pins: one, or two side by side.'),
  most: choice('At most', [[0, 'Any'], [2, '2'], [3, '3'], [4, '4']], 0, 'The most you may take from a heap in one turn.'),
  lose: flag('Last one loses', false, 'Whoever takes the last one loses.'),
};
type O = Values<typeof options>;

export interface Move {
  heap: number;
  take: number;
  /** As many from the other heap too. */
  both?: true;
  /** Pins: the place of the first one to fall. */
  at?: number;
}
export interface State {
  o: O;
  /** Every heap from the bottom up, or row from left to right: 1 is there, 0 has been taken. */
  heaps: (0 | 1)[][];
  turn: number;
  /** What the last move took: heap and place. */
  last: [number, number][];
}

const sizeOf = (heap: number[]): number => heap.reduce((sum, one) => sum + one, 0);

/** Unbroken stretches. A heap is one; a row falls apart into several, and each is then a game of its own. */
function stretches(heap: number[]): number[] {
  const out: number[] = [];
  heap.forEach((one, n) => {
    if (one && n && heap[n - 1]) out[out.length - 1]!++;
    else if (one) out.push(1);
  });
  return out;
}

function legal({ o, heaps }: State): Move[] {
  if (o.from === 'row') {
    return heaps.flatMap((row, heap) => row.flatMap((one, at): Move[] => (!one ? [] : row[at + 1] ? [{ heap, take: 1, at }, { heap, take: 2, at }] : [{ heap, take: 1, at }])));
  }
  const sizes = heaps.map(sizeOf);
  const up = (size: number) => Array.from({ length: Math.min(size, o.most || size) }, (_, n) => n + 1);
  return [
    ...sizes.flatMap((size, heap) => up(size).map((take): Move => ({ heap, take }))),
    ...(o.from === 'both' ? up(Math.min(...sizes)).map((take): Move => ({ heap: 0, take, both: true })) : []),
  ];
}
const same = (a: Move, b: Move) => a.heap === b.heap && a.take === b.take && a.both === b.both && a.at === b.at;

/** The places a move empties. */
function places({ heaps }: State, { heap, take, both, at }: Move): [number, number][] {
  return (both ? [0, 1] : [heap]).flatMap((n) => {
    const from = at ?? sizeOf(heaps[n]!) - take;
    return Array.from({ length: take }, (_, k): [number, number] => [n, from + k]);
  });
}
function without(state: State, move: Move): State['heaps'] {
  const heaps = state.heaps.map((heap) => [...heap]);
  for (const [heap, at] of places(state, move)) heaps[heap]![at] = 0;
  return heaps;
}

// ---------- the computer player ----------

/** What matters of a position: the stretches, the shortest first. */
const sizes = (heaps: number[][]): number[] => heaps.flatMap(stretches).sort((a, b) => a - b);

/** Everything one move can make of a position. */
function nexts(o: O, at: number[]): number[][] {
  const out: number[][] = [];
  const put = (n: number, ...left: number[]) => out.push([...at.slice(0, n), ...at.slice(n + 1), ...left].filter(Boolean).sort((a, b) => a - b));
  at.forEach((size, n) => {
    if (size === at[n - 1]) return;
    if (o.from === 'row') for (let take = 1; take <= Math.min(2, size); take++) for (let left = 0; left * 2 <= size - take; left++) put(n, left, size - take - left);
    else for (let take = 1; take <= Math.min(size, o.most || size); take++) put(n, size - take);
  });
  if (o.from === 'both' && at.length === 2) for (let take = 1; take <= Math.min(at[0]!, o.most || at[0]!); take++) out.push(at.map((size) => size - take).filter(Boolean));
  return out;
}

/** Tells of any position whether whoever is to move loses against perfect play. Every position it meets it keeps, so the whole game is soon known. */
export function solver(o: O): (at: number[]) => boolean {
  const known = new Map<string, boolean>();
  const lost = (at: number[]): boolean => {
    if (!at.length) return !o.lose;
    const key = at.join();
    let is = known.get(key);
    if (is === undefined) known.set(key, (is = nexts(o, at).every((next) => !lost(next))));
    return is;
  };
  return lost;
}

function think(state: State, moves: Move[], level: number, rng: Rng): Move {
  const left = sizes(state.heaps).reduce((sum, one) => sum + one, 0);
  // The end is easy to see through, the beginning is not.
  const sees = level === 3 || (level === 2 ? left <= 6 || rng.chance(1, 2) : left <= 2 || rng.chance(1, 8));
  if (!sees) return rng.pick(moves);
  const lost = solver(state.o);
  const after = moves.map((move) => ({ move, at: sizes(without(state, move)) }));
  const wins = after.filter(({ at }) => lost(at));
  if (wins.length) return rng.pick(wins).move;
  // Beaten, if the other side knows how. So leave it as few right answers as can be, in as long a game as can be.
  const right = after.map(({ move, at }) => {
    const next = nexts(state.o, at);
    return { move, worth: next.length ? ((next.filter(lost).length * 1000) / next.length | 0) + move.take : 9999 };
  });
  const least = Math.min(...right.map((one) => one.worth));
  return rng.pick(right.filter((one) => one.worth === least)).move;
}

// ---------- the game ----------

function lay(o: O, rng: Rng): number[] {
  if (o.heaps !== 'chance') return o.heaps.split('-').map(Number);
  // Never two alike: that would tell too much.
  const [least, many] = o.from === 'both' ? [3, 2] : [2, 3 + rng.below(2)];
  const from = Array.from({ length: o.from === 'both' ? 7 : 6 }, (_, n) => least + n);
  return rng.shuffle(from).slice(0, many).sort((a, b) => a - b);
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.from === 'both' && o.heaps !== 'chance' && o.heaps.split('-').length !== 2 ? 'Taking from both needs two heaps.'
    : o.from === 'row' && o.most ? 'From rows of pins you always take one or two.'
    // Whoever starts would take all of it, or all but one.
    : o.from === 'one' && o.heaps === '21' && !o.most ? 'One heap needs a limit on how many you take.'
    : null,
  seats: [2, 2],
  setup: (o, _seats, { rng }) => ({ o, heaps: lay(o, rng).map((size) => Array(size).fill(1)), turn: 0, last: [] }),
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    if (!legal(state).some((one) => same(one, move))) return refuse('take', state.o.from === 'row' ? 'Take one pin, or two side by side.' : 'You cannot take that many there.');
    const taken = places(state, move);
    state.heaps = without(state, move);
    state.last = taken;
    state.turn = 1 - seat;
    for (const [heap, at] of taken) ctx.note(state.o.from === 'row' ? 'topple' : 'take', { heap, at });
  },
  over(state) {
    if (state.heaps.some((heap) => sizeOf(heap))) return null;
    // The turn has passed on from whoever took the last one.
    return state.o.lose ? { winners: [state.turn], reason: 'The other side had to take the last one' } : { winners: [1 - state.turn], reason: 'Took the last one' };
  },
  bot: (state, { level, moves, rng }) => think(state, moves!, level, rng),
  say(state, _seat, move) {
    const after = without(state, move);
    if (state.o.from !== 'row') {
      const count = (heaps: number[][]) => (move.both ? [0, 1] : [move.heap]).map((n) => sizeOf(heaps[n]!)).join(' · ');
      return `${count(state.heaps)} → ${count(after)}`;
    }
    // Only the stretch it was in, and what that falls into.
    const row = state.heaps[move.heap]!;
    let [from, to] = [move.at!, move.at!];
    while (row[from - 1]) from--;
    while (row[to]) to++;
    return `${to - from} → ${stretches(after[move.heap]!.slice(from, to)).join(' · ') || '0'}`;
  },
  undo: 'ask',
  clock: true,
});
