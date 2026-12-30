// What a cage says: its digits make its result. The rules reason with it, and
// the page shows the ways there are, so it leads to neither of them.

export type Sign = '+' | '−' | '×' | '÷';
export interface Cage {
  /** Row by row: the clue stands in the first. */
  cells: number[];
  result: number;
  /** null for a cage of one cell, and where the sign is for the player to find. */
  sign: Sign | null;
}
export interface Clues {
  size: number;
  cages: Cage[];
}

/** The signs that a cage may have. Taking away and dividing are for two cells only, the larger first. */
export const signsOf = ({ cells, sign }: Cage): readonly Sign[] => (sign ? [sign] : cells.length === 1 ? ['+'] : cells.length === 2 ? ['+', '−', '×', '÷'] : ['+', '×']);

/** What these digits come to; 0 if they do not divide. */
export function resultOf(sign: Sign, digits: readonly number[]): number {
  if (sign === '+') return digits.reduce((all, digit) => all + digit, 0);
  if (sign === '×') return digits.reduce((all, digit) => all * digit, 1);
  const [low, high] = [Math.min(...digits), Math.max(...digits)];
  return sign === '−' ? high - low : high % low ? 0 : (high / low) | 0;
}
/** The sign by which full cells make the result, if they do. */
export const signFor = (cage: Cage, digits: readonly number[]): Sign | null => signsOf(cage).find((sign) => resultOf(sign, digits) === cage.result) ?? null;

/**
 * Every way to fill a cage with one of its signs. `open` has the digits of each
 * cell as bits. A digit may come twice, but not in one row or column. `found`
 * gets the same list each time, to read and not to keep.
 */
export function waysOf(size: number, { cells, result }: Cage, sign: Sign, open: readonly number[], found: (digits: readonly number[]) => void): void {
  const last = cells.length - 1;
  const digits: number[] = cells.map(() => 0);
  const lines = cells.map((at) => [(at / size) | 0, at % size] as const);
  const clash = (k: number, digit: number): boolean => {
    for (let j = 0; j < k; j++) if (digits[j] === digit && (lines[j]![0] === lines[k]![0] || lines[j]![1] === lines[k]![1])) return true;
    return false;
  };
  const put = (k: number, digit: number): boolean => {
    if (digit < 1 || digit > size || !(open[k]! & (1 << (digit - 1))) || clash(k, digit)) return false;
    digits[k] = digit;
    return true;
  };
  /** `left` is what the cells from `k` on still have to come to. */
  const go = (k: number, left: number): void => {
    if (k === last) return put(k, left) ? found(digits) : undefined;
    const rest = last - k;
    for (let digit = 1; digit <= size; digit++) {
      if (sign === '+' ? left - digit < rest || left - digit > rest * size : left % digit) continue;
      if (put(k, digit)) go(k + 1, sign === '+' ? left - digit : (left / digit) | 0);
    }
  };
  if (sign === '+' || sign === '×') return go(0, result);
  for (let digit = 1; digit <= size; digit++) {
    if (!put(0, digit)) continue;
    const others = sign === '−' ? [digit - result, digit + result] : digit % result ? [digit * result] : [digit * result, (digit / result) | 0];
    for (const other of others) if (put(1, other)) found(digits);
  }
}

/** The digits of every way, each set once, the lowest first: "134". */
export function setsOf(size: number, cage: Cage, sign: Sign): string[] {
  const sets = new Set<string>();
  waysOf(size, cage, sign, cage.cells.map(() => (1 << size) - 1), (digits) => sets.add([...digits].sort().join('')));
  return [...sets].sort();
}
