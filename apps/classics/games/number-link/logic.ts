// The reasoning of number link. Between two cells that touch, the line either
// goes on or it does not: puzzles are settled one such step at a time. The
// puzzles are chosen with it (weave.ts), and a hint and the computer players
// find the answer with it, from the marks alone.
import { gridOf } from '../../kit/rules/index.ts';

export interface Marks {
  cols: number;
  rows: number;
  /** The two cells of each pair. */
  ends: number[][];
  /** Whether every cell is used. */
  fill: boolean;
}
export interface Answers {
  /** Up to `most` answers: for each pair the cells of its line, from its first mark to its second. */
  found: number[][][];
  /** Pairs in the order in which their lines came to be known, the plainest first. */
  order: number[];
  /** Steps that only follow from trying the other way and seeing it fail. */
  tried: number;
  /** Times it had to guess, and look further than that. */
  guessed: number;
  /** It looked at more boards than it was allowed, so there may be more answers. */
  spent: boolean;
}

/** The steps between neighbours, for a board of one shape. */
interface Net {
  size: number;
  from: Uint8Array;
  to: Uint8Array;
  /** Four a cell: the steps that touch it, or -1. */
  touch: Int16Array;
}
const nets = new Map<number, Net>();
function netOf(cols: number, rows: number): Net {
  const known = nets.get(cols * 100 + rows);
  if (known) return known;
  const { size, step } = gridOf(cols, rows);
  const pairs: [number, number][] = [];
  for (let at = 0; at < size; at++) for (const next of [step(at, 1, 0), step(at, 0, 1)]) if (next >= 0) pairs.push([at, next]);
  const touch = new Int16Array(size * 4).fill(-1);
  const many = new Uint8Array(size);
  pairs.forEach((pair, n) => pair.forEach((at) => (touch[at * 4 + many[at]++] = n)));
  const net = { size, from: Uint8Array.from(pairs, ([a]) => a), to: Uint8Array.from(pairs, ([, b]) => b), touch };
  nets.set(cols * 100 + rows, net);
  return net;
}

const OPEN = 0, ON = 1, OFF = 2;
const NONE = 255;

/** What is known so far. */
class Known {
  steps: Uint8Array;
  /** By cell: steps taken there, and steps still open. */
  on: Uint8Array;
  open: Uint8Array;
  /** For a cell that ends a piece of line: the other end of the piece. Itself, if it is a cell alone. */
  far: Uint8Array;
  /** The pair a piece belongs to, by each end of it. */
  pair: Uint8Array;
  /** Pairs still to join. */
  left: number;

  constructor(steps: Uint8Array, on: Uint8Array, open: Uint8Array, far: Uint8Array, pair: Uint8Array, left: number) {
    this.steps = steps;
    this.on = on;
    this.open = open;
    this.far = far;
    this.pair = pair;
    this.left = left;
  }
  copy(): Known {
    return new Known(this.steps.slice(), this.on.slice(), this.open.slice(), this.far.slice(), this.pair.slice(), this.left);
  }
}

