// What a turn looks like: which seed flies when, and what each pit counts meanwhile.
import type { State } from './rules.ts';
import { beat, flight, TAKING } from './sow.ts';

/** A place, and which of the seeds there it is. */
export type Lie = readonly [place: number, n: number];
export interface Hop {
  /** When it starts and how long it takes, in ms. */
  at: number;
  ms: number;
  from: Lie;
  to: Lie;
}
export interface Plan {
  hops: Map<number, Hop[]>;
  /** What is counted in each place, from a time on. */
  counts: { at: number; counts: number[] }[];
  sounds: { at: number; kind: string }[];
  /** When all is at rest. */
  ends: number;
}
export const STILL: Plan = { hops: new Map(), counts: [], sounds: [], ends: 0 };

/** Seeds heard closer together than this are only noise. */
const HEARD = 60;
const TAKEN = 420;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const liesOf = (at: number[][]) => new Map(at.flatMap((seeds, place) => seeds.map((seed, n): [number, Lie] => [seed, [place, n]])));

/** The same turn for someone who wants nothing to move: it is only heard, each kind of sound once. */
export const calm = ({ sounds }: Plan): Plan => ({ ...STILL, sounds: [...new Set(sounds.map(({ kind }) => kind))].map((kind, n) => ({ at: n * 150, kind })) });

/** From how the seeds lay to how they lie now. */
export function replay(before: number[][], { at: now, last }: Pick<State, 'at' | 'last'>): Plan {
  if (same(before, now)) return STILL;
  const at = before.map((seeds) => [...seeds]);
  const lies = liesOf(before);
  const plan: Plan = { hops: new Map(), counts: [], sounds: [], ends: 0 };
  // A seed counts where it lies until it leaves, also when the pit is lifted already.
  const changes: { at: number; place: number; by: number }[] = [];
  const lift = (seed: number): boolean => {
    const place = lies.get(seed)![0];
    if (!at[place]!.includes(seed)) return false;
    at[place] = [];
    return true;
  };
  const fly = (seed: number, to: number, time: number, ms: number) => {
    const spot = [to, at[to]!.push(seed) - 1] as const;
    plan.hops.set(seed, [...(plan.hops.get(seed) ?? []), { at: time, ms, from: lies.get(seed)!, to: spot }]);
    changes.push({ at: time, place: lies.get(seed)![0], by: -1 }, { at: time + ms, place: to, by: 1 });
    lies.set(seed, spot);
    plan.ends = time + ms;
  };
  const { drops, lifts, again, steps } = last ?? { drops: 0, lifts: 0, again: false, steps: [] };
  let time = 0;
  let heard = -HEARD;
  for (const { seeds, to } of steps.slice(0, drops)) {
    // Once a pit is lifted, the rest of its seeds are in the hand.
    if (lift(seeds[0]!)) time = plan.ends;
    fly(seeds[0]!, to, time, flight(lifts));
    if (plan.ends - heard >= HEARD) plan.sounds.push({ at: (heard = plan.ends), kind: 'stone' });
    time += beat(drops);
  }
  if (again) plan.sounds.push({ at: plan.ends + 60, kind: 'chime' });
  for (const { seeds, to } of steps.slice(drops)) {
    const start = plan.ends + TAKING - TAKEN;
    for (const seed of seeds) lift(seed);
    for (const seed of seeds) fly(seed, to, start, TAKEN);
    plan.sounds.push({ at: plan.ends - 60, kind: 'capture' });
  }
  if (same(at, now)) {
    const counts = before.map((seeds) => seeds.length);
    plan.counts.push({ at: 0, counts: [...counts] });
    for (const { at, place, by } of changes.sort((a, b) => a.at - b.at)) {
      counts[place]! += by;
      if (plan.counts.at(-1)!.at === at) plan.counts.at(-1)!.counts = [...counts];
      else plan.counts.push({ at, counts: [...counts] });
    }
    return plan;
  }
  // Taken back, swapped, or something was missed: all go straight to where they are now. A change
  // of sides goes pit by pit, or all the seeds would meet in one lump in the middle of the board.
  const old = liesOf(before);
  const pits = now.length / 2 - 1;
  const wait = last?.pit === -1 ? Math.trunc(200 / pits) : 0;
  const hops = [...liesOf(now)].filter(([seed, lie]) => !same(lie, old.get(seed))).map(([seed, to]): [number, Hop[]] => [seed, [{ at: (to[0] % pits) * wait, ms: 450, from: old.get(seed) ?? to, to }]]);
  return { hops: new Map(hops), counts: [], sounds: [], ends: 450 + (pits - 1) * wait };
}
