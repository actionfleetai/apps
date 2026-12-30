// Writes bank.ts: `node games/kakuro/make-bank.ts`, about a minute.
import { writeFileSync } from 'node:fs';
import { gridOf, rngOver, seededBy, type Rng } from '../../kit/rules/index.ts';
import { bit, digitsOf, fieldOf, fill, solve, until, WALL, type Hard } from '../../kit/engines/grids/rules.ts';
import { lawsFor, runsOf, SIZES, sumsOf, type Size } from './make.ts';

/** Walls that look the same turned half round. The first row and column are all wall. No run is of one cell, and few are longer than `longest`. */
function walls(cols: number, rows: number, longest: number, part: number, rng: Rng): boolean[] {
  const grid = gridOf(cols, rows);
  const wall = Array.from({ length: cols * rows }, (_, at) => grid.col(at) === 0 || grid.row(at) === 0);
  const inside = wall.flatMap((one, at) => (one ? [] : [at]));
  const twin = (at: number) => grid.at(cols - grid.col(at), rows - grid.row(at));
  const fits = (): boolean => {
    if (runsOf(cols, rows, wall).some(({ cells }) => cells.length === 1)) return false;
    // All in one piece.
    const from = wall.indexOf(false);
    const seen = new Set([from]);
    for (const at of seen) for (const next of grid.near(at)) if (!wall[next]) seen.add(next);
    return seen.size === wall.filter((one) => !one).length;
  };
  const count = () => inside.filter((at) => wall[at]).length * 100;
  // First through the long runs, then anywhere until there are enough.
  for (const long of [true, true, false]) {
    for (const at of rng.shuffle([...inside])) {
      if (wall[at] || (long ? !runsOf(cols, rows, wall).some(({ cells }) => cells.length > longest && cells.includes(at)) : count() >= inside.length * part)) continue;
      const both = [at, twin(at)];
      for (const one of both) wall[one] = true;
      if (!fits()) for (const one of both) wall[one] = false;
    }
  }
  return wall;
}

/** So many changes in a row that bring nothing, and a pattern is given up for another. Fewer give up good ones; more take too long over bad ones. */
const IDLE = 160;
/** The hardest reasoning takes the longest, so it comes in for the last few cells. */
const LAST = 15;

/**
 * Digits at random hardly ever have sums that give them away. So they are
 * changed one by one, where reasoning stops, and each change stays that leaves
 * no more cells open than before.
 */
function attempt(size: Size, hard: Hard, rng: Rng): number[] | null {
  const [cols, rows] = SIZES[size];
  // Short runs and many walls make an easy one.
  const longest = [4, 5, 7][hard - 1]!;
  const part = size === 'small' ? 15 : [38, 32, 26][hard - 1]!;
  const wall = walls(cols, rows, longest, part, rng);
  const runs = runsOf(cols, rows, wall);
  if (runs.some(({ cells }) => cells.length > longest + 1)) return null;
  const givens = wall.map((one) => (one ? WALL : 0));
  const inside = givens.flatMap((digit, at) => (digit ? [] : [at]));
  const plain = fieldOf(9, cols * rows, runs, []);
  const read = (answer: number[], by: Hard) => {
    const puzzle = sumsOf(cols, rows, runs, answer);
    const { left, hard: took } = solve({ ...plain, laws: lawsFor(puzzle, runs) }, givens, by)!;
    // Too easy is as bad as one open cell.
    return { answer, open: left.length ? left : inside, score: left.length || (took < hard ? 1 : 0) };
  };
  let by: Hard = hard === 1 ? 1 : 2;
  let now = read(fill(plain, givens, rng), by);
  for (let idle = 0; idle < IDLE; idle++) {
    if (by < hard && now.score <= LAST) now = read(now.answer, (by = hard));
    if (!now.score) return now.answer;
    const at = rng.pick(now.open);
    const other = digitsOf(511 & ~plain.peers[at]!.reduce((bits, one) => bits | bit(now.answer[one]!), bit(now.answer[at]!)));
    if (!other.length) continue;
    const next = read(now.answer.map((digit, k) => (k === at ? rng.pick(other) : digit)), by);
    if (next.score < now.score) idle = 0;
    if (next.score <= now.score) now = next;
  }
  return null;
}

const EACH = 100;
const lists = (Object.keys(SIZES) as Size[]).map((size) => {
  const levels = ([1, 2, 3] as const).map((hard) => {
    const rng = rngOver(seededBy(`kakuro ${size} ${hard}`));
    const [cols] = SIZES[size];
    const all = Array.from({ length: EACH }, () => {
      const answer = until(1, () => attempt(size, hard, rng), () => 0);
      return answer.filter((_, at) => at >= cols && at % cols > 0).map((digit) => (digit === WALL ? '.' : digit)).join('');
    });
    return `    ${hard}: [\n${all.map((one) => `      '${one}',\n`).join('')}    ],\n`;
  });
  return `  ${size}: {\n${levels.join('')}  },\n`;
});
writeFileSync(
  new URL('./bank.ts', import.meta.url),
  `// Boards by size and by how hard they are. Making one can take longer than a
// player should wait, so make-bank.ts keeps some, and make.ts turns and mirrors
// them. The answer row by row, a dot for a cell of clues; the sums come from it.
export const BANK: Record<'small' | 'medium' | 'large', Record<1 | 2 | 3, readonly string[]>> = {
${lists.join('')}};
`,
);
