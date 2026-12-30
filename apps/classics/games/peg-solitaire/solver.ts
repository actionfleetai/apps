// Finds a way down to one peg. Every jump takes one peg off, so all positions
// after the same number of jumps have as many pegs: the search goes from one
// such level to the next and keeps the most promising of each. When nothing had
// to be left out it has seen everything, and knows what cannot be done.
import { div } from '../../kit/rules/index.ts';
import { apart, outward, type Shape } from './boards.ts';

export interface Found {
  /** The jumps of the best way found, by their number in `shape.jumps`. */
  path: number[];
  /** Pegs left at the end of it. */
  left: number;
  /** It ends as asked: one peg, in the goal if there is one. */
  solved: boolean;
  /** Every position was seen: there is nothing better. */
  sure: boolean;
}

// A position is two whole numbers, a bit for each hole: 32 are too few.
const low = (hole: number): number => (hole < 32 ? 1 << hole : 0);
const high = (hole: number): number => (hole < 32 ? 0 : 1 << (hole - 32));

/** How much each peg is in the way: far from the middle, or hard to jump over. */
function burden(shape: Shape, goal: number): number[] {
  const n = shape.holes.length;
  const over = Array<number>(n).fill(0);
  const out = Array<number>(n).fill(0);
  for (const [from, mid] of shape.jumps) {
    over[mid]!++;
    out[from]!++;
  }
  return shape.holes.map(([x, y], hole) => {
    const far = goal < 0 ? outward(shape, hole) : 4 * apart(shape, x - shape.holes[goal]![0], y - shape.holes[goal]![1]);
    return far + (over[hole] ? 0 : 16) + div(32, Math.max(1, over[hole]! + out[hole]!));
  });
}

interface Level {
  lows: number[];
  highs: number[];
  cost: number[];
  /** Where in the level before it came from, and by which jump. */
  back: number[];
  jump: number[];
}
const blank = (): Level => ({ lows: [], highs: [], cost: [], back: [], jump: [] });

/** `width` is how many positions of each level it goes on from. */
export function solve(shape: Shape, filled: readonly boolean[], goal: number, width: number): Found {
  const { jumps } = shape;
  const weight = burden(shape, goal);
  const wantLow = jumps.map(([from, mid]) => low(from) | low(mid));
  const wantHigh = jumps.map(([from, mid]) => high(from) | high(mid));
  const allLow = jumps.map(([from, mid, to]) => low(from) | low(mid) | low(to));
  const allHigh = jumps.map(([from, mid, to]) => high(from) | high(mid) | high(to));
  const gain = jumps.map(([from, mid, to]) => weight[to]! - weight[from]! - weight[mid]!);
  const start = blank();
  start.lows.push(filled.reduce((sum, on, hole) => (on ? sum | low(hole) : sum), 0));
  start.highs.push(filled.reduce((sum, on, hole) => (on ? sum | high(hole) : sum), 0));
  start.cost.push(filled.reduce((sum, on, hole) => (on ? sum + weight[hole]! : sum), 0));
  const levels = [start];
  let pegs = filled.filter(Boolean).length;
  let sure = true;

  for (;;) {
    const at = levels.at(-1)!;
    const next = blank();
    // A table of the positions met on this level, so that each counts once. It is never full:
    // a jump and its way back cannot both be open, so half of all jumps at most are.
    const size = 1 << (32 - Math.clz32((at.lows.length * jumps.length) >> 1));
    const met = new Int32Array(size);
    for (let n = 0; n < at.lows.length; n++) {
      const a = at.lows[n]!, b = at.highs[n]!;
      for (let k = 0; k < jumps.length; k++) {
        if ((a & allLow[k]!) !== wantLow[k] || (b & allHigh[k]!) !== wantHigh[k]) continue;
        const c = a ^ allLow[k]!, d = b ^ allHigh[k]!;
        let slot = Math.imul(c ^ Math.imul(d, 0x9e3779b1), 0x85ebca6b);
        slot = (slot ^ (slot >>> 15)) & (size - 1);
        while (met[slot] && (next.lows[met[slot]! - 1] !== c || next.highs[met[slot]! - 1] !== d)) slot = (slot + 1) & (size - 1);
        if (met[slot]) continue;
        next.lows.push(c);
        next.highs.push(d);
        next.cost.push(at.cost[n]! + gain[k]!);
        next.back.push(n);
        next.jump.push(k);
        met[slot] = next.lows.length;
      }
    }
    if (!next.lows.length) break;
    pegs--;
    if (next.lows.length > width) {
      sure = false;
      levels.push(best(next, width));
    } else levels.push(next);
  }

  const last = levels.at(-1)!;
  const end = goal < 0 ? 0 : last.lows.findIndex((a, n) => a === low(goal) && last.highs[n] === high(goal));
  const path: number[] = [];
  for (let level = levels.length - 1, n = Math.max(0, end); level > 0; level--) {
    path.unshift(levels[level]!.jump[n]!);
    n = levels[level]!.back[n]!;
  }
  return { path, left: pegs, solved: pegs === 1 && end >= 0, sure };
}

/**
 * The lightest of a level, about `width` of them. Those as heavy as the first
 * that does not fit all go: what is kept then never depends on the order they
 * were met in, and a way found once is found again after its first jump.
 */
function best(level: Level, width: number): Level {
  const least = level.cost.reduce((a, b) => Math.min(a, b));
  const heaps: number[] = [];
  for (const cost of level.cost) heaps[cost - least] = (heaps[cost - least] ?? 0) + 1;
  let most = 0;
  for (let sum = heaps[0]!; most < heaps.length; sum += heaps[++most] ?? 0) if (sum > width) break;
  const keep = Math.max(1, most);
  const out = blank();
  for (let n = 0; n < level.lows.length; n++) {
    if (level.cost[n]! - least >= keep) continue;
    for (const name of ['lows', 'highs', 'cost', 'back', 'jump'] as const) out[name].push(level[name][n]!);
  }
  return out;
}
