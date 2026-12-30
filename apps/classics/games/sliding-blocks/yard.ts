// A yard and what can slide in it: where every piece can get to, and the
// shortest way out. The rules, the hint and make.ts all use this one search.
import { div } from '../../kit/rules/index.ts';

/** `along`: pieces keep to their own line. If not, they slide any way there is room. */
export interface Yard {
  cols: number;
  rows: number;
  along: boolean;
  /** Width and height of each piece. The first is the one to bring out. */
  sizes: [number, number][];
  /** Where the first piece has to come: the cell of its top left corner. */
  gate: number;
}

/** What one size of piece can do, worked out once. A cell set is two numbers of 24 bits, enough for 48 cells. */
interface Shape {
  low: Int32Array;
  high: Int32Array;
  /** By place: the places one step away. */
  near: number[][];
  /** Two random numbers for each place: a position is told by the sum of its pieces', whichever of two equal pieces is where. */
  sign: Int32Array;
  check: Int32Array;
}
const known = new Map<string, Shape>();
function shapeOf({ cols, rows, along }: Yard, w: number, h: number): Shape {
  const key = `${cols}/${rows}/${along}/${w}/${h}`;
  let shape = known.get(key);
  if (shape) return shape;
  const cells = cols * rows;
  shape = { low: new Int32Array(cells), high: new Int32Array(cells), near: [], sign: new Int32Array(cells), check: new Int32Array(cells) };
  let luck = (w * 73 + h * 7919) | 0;
  const next = () => {
    luck = (luck + 0x9e3779b9) | 0;
    let mixed = Math.imul(luck ^ (luck >>> 16), 0x85ebca6b);
    mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
    return mixed ^ (mixed >>> 16);
  };
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx]) => !along || (dx !== 0) === w > h);
  for (let at = 0; at < cells; at++) {
    const x = at % cols, y = div(at, cols);
    shape.sign[at] = next();
    shape.check[at] = next();
    shape.near.push([]);
    if (x + w > cols || y + h > rows) continue;
    for (let cell = 0; cell < cells; cell++) {
      const cx = cell % cols, cy = div(cell, cols);
      if (cx < x || cx >= x + w || cy < y || cy >= y + h) continue;
      if (cell < 24) shape.low[at]! |= 1 << cell;
      else shape.high[at]! |= 1 << (cell - 24);
    }
    for (const [dx, dy] of steps) if (x + dx! >= 0 && x + dx! + w <= cols && y + dy! >= 0 && y + dy! + h <= rows) shape.near[at]!.push((y + dy!) * cols + x + dx!);
  }
  known.set(key, shape);
  return shape;
}
const shapesOf = (yard: Yard) => yard.sizes.map(([w, h]) => shapeOf(yard, w, h));

/** Every place a piece can slide to in one move, the nearest first. */
export function reach(yard: Yard, at: number[], piece: number): number[] {
  const shapes = shapesOf(yard);
  let low = 0, high = 0;
  for (const [n, shape] of shapes.entries()) {
    if (n === piece) continue;
    low |= shape.low[at[n]!]!;
    high |= shape.high[at[n]!]!;
  }
  const shape = shapes[piece]!;
  const places = [at[piece]!];
  for (let k = 0; k < places.length; k++) {
    for (const to of shape.near[places[k]!]!) if (!(shape.low[to]! & low) && !(shape.high[to]! & high) && !places.includes(to)) places.push(to);
  }
  return places.slice(1);
}

export interface Step {
  piece: number;
  to: number;
}
/** Positions, each found once, in the order they were found: so by the number of moves. */
export class Search {
  yard: Yard;
  count = 0;
  /** The places of all pieces, position after position. */
  places: Uint8Array;
  parent: Int32Array;
  /** Moves from where the search began. */
  depth: Uint16Array;
  /** The first position found with the way out clear, or -1. */
  out = -1;
  private shapes: Shape[];
  private sign: Int32Array;
  private check: Int32Array;
  /** Where a position is in the lists, by its sign: 0 for nothing there, or its number + 1. */
  private table: Int32Array;

