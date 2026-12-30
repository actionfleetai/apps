// The boards: which holes there are, what lies next to what, and whose corner
// is where. Both the rules and the view read it, so it stands apart from both.
export type Shape = 'star' | 'square';

export interface Grid {
  shape: Shape;
  /** Points of the star, or corners of the square. The one opposite is half of them on. */
  corners: number;
  /** Where each hole is: (q, r) of a hexagonal grid on the star, (column, row) on the square. */
  spots: (readonly [number, number])[];
  /** The hole next to each, one for each direction, or -1. */
  next: number[][];
  /** How far each hole is from the tip of each corner: `depth[corner][hole]`. */
  depth: number[][];
  /** Rows of a corner that marbles start in: a hole is in the corner if its depth is less. */
  rows: number;
  /** Those holes, for each corner. */
  camps: number[][];
  /** Steps from one hole to another over an empty board: `far[a][b]`. */
  far: number[][];
  /** What a hole is called: rows from the near side as letters, then its number from the left. */
  names: string[];
}

/** The square board is 10 × 10. */
export const SQUARE = 10;
/** Holes along the side of a corner, by the marbles that fill it. */
const CAMP: Record<number, number> = { 6: 3, 10: 4, 15: 5 };
/** How far a point of the star sticks out: 4 is the usual one with 121 holes. */
export const reach = (marbles: number): number => (marbles === 6 ? 3 : 4);

/** The points of the star in play, by seat, clockwise. With three, every other point is somebody's goal. */
const SEATED: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
export const cornersOf = (shape: Shape, seats: number): number[] => (shape === 'star' ? SEATED[seats]! : [0, 2]);

/** The same place once the board is turned so that `corner` is nearest. */
export function turned(shape: Shape, [a, b]: readonly [number, number], corner: number): readonly [number, number] {
  let at: readonly [number, number] = [a, b];
  for (let k = 0; k < corner; k++) at = shape === 'star' ? [at[0] + at[1], -at[0]] : [at[1], SQUARE - 1 - at[0]];
  return at;
}

function make(shape: Shape, marbles: number): Grid {
  const star = shape === 'star';
  const n = reach(marbles);
  const spots: (readonly [number, number])[] = [];
  if (star) {
    // Two large triangles, one on the other.
    for (let r = -2 * n; r <= 2 * n; r++) {
      for (let q = -2 * n; q <= 2 * n; q++) {
        const all = [q, r, -q - r];
        if (all.every((one) => one >= -n) || all.every((one) => one <= n)) spots.push([q, r]);
      }
    }
  } else for (let y = 0; y < SQUARE; y++) for (let x = 0; x < SQUARE; x++) spots.push([x, y]);
  const index = new Map(spots.map(([a, b], at) => [`${a},${b}`, at]));
  const ways = star ? [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] : [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const apart = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]) =>
    star ? Math.max(Math.abs(a - c), Math.abs(b - d), Math.abs(a + b - c - d)) : Math.max(Math.abs(a - c), Math.abs(b - d));
  const corners = star ? 6 : 4;
  const depth = Array.from({ length: corners }, (_, corner) =>
    spots.map((spot) => {
      const [a, b] = turned(shape, spot, corner);
      // On the square a corner is cut off aslant, so its rows count both ways.
      return star ? apart([a, b], [-n, 2 * n]) : a + SQUARE - 1 - b;
    }),
  );
  const lines = [...new Set(spots.map(([, row]) => row))].reverse();
  const rows = CAMP[marbles]!;
  return {
    shape, corners, spots, depth, rows,
    next: spots.map(([a, b]) => ways.map(([x, y]) => index.get(`${a + x!},${b + y!}`) ?? -1)),
    camps: depth.map((far) => spots.flatMap((_, at) => (far[at]! < rows ? [at] : []))),
    far: spots.map((from) => spots.map((to) => apart(from, to))),
    names: spots.map(([a, b], at) => `${'abcdefghijklmnopq'[lines.indexOf(b)]}${spots.filter(([x, y], k) => k <= at && y === b && x <= a).length}`),
  };
}

const made: Record<Shape, Record<number, Grid>> = { star: {}, square: {} };
/** A board, worked out once. */
export const gridFor = (shape: Shape, marbles: number): Grid => (made[shape][marbles] ??= make(shape, marbles));
