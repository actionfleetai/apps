// What dice are likely to do, for computer players. Everything is counted, not
// tried: the numbers are exact but for rounding down at each step. What a
// game counts in should be large (thousandths of a point), so that this is small.

/** `a / b`, rounded down. `div` is for 32 bits, and sums over every throw are larger. */
export const share = (a: number, b: number): number => Math.floor(a / b);

interface Sets {
  /** Every set of 0 to n dice, whatever their order, the smaller first: the dice, lowest first. */
  dice: number[][];
  /** For each set, the six sets it becomes with one more die; none for full ones. */
  more: number[][];
  /** For each set, those it can be with one die less. */
  less: number[][];
  /** In how many ways a throw gives it. */
  ways: number[];
  at: Map<string, number>;
  /** Where the full sets begin. */
  full: number;
}
const made = new Map<number, Sets>();
/** All sets of up to `n` dice: 462 for five, 924 for six. */
function setsOf(n: number): Sets {
  const known = made.get(n);
  if (known) return known;
  const sets: Sets = { dice: [[]], more: [], less: [[]], ways: [1], at: new Map([['', 0]]), full: 0 };
  for (let i = 0; i < sets.dice.length; i++) {
    const dice = sets.dice[i]!;
    if (dice.length === n) {
      sets.full ||= i;
      sets.more.push([]);
      continue;
    }
    sets.more.push([1, 2, 3, 4, 5, 6].map((face) => {
      const next = [...dice, face].sort((a, b) => a - b);
      const key = next.join('');
      let at = sets.at.get(key);
      if (at === undefined) {
        at = sets.dice.push(next) - 1;
        sets.at.set(key, at);
        sets.less.push([]);
        sets.ways.push(0);
      }
      sets.less[at]!.push(i);
      sets.ways[at]! += sets.ways[i]!;
      return at;
    }));
  }
  made.set(n, sets);
  return sets;
}

/** Every throw of `n` dice, whatever their order, with in how many of the 6ⁿ ways it comes. */
export function throwsOf(n: number): { dice: readonly number[]; ways: number }[] {
  const { dice, ways, full } = setsOf(n);
  return dice.slice(full).map((one, k) => ({ dice: one, ways: ways[full + k]! }));
}

/** What a throw of `n` dice is worth on average. */
export function average(n: number, worth: (dice: readonly number[]) => number): number {
  let all = 0;
  for (const { dice, ways } of throwsOf(n)) all += ways * worth(dice);
  return share(all, 6 ** n);
}

/**
 * The best dice to keep, with `left` rolls to come and the best play after
 * each, when `worth` says what the dice are worth once rolling stops. A mask of
 * every die means: stop now. No dice at all asks what a turn of `count` dice
 * is worth before its first roll, which `left` then includes.
 */
export function bestKeep(dice: readonly number[], left: number, worth: (dice: readonly number[]) => number, count = dice.length): { keep: number; worth: number } {
  const sets = setsOf(count);
  const { full, more, less } = sets;
  const size = sets.dice.length;
  // What it comes to, to hold just these and roll the rest.
  const hold: number[] = Array(size).fill(0);
  // The best of holding any of these.
  const best: number[] = Array(size).fill(0);
  for (let i = full; i < size; i++) best[i] = worth(sets.dice[i]!);
  const stop = best.slice(full);
  const rolling = () => {
    for (let i = full - 1; i >= 0; i--) {
      let all = 0;
      for (const next of more[i]!) all += next >= full ? best[next]! : hold[next]!;
      hold[i] = share(all, 6);
    }
  };
  for (let k = 0; k < left; k++) {
    rolling();
    if (k === left - 1) break;
    for (let i = 0; i < size; i++) {
      let top = i >= full ? stop[i - full]! : hold[i]!;
      for (const one of less[i]!) if (best[one]! > top) top = best[one]!;
      best[i] = top;
    }
  }
  if (!dice.length) return { keep: 0, worth: hold[0]! };
  let out = { keep: (1 << count) - 1, worth: worth([...dice].sort((a, b) => a - b)) };
  if (left <= 0) return out;
  for (let keep = 0; keep < (1 << count) - 1; keep++) {
    const held = dice.filter((_, n) => (keep >> n) & 1).sort((a, b) => a - b);
    const value = hold[sets.at.get(held.join(''))!]!;
    if (value > out.worth) out = { keep, worth: value };
  }
  return out;
}

/** The chance, in 10,000, that at least `need` of `n` dice show one of `faces` faces. */
export function atLeast(n: number, need: number, faces = 1): number {
  // ways[k]: in how many of the 6ⁿ throws k dice do.
  let ways = [1];
  for (let die = 0; die < n; die++) ways = Array.from({ length: die + 2 }, (_, k) => (ways[k] ?? 0) * (6 - faces) + (ways[k - 1] ?? 0) * faces);
  // Beyond 20 dice the counts pass what is exact, and the chance is still right to far less than 1 in 10,000.
  return share(ways.slice(Math.max(0, need)).reduce((all, one) => all + one, 0) * 10_000, 6 ** n);
}

/**
 * Whether one more roll wins more than it risks: `change` is what a throw of
 * `n` dice brings, or takes away when it is below 0. Good for pushing your luck
 * when points are all that counts, and there is no hurry.
 */
export const worthRolling = (n: number, change: (dice: readonly number[]) => number): boolean => {
  let all = 0;
  for (const { dice, ways } of throwsOf(n)) all += ways * change(dice);
  return all > 0;
};
