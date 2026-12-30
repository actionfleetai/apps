// How the tiles are stacked. A layout is only data: blocks of tiles, each a
// layer, the place of its top left corner, and how many tiles across and down.
// Places count in half tiles, so that a tile may lie across two or four others.
// To make a layout of your own, add a list here and its name to `options` in
// rules.ts: an even number of tiles, and under each tile no gap.

export type Block = readonly [layer: number, x: number, y: number, across: number, down: number];

export const LAYOUTS = {
  turtle: [
    [0, 2, 0, 12, 1], [0, 6, 2, 8, 1], [0, 4, 4, 10, 1], [0, 0, 7, 1, 1], [0, 2, 6, 12, 2], [0, 26, 7, 2, 1], [0, 4, 10, 10, 1], [0, 6, 12, 8, 1], [0, 2, 14, 12, 1],
    [1, 8, 2, 6, 6],
    [2, 10, 4, 4, 4],
    [3, 12, 6, 2, 2],
    [4, 13, 7, 1, 1],
  ],
  // Three roofs, one below the other: eight across, so that the tiles are large on a phone.
  tall: [0, 6, 12].flatMap((y): Block[] => [
    [0, 2, y, 6, 1], [0, 0, y + 2, 8, 2],
    [1, 4, y, 4, 1], [1, 2, y + 2, 6, 2],
    [2, 4, y + 2, 4, 2],
    [3, 6, y + 3, 2, 1],
  ]),
  pyramid: [
    [0, 0, 0, 8, 8],
    [1, 1, 2, 7, 6],
    [2, 2, 4, 6, 4],
    [3, 4, 5, 4, 3],
    [4, 6, 7, 2, 1],
  ],
  // Walls two high, a tower at each corner and a keep in the yard, four high. Longer than wide, for a phone.
  fortress: [0, 1, 2, 3].flatMap((layer): Block[] => [
    [layer, 0, 0, 2, 2], [layer, 16, 0, 2, 2], [layer, 0, 16, 2, 2], [layer, 16, 16, 2, 2], [layer, 6, 8, 4, 2],
    ...(layer < 2 ? [[layer, 4, 0, 6, 1], [layer, 4, 18, 6, 1], [layer, 0, 4, 1, 6], [layer, 18, 4, 1, 6]] as const : []),
  ]),
  small: [
    [0, 2, 0, 4, 1], [0, 0, 2, 6, 6], [0, 2, 14, 4, 1],
    [1, 2, 2, 4, 6],
    [2, 4, 6, 2, 2],
  ],
} satisfies Record<string, readonly Block[]>;
export type LayoutName = keyof typeof LAYOUTS;

export interface Place {
  layer: number;
  x: number;
  y: number;
}
export interface Shape {
  places: Place[];
  /** For each place, the places just above it and just below it, and those that touch its left and its right side. */
  above: number[][];
  below: number[][];
  left: number[][];
  right: number[][];
}

const made = new Map<LayoutName, Shape>();

/** The places of a layout in the order they are drawn, as seen from the lower right: what hides another comes after it. */
export function shapeOf(name: LayoutName): Shape {
  const known = made.get(name);
  if (known) return known;
  const places = (LAYOUTS[name] as readonly Block[]).flatMap(([layer, x, y, across, down]) =>
    Array.from({ length: across * down }, (_, n): Place => ({ layer, x: x + 2 * (n % across), y: y + 2 * ((n / across) | 0) })));
  places.sort((a, b) => a.layer - b.layer || a.x + a.y - b.x - b.y || a.x - b.x);
  const near = (fits: (one: Place, other: Place) => boolean) => places.map((one) => places.flatMap((other, n) => (fits(one, other) ? [n] : [])));
  const over = (way: number) => near((one, other) => other.layer === one.layer + way && Math.abs(other.x - one.x) < 2 && Math.abs(other.y - one.y) < 2);
  const beside = (way: number) => near((one, other) => other.layer === one.layer && other.x === one.x + way && Math.abs(other.y - one.y) < 2);
  const shape: Shape = { places, above: over(1), below: over(-1), left: beside(-2), right: beside(2) };
  made.set(name, shape);
  return shape;
}

/** Nothing lies on it, and its left or its right side is open. `there` says whether a place still has its tile. */
export const isOpen = (shape: Shape, there: (at: number) => boolean, at: number): boolean =>
  !shape.above[at]!.some(there) && (!shape.left[at]!.some(there) || !shape.right[at]!.some(there));

/** No part of its face shows under the tiles that lie on it. */
export const isHidden = ({ places, above }: Shape, there: (at: number) => boolean, at: number): boolean =>
  [0, 1, 2, 3].every((quarter) => above[at]!.some((n) => {
    const x = places[at]!.x + (quarter & 1) - places[n]!.x;
    const y = places[at]!.y + (quarter >> 1) - places[n]!.y;
    return there(n) && x >= 0 && x < 2 && y >= 0 && y < 2;
  }));
