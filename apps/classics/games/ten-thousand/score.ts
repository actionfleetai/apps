// What dice score: ones, fives, three or more alike, one to six, three pairs.
import { counts, hasRun, sum } from '../../kit/engines/dice/rules.ts';
import type { O } from './rules.ts';

export type Scoring = Pick<O, 'kinds' | 'straight' | 'pairs'>;
/** Dice that score together: which faces, and what for. */
export interface Group {
  faces: number[];
  points: number;
}

/** 1250 as "1,250". */
export const inWords = (points: number): string => String(points).replace(/\B(?=(\d{3})+$)/g, ',');

const single = (face: number): number => (face === 1 ? 100 : face === 5 ? 50 : 0);
/** What `n` of a face are worth as one group, or 0. */
function group({ kinds }: Scoring, face: number, n: number): number {
  if (n < 3) return n === 1 ? single(face) : 0;
  const three = face === 1 ? 1000 : face * 100;
  if (n === 3) return three;
  return kinds === 'double' ? three << (n - 3) : kinds === 'fixed' ? (n - 3) * 1000 : 0;
}
/**
 * The best way to score `n` dice of one face, every one of them, as the sizes
 * of its groups; null if some are left over. Four ones at the fixed 1,000 are
 * better as three and one.
 */
function split(o: Scoring, face: number, n: number): { sizes: number[]; points: number } | null {
  if (!n) return { sizes: [], points: 0 };
  let best: { sizes: number[]; points: number } | null = null;
  for (let size = n; size > 0; size--) {
    const points = group(o, face, size);
    const rest = points ? split(o, face, n - size) : null;
    if (rest && (!best || points + rest.points > best.points)) best = { sizes: [size, ...rest.sizes], points: points + rest.points };
  }
  return best;
}

/** How a set of dice scores best, with every die in a group; null if one of them does not score. */
export function groupsOf(o: Scoring, dice: readonly number[]): Group[] | null {
  if (!dice.length) return null;
  const of = counts(dice);
  let out: Group[] | null = [];
  let points = 0;
  for (let face = 1; face <= 6 && out; face++) {
    const best = split(o, face, of[face]!);
    if (!best) out = null;
    else {
      out.push(...best.sizes.map((size) => ({ faces: Array<number>(size).fill(face), points: group(o, face, size) })));
      points += best.points;
    }
  }
  if (dice.length < 6) return out;
  const whole = hasRun(dice, 1, 6) ? o.straight : of.every((n) => n % 2 === 0) ? o.pairs : 0;
  return whole > (out ? points : 0) ? [{ faces: [...dice].sort(), points: whole }] : out;
}
/** What a set of dice is worth, set aside together: 0 if one of them does not score. */
export const valueOf = (o: Scoring, dice: readonly number[]): number => sum((groupsOf(o, dice) ?? []).map((one) => one.points));

/** Everything that scores in a throw, at its best; the other dice are left out. */
export function scoringIn(o: Scoring, dice: readonly number[]): Group[] {
  const of = counts(dice);
  const parts = [1, 2, 3, 4, 5, 6].flatMap((face) => {
    let n = of[face]!;
    while (n && !split(o, face, n)) n--;
    return n ? groupsOf(o, Array<number>(n).fill(face))! : [];
  });
  // Four ones alone are worth more than with a pair, as three pairs.
  return valueOf(o, dice) >= sum(parts.map((one) => one.points)) ? (groupsOf(o, dice) ?? []) : parts;
}
