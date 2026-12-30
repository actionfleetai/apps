// How a puzzle comes to be: islands grow out of each other over bridges, so
// that there is an answer. Then the bridges are changed, a few at a time, until
// it is the only one and takes the reasoning that was asked for.
import type { Rng } from '../../kit/rules/index.ts';
import { HARD, until, type Level } from '../../kit/engines/grids/rules.ts';
import { reach, seaOf, solve, type Sea, type Solved } from './logic.ts';

export interface Made {
  cells: number[];
  needs: number[];
  /** Bridges on each link of `seaOf`. */
  answer: number[];
}

const needsOf = ({ of }: Pick<Sea, 'of'>, answer: number[]): number[] => of.map((links) => links.reduce((all, link) => all + answer[link]!, 0));

/** Islands at least one cell apart, joined by single bridges. null when the sea did not fill. */
function grow(cols: number, rows: number, islands: number, rng: Rng): { sea: Sea; answer: number[] } | null {
  const size = cols * rows;
  /** 0 is water, 1 an island, 2 a bridge. */
  const map = Array<number>(size).fill(0);
  const cells = [rng.below(size)];
  map[cells[0]!] = 1;
  const joined: [number, number][] = [];
  for (let tries = 0; cells.length < islands && tries < islands * 40; tries++) {
    const from = rng.pick(cells);
    const down = rng.chance(1, 2);
    const way = (rng.chance(1, 2) ? 1 : -1) * (down ? cols : 1);
    // Mostly short bridges, now and then a long one.
    const far = 2 + Math.min(rng.below(4), rng.below(cols - 2));
    const path = Array.from({ length: far }, (_, n) => from + way * (n + 1));
    const to = path.at(-1)!;
    const inside = (cell: number) => cell >= 0 && cell < size && (down || ((cell / cols) | 0) === ((from / cols) | 0));
    if (!path.every((cell) => inside(cell) && !map[cell])) continue;
    const near = [to % cols ? to - 1 : -1, to % cols < cols - 1 ? to + 1 : -1, to - cols, to + cols];
    if (near.some((cell) => map[cell] === 1)) continue;
    for (const cell of path) map[cell] = 2;
    map[to] = 1;
    cells.push(to);
    joined.push([Math.min(from, to), Math.max(from, to)]);
  }
  if (cells.length < islands) return null;
  cells.sort((a, b) => a - b);
  // An empty edge makes the sea look cut off.
  const edges = [cells.some((at) => at < cols), cells.some((at) => at >= size - cols), cells.some((at) => at % cols === 0), cells.some((at) => at % cols === cols - 1)];
  if (edges.includes(false)) return null;
  const sea = seaOf(cols, cells, cells.map(() => 0));
  // An island may have come to stand on nobody's bridge, so every pair joined is still a link.
  const answer = sea.links.map(({ a, b }) => (joined.some(([one, other]) => cells[a] === one && cells[b] === other) ? 1 : 0));
  return { sea, answer };
}

/** Changes the bridges on `link` to one of the other numbers that may be there. null if none may. */
function change(sea: Sea, answer: number[], link: number, rng: Rng): number[] | null {
  for (const to of rng.shuffle([0, 1, 2].filter((one) => one !== answer[link]))) {
    if (to && sea.cross[link]!.some((crossed) => answer[crossed])) continue;
    const next = answer.map((one, n) => (n === link ? to : one));
    if (to || reach(sea, 0, next).length === sea.cells.length) return next;
  }
  return null;
}

export interface Size {
  cols: number;
  rows: number;
  islands: number;
}
/** How often a puzzle takes the reasoning of its level. */
const thought = (level: Level, { used }: Solved): number => (level === 'easy' ? Infinity : level === 'medium' ? used.apart : used.exit + used.trial);

/** Changes to one sea, and seas at most. */
const STEPS = 200;
const TRIES = 120;
/** Links gone through: after so many, a puzzle that takes the reasoning once will do. */
const WORK = 60_000;

export function make({ cols, rows, islands }: Size, level: Level, rng: Rng): Made {
  const want = 1 + ((islands / 12) | 0);
  let work = 0;
  const rate = (sea: Sea, answer: number[]) => {
    const now = { ...sea, needs: needsOf(sea, answer) };
    const solved = solve(now, HARD[level]);
    work += sea.links.length * (1 + solved.used.apart + 2 * solved.used.exit + 3 * solved.used.trial);
    // 0 is right.
    return { sea: now, answer, solved, off: solved.open.length * 20 + Math.max(0, want - thought(level, solved)) };
  };
  const enough = ({ off, solved }: ReturnType<typeof rate>) => off === 0 || (work > WORK && !solved.open.length && thought(level, solved) > 0);
  const one = until(TRIES, () => {
    const grown = grow(cols, rows, islands, rng);
    if (!grown) return null;
    let best = rate(grown.sea, grown.answer.map((bridge) => (bridge && rng.chance(1, 2) ? 2 : bridge)));
    for (let n = 0; !enough(best) && n < STEPS; n++) {
      // First what is open; once nothing is, anything that may make it more of a puzzle.
      const link = best.solved.open.length ? rng.pick(best.solved.open) : rng.below(best.sea.links.length);
      const answer = change(best.sea, best.answer, link, rng);
      const next = answer && rate(best.sea, answer);
      if (next && next.off <= best.off) best = next;
    }
    return best;
  }, (made) => (enough(made) ? 0 : made.off));
  return { cells: one.sea.cells, needs: one.sea.needs, answer: one.answer };
}
