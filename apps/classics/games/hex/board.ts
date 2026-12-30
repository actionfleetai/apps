// The cells of a board, which touch which, and which side of the board each is
// on. The rhombus of Hex and the triangle of Y are the same grid, cut otherwise.

/** The sides of a rhombus: 0 the first row, 1 the last row, 2 the first column, 3 the last column. Of a triangle: 0 the first row, 1 the first column, 2 the long way across. */
export interface Shape {
  size: number;
  three: boolean;
  /** Column and row of each cell. */
  cells: [number, number][];
  /** The cell there, or -1. */
  at(col: number, row: number): number;
  /** The cells beside each. */
  near: number[][];
  /** The sides of the board that a cell is on, one bit each. */
  sides: number[];
  /** The sides that each player has to join, one bit each. */
  goals: readonly [number, number];
}

/** The six ways to go, round the clock: two that follow each other are beside each other too. */
export const WAYS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const;

const shapes = new Map<string, Shape>();
export function shapeOf({ size, board }: { size: number; board: string }): Shape {
  const known = shapes.get(`${board}${size}`);
  if (known) return known;
  const three = board === 'triangle';
  const cells: [number, number][] = [];
  const index = new Map<number, number>();
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < (three ? size - row : size); col++) {
      index.set(row * 64 + col, cells.length);
      cells.push([col, row]);
    }
  }
  const at = (col: number, row: number) => (col < 0 || row < 0 || col >= size ? -1 : (index.get(row * 64 + col) ?? -1));
  const end = size - 1;
  const shape: Shape = {
    size, three, cells, at,
    near: cells.map(([col, row]) => WAYS.map(([x, y]) => at(col + x, row + y)).filter((cell) => cell >= 0)),
    sides: cells.map(([col, row]) => (three ? +(row === 0) | (+(col === 0) << 1) | (+(col + row === end) << 2) : +(row === 0) | (+(row === end) << 1) | (+(col === 0) << 2) | (+(col === end) << 3))),
    goals: three ? [7, 7] : [3, 12],
  };
  shapes.set(`${board}${size}`, shape);
  return shape;
}

/** Steps from one side of the board to every cell over the stones of `colour`, or -1 where they do not lead. */
function steps(shape: Shape, cells: number[], colour: number, side: number): number[] {
  const far = cells.map((stone, cell): number => (stone === colour && shape.sides[cell]! & (1 << side) ? 0 : -1));
  const queue = far.flatMap((one, cell) => (one === 0 ? [cell] : []));
  for (const cell of queue) {
    for (const next of shape.near[cell]!) {
      if (far[next] !== -1 || cells[next] !== colour) continue;
      far[next] = far[cell]! + 1;
      queue.push(next);
    }
  }
  return far;
}

/**
 * The shortest chain by which `colour` (1 or 2) joins its sides, or null. It is
 * one way from the first side to the last, or in a triangle three ways from a
 * cell where they meet, the nearest to the side first in each.
 */
export function chainOf(shape: Shape, cells: number[], colour: number): number[][] | null {
  const goal = shape.goals[colour - 1]!;
  const far = [0, 1, 2, 3].filter((side) => goal & (1 << side)).map((side) => steps(shape, cells, colour, side));
  let meet = -1;
  let least = Infinity;
  for (let cell = 0; cell < cells.length; cell++) {
    if (far.some((one) => one[cell] === -1)) continue;
    const sum = far.reduce((all, one) => all + one[cell]!, 0);
    if (sum < least) [meet, least] = [cell, sum];
  }
  if (meet < 0) return null;
  return far.map((one) => {
    const way = [meet];
    while (one[way[0]!]! > 0) way.unshift(shape.near[way[0]!]!.find((next) => one[next] === one[way[0]!]! - 1)!);
    return way;
  });
}
