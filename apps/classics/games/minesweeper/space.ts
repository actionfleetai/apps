// Where everything is on the screen, and how large: a field of 480 squares has
// to fit a phone as well as a desk. Lengths are in cells until `fit` says how
// many points one is.
import type { Shape } from './logic.ts';

/** The wooden edge around the field. */
export const EDGE = 0.36;
/** From one row of hexagons to the next, and how high one is. */
const ROW = Math.sqrt(3) / 2;
export const TALL = 2 / Math.sqrt(3);

export interface Place {
  cell: number;
  /** The middle of it. */
  x: number;
  y: number;
  /** A square from the other edge, shown again beside this one. */
  again: boolean;
}
export interface Plan {
  places: Place[];
  across: number;
  down: number;
  /** Rows are drawn as columns. */
  turned: boolean;
}

/** Every square and where it lies. A long field of squares is turned to lie as the screen does. */
export function planOf({ cols, rows, hex, wrap }: Shape, upright: boolean): Plan {
  const turned = !hex && cols !== rows && cols > rows === upright;
  const ring = wrap ? 1 : 0;
  const places: Place[] = [];
  for (let row = -ring; row < rows + ring; row++) {
    for (let col = -ring; col < cols + ring; col++) {
      const cell = ((row + rows) % rows) * cols + ((col + cols) % cols);
      const x = EDGE + ring + 0.5 + col + (hex && row & 1 ? 0.5 : 0);
      const y = EDGE + ring * (hex ? ROW : 1) + (hex ? TALL / 2 + row * ROW : 0.5 + row);
      places.push({ cell, x: turned ? y : x, y: turned ? x : y, again: row < 0 || col < 0 || row >= rows || col >= cols });
    }
  }
  const wide = cols + 2 * ring + (hex ? 0.5 : 0) + 2 * EDGE;
  const high = (hex ? (rows + 2 * ring - 1) * ROW + TALL : rows + 2 * ring) + 2 * EDGE;
  return { places, across: turned ? high : wide, down: turned ? wide : high, turned };
}

/** The place at a point, or null on the edge and beside it. */
export function placeAt({ places }: Plan, x: number, y: number): Place | null {
  let best: Place | null = null;
  let least = 0.5;
  for (const one of places) {
    const far = Math.max(Math.abs(one.x - x), Math.abs(one.y - y)) < 0.6 ? Math.hypot(one.x - x, one.y - y) : 9;
    // In the corner of a square it is further than half a cell to the middle.
    if (far < (best ? least : 0.71)) [best, least] = [one, far];
  }
  return best;
}

export interface Fit {
  /** Points to a cell with the whole field in sight, and close enough to tap. The same when that is one. */
  whole: number;
  close: number;
  /** The switch is beside the field, not under it. */
  beside: boolean;
}
/** The switch and the space to it. */
const UNDER = 66;
const BESIDE = 96;
/** More would only be coarse. */
const MOST = 64;

/** The smallest square that a finger hits, and a mouse. */
const LEAST = [21, 26] as const;

export function fit({ across, down }: Plan, wide: number, high: number, touch: boolean): Fit {
  const under = Math.min(wide / across, (high - UNDER) / down, MOST);
  const side = Math.min((wide - BESIDE) / across, high / down, MOST);
  // Whole points of the screen, or some gaps between squares come out wider than others.
  const fine = devicePixelRatio || 1;
  const round = (size: number) => Math.floor(Math.max(8, size) * fine) / fine;
  const best = side > under * 1.04 ? side : under;
  if (best >= LEAST[touch ? 1 : 0]) return { whole: round(best), close: round(best), beside: best !== under };
  // It scrolls then. The switch goes where the screen has room to spare.
  const beside = wide > high;
  // Best when only one way is left to drag.
  const filled = round((wide - (beside ? BESIDE : 0)) / across);
  return { whole: round(beside ? side : under), close: filled >= 28 && filled <= 46 ? filled : touch ? 40 : 34, beside };
}
/** As near as fingers may bring it. */
export const nearest = ({ close }: Fit): number => Math.max(close, 60);
