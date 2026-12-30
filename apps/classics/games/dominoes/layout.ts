// Where the tiles of the line lie. The line runs both ways from the middle and
// bends at the edges like a snake. Once the first double is open on four sides
// there are four arms, each with a corner of the table; a long one goes round
// the tip of a short neighbour and has that corner too. One unit is half a tile.
// Tiles stay where they are while the line grows, so that the eye can follow.
// They are laid anew when the cross opens, when the neighbour that a long arm
// went round grows too, or when they have become small and need not be.
import { high, isDouble, low, other, type Line, type Tile } from './tiles.ts';

export interface Place {
  tile: Tile;
  /** Its middle. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The halves: the left and the right, or the upper and the lower. -1 for one that is open. */
  a: number;
  b: number;
}
/** Where the next tile goes at an end: a double lies across, so it needs another place. */
export interface OpenEnd {
  end: number;
  single: Place;
  double: Place;
}
/** How an arm of a cross uses the corner of the next arm: not at all, folding in its own until it is past the tip of that arm, or going straight down the edge until then. */
type Round = 'no' | 'fold' | 'edge';
/** Where the line bends. */
export interface Room {
  /** By end, how far it runs from the middle. */
  far: number[];
  round: Round[];
  /** By end, how far out the tip of the next arm is, with some room for it to grow. */
  tip: number[];
}
/** By end, the arm whose corner it bends into. */
const NEXT = [2, 3, 1, 0];

/** Between two tiles that touch, and between two runs of the line at a bend. */
const GAP = 0.07, BEND = 0.12;

/** One arm, growing: `u` is the way it sets out, `v` the side it bends to. */
interface Arm {
  dir: 1 | -1;
  /** The edge the next tile goes against, and the middle of the run it is on. */
  u: number;
  v: number;
  /** The last tile was the one at a bend: the middle of it and its far edge. */
  bend: { u: number; v: number } | null;
}
interface Bone {
  u: number;
  v: number;
  /** It lies along `u`. */
  along: boolean;
  /** Its inner half has the lower number of the way it lies. */
  up: boolean;
}

/** What an arm may use of the table. */
interface Span {
  far: number;
  /** The furthest back, once it is past the tip of the next arm; and before that. */
  back: number;
  near: number;
  tip: number;
  edge: boolean;
}

/** The arm with one more tile, and where that lies. It always leaves room to bend. */
function step({ dir, u, v, bend }: Arm, double: boolean, { far, back, near, tip, edge }: Span): { arm: Arm; bone: Bone } {
  // A double in a run at `v` reaches back up by one.
  const least = (v: number) => (v - 1 >= tip ? back : near);
  const bends = 1 + GAP;
  if (bend) {
    // The first of a new run, below the one at the bend.
    const turned = -dir as 1 | -1;
    const from = bend.u - turned / 2;
    const past = bend.v + GAP - 0.5 >= tip;
    const room = ((turned > 0 ? far : past ? back : near) - from) * turned;
    if (room < (double ? 1 : 2) + bends || (edge && turned < 0 && !past)) {
      // Too narrow to run back, or not yet past the next arm: straight on down.
      const middle = bend.v + GAP + 1;
      return { arm: { dir, u, v, bend: { u: bend.u, v: middle + 1 } }, bone: { u: bend.u, v: middle, along: false, up: true } };
    }
    if (double) {
      const middle = bend.v + GAP + 1;
      return { arm: { dir: turned, u: from + turned, v: middle, bend: null }, bone: { u: bend.u, v: middle, along: false, up: true } };
    }
    const middle = bend.v + GAP + 0.5;
    return { arm: { dir: turned, u: from + turned * 2, v: middle, bend: null }, bone: { u: from + turned, v: middle, along: true, up: turned > 0 } };
  }
  const room = ((dir > 0 ? far : least(v)) - u) * dir;
  if (room >= (double ? 1 : 2) + GAP + bends) {
    if (double) return { arm: { dir, u: u + dir * (GAP + 1), v, bend }, bone: { u: u + dir * (GAP + 0.5), v, along: false, up: true } };
    return { arm: { dir, u: u + dir * (GAP + 2), v, bend }, bone: { u: u + dir * (GAP + 1), v, along: true, up: dir > 0 } };
  }
  const at = { u: u + dir * (GAP + 0.5), v: v + 0.5 + BEND };
  return { arm: { dir, u, v, bend: { u: at.u, v: at.v + 1 } }, bone: { ...at, along: false, up: true } };
}