  constructor(yard: Yard, most: number) {
    this.yard = yard;
    this.shapes = shapesOf(yard);
    this.places = new Uint8Array(most * yard.sizes.length);
    this.parent = new Int32Array(most);
    this.depth = new Uint16Array(most);
    this.sign = new Int32Array(most);
    this.check = new Int32Array(most);
    let size = 1024;
    while (size < most * 2) size *= 2;
    this.table = new Int32Array(size);
  }
  /** The slot a position is in, or would be in. */
  private slot(sign: number, check: number): number {
    const mask = this.table.length - 1;
    for (let slot = sign & mask; ; slot = (slot + 1) & mask) {
      const n = this.table[slot]! - 1;
      if (n < 0 || (this.sign[n] === sign && this.check[n] === check)) return slot;
    }
  }
  /** Looks from one position or several until the way out is found, or with `all` at every position there is. False when there are more than `most`. */
  run(from: number[][], all = false): boolean {
    const { shapes, places, table } = this;
    const pieces = shapes.length;
    const most = this.parent.length;
    for (const at of from) {
      const found = this.count++;
      for (const [n, place] of at.entries()) {
        places[found * pieces + n] = place;
        this.sign[found] = (this.sign[found]! + shapes[n]!.sign[place]!) | 0;
        this.check[found] = (this.check[found]! + shapes[n]!.check[place]!) | 0;
      }
      this.parent[found] = -1;
      table[this.slot(this.sign[found]!, this.check[found]!)] = found + 1;
      if (at[0] === this.yard.gate) this.out = found;
    }
    const queue = new Uint8Array(48);
    for (let now = 0; now < this.count && (all || this.out < 0); now++) {
      const base = now * pieces;
      let low = 0, high = 0;
      for (let n = 0; n < pieces; n++) {
        low |= shapes[n]!.low[places[base + n]!]!;
        high |= shapes[n]!.high[places[base + n]!]!;
      }
      for (let n = 0; n < pieces; n++) {
        const shape = shapes[n]!;
        const here = places[base + n]!;
        const freeLow = ~low | shape.low[here]!, freeHigh = ~high | shape.high[here]!;
        let length = 1;
        queue[0] = here;
        for (let k = 0; k < length; k++) {
          search: for (const to of shape.near[queue[k]!]!) {
            if (shape.low[to]! & ~freeLow || shape.high[to]! & ~freeHigh) continue;
            for (let j = 0; j < length; j++) if (queue[j] === to) continue search;
            queue[length++] = to;
            const newSign = (this.sign[now]! - shape.sign[here]! + shape.sign[to]!) | 0;
            const newCheck = (this.check[now]! - shape.check[here]! + shape.check[to]!) | 0;
            const slot = this.slot(newSign, newCheck);
            if (table[slot]) continue;
            if (this.count === most) return false;
            const found = this.count++;
            table[slot] = found + 1;
            this.sign[found] = newSign;
            this.check[found] = newCheck;
            this.parent[found] = now;
            this.depth[found] = this.depth[now]! + 1;
            places.copyWithin(found * pieces, base, base + pieces);
            places[found * pieces + n] = to;
            if (n === 0 && to === this.yard.gate && this.out < 0) this.out = found;
          }
        }
      }
    }
    return true;
  }
  at(n: number): number[] {
    const pieces = this.shapes.length;
    return [...this.places.subarray(n * pieces, (n + 1) * pieces)];
  }
}

/** Every level has fewer positions than this, so a search always ends with an answer. */
export const MOST = 70_000;

/** The fewest moves from here to the way out, or null when there is no way. */
export function solve(yard: Yard, at: number[]): Step[] | null {
  const search = new Search(yard, MOST);
  search.run([at]);
  if (search.out < 0) return null;
  const steps: Step[] = [];
  for (let n = search.out; search.parent[n]! >= 0; n = search.parent[n]!) {
    const before = search.at(search.parent[n]!), after = search.at(n);
    const piece = after.findIndex((place, k) => place !== before[k]);
    steps.unshift({ piece, to: after[piece]! });
  }
  return steps;
}

// ---------- levels as text ----------

/** A level is drawn row by row, each piece with a letter of its own. `A` comes out; a full stop is water, or bare floor. */
export function read(text: string, along: boolean): { yard: Yard; at: number[] } {
  const rows = text.split('/');
  const cols = rows[0]!.length;
  const cells = [...rows.join('')];
  const letters = [...new Set(cells)].filter((one) => one !== '.').sort();
  const at = letters.map((one) => cells.indexOf(one));
  const sizes = letters.map((one, n): [number, number] => {
    const last = cells.lastIndexOf(one);
    return [(last % cols) - (at[n]! % cols) + 1, div(last, cols) - div(at[n]!, cols) + 1];
  });
  // A boat sails out over the top. The big block goes out at the middle of the foot.
  const gate = along ? at[0]! % cols : (rows.length - 2) * cols + 1;
  return { yard: { cols, rows: rows.length, along, sizes, gate }, at };
}
