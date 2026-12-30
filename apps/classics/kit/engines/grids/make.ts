// What makers of puzzles share, whatever is drawn on the grid.
import type { Rng } from '../../rules/random.ts';

/**
 * Takes clues away, one after another in the order given, for as long as the
 * puzzle `holds` without them, down to `least`. Shuffle them first; put first
 * those that you would like least to keep. What holds has to hold with more
 * clues, too: then several can go at a time, and it comes to the same.
 */
export function thin<T>(clues: readonly T[], holds: (left: T[]) => boolean, least = 0): T[] {
  let left = [...clues];
  for (let at = 0, n = 1; at < clues.length && left.length > least; ) {
    n = Math.min(n, left.length - least);
    const go = clues.slice(at, at + n);
    const fewer = left.filter((one) => !go.includes(one));
    if (holds(fewer)) {
      left = fewer;
      at += n;
      n *= 2;
    } else if (n > 1) n >>= 1;
    else at++;
  }
  return left;
}

/**
 * Makes puzzles until one is good: `score` 0 is good. After `tries` the one with
 * the lowest score is taken. `make` may give null for one that came to nothing.
 */
export function until<T>(tries: number, make: () => T | null, score: (one: T) => number): T {
  let best: T | null = null;
  let least = Infinity;
  for (let n = 0; least > 0 && (n < tries || (best === null && n < 1000)); n++) {
    const one = make();
    if (one === null) continue;
    const now = score(one);
    if (now < least) [best, least] = [one, now];
  }
  if (best === null) throw new Error('until: no puzzle came of it');
  return best;
}

/** Kept so far for taking back: more than this many numbers, and the oldest go. */
const MOST_PAST = 900;
/** Notes down what a change is about to change, as numbers in whatever order the game likes. Take back with `past.pop()`. */
export function remember(past: number[][], change: number[]): void {
  past.push(change);
  let sum = past.reduce((n, one) => n + one.length, 0);
  while (sum > MOST_PAST && past.length > 1) sum -= past.shift()!.length;
}
