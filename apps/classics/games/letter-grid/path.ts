// Where a word lies in a grid of letters. The rules and the page both ask.

/** For each cell the cells around it, corners too. */
const around = new Map<number, number[][]>();
export function neighbours(size: number): number[][] {
  let some = around.get(size);
  if (!some) {
    const near = (a: number, b: number) => Math.abs((a % size) - (b % size)) <= 1 && Math.abs(((a / size) | 0) - ((b / size) | 0)) <= 1;
    const cells = Array.from({ length: size * size }, (_, at) => at);
    around.set(size, (some = cells.map((at) => cells.filter((to) => to !== at && near(at, to)))));
  }
  return some;
}

/**
 * The cells that spell a text, or null. `begun` lets the last cell be spelled
 * in part, for someone still typing: a "q" lies on the cell with "qu". The
 * way through the most `gold` cells comes first.
 */
export function trace(grid: readonly string[], size: number, text: string, { begun = false, gold = [] as readonly number[] } = {}): number[] | null {
  const near = neighbours(size);
  let best: number[] | null = null;
  let most = -1;
  const walk = (at: number, path: number[], left: string): void => {
    const here = grid[at]!;
    if (path.includes(at) || !(left.startsWith(here) || (begun && here.startsWith(left)))) return;
    const now = [...path, at];
    const rest = left.slice(here.length);
    if (rest) return near[at]!.forEach((to) => walk(to, now, rest));
    const worth = now.filter((one) => gold.includes(one)).length;
    if (worth > most) [best, most] = [now, worth];
  };
  if (text) grid.forEach((_, at) => walk(at, [], text));
  return best;
}
