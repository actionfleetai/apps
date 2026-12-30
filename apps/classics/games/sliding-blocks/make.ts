// Makes levels.ts: `node games/sliding-blocks/make.ts`, in apps/classics. It
// fills yards at random, looks at every position each can come to, takes one
// that is far from the way out, and keeps the best of each grade. So the
// fewest moves of a level are counted, not guessed.
import { writeFileSync } from 'node:fs';
import { rngOver, seededBy, type Rng } from '../../kit/rules/index.ts';
import { MOST, Search, solve, type Yard } from './yard.ts';

const EACH = 24;
/** Fewest moves from and to, for each grade. */
const GRADES = {
  harbour: { easy: [4, 10], medium: [12, 18], hard: [21, 60] },
  block: { easy: [6, 17], medium: [20, 38], hard: [40, 140] },
} as const;
const TRIES = { harbour: { easy: 1200, medium: 3000, hard: 9000 }, block: { easy: 1500, medium: 2000, hard: 6000 } } as const;
type Kind = keyof typeof GRADES;
type Grade = 'easy' | 'medium' | 'hard';
interface Level {
  text: string;
  least: number;
  /** Which pieces it has: no two levels of a grade are too much alike. */
  set: string;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function write({ cols, rows, sizes }: Yard, at: number[]): string {
  const cells = Array<string>(cols * rows).fill('.');
  // Letters go row by row, so that the same level is always written the same.
  const order = at.map((_, n) => n).sort((a, b) => Number(b === 0) - Number(a === 0) || at[a]! - at[b]!);
  for (const [k, n] of order.entries()) for (let y = 0; y < sizes[n]![1]; y++) for (let x = 0; x < sizes[n]![0]; x++) cells[at[n]! + y * cols + x] = LETTERS[k]!;
  return Array.from({ length: rows }, (_, y) => cells.slice(y * cols, (y + 1) * cols).join('')).join('/');
}

/** Pieces put down at random where there is room, after the first. */
function fill(yard: Yard, first: number, wanted: [number, number][], rng: Rng, allowed: (x: number, y: number, w: number, h: number) => boolean): number[] {
  const { cols, rows, sizes } = yard;
  const taken = new Set<number>();
  const cover = (x: number, y: number, w: number, h: number) => Array.from({ length: w * h }, (_, k) => (y + Math.floor(k / w)) * cols + x + (k % w));
  const at = [first];
  for (const cell of cover(first % cols, Math.floor(first / cols), ...sizes[0]!)) taken.add(cell);
  for (const [w, h] of wanted) {
    const room = [];
    for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++) if (allowed(x, y, w, h) && cover(x, y, w, h).every((cell) => !taken.has(cell))) room.push([x, y] as const);
    if (!room.length) continue;
    const [x, y] = rng.pick(room);
    for (const cell of cover(x, y, w, h)) taken.add(cell);
    sizes.push([w, h]);
    at.push(y * cols + x);
  }
  return at;
}

/**
 * A position that `at` can come to and that is `least` to `most` moves from the
 * way out: as many as there are, or any number of them. Null when there is
 * none, or too much to look at.
 */
function far(yard: Yard, at: number[], [least, most]: readonly [number, number], any: boolean, rng: Rng): { at: number[]; least: number } | null {
  const every = new Search(yard, MOST);
  if (!every.run([at], true) || every.out < 0) return null;
  const ends = [];
  for (let n = 0; n < every.count; n++) if (every.at(n)[0] === yard.gate) ends.push(every.at(n));
  const back = new Search(yard, MOST);
  back.run(ends, true);
  let top = Math.min(most, back.depth[back.count - 1]!);
  if (top < least) return null;
  if (any) top = least + rng.below(top - least + 1);
  // The piece to bring out begins well inside.
  const starts = [];
  for (let n = back.count - 1; n >= 0 && back.depth[n]! >= top; n--) if (back.depth[n] === top) {
    const one = back.at(n);
    if (yard.along ? one[0]! >= yard.cols * 3 : one[0]! < yard.cols * 2) starts.push(one);
  }
  return starts.length ? { at: rng.pick(starts), least: top } : null;
}