export function answers(marks: Marks, most = 2, budget = 20_000): Answers {
  const { cols, rows, ends, fill } = marks;
  const net = netOf(cols, rows);
  const { size, from, to, touch } = net;
  const need = new Uint8Array(size).fill(2);
  const first = new Known(new Uint8Array(from.length), new Uint8Array(size), new Uint8Array(size), new Uint8Array(size), new Uint8Array(size).fill(NONE), ends.length);
  for (let at = 0; at < size; at++) {
    first.far[at] = at;
    for (let k = 0; k < 4; k++) if (touch[at * 4 + k] >= 0) first.open[at]++;
  }
  ends.forEach((pair, n) => pair.forEach((at) => {
    need[at] = 1;
    first.pair[at] = n;
  }));

  const out: Answers = { found: [], order: [], tried: 0, guessed: 0, spent: false };
  let looked = 0;

  // Cells to look at again.
  const queue = new Uint8Array(size * 4);
  const waits = new Uint8Array(size);
  let length = 0;
  const again = (at: number) => {
    if (waits[at]) return;
    waits[at] = 1;
    queue[length++] = at;
  };

  const off = (known: Known, step: number): void => {
    known.steps[step] = OFF;
    known.open[from[step]]--;
    known.open[to[step]]--;
    again(from[step]);
    again(to[step]);
  };
  /** Takes a step. False when it cannot be: a ring, or two marks that are not a pair. */
  const take = (known: Known, step: number): boolean => {
    const a = from[step], b = to[step];
    const { on, open, far, pair } = known;
    if (on[a] >= need[a] || on[b] >= need[b] || far[a] === b) return false;
    const p = pair[a], q = pair[b];
    if (p !== NONE && q !== NONE && p !== q) return false;
    known.steps[step] = ON;
    on[a]++;
    on[b]++;
    open[a]--;
    open[b]--;
    const c = far[a], d = far[b];
    far[c] = d;
    far[d] = c;
    pair[c] = pair[d] = p !== NONE ? p : q;
    if (on[c] === need[c] && on[d] === need[d]) known.left--;
    again(a);
    again(b);
    again(c);
    again(d);
    return true;
  };
  /** Follows everything that must be. False when it cannot be so. */
  const follow = (known: Known): boolean => {
    const { steps, on, open, far, pair } = known;
    let fine = true;
    while (length) {
      const at = queue[--length];
      waits[at] = 0;
      if (!fine) continue;
      const wants = need[at] - on[at];
      if (wants === 0) {
        if (open[at]) for (let k = 0; k < 4; k++) if (touch[at * 4 + k] >= 0 && steps[touch[at * 4 + k]] === OPEN) off(known, touch[at * 4 + k]);
        continue;
      }
      // A cell that need not be used is no trouble until a line comes in.
      const free = !fill && need[at] === 2 && on[at] === 0;
      if (open[at] < wants) {
        if (!free) fine = false;
        else if (open[at]) for (let k = 0; k < 4; k++) if (touch[at * 4 + k] >= 0 && steps[touch[at * 4 + k]] === OPEN) off(known, touch[at * 4 + k]);
        continue;
      }
      // Steps that would close a ring, or join two that are no pair.
      for (let k = 0; k < 4; k++) {
        const step = touch[at * 4 + k];
        if (step < 0 || steps[step] !== OPEN) continue;
        const next = from[step] === at ? to[step] : from[step];
        if (on[next] >= need[next] || (far[at] === next && next !== at) || (pair[at] !== NONE && pair[next] !== NONE && pair[at] !== pair[next])) off(known, step);
      }
      if (open[at] < wants) {
        if (!free) fine = false;
        else again(at);
        continue;
      }
      if (open[at] === wants && !free) {
        for (let k = 0; k < 4 && fine; k++) {
          const step = touch[at * 4 + k];
          if (step >= 0 && steps[step] === OPEN) fine = take(known, step);
        }
      }
    }
    return fine;
  };

  const place = new Int16Array(size);
  const stack = new Uint8Array(size);
  /** Whether each pair can still reach its other mark through what is open, and no cell is shut in without a line. */
  const reachable = (known: Known): boolean => {
    const { steps, on, open, far, pair } = known;
    place.fill(-1);
    for (let start = 0; start < size; start++) {
      if (place[start] >= 0 || on[start] >= need[start]) continue;
      let high = 1;
      let heads = 0;
      stack[0] = start;
      place[start] = start;
      while (high) {
        const at = stack[--high];
        if (pair[at] !== NONE) heads++;
        // A piece of line goes through walls: whoever comes in at one end leaves by the other.
        const other = far[at];
        if (place[other] < 0) {
          place[other] = start;
          stack[high++] = other;
        }
        for (let k = 0; k < 4; k++) {
          const step = touch[at * 4 + k];
          if (step < 0 || steps[step] !== OPEN) continue;
          const next = from[step] === at ? to[step] : from[step];
          if (place[next] >= 0) continue;
          place[next] = start;
          stack[high++] = next;
        }
      }
      if (!heads && fill) return false;
    }
    for (const [a, b] of ends) {
      // The loose end of the piece at each mark.
      const c = far[a], d = far[b];
      if (c !== b && place[c] !== place[d]) return false;
    }
    return true;
  };
  const settle = (known: Known): boolean => follow(known) && reachable(known);

  /** Tries each open step at a loose end both ways, and keeps what is left when one fails. */
  const look = (known: Known, count: boolean): boolean => {
    for (let changed = true; changed && known.left; ) {
      changed = false;
      for (let at = 0; at < size; at++) {
        if (known.pair[at] === NONE || known.on[at] >= need[at]) continue;
        for (let k = 0; k < 4; k++) {
          const step = touch[at * 4 + k];
          if (step < 0 || known.steps[step] !== OPEN) continue;
          looked++;
          const other = known.copy();
          if (take(other, step) && settle(other)) continue;
          clear();
          if (count) out.tried++;
          off(known, step);
          if (!settle(known)) return false;
          changed = true;
        }
      }
      if (count) note(known);
    }
    return true;
  };
  const clear = () => {
    while (length) waits[queue[--length]] = 0;
  };
  /** Pairs joined by now, in the order they came. */
  const note = (known: Known) => {
    ends.forEach(([a, b], n) => {
      if (known.far[a] === b && !out.order.includes(n)) out.order.push(n);
    });
  };
  const lines = (known: Known): number[][] =>
    ends.map(([a, b]) => {
      const line = [a];
      for (let at = a, by = -1; at !== b; ) {
        for (let k = 0; k < 4; k++) {
          const step = touch[at * 4 + k];
          if (step < 0 || step === by || known.steps[step] !== ON) continue;
          at = from[step] === at ? to[step] : from[step];
          by = step;
          break;
        }
        line.push(at);
      }
      return line;
    });

  const search = (known: Known, deep: number): void => {
    if (!look(known, deep === 0)) return clear();
    if (known.left === 0) {
      if (!fill || !loose(known)) out.found.push(lines(known));
      return;
    }
    if (looked > budget) {
      out.spent = true;
      return;
    }
    out.guessed++;
    // The loose end with the fewest ways on.
    let best = -1;
    for (let at = 0; at < size; at++) if (known.pair[at] !== NONE && known.on[at] < need[at] && (best < 0 || known.open[at] < known.open[best])) best = at;
    for (let k = 0; k < 4; k++) {
      const step = touch[best * 4 + k];
      if (step < 0 || known.steps[step] !== OPEN) continue;
      const other = known.copy();
      if (take(other, step) && settle(other)) search(other, deep + 1);
      clear();
      if (out.found.length >= most || out.spent) return;
    }
  };
  const loose = (known: Known): boolean => {
    for (let at = 0; at < size; at++) if (known.on[at] < need[at]) return true;
    return false;
  };

  for (let at = 0; at < size; at++) again(at);
  if (!settle(first)) return out;
  note(first);
  search(first, 0);
  out.found.length = Math.min(out.found.length, most);
  // Lines known only after a guess come last, the short ones first.
  const answer = out.found[0];
  if (answer) out.order.push(...ends.map((_, n) => n).filter((n) => !out.order.includes(n)).sort((a, b) => answer[a].length - answer[b].length || a - b));
  return out;
}
