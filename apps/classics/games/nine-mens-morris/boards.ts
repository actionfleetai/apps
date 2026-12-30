// The boards of the morris family: points, and the roads between them.

export interface MorrisBoard {
  /** Points across the widest road, gaps counted: 7, 5 or 3. */
  wide: number;
  /** Where each point is, as [column, row], row by row from the top left. */
  points: (readonly [number, number])[];
  /** Every straight road, as the points along it. */
  roads: number[][];
  /** The roads with three points: three men there make a mill. */
  mills: number[][];
  /** The mills through each point. */
  at: number[][][];
  /** The points one step along a road from each point. */
  near: number[][];
}

type Spot = readonly [number, number];

function make(rings: number, diagonals: boolean): MorrisBoard {
  // With one ring the middle is a point as well: the board of three men's morris.
  const wide = rings === 1 ? 3 : rings * 2 + 1;
  const mid = (wide - 1) / 2;
  const roads: Spot[][] = [];
  for (let r = 0; r < rings; r++) {
    const far = wide - 1 - r;
    roads.push([[r, r], [mid, r], [far, r]], [[far, r], [far, mid], [far, far]], [[r, far], [mid, far], [far, far]], [[r, r], [r, mid], [r, far]]);
  }
  /** The way in from a point of the outer square, or right across when there is only one. */
  const inward = (col: number, row: number): Spot[] => {
    const [dx, dy] = [Math.sign(mid - col), Math.sign(mid - row)];
    return Array.from({ length: Math.max(rings, 2) + (rings === 1 ? 1 : 0) }, (_, n) => [col + dx * n, row + dy * n] as const);
  };
  const far = wide - 1;
  roads.push(...(rings === 1 ? [[0, mid], [mid, 0]] : [[0, mid], [mid, 0], [far, mid], [mid, far]]).map(([col, row]) => inward(col!, row!)));
  if (diagonals) roads.push(...(rings === 1 ? [[0, 0], [far, 0]] : [[0, 0], [far, 0], [far, far], [0, far]]).map(([col, row]) => inward(col!, row!)));

  const name = ([col, row]: Spot) => row * wide + col;
  const points = [...new Set(roads.flat().map(name))].sort((a, b) => a - b).map((n) => [n % wide, (n / wide) | 0] as const);
  const number = new Map(points.map((spot, n) => [name(spot), n]));
  const numbered = roads.map((road) => road.map((spot) => number.get(name(spot))!));
  const mills = numbered.filter((road) => road.length === 3);
  return {
    wide, points, roads: numbered, mills,
    at: points.map((_, at) => mills.filter((mill) => mill.includes(at))),
    near: points.map((_, at) => [...new Set(numbered.flatMap((road) => (road.includes(at) ? [road[road.indexOf(at) - 1], road[road.indexOf(at) + 1]] : [])).filter((one) => one !== undefined))].sort((a, b) => a - b)),
  };
}

const made = new Map<string, MorrisBoard>();
/** The board for so many men a side. */
export function boardOf(men: number, diagonals: boolean): MorrisBoard {
  const rings = men === 3 ? 1 : men === 6 ? 2 : 3;
  const key = `${rings}${diagonals}`;
  if (!made.has(key)) made.set(key, make(rings, diagonals));
  return made.get(key)!;
}

/** "d6": letters from the left, numbers from the bottom, gaps counted. */
export const nameOf = (board: MorrisBoard, at: number): string => `${'abcdefg'[board.points[at]![0]]}${board.wide - board.points[at]![1]}`;