/** The four ways an arm can set out: right bends down, down bends left, and so on round. */
const WAYS = [
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
];
function put(end: number, bone: Bone, tile: Tile, inner: number, outer = other(tile, inner)): Place {
  const { x, y } = WAYS[end]!;
  // `v` is `u` turned a quarter to the right.
  const across = bone.along === (x !== 0);
  const flips = bone.along ? x + y < 0 : x - y < 0;
  const first = bone.up !== flips;
  return { tile, x: bone.u * x - bone.v * y, y: bone.u * y + bone.v * x, w: across ? 2 : 1, h: across ? 1 : 2, a: first ? inner : outer, b: first ? outer : inner };
}

/** The tiles in arms from the middle: the first tile, or the cross once it is open. */
function arms({ laid, ends, cross }: Line): { root: Tile; of: { tile: Tile; inner: number }[][] } {
  const of: { tile: Tile; inner: number }[][] = [[], [], [], []];
  for (const { tile, end, out } of laid.slice(1)) of[end]!.push({ tile, inner: other(tile, out) });
  const root = laid[ends[2]! >= 0 ? cross : 0]!;
  if (root === laid[0]) return { root: root.tile, of };
  // What lay between the first tile and the cross now leads away from the cross.
  const at = of[root.end]!.findIndex((one) => one.tile === root.tile);
  const before = of[root.end]!.splice(0, at + 1).slice(0, -1).reverse();
  const start = laid[0]!.tile;
  const met = root.end === 0 ? low(start) : high(start);
  of[1 - root.end]!.unshift(...before.map(({ tile, inner }) => ({ tile, inner: other(tile, inner) })), { tile: start, inner: met });
  return { root: root.tile, of };
}

export interface Lines {
  tiles: Place[];
  ends: OpenEnd[];
  /** How often it turns back. Twice for a turn soon after another, which makes a knot. */
  bends: number;
}
/** With `open` false the hand is over, and no end needs a place any more. */
export function lineUp(line: Line, room: Room, open = true): Lines {
  const tiles: Place[] = [];
  const ends: OpenEnd[] = [];
  let bends = 0;
  if (!line.laid.length) return { tiles, ends, bends };
  const { root, of } = arms(line);
  const upright = isDouble(root);
  const crossed = line.ends[2]! >= 0;
  tiles.push({ tile: root, x: 0, y: 0, w: upright ? 1 : 2, h: upright ? 2 : 1, a: low(root), b: high(root) });
  for (const [end, list] of of.entries()) {
    // The end across from it is the one beside it in the list.
    const back = -room.far[end ^ 1]!;
    const span: Span = {
      far: room.far[end]!, back, near: crossed ? 1 + GAP : back,
      tip: crossed && room.round[end] === 'no' ? Infinity : room.tip[end]!, edge: crossed && room.round[end] === 'edge',
    };
    let arm: Arm = { dir: 1, u: end < 2 ? (upright ? 0.5 : 1) : 1, v: 0, bend: null };
    let run = 3;
    for (const { tile, inner } of list) {
      const next = step(arm, isDouble(tile), span);
      tiles.push(put(end, next.bone, tile, inner));
      if (!next.arm.bend) run = arm.bend ? 1 : run + 1;
      else if (!arm.bend) bends += run < 3 ? 2 : 1;
      arm = next.arm;
    }
    const half = line.ends[end]!;
    if (open && half >= 0) {
      const slot = (double: boolean) => put(end, step(arm, double, span).bone, half * 11, half, -1);
      ends.push({ end, single: slot(false), double: slot(true) });
    }
  }
  return { tiles, ends, bends };
}

const over = (a: Place, b: Place): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.01;
/** No tile lies on another, and every end has room for the next. */
export function clear({ tiles, ends }: Lines): boolean {
  for (let n = 1; n < tiles.length; n++) for (let k = 0; k < n; k++) if (over(tiles[n]!, tiles[k]!)) return false;
  return ends.every((one, n) => [one.single, one.double].every((slot) => !tiles.some((tile) => over(slot, tile)) && !ends.slice(0, n).some((two) => over(slot, two.single) || over(slot, two.double))));
}

