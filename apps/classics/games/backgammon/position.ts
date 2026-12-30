// A position as two rows of numbers: how many checkers a side has on each step
// of its own way. My step s is the other side's step 25 - s. Rules and computer
// player both ask here what a roll allows: it is asked thousands of times.
import { BAR, HOME, OFF } from './board.ts';

export type Side = readonly number[];
export interface Hop {
  from: number;
  by: number;
}
export interface Play {
  mine: Side;
  theirs: Side;
  hops: Hop[];
}

export function sideOf(steps: readonly number[]): Side {
  const side = Array<number>(OFF + 1).fill(0);
  for (const step of steps) side[step]!++;
  return side;
}
/** The step of the checker that is furthest back. */
export function rearOf(side: Side): number {
  let step = 0;
  while (step < OFF && !side[step]) step++;
  return step;
}

function can(mine: Side, theirs: Side, rear: number, from: number, by: number): boolean {
  if (!mine[from] || (rear === BAR && from !== BAR)) return false;
  const to = from + by;
  if (to < OFF) return theirs[OFF - to]! < 2;
  return rear >= HOME && (to === OFF || from === rear);
}
/** Both sides after a hop that can be made. */
export function hop(mine: Side, theirs: Side, { from, by }: Hop): [Side, Side] {
  const next = mine.slice();
  const to = Math.min(OFF, from + by);
  next[from]!--;
  next[to]!++;
  if (to === OFF || !theirs[OFF - to]) return [next, theirs];
  const hit = theirs.slice();
  hit[OFF - to] = 0;
  hit[BAR]!++;
  return [next, hit];
}

/** With a double the order does not matter, so checkers are taken from the back: `least` is where to go on. */
const walk = (left: readonly number[]) => (left.length > 1 && left[0] !== left[1] ? left.map((by, n) => ({ by, rest: [left[1 - n]!], both: true })) : left.length ? [{ by: left[0]!, rest: left.slice(1), both: false }] : []);

/** How many of the numbers left can be played, one after another. */
export function reach(mine: Side, theirs: Side, left: readonly number[], least = 0): number {
  const rear = rearOf(mine);
  let most = 0;
  for (const { by, rest, both } of walk(left)) {
    for (let from = Math.max(rear, least); from < OFF; from++) {
      if (!can(mine, theirs, rear, from, by)) continue;
      const far = rest.length ? 1 + reach(...hop(mine, theirs, { from, by }), rest, both ? 0 : from) : 1;
      if (far === left.length) return far;
      if (far > most) most = far;
    }
  }
  return most;
}

/** Every position a roll can lead to, once each, with a way there. The rules on using both dice are kept. */
export function playsOf(mine: Side, theirs: Side, left: readonly number[]): Play[] {
  const found = new Map<string, Play>();
  let most = 0;
  const go = (mine: Side, theirs: Side, left: readonly number[], hops: Hop[], least: number): void => {
    const rear = rearOf(mine);
    let stuck = true;
    for (const { by, rest, both } of walk(left)) {
      for (let from = Math.max(rear, least); from < OFF; from++) {
        if (!can(mine, theirs, rear, from, by)) continue;
        stuck = false;
        const step = { from, by };
        go(...hop(mine, theirs, step), rest, [...hops, step], both ? 0 : from);
      }
    }
    if (!stuck || hops.length < most) return;
    if (hops.length > most) found.clear();
    most = hops.length;
    const key = String.fromCharCode(...mine, ...theirs);
    const same = found.get(key);
    // Either number may bear off the last checker that can go: the larger is the one that counts.
    if (!same || (most === 1 && hops[0]!.by > same.hops[0]!.by)) found.set(key, { mine, theirs, hops });
  };
  go(mine, theirs, left, [], 0);
  const all = [...found.values()];
  if (most !== 1 || left.length !== 2) return all;
  const large = Math.max(...all.map(({ hops }) => hops[0]!.by));
  return left[0] === left[1] ? all : all.filter(({ hops }) => hops[0]!.by === large);
}
