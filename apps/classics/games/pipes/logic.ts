// The network of pipes: how pieces join, how a puzzle is solved by reasoning
// alone, and how one is made that has exactly one answer.
import { div, type Rng } from '../../kit/rules/index.ts';

/** The arms of a piece are bits: up 1, right 2, down 4, left 8. */
export const WAYS = [0, 1, 2, 3] as const;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/** The arms after so many quarter turns to the right. */
export const turned = (arms: number, by = 1): number => ((arms << (by & 3)) | (arms >> (4 - (by & 3)))) & 15;
/** Quarter turns to the right from one way round to another: a straight piece needs one at most. */
export const turnsTo = (from: number, to: number): number => [0, 1, 2, 3].find((by) => turned(from, by) === to)!;
export const armsOf = (arms: number): number => (arms & 1) + ((arms >> 1) & 1) + ((arms >> 2) & 1) + (arms >> 3);

export interface Shape {
  cols: number;
  rows: number;
  /** What leaves on one side comes back on the other. */
  wrap: boolean;
}
/** The cell beside each cell in each direction, four by four, or -1. */
export function besides({ cols, rows, wrap }: Shape): number[] {
  return Array.from({ length: cols * rows * 4 }, (_, k) => {
    const col = (div(k, 4) % cols) + DX[k % 4]!;
    const row = div(div(k, 4), cols) + DY[k % 4]!;
    if (wrap) return ((row + rows) % rows) * cols + ((col + cols) % cols);
    return col < 0 || row < 0 || col >= cols || row >= rows ? -1 : row * cols + col;
  });
}
const back = (way: number): number => (way + 2) % 4;

/** How many pieces away from the source the water is when it gets there, or -1 where it does not. */
export function flow(pieces: readonly number[], beside: readonly number[], source: number): number[] {
  const far = pieces.map(() => -1);
  far[source] = 0;
  const queue = [source];
  for (const cell of queue) {
    for (const way of WAYS) {
      const next = beside[cell * 4 + way]!;
      if (next < 0 || far[next]! >= 0 || !(pieces[cell]! & (1 << way)) || !(pieces[next]! & (1 << back(way)))) continue;
      far[next] = far[cell]! + 1;
      queue.push(next);
    }
  }
  return far;
}

// ---------- reasoning ----------

// A cell's choices are bits too: bit n for the piece turned n times from how it
// was given. ALL and ANY hold, for a piece and its choices, the arms that every
// one of them has and the arms that at least one of them has.
const ALL = new Uint8Array(256);
const ANY = new Uint8Array(256);
for (let piece = 0; piece < 16; piece++) {
  for (let open = 0; open < 16; open++) {
    let all = 15;
    let any = 0;
    for (const by of WAYS) {
      if (!(open & (1 << by))) continue;
      all &= turned(piece, by);
      any |= turned(piece, by);
    }
    ALL[piece * 16 + open] = all;
    ANY[piece * 16 + open] = any;
  }
}
const START = Array.from({ length: 16 }, (_, piece) => (piece === 15 || piece === 0 ? 1 : piece === 5 || piece === 10 ? 3 : 15));
const single = (open: number): boolean => (open & (open - 1)) === 0;

class Mind {
  readonly pieces: readonly number[];
  readonly beside: readonly number[];
  private group: Int16Array;

  constructor(pieces: readonly number[], beside: readonly number[]) {
    this.pieces = pieces;
    this.beside = beside;
    this.group = new Int16Array(pieces.length);
  }
  private top(cell: number): number {
    const { group } = this;
    while (group[cell] !== cell) cell = group[cell] = group[group[cell]!]!;
    return cell;
  }
  /** Keeps only the choices that have, or have not, an arm that way. False when none is left. */
  private hold(open: Uint8Array, cell: number, way: number, arm: boolean): boolean {
    const piece = this.pieces[cell]!;
    let left = 0;
    for (const by of WAYS) if (open[cell]! & (1 << by) && ((turned(piece, by) >> way) & 1) === Number(arm)) left |= 1 << by;
    open[cell] = left;
    return left !== 0;
  }
  /** Rules out all that neighbours, loops and closed-off parts rule out. False when nothing fits. */
  settle(open: Uint8Array): boolean {
    const { pieces, beside, group } = this;
    const count = pieces.length;
    for (;;) {
      let more = false;
      // Neighbours agree on the edge between them.
      for (let changed = true; changed; ) {
        changed = false;
        for (let cell = 0; cell < count; cell++) {
          const mine = pieces[cell]! * 16 + open[cell]!;
          for (const way of WAYS) {
            const next = beside[cell * 4 + way]!;
            const any = next < 0 ? 0 : (ANY[pieces[next]! * 16 + open[next]!]! >> back(way)) & 1;
            const all = next < 0 ? 0 : (ALL[pieces[next]! * 16 + open[next]!]! >> back(way)) & 1;
            if ((!any && (ANY[mine]! >> way) & 1) || (all && !((ALL[mine]! >> way) & 1))) {
              if (!this.hold(open, cell, way, all === 1)) return false;
              changed = true;
              break;
            }
          }
        }
      }
      // What is surely joined, in groups.
      for (let cell = 0; cell < count; cell++) group[cell] = cell;
      let groups = count;
      for (let cell = 0; cell < count; cell++) {
        const all = ALL[pieces[cell]! * 16 + open[cell]!]!;
        for (const way of [1, 2]) {
          if (!((all >> way) & 1)) continue;
          const [a, b] = [this.top(cell), this.top(beside[cell * 4 + way]!)];
          if (a === b) return false;
          group[a] = b;
          groups--;
        }
      }
      if (groups === 1) return true;
      // No edge may close a loop, and a group with one way out must take it.
      const exits = new Uint8Array(count);
      const exit = new Int16Array(count);
      for (let cell = 0; cell < count; cell++) {
        const at = pieces[cell]! * 16 + open[cell]!;
        const maybe = ANY[at]! & ~ALL[at]!;
        for (const way of WAYS) {
          if (!((maybe >> way) & 1)) continue;
          const mine = this.top(cell);
          if (mine === this.top(beside[cell * 4 + way]!)) {
            if (!this.hold(open, cell, way, false)) return false;
            more = true;
            break;
          }
          if (exits[mine]! < 2) exits[mine]!++;
          exit[mine] = cell * 4 + way;
        }
      }
      if (more) continue;
      for (let cell = 0; cell < count; cell++) {
        if (group[cell] !== cell) continue;
        if (!exits[cell]) return false;
        if (exits[cell] !== 1) continue;
        if (!this.hold(open, div(exit[cell]!, 4), exit[cell]! % 4, true)) return false;
        more = true;
      }
      if (!more) return true;
    }
  }
  /** Goes on by trying each choice and seeing whether it leads to something impossible. */
  probe(open: Uint8Array): void {
    for (let changed = true; changed; ) {
      changed = false;
      for (let cell = 0; cell < open.length; cell++) {
        for (const by of WAYS) {
          if (single(open[cell]!) || !(open[cell]! & (1 << by))) continue;
          const guess = open.slice();
          guess[cell] = 1 << by;
          if (this.settle(guess)) continue;
          open[cell]! &= ~(1 << by);
          this.settle(open);
          changed = true;
        }
      }
    }
  }
}

