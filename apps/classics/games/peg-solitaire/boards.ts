// The boards. A board is a drawing of its holes: `o` where the first peg may be
// taken out so that one peg can be left at the end, `x` where no way to that is known.
// To add one, draw it, and see what the tests say about its marks.
import { div } from '../../kit/rules/index.ts';

interface Drawn {
  name: string;
  rows: string[];
  /** Each row lies half a hole to the left of the one above. Pegs jump in six directions then, not four. */
  slant?: true;
  /** The hole that is empty at the start, unless asked otherwise: holes are numbered from the top left, row by row. */
  first: number;
  /** The hole in the middle, if a peg can jump there; and the holes to start from for a last peg there, the usual one first. */
  middle?: { at: number; from: number[] };
  /** Where a last peg can come back to the hole that was empty first: the holes marked `o` for which no way back is known. */
  away?: number[];
}

const DRAWN = {
  english: {
    name: 'English, 33 holes',
    rows: ['..ooo..', '..ooo..', 'ooooooo', 'ooooooo', 'ooooooo', '..ooo..', '..ooo..'],
    first: 16, middle: { at: 16, from: [16, 1, 13, 19, 31] }, away: [],
  },
  french: {
    name: 'French, 37 holes',
    rows: ['..oxo..', '.xxoxx.', 'oxxoxxo', 'xooxoox', 'oxxoxxo', '.xxoxx.', '..oxo..'],
    first: 5, middle: { at: 18, from: [] },
  },
  triangle: {
    name: 'Triangle, 15 holes',
    rows: ['o', 'oo', 'ooo', 'oooo', 'ooooo'],
    slant: true, first: 0, away: [4, 7, 8],
  },
  plus: {
    name: 'Plus, 45 holes',
    rows: ['...ooo...', '...ooo...', '...ooo...', 'ooooooooo', 'ooooooooo', 'ooooooooo', '...ooo...', '...ooo...', '...ooo...'],
    first: 22, middle: { at: 22, from: [22, 4, 19, 25, 40] }, away: [1, 18, 26, 43],
  },
  diamond: {
    name: 'Diamond, 41 holes',
    rows: ['....x....', '...oxo...', '..xxoxx..', '.oxxxxxo.', 'xxoxxxoxx', '.oxxxxxo.', '..xxoxx..', '...oxo...', '....x....'],
    first: 6, middle: { at: 20, from: [] },
  },
  square: {
    name: 'Square, 36 holes',
    rows: ['oooooo', 'oooooo', 'oooooo', 'oooooo', 'oooooo', 'oooooo'],
    first: 14, away: [],
  },
  star: {
    name: 'Star, 13 holes',
    rows: ['.o', 'oooo', '.oxo', '.oooo', '...o'],
    slant: true, first: 0, away: [],
  },
  four: {
    name: 'Four by four, 16 holes',
    rows: ['xoox', 'oxxo', 'oxxo', 'xoox'],
    first: 1,
  },
  ten: {
    name: 'Small triangle, 10 holes',
    rows: ['x', 'oo', 'oxo', 'xoox'],
    slant: true, first: 1,
  },
} satisfies Record<string, Drawn>;
export type BoardId = keyof typeof DRAWN;
export type Finish = 'any' | 'middle' | 'start';

export interface Shape extends Omit<Drawn, 'rows' | 'slant'> {
  slant: boolean;
  /** Each hole's column and row. */
  holes: (readonly [number, number])[];
  /** Holes to start from for one peg at the end, wherever it stands. */
  open: number[];
  /** Every jump there is: from, over and to. */
  jumps: (readonly [number, number, number])[];
}

function shapeOf(drawn: Drawn): Shape {
  const { rows, slant = false, ...rest } = drawn;
  const holes = rows.flatMap((row, y) => [...row].flatMap((mark, x) => (mark === '.' ? [] : [[x, y] as const])));
  const open = rows.join('').replaceAll('.', '');
  const number = new Map(holes.map(([x, y], hole) => [`${x},${y}`, hole]));
  const ways = [[1, 0], [0, 1], [-1, 0], [0, -1], ...(slant ? [[1, 1], [-1, -1]] : [])] as [number, number][];
  const jumps = holes.flatMap(([x, y], from) => ways.flatMap(([dx, dy]) => {
    const over = number.get(`${x + dx},${y + dy}`);
    const to = number.get(`${x + 2 * dx},${y + 2 * dy}`);
    return over === undefined || to === undefined ? [] : [[from, over, to] as const];
  }));
  return { ...rest, slant, holes, jumps, open: holes.flatMap((_, hole) => (open[hole] === 'o' ? [hole] : [])) };
}
export const BOARDS = Object.fromEntries(Object.entries(DRAWN).map(([id, drawn]) => [id, shapeOf(drawn)])) as Record<BoardId, Shape>;

/** How far apart two holes are, squared. */
export const apart = ({ slant }: Shape, x: number, y: number): number => x * x + y * y - (slant ? x * y : 0);

/** The holes that may be empty at the start, for a last peg where `finish` wants it: the usual one first. None if it cannot be done. */
export function starts(shape: Shape, finish: Finish): number[] {
  if (finish === 'middle') return shape.middle?.from ?? [];
  const all = [shape.first, ...shape.open.filter((hole) => hole !== shape.first)];
  if (finish === 'any') return all;
  return shape.away ? all.filter((hole) => !shape.away!.includes(hole)) : [];
}

/** "d4" on a square board, letters from the left and numbers from the bottom; on a slanted one, the hole's number. */
export function nameOf(shape: Shape, hole: number): string {
  if (shape.slant) return String(hole + 1);
  const [x, y] = shape.holes[hole]!;
  return `${'abcdefghi'[x]}${shape.holes.at(-1)![1] - y + 1}`;
}

/** The middle of all the holes, times how many there are. */
const heart = ({ holes }: Shape): readonly [number, number] => holes.reduce<readonly [number, number]>(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
/** How far a hole is from the middle, squared and times four. */
export function outward(shape: Shape, hole: number): number {
  const [a, b] = heart(shape);
  const n = shape.holes.length;
  const [x, y] = shape.holes[hole]!;
  return div(4 * apart(shape, x * n - a, y * n - b), n * n);
}
