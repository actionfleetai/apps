// The computer player. A box has at most 4,096 states, and from each the dice
// can fall in 27 ways, so the best play is counted, not guessed.
import type { Rng } from '../../kit/rules/index.ts';
import { share, throwsOf } from '../../kit/engines/dice/chance.ts';
import { everyDie, type Mask } from '../../kit/engines/dice/rules.ts';
import { diceFor, fitting, numbersOf, pointsOf, type Move, type O, type State } from './rules.ts';

/** What a certain win is worth. Points are counted in thousandths, so that rounding is small. */
const CERTAIN = 1_000_000_000;

/** For one die and for two: the ways of each throw, and what fits it. */
type Throws = { ways: number; fits: Mask[] }[][];
const throwsWith = (o: O): Throws => [1, 2].map((n) => throwsOf(n).map(({ dice, ways }) => ({ ways, fits: fitting(o, dice) })));

export interface Plan {
  /** For every set of open flaps, before a roll: what it is worth with the best play from there. */
  worth: number[];
  /** What rolling `dice` with these flaps open is worth. */
  rolling(open: Mask, dice: number): number;
}
/** The best play from `from` on, when `end` says what it is worth to stop with these flaps open. */
export function planFor(o: O, end: (open: Mask) => number, from = everyDie(o.flaps)): Plan {
  const throws = throwsWith(o);
  const worth: number[] = [end(0)];
  const rolling = (open: Mask, dice: number) => {
    const stuck = end(open);
    let all = 0;
    for (const { ways, fits } of throws[dice - 1]!) {
      let best = -Infinity;
      for (const flaps of fits) if ((flaps & open) === flaps && worth[open ^ flaps]! > best) best = worth[open ^ flaps]!;
      all += ways * (best === -Infinity ? stuck : best);
    }
    return share(all, 6 ** dice);
  };
  // Shutting a flap always leads to a smaller number, which is counted already.
  for (let open = 1; open <= from; open++) worth.push((open & from) === open ? Math.max(...diceFor(o, open).map((dice) => rolling(open, dice))) : 0);
  return { worth, rolling };
}

/** Digits read as one number are large enough as they are. */
const scaled = (o: O, points: number) => (o.score === 'digits' ? points : points * 1000);
/** Remembers what `count` makes of the options that change how a turn goes. */
function once<T>(count: (o: O) => T): (o: O) => T {
  const kept = new Map<string, T>();
  return (o) => {
    const key = [o.flaps, o.one, o.match, o.score, o.shut].join();
    let made = kept.get(key);
    if (made === undefined) kept.set(key, (made = count(o)));
    return made;
  };
}
/** What each set of open flaps counts. */
const pointsIn = once((o) => Array.from({ length: everyDie(o.flaps) + 1 }, (_, open) => pointsOf(o, open)));
/** The play that leaves the fewest points on average. */
export const fewest = once((o) => {
  const points = pointsIn(o);
  return planFor(o, (open) => -scaled(o, points[open]!));
});

/** How likely a turn is to end on each number of points, out of CERTAIN, the fewest points first. A shut box that wins at once is no ending. */
const endings = once((o): [points: number, chance: number][] => {
  const points = pointsIn(o);
  const { worth, rolling } = fewest(o);
  const throws = throwsWith(o);
  const full = everyDie(o.flaps);
  const mass: number[] = Array(full + 1).fill(0);
  const by = new Map<number, number>();
  mass[full] = CERTAIN;
  for (let open = full; open > 0; open--) {
    if (!mass[open]) continue;
    const [dice] = diceFor(o, open).sort((a, b) => rolling(open, b) - rolling(open, a));
    for (const { ways, fits } of throws[dice! - 1]!) {
      const part = share(mass[open]! * ways, 6 ** dice!);
      const able = fits.filter((flaps) => (flaps & open) === flaps);
      if (able.length) mass[able.reduce((a, b) => (worth[open ^ b]! > worth[open ^ a]! ? b : a)) ^ open]! += part;
      else by.set(points[open]!, (by.get(points[open]!) ?? 0) + part);
    }
  }
  if (o.shut === 'zero') by.set(0, mass[0]!);
  return [...by].sort(([a], [b]) => a - b);
});

/** What it is worth to stop with these flaps open, when all that counts is to win. A shared win is worth half. */
function winning({ o, turns }: State, seat: number): (open: Mask) => number {
  const { scores } = turns;
  const last = endings(o);
  // For each ending of someone still to play, the chance of it or of fewer points.
  let all = 0;
  const upTo = last.map(([, chance]) => (all += chance));
  /** The chance that a turn brings more than `points`, and half of that of the same. */
  const more = (points: number) => {
    let low = 0;
    let high = last.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (last[middle]![0] < points) low = middle + 1;
      else high = middle;
    }
    const same = last[low]?.[0] === points ? last[low]![1] : 0;
    return Math.max(0, all - (low ? upTo[low - 1]! : 0) - share(same, 2));
  };
  const known = new Map<number, number>();
  const chanceWith = (points: number) => {
    const mine = scores[seat]! + points;
    let chance = CERTAIN;
    for (const [n, score] of scores.entries()) {
      if (n < seat) chance = mine < score ? chance : mine === score ? share(chance, 2) : 0;
      else if (n > seat) chance = share(share(chance, 1000) * more(mine - score), CERTAIN / 1000);
    }
    known.set(points, chance);
    return chance;
  };
  const points = pointsIn(o);
  return (open) => (!open && o.shut === 'wins' ? CERTAIN : (known.get(points[open]!) ?? chanceWith(points[open]!)));
}

/** What the hard player goes by. */
function planOf(state: State, seat: number): Plan {
  const { o, turns } = state;
  if (turns.scores.length > 1 && turns.round === o.rounds) return planFor(o, winning(state, seat), state.open);
  if (o.shut === 'zero') return fewest(o);
  const points = pointsIn(o);
  // There is more to come. A shut box is as good as two usual turns less.
  const bonus = -2 * fewest(o).worth[everyDie(o.flaps)]!;
  return planFor(o, (open) => (open ? -scaled(o, points[open]!) : bonus), state.open);
}

export function think(state: State, seat: number, level: 1 | 2 | 3, rng: Rng, moves: Move[]): Move {
  if (moves.length === 1) return moves[0]!;
  if (level === 1) return rng.pick(moves);
  if (level === 2) {
    // As most people play: the highest flap that fits, and one die as soon as it is allowed.
    return moves.reduce((a, b) => ('shut' in a && 'shut' in b ? (b.shut > a.shut ? b : a) : 'roll' in b && b.roll === 1 ? b : a));
  }
  const plan = planOf(state, seat);
  // Once the game cannot be won or lost any more, the fewest points still look best.
  const then = fewest(state.o);
  const value = (by: Plan, move: Move) => ('shut' in move ? by.worth[state.open ^ move.shut]! : by.rolling(state.open, 'roll' in move ? move.roll : 2));
  return moves.reduce((a, b) => {
    const more = value(plan, b) - value(plan, a);
    return more > 0 || (more === 0 && value(then, b) > value(then, a)) ? b : a;
  });
}
