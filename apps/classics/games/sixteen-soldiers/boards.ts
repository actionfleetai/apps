// The boards: points, and the lines drawn through them. Rules, view and tests
// all read these. A soldier steps to the next point of a line, and jumps from a
// point to the next but one of the same line.

export interface Net {
  cols: number;
  rows: number;
  /** Where each point is: column and row, from the top left. */
  at: (readonly [number, number])[];
  lines: number[][];
  /** Where a soldier at each point may step. */
  steps: number[][];
  /** What it may jump over, and where it comes down. */
  jumps: { over: number; to: number }[][];
  /** Points left empty at the start, in the middle. */
  empty: number;
}

/** Moves with nothing taken, both sides counted, that make a standstill. */
export const QUIET = 40;

/** From one end to the other, on so many points. */
type Drawn = readonly [x: number, y: number, x2: number, y2: number, points: number];

function net(cols: number, rows: number, empty: number, drawn: readonly Drawn[]): Net {
  const paths = drawn.map(([x, y, x2, y2, points]) => Array.from({ length: points }, (_, n) => [x + ((x2 - x) * n) / (points - 1), y + ((y2 - y) * n) / (points - 1)] as const));
  const place = ([x, y]: readonly [number, number]) => y * cols + x;
  const places = [...new Set(paths.flat().map(place))].sort((a, b) => a - b);
  const lines = paths.map((path) => path.map((one) => places.indexOf(place(one))));
  const steps: Net['steps'] = places.map(() => []);
  const jumps: Net['jumps'] = places.map(() => []);
  for (const line of lines.flatMap((one) => [one, [...one].reverse()])) {
    line.forEach((point, n) => {
      if (n + 1 < line.length) steps[point]!.push(line[n + 1]!);
      if (n + 2 < line.length) jumps[point]!.push({ over: line[n + 1]!, to: line[n + 2]! });
    });
  }
  return { cols, rows, at: places.map((one) => [one % cols, (one / cols) | 0] as const), lines, steps, jumps, empty };
}

/** Five by five, with a slanting line through every other point. */
const square = (top: number): Drawn[] => [
  ...[0, 1, 2, 3, 4].map((y): Drawn => [0, top + y, 4, top + y, 5]),
  ...[0, 1, 3, 4].map((x): Drawn => [x, top, x, top + 4, 5]),
  [0, top, 4, top + 4, 5],
  [4, top, 0, top + 4, 5],
];

export const BOARDS = {
  // The sides of each triangle go straight on as slanting lines of the square.
  soldiers: net(5, 9, 5, [
    ...square(2), [2, 0, 2, 8, 9],
    [0, 0, 4, 4, 5], [4, 0, 0, 4, 5], [0, 4, 4, 8, 5], [4, 4, 0, 8, 5],
    ...[0, 8].map((y): Drawn => [0, y, 4, y, 3]), ...[1, 7].map((y): Drawn => [1, y, 3, y, 3]),
  ]),
  alquerque: net(5, 5, 1, [...square(0), [2, 0, 2, 4, 5], [2, 0, 4, 2, 3], [2, 0, 0, 2, 3], [0, 2, 2, 4, 3], [4, 2, 2, 4, 3]]),
  hourglass: net(7, 7, 1, [
    [0, 0, 6, 6, 7], [3, 0, 3, 6, 7], [6, 0, 0, 6, 7],
    ...[0, 6].map((y): Drawn => [0, y, 6, y, 3]), ...[1, 5].map((y): Drawn => [1, y, 5, y, 3]), ...[2, 4].map((y): Drawn => [2, y, 4, y, 3]),
  ]),
} as const satisfies Record<string, Net>;

/** "c5": the column by its letter, the row counted from the bottom. */
export const nameOf = ({ at, rows }: Net, point: number): string => `${'abcdefg'[at[point]![0]]}${rows - at[point]![1]}`;

/** The point jumped over, or -1 for a step. */
export const overOf = (net: Net, { from, to }: { from: number; to: number }): number => (net.steps[from]!.includes(to) ? -1 : net.jumps[from]!.find((one) => one.to === to)!.over);
