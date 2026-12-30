// How a picture is cut. The rules need only where each piece belongs, in whole
// numbers; the page also needs its outline. Both start from here.

/** The picture is this big on the grid, whatever it is cut into. */
export const WIDE = 2400;
export const HIGH = 1800;
/** The table goes this much further than the picture: at each side, and above and below. */
export const ROOM = { x: 72, y: 288 };

/** Where a piece is, by its group: in the tray, fixed in the frame, or else the group it is joined in. */
export const TRAY = -1;
export const FIXED = -2;

export interface Cut {
  cols: number;
  rows: number;
  /** The knobs are made from this. */
  cut: number;
}
type Lattice = Pick<Cut, 'cols' | 'rows'>;

export const cellOf = ({ cols, rows }: Lattice) => ({ w: (WIDE / cols) | 0, h: (HIGH / rows) | 0 });
/** The middle of a piece's own place. Pieces are numbered row by row as they lie in the picture. */
export function homeOf(cut: Lattice, piece: number): { x: number; y: number } {
  const { w, h } = cellOf(cut);
  return { x: (piece % cut.cols) * w + ((w / 2) | 0), y: ((piece / cut.cols) | 0) * h + ((h / 2) | 0) };
}
/** The pieces beside it in the picture. */
export function besides({ cols, rows }: Lattice, piece: number): number[] {
  const [col, row] = [piece % cols, (piece / cols) | 0];
  return [col > 0 ? piece - 1 : -1, col < cols - 1 ? piece + 1 : -1, row > 0 ? piece - cols : -1, row < rows - 1 ? piece + cols : -1].filter((one) => one >= 0);
}
/** How many of its sides are straight: 2 for a corner, 1 for the rest of the edge. */
export const straight = (cut: Lattice, piece: number): number => 4 - besides(cut, piece).length;

// ---------- knobs ----------

/** A curve as SVG has it after a C: two points that pull, and the end. */
export type Curve = [number, number, number, number, number, number];
type Point = readonly [number, number];

/** Numbers from -1 to 1 that belong to one line of the cut. */
function luck({ cut }: Cut, kind: number, a: number, b: number): () => number {
  let h = cut ^ Math.imul(kind + 1, 0x9e3779b1) ^ Math.imul(a + 7, 0x85ebca6b) ^ Math.imul(b + 13, 0xc2b2ae35);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    return ((h >>> 0) / 4294967295) * 2 - 1;
  };
}
/** Where four pieces meet: not quite on the lattice, as a saw goes. */
function corner(cut: Cut, col: number, row: number): Point {
  const { w, h } = cellOf(cut);
  const some = luck(cut, 0, col, row);
  const much = Math.min(w, h) * 0.045;
  const [dx, dy] = [some() * much, some() * much];
  return [col * w + (col > 0 && col < cut.cols ? dx : 0), row * h + (row > 0 && row < cut.rows ? dy : 0)];
}
/** The line between two pieces from corner to corner, with its knob. */
function line(cut: Cut, from: Point, to: Point, some: () => number): Curve[] {
  const { w, h } = cellOf(cut);
  const k = Math.min(w, h);
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  const side = some() < 0 ? -1 : 1;
  /** So far along the line, and so far out to the side of the knob. */
  const at = (u: number, v: number): Point => [from[0] + (dx * u - dy * v * side) / long, from[1] + (dy * u + dx * v * side) / long];
  const curve = (a: Point, b: Point, c: Point): Curve => [...at(...a), ...at(...b), ...at(...c)] as Curve;
  const mid = long * (0.5 + 0.07 * some());
  const neck = k * (0.066 + 0.01 * some());
  const wide = k * (0.122 + 0.014 * some());
  const tall = k * (0.1 + 0.01 * some());
  const up = k * (0.165 + 0.018 * some());
  const lean = k * 0.022 * some();
  const [dip, rise] = [k * 0.05 * some(), k * 0.05 * some()];
  const waist = k * 0.055;
  const round = 0.56;
  return [
    curve([long * 0.22, dip], [mid - neck, -k * 0.035], [mid - neck, waist]),
    curve([mid - neck, waist + k * 0.045], [mid + lean - wide, up - tall * round], [mid + lean - wide, up]),
    curve([mid + lean - wide, up + tall * round], [mid + lean - wide * round, up + tall], [mid + lean, up + tall]),
    curve([mid + lean + wide * round, up + tall], [mid + lean + wide, up + tall * round], [mid + lean + wide, up]),
    curve([mid + lean + wide, up - tall * round], [mid + neck, waist + k * 0.045], [mid + neck, waist]),
    curve([mid + neck, -k * 0.035], [long * 0.78, rise], [long, 0]),
  ];
}
/** The same curves, from their end to their start. */
function back(curves: Curve[], from: Point): Curve[] {
  return curves.map(([ax, ay, bx, by], n): Curve => {
    const end = n ? (curves[n - 1]!.slice(4) as unknown as Point) : from;
    return [bx, by, ax, ay, end[0], end[1]];
  }).reverse();
}
/** The four sides of a piece on the picture, clockwise from its top left corner. A straight side is one curve. */
export function outline(cut: Cut, piece: number): Curve[][] {
  const [col, row] = [piece % cut.cols, (piece / cut.cols) | 0];
  const across = (r: number): Curve[] => {
    const [a, b] = [corner(cut, col, r), corner(cut, col + 1, r)];
    return r > 0 && r < cut.rows ? line(cut, a, b, luck(cut, 1, col, r)) : [[...a, ...b, ...b] as Curve];
  };
  const down = (c: number): Curve[] => {
    const [a, b] = [corner(cut, c, row), corner(cut, c, row + 1)];
    return c > 0 && c < cut.cols ? line(cut, a, b, luck(cut, 2, c, row)) : [[...a, ...b, ...b] as Curve];
  };
  return [across(row), down(col + 1), back(across(row + 1), corner(cut, col, row + 1)), back(down(col), corner(cut, col, row))];
}
/** The outline as an SVG path. */
export function pathOf(cut: Cut, piece: number): string {
  const sides = outline(cut, piece);
  const round = (points: number[]) => points.map((one) => one.toFixed(1)).join(' ');
  return `M${round(sides[3]!.at(-1)!.slice(4))}${sides.flat().map((curve) => `C${round(curve)}`).join('')}Z`;
}
/** How far the outline reaches, knobs and all. */
export function boundsOf(cut: Cut, piece: number): { left: number; top: number; right: number; bottom: number } {
  const sides = outline(cut, piece);
  const xs: number[] = [];
  const ys: number[] = [];
  let [x, y] = sides[3]!.at(-1)!.slice(4) as [number, number];
  for (const [ax, ay, bx, by, cx, cy] of sides.flat()) {
    for (let n = 1; n <= 8; n++) {
      const [t, s] = [n / 8, 1 - n / 8];
      xs.push(s * s * s * x + 3 * s * s * t * ax + 3 * s * t * t * bx + t * t * t * cx);
      ys.push(s * s * s * y + 3 * s * s * t * ay + 3 * s * t * t * by + t * t * t * cy);
    }
    [x, y] = [cx, cy];
  }
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}