function harbour(range: readonly [number, number], grade: Grade, rng: Rng): Level | null {
  const yard: Yard = { cols: 6, rows: 7, along: true, sizes: [[1, 2]], gate: 2 };
  const count = { easy: 6, medium: 9, hard: 11 }[grade] + rng.below(4);
  const wanted = Array.from({ length: count }, (): [number, number] => {
    const long = rng.chance(2, 5) ? 3 : 2;
    return rng.chance(1, 2) ? [long, 1] : [1, long];
  });
  // Nothing may lie lengthways ahead in the same lane: it could never make way.
  const first = (3 + rng.below(3)) * 6 + 2;
  let at = fill(yard, first, wanted, rng, (x, y, w) => w > 1 || x !== 2 || y * 6 > first);
  const found = far(yard, at, range, false, rng);
  if (!found) return null;
  at = found.at;
  // Boats that make no difference go: every one that is left is part of the puzzle.
  for (let n = yard.sizes.length - 1; n > 0; n--) {
    const fewer = { ...yard, sizes: yard.sizes.filter((_, k) => k !== n) };
    const rest = at.filter((_, k) => k !== n);
    const steps = solve(fewer, rest);
    if (steps?.length !== found.least || !new Search(fewer, MOST).run([rest], true)) continue;
    yard.sizes = fewer.sizes;
    at = rest;
  }
  if (yard.sizes.length < 5) return null;
  return { text: write(yard, at), least: found.least, set: yard.sizes.map((one, n) => `${one}@${one[0] > one[1] ? Math.floor(at[n]! / 6) : at[n]! % 6}`).sort().join(' ') };
}

function block(range: readonly [number, number], grade: Grade, rng: Rng): Level | null {
  const yard: Yard = { cols: 4, rows: 5, along: false, sizes: [[2, 2]], gate: 13 };
  const free = grade === 'easy' ? 2 + rng.below(3) : 2;
  const across = rng.below(5), down = rng.below(6);
  const ones = 16 - free - 2 * (across + down);
  if (ones < 0 || ones > 8) return null;
  // One lying and four standing are the pieces of the Great Klotski.
  if (across === 1 && down === 4) return null;
  const wanted = [...Array<[number, number]>(across).fill([2, 1]), ...Array<[number, number]>(down).fill([1, 2]), ...Array<[number, number]>(ones).fill([1, 1])];
  const at = fill(yard, rng.below(3) + 4 * rng.below(3), wanted, rng, () => true);
  if (at.length !== wanted.length + 1) return null;
  // Few sets of pieces have a way out at all, and the furthest they come to are much alike.
  const found = far(yard, at, range, true, rng);
  return found && { text: write(yard, found.at), least: found.least, set: `${across} ${down} ${ones} ${found.least}` };
}

const kinds = { harbour, block };
const out: string[] = [];
for (const kind of Object.keys(GRADES) as Kind[]) {
  out.push(`  ${kind}: {`);
  for (const grade of Object.keys(GRADES[kind]) as Grade[]) {
    const rng = rngOver(seededBy(`sliding blocks ${kind} ${grade}`));
    const range = GRADES[kind][grade];
    const pool = new Map<string, Level>();
    for (let tries = 0; tries < TRIES[kind][grade]; tries++) {
      const level = kinds[kind](range, grade, rng);
      if (level && (pool.get(level.set)?.least ?? 0) < level.least) pool.set(level.set, level);
    }
    // Spread over the whole grade, each a little harder than the one before.
    const all = [...pool.values()].sort((a, b) => a.least - b.least);
    const span = all.slice(-Math.max(EACH, Math.min(all.length, grade === 'hard' ? EACH * 3 : all.length)));
    const chosen = Array.from({ length: EACH }, (_, n) => span[Math.floor((n * (span.length - 1)) / (EACH - 1))]!);
    console.log(kind, grade, all.length, chosen.map((one) => one.least).join(' '));
    out.push(`    ${grade}: [`, ...chosen.map((one) => `      [${one.least}, '${one.text}'],`), '    ],');
  }
  out.push('  },');
}
writeFileSync(new URL('levels.ts', import.meta.url), `// Made by make.ts: do not change it by hand. Each level has the fewest moves it
// can be done in, then its rows; yard.ts says how to read them.
export const LEVELS: Record<'harbour' | 'block', Record<'easy' | 'medium' | 'hard', [least: number, text: string][]>> = {
${out.join('\n')}
};

/** The Great Klotski, a wooden puzzle of the 1930s, also known as Forget-me-not and Daughter in the Yellow House. */
export const GREAT: [least: number, text: string] = [81, 'BAAC/BAAC/DEEF/DGHF/I..J'];
`);
