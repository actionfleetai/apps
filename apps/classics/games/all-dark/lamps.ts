// The sums behind the lamps. Order does not matter, and as many taps of one
// lamp as it has states change nothing: so a board is a set of equations over
// the whole numbers modulo 2, or 3 for lamps with three states. Unknown is how
// often each lamp is tapped. Solving them gives every answer there is, and the
// one with the fewest taps is the least possible.

export type Pattern = 'plus' | 'cross' | 'knight' | 'row';
export interface Shape {
  size: number;
  pattern: Pattern;
  wrap: boolean;
  /** How many states a lamp has. */
  states: number;
}

const STEPS: Record<Pattern, readonly (readonly [number, number])[]> = {
  plus: [[0, -1], [-1, 0], [1, 0], [0, 1]],
  cross: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  knight: [[-1, -2], [1, -2], [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, 2], [1, 2]],
  row: [[-1, 0], [1, 0]],
};

/** For each lamp, those that a tap on it switches: itself first. */
export function reachOf({ size, pattern, wrap }: Shape): number[][] {
  return Array.from({ length: size * size }, (_, at) => {
    // On a small board, two ways round an edge can meet at one lamp: it switches once.
    const found = new Set([at]);
    for (const [dx, dy] of STEPS[pattern]) {
      let col = (at % size) + dx;
      let row = ((at / size) | 0) + dy;
      if (wrap) [col, row] = [(col + size) % size, (row + size) % size];
      if (col >= 0 && row >= 0 && col < size && row < size) found.add(row * size + col);
    }
    return [...found];
  });
}

export const tapsIn = (taps: number[]): number => {
  let sum = 0;
  for (const times of taps) sum += times;
  return sum;
};

/** Every way to change nothing, as a few that make up the rest; and one way to turn each lamp by `turns`, or null if there is none. */
export function solve(reach: number[][], states: number, turns: number[]): { taps: number[] | null; idle: number[][] } {
  const count = reach.length;
  // Row by lamp, column by tap: 1 where the tap switches the lamp. The last column is what is wanted.
  const rows = turns.map((turn) => [...Array<number>(count).fill(0), turn]);
  reach.forEach((lamps, tap) => lamps.forEach((lamp) => (rows[lamp]![tap] = 1)));
  const leads: number[] = [];
  for (let col = 0; col < count; col++) {
    const top = leads.length;
    const found = rows.findIndex((row, n) => n >= top && row[col]);
    if (found < 0) continue;
    [rows[top], rows[found]] = [rows[found]!, rows[top]!];
    const lead = rows[top]!;
    // 1 and 2 are each their own inverse, modulo 2 and 3.
    const turn = lead[col]!;
    for (let k = col; k <= count; k++) lead[k] = (lead[k]! * turn) % states;
    for (const row of rows) {
      const times = row[col]!;
      if (row !== lead && times) for (let k = col; k <= count; k++) row[k] = (row[k]! + (states - times) * lead[k]!) % states;
    }
    leads.push(col);
  }
  const taps = rows.slice(leads.length).some((row) => row[count]) ? null : Array<number>(count).fill(0);
  if (taps) leads.forEach((col, n) => (taps[col] = rows[n]![count]!));
  const idle = Array.from({ length: count }, (_, col) => col).filter((col) => !leads.includes(col)).map((free) => {
    const one = Array<number>(count).fill(0);
    one[free] = 1;
    leads.forEach((col, n) => (one[col] = (states - rows[n]![free]!) % states));
    return one;
  });
  return { taps, idle };
}

/** Those that share no lamp do not mix: each group can be tried by itself. */
export function groups(idle: number[][]): number[][][] {
  const found: number[][][] = [];
  for (const one of idle) {
    const with_ = found.filter((group) => group.some((other) => other.some((times, at) => times && one[at])));
    found.push([one, ...with_.flat()]);
    for (const group of with_) found.splice(found.indexOf(group), 1);
  }
  return found;
}

/** The same change with the fewest taps: tries `taps` with every mix of `idle`, 6561 at most for a group on any board there is. */
export function fewest(taps: number[], idle: number[][], states: number): number[] {
  const best = [...taps];
  for (const group of groups(idle)) {
    // Only lamps that the group touches count, as a flat list for speed.
    const cells = best.flatMap((_, at) => (group.some((one) => one[at]) ? [at] : []));
    const steps = group.map((one) => cells.map((at) => one[at]!));
    const now = cells.map((at) => best[at]!);
    let least = tapsIn(now);
    const mix = (n: number): void => {
      if (n === steps.length) {
        const sum = tapsIn(now);
        if (sum < least) {
          least = sum;
          cells.forEach((at, k) => (best[at] = now[k]!));
        }
        return;
      }
      const step = steps[n]!;
      for (let times = 0; times < states; times++) {
        mix(n + 1);
        // After the last round every lamp is back where it was.
        for (let k = 0; k < step.length; k++) now[k] = (now[k]! + step[k]!) % states;
      }
    };
    mix(0);
  }
  return best;
}

/** The fewest taps that bring every lamp to `goal`, by lamp; null if none do. */
export function answer(reach: number[][], states: number, lamps: number[], goal: number): number[] | null {
  const { taps, idle } = solve(reach, states, lamps.map((lamp) => (goal + states - lamp) % states));
  return taps && fewest(taps, idle, states);
}
