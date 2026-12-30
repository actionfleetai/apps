// The computer player. It looks at each slide, at the tiles that may come after
// it, and at its best answer to those: the average of what comes of it decides.
import { div, type Rng } from '../../kit/rules/index.ts';
import { fuse, lines, value, type Join, type Way, WAYS } from './tiles.ts';

/** The board after a slide, or null when nothing moves. Steps only: 0 is an empty cell. */
function slid(cells: number[], size: number, join: Join, way: Way): number[] | null {
  const after = Array<number>(cells.length).fill(0);
  const full: number[] = [];
  let moved = false;
  for (const line of lines(size, way)) {
    full.length = 0;
    for (const at of line) if (cells[at]) full.push(cells[at]!);
    for (let k = 0, to = 0; k < full.length; to++) {
      const many = fuse(join, full, k);
      let step = full[k]!;
      if (many > 1) {
        for (let n = 1; n < many; n++) if (full[k + n]! > step) step = full[k + n]!;
        step++;
      }
      after[line[to]!] = step;
      if (cells[line[to]!] !== step) moved = true;
      k += many;
    }
  }
  return moved ? after : null;
}

/** Steps of the three ladders differ in height; this is about ten times how often a tile doubled. */
const HEIGHT: Record<Join, number> = { twos: 10, threes: 16, fibonacci: 7 };
const power = (join: Join, times: 3 | 4): number[] =>
  Array.from({ length: 64 }, (_, step) => {
    const h = step * HEIGHT[join];
    return times === 3 ? div(h * h * h, 100) : div(h * h * h * h, 1000);
  });
const WEIGHT: Record<Join, { size: number[]; order: number[] }> = { twos: weigh('twos'), threes: weigh('threes'), fibonacci: weigh('fibonacci') };
function weigh(join: Join): { size: number[]; order: number[] } {
  return { size: power(join, 3).map((one) => one * 3), order: power(join, 4).map((one) => one * 4) };
}

/** Room, pairs ready to join, and tiles in order from wall to wall are good. */
function worth(cells: number[], size: number, join: Join): number {
  const { size: heavy, order } = WEIGHT[join];
  let sum = 0;
  for (const way of ['left', 'up'] as const) {
    for (const line of lines(size, way)) {
      let up = 0, down = 0, last = -1, run = false;
      for (const at of line) {
        const step = cells[at]!;
        if (step) sum -= heavy[step]!;
        else sum += 2700;
        if (last >= 0) {
          const pair = step > 0 && last > 0 && (join === 'fibonacci' ? step - last === 1 || last - step === 1 || (step === 1 && last === 1) : step === last);
          // Three alike have to meet by threes, and two are half the way there.
          if (pair) sum += join !== 'threes' || run ? 7000 : 2600;
          run = pair;
          const more = order[step]! - order[last]!;
          if (more > 0) up += more;
          else down -= more;
        }
        last = step;
      }
      sum -= Math.min(up, down);
    }
  }
  return sum;
}
/** All the points that went into a tile on each step. */
const POINTS: Record<Join, number[]> = { twos: points('twos'), threes: points('threes'), fibonacci: points('fibonacci') };
function points(join: Join): number[] {
  const all = [0, 0];
  for (let step = 2; step < 40; step++) {
    const parts = join === 'fibonacci' ? all[step - 1]! + all[step - 2]! : all[step - 1]! * (join === 'twos' ? 2 : 3);
    all.push(parts + value(join, step));
  }
  return all;
}
/** With this few moves to go, a good player no longer builds for later. */
const ENDING = 12;
/** Worse than any board that can still move. */
const DEAD = -1_000_000_000;

/** Boards it may look at. */
const BUDGET = [0, 260, 20000] as const;

/** `left` is how many moves are to come. */
export function best(cells: number[], size: number, join: Join, ways: Way[], left: number, level: 1 | 2 | 3, rng: Rng): Way {
  if (level === 1 && rng.chance(1, 3)) return rng.pick(ways);
  const ending = level === 3 && left <= ENDING;
  const judge = (now: number[]): number => worth(now, size, join) + (ending ? now.reduce((sum, step) => sum + POINTS[join][step]!, 0) * 5000 : 0);
  /** The mean over the tiles that may come, of the best answer to each. */
  const wait = (now: number[], deep: number): number => {
    if (!deep) return judge(now);
    const free = now.flatMap((step, at) => (step ? [] : [at]));
    // On a wide open board a few of the places tell as much as all of them.
    const every = Math.max(1, div(free.length + 5, 6));
    let sum = 0, count = 0;
    for (let k = 0; k < free.length; k += every) {
      now[free[k]!] = 1;
      let top = DEAD;
      for (const way of WAYS) {
        const next = slid(now, size, join, way);
        if (next) top = Math.max(top, wait(next, deep - 1));
      }
      now[free[k]!] = 0;
      sum += top;
      count++;
    }
    return div(sum, count);
  };
  const free = cells.reduce((sum, step) => sum + (step ? 0 : 1), 0);
  // A slide that joins makes room, so a full board has more to look at than it seems.
  const each = Math.min(6, free + 3) * 3;
  let deep = 0;
  for (let cost = each * ways.length; deep < 3 && cost <= BUDGET[level - 1]!; cost *= each) deep++;
  let top = -Infinity;
  let choice = ways[0]!;
  for (const way of ways) {
    const next = slid(cells, size, join, way);
    if (!next) continue;
    const sum = wait(next, deep);
    if (sum > top) [top, choice] = [sum, way];
  }
  return choice;
}