/** How the line lies on a table of w × h: the size of a unit, and where the middle is. The first tiles are large, and shrink as the line reaches out. The middle stays put while there is room. */
export function fit(tiles: Place[], ends: OpenEnd[], w: number, h: number, most: number): { unit: number; x: number; y: number } {
  let left = 0, right = 0, top = 0, bottom = 0;
  const reach = (one: Place) => {
    left = Math.max(left, one.w / 2 - one.x);
    right = Math.max(right, one.x + one.w / 2);
    top = Math.max(top, one.h / 2 - one.y);
    bottom = Math.max(bottom, one.y + one.h / 2);
  };
  tiles.forEach(reach);
  for (const { single, double } of ends) reach(single), reach(double);
  const unit = Math.min(most, w / (left + right), h / (top + bottom));
  const middle = (size: number, before: number, after: number) => Math.min(size - after * unit, Math.max(before * unit, size / 2));
  return { unit, x: middle(w, left, right), y: middle(h, top, bottom) };
}

/** How large the line would be on a table of w × h, less something for every bend. */
const worth = ({ tiles, ends, bends }: Lines, w: number, h: number): number => fit(tiles, ends, w, h, large(w)).unit * (1 - 0.04 * bends);
const changed = <T>(list: T[], at: number, to: T): T[] => list.map((one, n) => (n === at ? to : one));
const FARS = Array.from({ length: 44 }, (_, n) => 4.5 + n / 2);
/** Tiles larger than this gain nothing: fewer bends are worth more. */
const large = (w: number): number => (w > 600 ? 44 : 32);
/** Where to bend, so that a line is large and easy to follow on a table of w × h. */
function best(line: Line, w: number, h: number, open: boolean): Room {
  const crossed = line.ends[2]! >= 0;
  let room: Room = { far: [5, 5, 5, 5], round: ['no', 'no', 'no', 'no'], tip: [0, 0, 0, 0] }, most = 0;
  const attempt = (far: number[], round: Round[]) => {
    const one: Room = { far, round, tip: tips(line, far) };
    const laid = lineUp(line, one, open);
    const now = worth(laid, w, h);
    if (now > most && clear(laid)) [room, most] = [one, now];
  };
  for (const round of crossed ? (['no', 'fold', 'edge'] as const) : (['no'] as const)) {
    for (let across = 4.5; across <= 26; across++) {
      for (let down = 5; down <= (crossed ? 20 : 5); down += 1.5) attempt([across, across, down, down], [round, round, round, round]);
    }
  }
  // Then each arm by itself.
  for (let turn = 0; turn < 2; turn++) {
    for (let end = 0; end < (crossed ? 4 : 2); end++) {
      for (const round of crossed ? (['no', 'fold', 'edge'] as const) : (['no'] as const)) {
        for (const far of FARS) attempt(changed(room.far, end, far), changed(room.round, end, round));
      }
    }
  }
  return room;
}
/** How far out each next arm reaches, with its open end and one tile more. */
function tips(line: Line, far: number[]): number[] {
  if (line.ends[2]! < 0) return [0, 0, 0, 0];
  const out = arms(line).of.map((list, end) => {
    let u = end < 2 ? 0.5 : 1;
    for (const { tile } of list) u += GAP + (isDouble(tile) ? 1 : 2);
    return Math.min(far[end]!, u + 2 * (GAP + 2));
  });
  return NEXT.map((next) => out[next]! + GAP);
}

/** Where to bend from the start, or once the cross opens: as if the line had grown long already, evenly at its ends. */
export function reach(line: Line, w: number, h: number, set: number): Room {
  // Most hands are over before four tiles in five are laid.
  return best(longer(line, (set === 9 ? 38 : 22) - line.laid.length), w, h, true);
}
/** The line with more tiles, spread over its ends. Every fourth is a double. */
function longer(line: Line, more: number): Line {
  const whole: Line = line.laid.length ? { ...line, laid: [...line.laid] } : { laid: [{ tile: 11, end: 0, out: 1 }], ends: [1, 1, -1, -1], cross: -1 };
  for (let n = 0; n < more; n++) whole.laid.push({ tile: n % 4 === 3 ? 11 : 1, end: n % (whole.ends[2]! >= 0 ? 4 : 2), out: 1 });
  return whole;
}
/** The same bends as before, while they still leave every end room, unless others would show a line that has become small or crooked much better. */
export function rebend(line: Line, room: Room, w: number, h: number, open = true): Room {
  const now = lineUp(line, room, open);
  const fits = clear(now);
  if (fits && worth(now, w, h) >= 24) return room;
  // With some tiles to spare, or it would have to bend anew again soon.
  const other = best(open ? longer(line, 4) : line, w, h, open);
  return !fits || worth(lineUp(line, other, open), w, h) > worth(now, w, h) * 1.2 ? other : room;
}
