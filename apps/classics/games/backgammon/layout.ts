// Where everything is on the board, in cells: a cell is as wide as a point.
// A wide screen has the board as it lies between two players at a long table.
// On a phone it is turned, so that the points run across and the checkers are
// large enough for a finger. art.py draws both boards to these measures.
import { OFF, spotOf } from './board.ts';

export interface Layout {
  tall: boolean;
  /** Along the points, and from one player to the other. */
  long: number;
  deep: number;
  rim: number;
  bar: number;
  /** Where the tray begins, and how wide it is. */
  tray: number;
  trayWide: number;
  /** How far a stack reaches before it is squeezed, and at most. */
  point: number;
  most: number;
}
export const WIDE: Layout = { tall: false, long: 15, deep: 12.5, rim: 0.45, bar: 0.9, tray: 13.55, trayWide: 1, point: 4.75, most: 5.2 };
export const TALL: Layout = { tall: true, long: 14.4, deep: 9.5, rim: 0.3, bar: 0.8, tray: 13.25, trayWide: 0.85, point: 3.75, most: 4.2 };

export type Box = readonly [x: number, y: number, w: number, h: number];
/** A box given along the board and across it, as it lies on the screen. */
export const turned = ({ tall }: Layout, along: number, across: number, w: number, h: number): Box => (tall ? [across, along, h, w] : [along, across, w, h]);

export const CHECKER = 0.92;
/** The place that lies at a step of whoever sits nearest. */
interface Place {
  box: Box;
  /** The place is on the far side: its stack grows towards you. */
  far: boolean;
}
export function placesFor(layout: Layout, side: number): Map<string, Place> {
  const { long, deep, rim, bar, tray, trayWide, most } = layout;
  const places = new Map<string, Place>();
  for (let step = 1; step < OFF; step++) {
    // Your far corner is beside the trays. The way goes round to your home, on your own side of them.
    const far = step <= 12;
    const col = far ? 12 - step : step - 13;
    const along = rim + col + (col > 5 ? bar : 0);
    places.set(spotOf(side, step), { far, box: turned(layout, along, far ? rim : deep - rim - most, 1, most) });
  }
  for (const seat of [side, 1 - side]) {
    const far = seat !== side;
    const half = deep / 2 - rim;
    places.set(`bar-${seat}`, { far, box: turned(layout, rim + 6, far ? rim : deep / 2, bar, half) });
    places.set(`off-${seat}`, { far, box: turned(layout, tray, far ? rim : deep / 2, Math.min(trayWide, long - tray), half) });
  }
  return places;
}

/** How far from the outer edge of its place the n-th of `count` checkers lies. */
export function rise({ point, most, deep, rim }: Layout, at: string, n: number, count: number): number {
  const half = deep / 2 - rim;
  // The trays are filled from the edge, the bar from the middle: the cube lies there.
  if (at.startsWith('off')) return (n * (half - 0.15)) / 15 + 0.06;
  if (at.startsWith('bar')) return half - 0.55 - CHECKER - n * Math.min(0.6, (half - 1.5) / Math.max(1, count));
  const full = (point - CHECKER) / 4;
  return n * (count > 5 ? Math.min(full, (most - CHECKER) / (count - 1)) : full);
}
