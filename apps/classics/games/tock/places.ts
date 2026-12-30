// Where every hollow of the board is. The ring runs round leaves, four or six
// of them, made of circles that touch: a long way in little room. The view and
// the pictures (art.py) both take their places from here. 1 is from one hollow
// to the next; the middle of the board is 0, 0; y goes down.
import { HOME, PART, YARD } from './rules.ts';

interface Shape {
  /** How round a leaf is, and the bay between two; how far out the middle of each lies. */
  leaf: number;
  bay: number;
  leafAt: number;
  bayAt: number;
  /** The four hollows of a yard round this point of the bay: how far out it lies, and how far they are from it. */
  yardAt: number;
  yard: readonly [number, number];
  /** From the middle to the rim of the board. */
  rim: number;
}
const SHAPES: Record<number, Shape> = {
  4: { leaf: 2.6, bay: 1.4, leafAt: 5.58, bayAt: 3.29, yardAt: 6.95, yard: [0.8, 0.8], rim: 9 },
  6: { leaf: 2.5, bay: 1.3, leafAt: 6.81, bayAt: 4.21, yardAt: 8.2, yard: [0.84, 0.66], rim: 10.1 },
};
export const shapeOf = (arms: number): Shape => SHAPES[arms]!;

type Point = readonly [number, number];
/** The arms begin at the bottom and go round with the clock. */
const turned = ([x, y]: Point, turn: number): Point => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];

/** A place on the ring of the first arm, `along` from its tip as a share of the way to the next arm's. */
function onRing(arms: number, along: number): Point {
  const { leaf, bay, leafAt, bayAt } = shapeOf(arms);
  const half = Math.PI / arms;
  const late = along > 0.5;
  // Measured from the tip along the leaf, then along the bay to its deepest point.
  const [mx, my] = [bayAt * Math.cos(half), bayAt * Math.sin(half)];
  const leafTurn = Math.atan2(my, mx - leafAt);
  const from = Math.atan2(-my, leafAt - mx);
  const bayTurn = from - (half - Math.PI);
  const long = leaf * leafTurn + bay * bayTurn;
  const at = 2 * (late ? 1 - along : along) * long;
  const [x, y]: Point =
    at < leaf * leafTurn
      ? [leafAt + leaf * Math.cos(at / leaf), leaf * Math.sin(at / leaf)]
      : [mx + bay * Math.cos(from - (at - leaf * leafTurn) / bay), my + bay * Math.sin(from - (at - leaf * leafTurn) / bay)];
  return late ? turned([x, -y], 2 * half) : [x, y];
}

/** The middle of a place, for a board whose arm `below` is the one at the bottom. */
export function placeAt(arms: number, armOf: (seat: number) => number, place: number, below = 0): Point {
  const spin = (arm: number) => Math.PI / 2 + ((arm - below) * 2 * Math.PI) / arms;
  if (place < HOME) return turned(onRing(arms, (place % PART) / PART), spin(Math.floor(place / PART)));
  const { leaf, leafAt, yardAt, yard } = shapeOf(arms);
  const arm = armOf(Math.floor((place % 100) / 4));
  const k = place % 4;
  if (place < YARD) return turned([leafAt + leaf - 1 - k, 0], spin(arm));
  const [out, wide] = yard;
  const corner: Point = [[0, out], [wide, 0], [-wide, 0], [0, -out]][k]! as unknown as Point;
  return turned([yardAt + corner[1], corner[0]], spin(arm) + Math.PI / arms);
}
