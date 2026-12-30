// Where everything stands. One unit is the width of a stone; the pictures look
// a little down on the table, so what is behind is higher up.
import type { State } from './rules.ts';

export interface Place {
  heap: number;
  /** Its place in the heap, from the bottom up, or in the row, from the left. */
  at: number;
  /** The middle of its foot. */
  x: number;
  y: number;
}
export interface Layout {
  kind: 'stacks' | 'ground' | 'pins';
  cols: number;
  rows: number;
  /** Those behind come first. */
  places: Place[];
  /** Where each heap says how many it has. */
  counts: { x: number; y: number }[];
  /** Places in a long line where nothing stands. */
  gaps?: { x: number; y: number }[];
  /** The line that long rows of pins stand along, as an SVG path. */
  line?: string;
}

/** From one stone in a stack to the next. */
export const STEP = 0.37;

function stacks(sizes: number[]): Layout {
  const pitch = sizes.length < 3 ? 1.6 : 1.16;
  const floor = (Math.max(...sizes) - 1) * STEP + 0.82;
  const middle = (heap: number) => (heap + 0.5) * pitch;
  return {
    kind: 'stacks', cols: sizes.length * pitch, rows: floor + 0.78,
    places: sizes.flatMap((size, heap) => Array.from({ length: size }, (_, at) => ({ heap, at, x: middle(heap), y: floor - at * STEP }))),
    counts: sizes.map((_, heap) => ({ x: middle(heap), y: floor + 0.46 })),
  };
}

/** One big heap, too high to stack: a triangle on the ground, and the last of it is its tip. */
function pile(size: number): Layout {
  const wide = Math.ceil((Math.sqrt(8 * size + 1) - 1) / 2);
  const places: Place[] = [];
  for (let row = 0; row < wide; row++) {
    for (let n = 0; n <= row && places.length < size; n++) places.push({ heap: 0, at: size - 1 - places.length, x: wide / 2 + n - row / 2, y: 0.72 + row * 0.66 });
  }
  return { kind: 'ground', cols: wide, rows: 0.72 + (wide - 1) * 0.66 + 0.34, places, counts: [{ x: 0.5, y: 0.5 }] };
}

function rows(sizes: number[]): Layout {
  const cols = Math.max(...sizes) * 0.86 + 0.2;
  return {
    kind: 'pins', cols, rows: sizes.length * 1.36 + 0.1, counts: [],
    places: sizes.flatMap((size, heap) => Array.from({ length: size }, (_, at) => ({ heap, at, x: cols / 2 + (at - (size - 1) / 2) * 0.86, y: 1.16 + heap * 1.36 }))),
  };
}

/** From one pin to the next, round the bend. */
const APART = 1.02;

/** On a broad screen the row stands in one curve, the middle nearest. */
function curve(sizes: number[]): Layout {
  const slots = sizes.reduce((sum, size) => sum + size, sizes.length - 1);
  const [pitch, left, top, deep] = [0.84, 0.5, 1.14, 2.8];
  const long = (slots - 1) * pitch;
  const point = (n: number) => ({ x: left + n * pitch, y: top + deep * (1 - (1 - (2 * n) / (slots - 1)) ** 2) });
  let before = 0;
  const places: Place[] = [];
  const gaps: { x: number; y: number }[] = [];
  sizes.forEach((size, heap) => {
    if (heap) gaps.push(point(before - 1));
    for (let at = 0; at < size; at++) places.push({ heap, at, ...point(before + at) });
    before += size + 1;
  });
  return {
    kind: 'pins', cols: long + 2 * left, rows: top + deep + 0.34, counts: [], gaps,
    places: places.sort((a, b) => a.y - b.y),
    line: `M${left} ${top}q${long / 2} ${2 * deep} ${long} 0`,
  };
}

/** One row or two is too long to stand straight on a phone: it goes round a bend, with a gap between the two. */
function bend(sizes: number[]): Layout {
  const all = sizes.reduce((sum, size) => sum + size, sizes.length - 1);
  const long = (all - 1) * APART;
  const round = long * 0.165;
  const side = (long - Math.PI * round) / 2;
  const [left, top] = [0.55, 1.14];
  const point = (n: number): [number, number] => {
    const far = n * APART;
    if (far < side) return [left, top + far];
    if (far > long - side) return [left + 2 * round, top + long - far];
    const turn = (far - side) / round;
    return [left + round - round * Math.cos(turn), top + side + round * Math.sin(turn)];
  };
  let before = 0;
  const places = sizes.flatMap((size, heap) => {
    const from = before;
    before += size + 1;
    return Array.from({ length: size }, (_, at) => {
      const [x, y] = point(from + at);
      return { heap, at, x, y };
    });
  });
  return {
    kind: 'pins', cols: 2 * (round + left), rows: top + side + round + 0.34, counts: [],
    places: places.sort((a, b) => a.y - b.y),
    gaps: sizes.slice(1).map((_, n) => point(sizes.slice(0, n + 1).reduce((sum, size) => sum + size, n))).map(([x, y]) => ({ x, y })),
    line: `M${left} ${top}v${side}a${round} ${round} 0 0 0 ${2 * round} 0v${-side}`,
  };
}

export function layoutOf({ o, heaps }: State, broad: boolean): Layout {
  const sizes = heaps.map((heap) => heap.length);
  if (o.from === 'row') {
    if (sizes.length > 2) return rows(sizes);
    // Twenty-one side by side would be too small, even there.
    return broad && sizes.reduce((sum, size) => sum + size, 0) < 16 ? curve(sizes) : bend(sizes);
  }
  return sizes.length === 1 ? pile(sizes[0]!) : stacks(sizes);
}