export interface Solved {
  /** The arms of each piece in the answer, or 0 where the reasoning leaves it open. */
  answer: number[];
  /** Cells left open. */
  open: number[];
}
/** Solves a puzzle without guessing. `fixed` are the pieces known to be right as they are. */
export function solve(pieces: readonly number[], beside: readonly number[], fixed: readonly boolean[] = [], deep = true): Solved {
  const mind = new Mind(pieces, beside);
  const open = Uint8Array.from(pieces, (piece, cell) => (fixed[cell] ? 1 : START[piece]!));
  mind.settle(open);
  if (deep) mind.probe(open);
  const answer = pieces.map((piece, cell) => (single(open[cell]!) ? turned(piece, 31 - Math.clz32(open[cell]!)) : 0));
  return { answer, open: answer.flatMap((arms, cell) => (arms ? [] : [cell])) };
}

// ---------- making ----------

/** A tree over every cell, grown from the source. No piece has four arms if it can be helped: it would never need a turn. */
function grow(beside: readonly number[], count: number, source: number, rng: Rng): number[] {
  const arms = Array<number>(count).fill(0);
  const edges: number[] = [];
  const reach = (cell: number) => {
    for (const way of WAYS) if (beside[cell * 4 + way]! >= 0) edges.push(cell * 4 + way);
  };
  reach(source);
  for (let left = count - 1, most = 3; left > 0; ) {
    if (!edges.length) {
      most = 4;
      for (let cell = 0; cell < count; cell++) if (arms[cell]) reach(cell);
    }
    // The newest edges more often than the rest: longer runs, fewer bushes.
    const n = rng.chance(1, 3) ? edges.length - 1 - rng.below(Math.min(4, edges.length)) : rng.below(edges.length);
    const edge = edges[n]!;
    edges[n] = edges[edges.length - 1]!;
    edges.pop();
    const [cell, way, next] = [div(edge, 4), edge % 4, beside[edge]!];
    if (arms[next] || armsOf(arms[cell]!) >= most) continue;
    arms[cell]! |= 1 << way;
    arms[next]! |= 1 << back(way);
    reach(next);
    left--;
  }
  return arms;
}

/** The same tree with one edge near `cell` moved elsewhere, or null if this try did not find one. */
function moved(arms: readonly number[], beside: readonly number[], cell: number, rng: Rng): number[] | null {
  const next = [...arms];
  const way = rng.pick(WAYS.filter((one) => arms[cell]! & (1 << one)));
  const other = beside[cell * 4 + way]!;
  next[cell]! &= ~(1 << way);
  next[other]! &= ~(1 << back(way));
  const near = flow(next, beside, cell);
  const ways: number[] = [];
  for (let a = 0; a < arms.length; a++) {
    if (near[a]! < 0 || armsOf(next[a]!) > 2) continue;
    for (const one of WAYS) {
      const b = beside[a * 4 + one]!;
      if (b >= 0 && near[b]! < 0 && armsOf(next[b]!) < 3 && a * 4 + one !== cell * 4 + way) ways.push(a * 4 + one);
    }
  }
  if (!ways.length) return null;
  const edge = rng.pick(ways);
  next[div(edge, 4)]! |= 1 << (edge % 4);
  next[beside[edge]!]! |= 1 << back(edge % 4);
  return next;
}

/** An answer that reasoning alone leads to, so there is no other. */
export function make(shape: Shape, source: number, rng: Rng): number[] {
  const beside = besides(shape);
  const count = shape.cols * shape.rows;
  for (;;) {
    let arms = grow(beside, count, source, rng);
    let open = solve(arms, beside).open;
    for (let tries = 0; open.length && tries < 60 + count; tries++) {
      const other = moved(arms, beside, rng.pick(open), rng);
      if (!other) continue;
      const left = solve(other, beside).open;
      if (left.length <= open.length) [arms, open] = [other, left];
    }
    if (!open.length) return arms;
  }
}
