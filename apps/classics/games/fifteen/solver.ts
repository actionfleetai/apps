// How to solve it, for hints and for computer players. A small tray is searched
// for the shortest way (IDA*); a larger one is solved a line at a time, as
// people do, until what is left is small.

export interface Tray {
  cols: number;
  rows: number;
  /** The tile that belongs in each cell, 0 for the gap. */
  goal: readonly number[];
  cells: readonly number[];
}
export interface Way {
  /** Where the gap goes, cell by cell. */
  path: number[];
  /** The tiles this brings home; none when it brings them all. */
  aim: number[];
}

/** Positions the search for a whole way may look at, when there is another way to go on. */
const LOOKS = 60_000;

/** The cells beside each cell. */
function besides({ cols, rows }: Tray): number[][] {
  return Array.from({ length: cols * rows }, (_, at) => {
    const near: number[] = [];
    if (at >= cols) near.push(at - cols);
    if (at % cols) near.push(at - 1);
    if (at % cols < cols - 1) near.push(at + 1);
    if (at < cols * (rows - 1)) near.push(at + cols);
    return near;
  });
}

const apart = (cols: number, a: number, b: number): number => Math.abs((a % cols) - (b % cols)) + Math.abs(Math.trunc(a / cols) - Math.trunc(b / cols));
/** How many steps the tiles are from home, if none were in another's way. */
export function distance({ cols, goal, cells }: Tray): number {
  return cells.reduce((sum, tile, at) => (tile ? sum + apart(cols, at, goal.indexOf(tile)) : sum), 0);
}

/** Lines from the outside in, until `least` × `least` is left round the place of the gap. The order in which they are solved. */
function lines({ cols, rows, goal }: Tray, least: number): number[][] {
  const gap = goal.indexOf(0);
  let [left, right, top, bottom] = [0, cols - 1, 0, rows - 1];
  const out: number[][] = [];
  while (right - left >= least || bottom - top >= least) {
    if (bottom - top >= right - left) {
      const row = Math.trunc(gap / cols) === top ? bottom-- : top++;
      out.push(Array.from({ length: right - left + 1 }, (_, n) => row * cols + left + n));
    } else {
      const col = gap % cols === left ? right-- : left++;
      out.push(Array.from({ length: bottom - top + 1 }, (_, n) => (top + n) * cols + col));
    }
  }
  return out;
}

/** A line as groups that go home together: one by one, or by twos. The last two always do: each alone would block the other. */
function groups(line: number[], sharp: boolean): number[][] {
  const each = sharp ? 2 : 1;
  const last = line.length - (sharp && line.length === 3 ? 3 : 2);
  const out: number[][] = [];
  for (let from = 0; from < last; from += each) out.push(line.slice(from, Math.min(last, from + each)));
  out.push(line.slice(last));
  return out;
}

/** The shortest way to bring the tiles of these cells home, leaving the locked cells alone. */
function bring(tray: Tray, near: number[][], homes: number[], locked: ReadonlySet<number>): number[] {
  const size = tray.cells.length;
  const code = (gap: number, at: readonly number[]) => at.reduce((sum, one) => sum * size + one, gap);
  const start = { gap: tray.cells.indexOf(0), at: homes.map((home) => tray.cells.indexOf(tray.goal[home]!)) };
  const from = new Int32Array(size ** (homes.length + 1)).fill(-1);
  const list = [start];
  const before = [-1];
  from[code(start.gap, start.at)] = 0;
  for (let n = 0; n < list.length; n++) {
    const { gap, at } = list[n]!;
    for (const next of near[gap]!) {
      if (locked.has(next)) continue;
      const moved = at.map((one) => (one === next ? gap : one));
      const key = code(next, moved);
      if (from[key] !== -1) continue;
      from[key] = n;
      list.push({ gap: next, at: moved });
      before.push(n);
      if (moved.every((one, k) => one === homes[k])) {
        const path: number[] = [];
        for (let k = list.length - 1; k > 0; k = before[k]!) path.push(list[k]!.gap);
        return path.reverse();
      }
    }
  }
  return [];
}

/** The shortest way to bring everything home, or null if it is not found within `looks` positions. */
function whole(tray: Tray, near: number[][], locked: ReadonlySet<number>, looks: number): number[] | null {
  const { cols, goal } = tray;
  const cells = [...tray.cells];
  const home: number[] = [];
  goal.forEach((tile, at) => (home[tile] = at));
  const path: number[] = [];
  let left = looks;
  /** True once it is home; else the least length that could do. */
  const look = (gap: number, was: number, gone: number, togo: number, most: number): true | number => {
    if (gone + togo > most) return gone + togo;
    if (!togo) return true;
    if (left-- <= 0) return Infinity;
    let least = Infinity;
    for (const next of near[gap]!) {
      if (next === was || locked.has(next)) continue;
      const tile = cells[next]!;
      cells[gap] = tile;
      cells[next] = 0;
      path.push(next);
      const found = look(next, gap, gone + 1, togo - apart(cols, next, home[tile]!) + apart(cols, gap, home[tile]!), most);
      if (found === true) return true;
      path.pop();
      cells[next] = tile;
      cells[gap] = 0;
      if (found < least) least = found;
    }
    return least;
  };
  const togo = distance(tray);
  for (let most = togo; left > 0; ) {
    const found = look(cells.indexOf(0), -1, 0, togo, most);
    if (found === true) return path;
    if (found === Infinity) return null;
    most = found;
  }
  return null;
}

/**
 * A good way on, or null when it is solved. `sharp` brings several tiles home at
 * once and looks for the shortest way first. Every step of a way leaves a shorter
 * one, so whoever asks again after each move gets there.
 */
export function solve(tray: Tray, sharp: boolean): Way | null {
  const { cells, goal } = tray;
  if (cells.every((tile, at) => tile === goal[at])) return null;
  const near = besides(tray);
  const locked = new Set<number>();
  const togo = lines(tray, sharp ? 3 : 2).flatMap((line) => groups(line, sharp));
  while (togo.length && togo[0]!.every((at) => cells[at] === goal[at])) for (const at of togo.shift()!) locked.add(at);
  const all = togo.length && !sharp ? null : whole(tray, near, locked, togo.length ? LOOKS : Infinity);
  if (all) return { path: all, aim: [] };
  return { path: bring(tray, near, togo[0]!, locked), aim: togo[0]!.map((at) => goal[at]!) };
}
