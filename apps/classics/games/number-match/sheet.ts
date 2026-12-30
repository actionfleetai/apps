// The digits on the sheet, and which of them can see each other. A digit looks
// along the line of writing, down its column and, if asked, corner to corner;
// struck digits are not in the way.
import { div, type Rng } from '../../kit/rules/index.ts';

/** Two digits, by where they stand: the first is always the one written first. */
export type Pair = readonly [number, number];

export const matches = (one: number, two: number): boolean => one === two || one + two === 10;

/** One step each way: along the writing, down, and both ways across the corner. */
const steps = (cols: number, diagonals: boolean): number[] => (diagonals ? [1, cols, cols + 1, cols - 1] : [1, cols]);
/** Whether the step after `at` leaves the side of the sheet. Along the writing it never does: the line runs on. */
const leaves = (at: number, way: number, cols: number): boolean => (way === 2 && at % cols === cols - 1) || (way === 3 && at % cols === 0);

/**
 * A sheet that is quick to play on, for thinking ahead. Every digit knows its
 * neighbour each way, so that striking one only joins the two beside it, and
 * all pairs are found once. `digits` has 0 where one is struck.
 */
export class Lines {
  digits: number[];
  left = 0;
  /** Pairs found so far. One is gone as soon as either digit is. */
  private found: number[] = [];
  private next: Int16Array[] = [];
  private back: Int16Array[] = [];

  constructor(digits: readonly number[], cols: number, diagonals: boolean) {
    this.digits = [...digits];
    this.left = digits.reduce((sum, digit) => sum + (digit ? 1 : 0), 0);
    steps(cols, diagonals).forEach((step, way) => {
      const next = new Int16Array(digits.length).fill(-1);
      const back = new Int16Array(digits.length).fill(-1);
      // From the end: what a struck digit passes on is known by then.
      for (let at = digits.length - 1; at >= 0; at--) {
        const on = leaves(at, way, cols) ? digits.length : at + step;
        next[at] = on >= digits.length ? -1 : digits[on] ? on : next[on]!;
        if (digits[at] && next[at]! >= 0) {
          back[next[at]!] = at;
          this.meet(at, next[at]!);
        }
      }
      this.next.push(next);
      this.back.push(back);
    });
  }
  copy(): Lines {
    const twin = Object.create(Lines.prototype) as Lines;
    twin.digits = [...this.digits];
    twin.left = this.left;
    twin.found = [...this.found];
    twin.next = this.next.map((one) => one.slice());
    twin.back = this.back.map((one) => one.slice());
    return twin;
  }
  private meet(one: number, two: number): void {
    if (matches(this.digits[one]!, this.digits[two]!)) this.found.push(one * 1024 + two);
  }
  /** Every pair that can be struck now, each once, from the top. */
  pairs(): Pair[] {
    this.found = [...new Set(this.found)].filter((pair) => this.digits[(pair / 1024) | 0] && this.digits[pair % 1024]).sort((a, b) => a - b);
    return this.found.map((pair) => [(pair / 1024) | 0, pair % 1024]);
  }
  /** Any pair that can be struck, or null. */
  any(rng: Rng): Pair | null {
    while (this.found.length) {
      const n = rng.below(this.found.length);
      const pair = this.found[n]!;
      const [one, two] = [(pair / 1024) | 0, pair % 1024];
      if (this.digits[one] && this.digits[two]) return [one, two];
      this.found[n] = this.found.at(-1)!;
      this.found.pop();
    }
    return null;
  }
  strike([one, two]: Pair): void {
    for (const at of [one, two]) {
      this.digits[at] = 0;
      this.left--;
      this.next.forEach((next, way) => {
        const back = this.back[way]!;
        const [before, after] = [back[at]!, next[at]!];
        if (before >= 0) next[before] = after;
        if (after >= 0) back[after] = before;
        if (before >= 0 && after >= 0) this.meet(before, after);
      });
    }
  }
}

/** The sheet with every digit that is left written once more below. */
export const rewritten = (digits: readonly number[]): number[] => [...digits, ...digits.filter((digit) => digit > 0)];

export interface Plan {
  /** The digits left in the end, and how many times they were written again to get there. */
  left: number;
  writes: number;
  /** What to strike before the first writing. */
  strikes: Pair[];
}
/** How hard to look: sheets played to where no pair is left for each writing, and how many of the best go on from there. */
export interface Effort {
  tries: number;
  keep: number;
}
/** Digits looked over for one writing at most: a long sheet is played fewer times, so that an answer never takes long. */
const MOST = 80_000;

/**
 * Looks for a way to clear the sheet with the fewest writings, by striking at
 * random many times over and going on from the sheets with the least left on
 * them. Gives the way to the fewest digits if none clears it.
 */
export function plan(digits: readonly number[], cols: number, diagonals: boolean, writes: number, longest: number, { tries, keep }: Effort, rng: Rng): Plan {
  let going: { digits: number[]; strikes: Pair[] | null }[] = [{ digits: [...digits], strikes: null }];
  let best: Plan | null = null;
  for (let n = 0; n <= writes && going.length; n++) {
    const ends = new Map<string, { digits: number[]; left: number; strikes: Pair[] }>();
    for (const from of going) {
      const fresh = new Lines(from.digits, cols, diagonals);
      for (let k = div(Math.min(tries, div(MOST, from.digits.length)), going.length); k >= 0; k--) {
        const lines = k ? fresh.copy() : fresh;
        const strikes: Pair[] = [];
        for (let pair = lines.any(rng); pair; pair = lines.any(rng)) {
          lines.strike(pair);
          if (!from.strikes) strikes.push(pair);
        }
        if (!best || lines.left < best.left) best = { left: lines.left, writes: n, strikes: from.strikes ?? strikes };
        if (!lines.left) return best;
        ends.set(lines.digits.join(''), { digits: lines.digits, left: lines.left, strikes: from.strikes ?? strikes });
      }
    }
    going = [...ends.values()].sort((a, b) => a.left - b.left).slice(0, keep)
      .filter((one) => one.digits.length + one.left <= longest)
      .map((one) => ({ digits: rewritten(one.digits), strikes: one.strikes }));
  }
  return best!;
}
