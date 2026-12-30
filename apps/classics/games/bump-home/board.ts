// The ring of Bump Home, what each option means to the race engine, and where
// everything is drawn. The rules and the page both read it.
import { AUTO, cornersOf, cubes, ringPaths, type Plan } from '../../kit/engines/race/track.ts';
import { choice, flag, range, type Values } from '../../kit/rules/options.ts';

export const options = {
  ring: choice('Ring', [[20, '20 cells'], [28, '28 cells']], 20, 'Once round, then up your own lane: two cells, or three on the long ring.'),
  pieces: range('Pieces each', 1, 3, 2),
  out: choice('Brings a piece out', [['six', 'A six'], ['ones', 'One or six'], ['any', 'Any roll']], 'ones'),
  bump: choice('A bumped piece', [['yard', 'Goes to its yard'], ['swap', 'Swaps places']], 'yard', 'Swaps: it goes back to where yours came from. If that is not behind it on its own way, it goes to its yard.'),
  again: flag('A bump rolls again', false, 'A six always does.'),
  slides: flag('Slides', false, 'Stop at the top of a slide and it carries you on to its foot.'),
  exact: flag('Exact roll home', true, 'Off: any roll that is enough takes a piece home.'),
  auto: AUTO,
};
export type O = Values<typeof options>;

const laneOf = (ring: number): number => (ring === 20 ? 2 : 3);
const paths = new Map<string, number[][]>();
/** A piece goes over the whole ring, from its own start to the cell before it, and then up its lane. */
function pathsOf(ring: number, seats: number): number[][] {
  const key = `${ring}/${seats}`;
  if (!paths.has(key)) paths.set(key, ringPaths({ ring, lane: laneOf(ring), corners: cornersOf(seats), short: 0 }));
  return paths.get(key)!;
}

export const plan = (o: O, seats: number): Plan => ({
  paths: pathsOf(o.ring, seats),
  pieces: o.pieces,
  dice: cubes(),
  again: ([n]) => n === 6,
  enter: (n) => o.out === 'any' || n === 6 || (o.out === 'ones' && n === 1),
  finish: o.exact ? 'exact' : 'over',
  carryMs: SLIDE_MS,
  ...(o.again && { prize: { roll: true } }),
});

/** Each quarter of the ring has a slide: from the cell after a start to the cell before the next one, or near it. */
export const SLIDE_TOP = 1;
export const slideOf = (ring: number): number => (ring === 20 ? 3 : 4);
export const isTop = (ring: number, place: number): boolean => place >= 0 && place < ring && place % (ring / 4) === SLIDE_TOP;

/** How long the way down a slide takes, in ms, and the way back of a piece that was bumped. */
export const SLIDE_MS = 700, BACK_MS = 400;

/** Where a bumped piece goes when pieces swap: back to `place`, or to its yard if that is not behind it. */
export function swapTo(course: Plan, seat: number, step: number, place: number): number {
  const back = course.paths[seat]!.indexOf(place) + 1;
  return back < step ? back : 0;
}

// ---------- where things are, in cells ----------

export interface Shape {
  /** The board is square, and this wide. */
  size: number;
  /** From the middle to the middle of a cell of the ring. */
  radius: number;
  /** How large the home in the middle and a yard are. */
  nest: number;
  yard: number;
  /** From the edge to the middle of a yard. */
  inset: number;
}
// art.py draws the boards to the same measures.
export const SHAPES: Record<number, Shape> = {
  20: { size: 8.84, radius: 3.84, nest: 1.14, yard: 0.76, inset: 0.82 },
  28: { size: 11.3, radius: 5.06, nest: 1.36, yard: 0.96, inset: 1.02 },
};
/** Between two cells of a lane. */
const PACE = 1.06;
type Point = [number, number];

/** A point so far from the middle, at an angle clockwise from the top. */
function polar(shape: Shape, angle: number, far: number, aside = 0): Point {
  const a = (angle * Math.PI) / 180;
  return [shape.size / 2 + far * Math.sin(a) + aside * Math.cos(a), shape.size / 2 - far * Math.cos(a) + aside * Math.sin(a)];
}
/** Corner 0 is at the bottom left, and play goes round clockwise. A start and the cell before it lie on either side of their corner. */
const angleOf = (ring: number, cell: number): number => 225 + ((cell + 0.5) * 360) / ring;
/** The way a lane points. */
export const laneAngle = (ring: number, corner: number): number => angleOf(ring, (corner * ring) / 4 - 1);

/** The middle of a place, with `turn` quarters added so that your corner is the nearest. */
export function middleOf(ring: number, place: number, turn = 0): Point {
  const shape = SHAPES[ring]!;
  if (place < ring) return polar(shape, angleOf(ring, place) + turn * 90, shape.radius);
  const lane = laneOf(ring);
  return polar(shape, laneAngle(ring, Math.floor((place - ring) / lane) + turn), shape.radius - PACE * (((place - ring) % lane) + 1));
}
/** The way down a slide, from its top to its foot: it bends towards the middle, clear of the cells it passes. */
export function glideOf(ring: number, top: number, turn = 0): Point[] {
  const shape = SHAPES[ring]!, steps = 12;
  return Array.from({ length: steps - 1 }, (_, n) => {
    const k = (n + 1) / steps;
    return polar(shape, angleOf(ring, top + k * slideOf(ring)) + turn * 90, shape.radius - 0.95 * Math.sin(Math.PI * k) ** 0.7);
  });
}
export function yardOf(ring: number, corner: number): Point {
  const { size, inset } = SHAPES[ring]!;
  return [corner % 4 < 2 ? inset : size - inset, corner % 4 === 0 || corner % 4 === 3 ? size - inset : inset];
}
/** Where the k-th of n waits in its yard. */
export function waitingAt(ring: number, corner: number, k: number, n: number): Point {
  const [x, y] = yardOf(ring, corner);
  const { yard } = SHAPES[ring]!;
  if (n === 1) return [x, y];
  return n === 2 ? [x + (k - 0.5) * yard * 0.8, y] : [x + (k - 1) * yard * 0.54, y + (k === 1 ? -0.34 : 0.26) * yard];
}
/** Where it stands once home. */
export const homeAt = (ring: number, corner: number, k: number, n: number): Point =>
  polar(SHAPES[ring]!, laneAngle(ring, corner), SHAPES[ring]!.nest * 0.62, (k - (n - 1) / 2) * 0.5);
export const cornerOf = (seat: number, seats: number): number => cornersOf(seats)[seat]!;
