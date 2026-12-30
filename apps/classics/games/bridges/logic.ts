// The islands and how to reason about them: which bridges have to be there,
// which cannot, and why. No guessing: a puzzle that gives way to `solve` has
// exactly one answer. make.ts makes puzzles by it, rules.ts gives hints by it.

/** Two islands in one line with nothing between them. `a` is the one further left or up. */
export interface Link {
  a: number;
  b: number;
  down: boolean;
}
export interface Sea {
  cols: number;
  /** The cell of each island, row by row. */
  cells: number[];
  /** How many bridges each island has at the end. */
  needs: number[];
  links: Link[];
  /** The links of each island. */
  of: number[][];
  /** The links that each link would cross. */
  cross: number[][];
}

const row = (cell: number, cols: number): number => (cell / cols) | 0;

/** Islands in the order of their cells: every link follows from where they are. */
export function seaOf(cols: number, cells: number[], needs: number[]): Sea {
  const links: Link[] = [];
  const of: number[][] = cells.map(() => []);
  const above = new Map<number, number>();
  for (let b = 0; b < cells.length; b++) {
    const col = cells[b]! % cols;
    const up = above.get(col);
    const left = b > 0 && row(cells[b - 1]!, cols) === row(cells[b]!, cols) ? b - 1 : undefined;
    for (const [a, down] of [[up, true], [left, false]] as const) {
      if (a === undefined) continue;
      of[a]!.push(links.length);
      of[b]!.push(links.length);
      links.push({ a, b, down });
    }
    above.set(col, b);
  }
  const cross: number[][] = links.map(() => []);
  links.forEach((one, n) => {
    if (one.down) return;
    const y = row(cells[one.a]!, cols);
    const from = cells[one.a]! % cols, to = cells[one.b]! % cols;
    links.forEach((other, k) => {
      const x = cells[other.a]! % cols;
      if (!other.down || x <= from || x >= to || row(cells[other.a]!, cols) >= y || row(cells[other.b]!, cols) <= y) return;
      cross[n]!.push(k);
      cross[k]!.push(n);
    });
  });
  return { cols, cells, needs, links, of, cross };
}

/** What is known: at least `lo` and at most `hi` bridges on each link. */
export interface Known {
  lo: number[];
  hi: number[];
}
/** 1 at a glance: count what is round one island. 2: what would cut islands off. 3: the last way out of a part of the sea, and trying a bridge in one's head. */
export type Hard = 1 | 2 | 3;
/** Islands that show why something cannot be: one that cannot be filled, or a group cut off from the rest. */
export interface Clash {
  kind: 'fill' | 'apart';
  islands: number[];
}

const sum = (of: number[], values: number[]): number => {
  let all = 0;
  for (const n of of) all += values[n]!;
  return all;
};
const others = (sea: Sea, link: number, island: number): number => (sea.links[link]!.a === island ? sea.links[link]!.b : sea.links[link]!.a);

/** What is known of a board with these bridges on it, before any thought. */
export function known(sea: Sea, counts: number[]): Known {
  return { lo: [...counts], hi: counts.map((_, n) => (sea.cross[n]!.some((k) => counts[k]! > 0) ? 0 : 2)) };
}

/** Counts round each island in `from`, and wherever that leads. */
export function count(sea: Sea, { lo, hi }: Known, from: number[]): Clash | null {
  const queue = [...from];
  const waits = new Set(queue);
  for (let n = 0; n < queue.length; n++) {
    const island = queue[n]!;
    waits.delete(island);
    const of = sea.of[island]!;
    const need = sea.needs[island]!;
    const least = sum(of, lo), most = sum(of, hi);
    if (least > need || most < need) return { kind: 'fill', islands: [island] };
    for (const link of of) {
      const low = Math.max(lo[link]!, need - most + hi[link]!);
      const high = Math.min(hi[link]!, need - least + lo[link]!);
      if (low === lo[link] && high === hi[link]) continue;
      const touched = [others(sea, link, island), island];
      if (low > 0 && lo[link] === 0) {
        for (const crossed of sea.cross[link]!) {
          if (lo[crossed]) return { kind: 'fill', islands: [island] };
          if (hi[crossed]) {
            hi[crossed] = 0;
            touched.push(sea.links[crossed]!.a, sea.links[crossed]!.b);
          }
        }
      }
      lo[link] = low;
      hi[link] = high;
      for (const one of touched) {
        if (waits.has(one)) continue;
        waits.add(one);
        queue.push(one);
      }
      // The sums above are old now: this island comes round again.
      break;
    }
  }
  return null;
}

/** Every island that can be reached from one over links with something on them. */
export function reach(sea: Sea, from: number, on: number[], without = -1): number[] {
  const found = [from];
  const seen = new Set(found);
  for (const island of found) {
    for (const link of sea.of[island]!) {
      if (!on[link] || link === without) continue;
      const next = others(sea, link, island);
      if (seen.has(next)) continue;
      seen.add(next);
      found.push(next);
    }
  }
  return found;
}

/** Groups that have all their bridges and are not the whole sea. */
export function apart(sea: Sea, counts: number[]): number[][] {
  const groups: number[][] = [];
  const seen = new Set<number>();
  for (let island = 0; island < sea.cells.length; island++) {
    if (seen.has(island)) continue;
    const group = reach(sea, island, counts);
    for (const one of group) seen.add(one);
    if (group.length < sea.cells.length && group.every((one) => sum(sea.of[one]!, counts) === sea.needs[one])) groups.push(group);
  }
  return groups;
}

/** What a player would see to be wrong, once what follows from a bridge is counted out. */
function clash(sea: Sea, now: Known, from: number[]): Clash | null {
  const full = count(sea, now, from);
  if (full) return full;
  const [cut] = apart(sea, now.lo);
  if (cut) return { kind: 'apart', islands: cut };
  const all = reach(sea, 0, now.hi);
  return all.length === sea.cells.length ? null : { kind: 'apart', islands: smaller(sea, all) };
}
const smaller = (sea: Sea, side: number[]): number[] => (side.length * 2 <= sea.cells.length ? side : sea.cells.flatMap((_, one) => (side.includes(one) ? [] : [one])));

/** One thing found out: this link has at least, or at most, so many bridges. */
export interface Found {
  link: number;
  way: 'lo' | 'hi';
  to: number;
  hard: 2 | 3;
  rule: 'apart' | 'exit' | 'trial';
  clash: Clash;
}

/** A bridge that would close a group too early. */
function closing(sea: Sea, { lo, hi }: Known): Found | null {
  const missing = sea.needs.map((need, island) => need - sum(sea.of[island]!, lo));
  for (let link = 0; link < sea.links.length; link++) {
    const more = hi[link]! - lo[link]!;
    const { a, b } = sea.links[link]!;
    if (!more || missing[a] !== more || missing[b] !== more) continue;
    const group = [...new Set([...reach(sea, a, lo), ...reach(sea, b, lo)])];
    if (group.length < sea.cells.length && group.every((one) => one === a || one === b || !missing[one])) return { link, way: 'hi', to: hi[link]! - 1, hard: 2, rule: 'apart', clash: { kind: 'apart', islands: group } };
  }
  return null;
}
/** The only way left from one part of the sea to another. */
function exit(sea: Sea, { lo, hi }: Known): Found | null {
  for (let link = 0; link < sea.links.length; link++) {
    if (lo[link] || !hi[link]) continue;
    const side = reach(sea, sea.links[link]!.a, hi, link);
    if (side.length < sea.cells.length && !side.includes(sea.links[link]!.b)) return { link, way: 'lo', to: 1, hard: 3, rule: 'exit', clash: { kind: 'apart', islands: smaller(sea, side) } };
  }
  return null;
}
/** Suppose one bridge fewer, or one more, and look where it leads. */
function trial(sea: Sea, now: Known): Found | null {
  for (const way of ['lo', 'hi'] as const) {
    for (let link = 0; link < sea.links.length; link++) {
      if (now.lo[link] === now.hi[link]) continue;
      const then = { lo: [...now.lo], hi: [...now.hi] };
      const { a, b } = sea.links[link]!;
      const from = [a, b];
      if (way === 'lo') then.hi[link] = then.lo[link]!;
      else {
        then.lo[link] = then.hi[link]!;
        for (const crossed of sea.cross[link]!) {
          then.hi[crossed] = 0;
          from.push(sea.links[crossed]!.a, sea.links[crossed]!.b);
        }
      }
      const wrong = clash(sea, then, from);
      if (wrong) return { link, way, to: way === 'lo' ? now.lo[link]! + 1 : now.hi[link]! - 1, hard: 3, rule: 'trial', clash: wrong };
    }
  }
  return null;
}
/** The easiest thing to find out next, beyond counting. */
export const look = (sea: Sea, now: Known, most: Hard): Found | null => (most >= 2 ? closing(sea, now) : null) ?? (most >= 3 ? (exit(sea, now) ?? trial(sea, now)) : null);

/** Writes down what was found. Gives the islands to count again. */
export function learn(sea: Sea, now: Known, { link, way, to }: Found): number[] {
  const { a, b } = sea.links[link]!;
  const from = [a, b];
  if (way === 'lo') {
    for (const crossed of now.lo[link] ? [] : sea.cross[link]!) {
      now.hi[crossed] = 0;
      from.push(sea.links[crossed]!.a, sea.links[crossed]!.b);
    }
  }
  now[way][link] = to;
  return from;
}

export interface Solved extends Known {
  /** Links not settled: none, if this puzzle has one answer that can be reasoned out. */
  open: number[];
  /** How often each harder rule was needed. */
  used: Record<Found['rule'], number>;
}
/** Solves it as far as `most` goes. */
export function solve(sea: Sea, most: Hard): Solved {
  const now = known(sea, sea.links.map(() => 0));
  const used = { apart: 0, exit: 0, trial: 0 };
  let from = sea.cells.map((_, island) => island);
  for (;;) {
    if (count(sea, now, from)) break;
    const found = look(sea, now, most);
    if (!found) break;
    used[found.rule]++;
    from = learn(sea, now, found);
  }
  return { ...now, used, open: sea.links.flatMap((_, link) => (now.lo[link] === now.hi[link] ? [] : [link])) };
}

/** The next bridge to build, and what there is to see. */
export interface Step {
  link: number;
  count: number;
  hard: Hard;
  /** `count`: this island cannot do with fewer. The others are those of `Found`. */
  rule: 'count' | 'exit' | 'trial';
  /** The islands it is about. */
  islands: number[];
  /** Links where no bridge fits, for a reason that has to be thought out. */
  no: number[];
  /** For `trial`: what would go wrong without it. */
  kind?: Clash['kind'];
}
/** What to build next on a board where every bridge is right. null when all is built. */
export function step(sea: Sea, counts: number[]): Step | null {
  const now = known(sea, counts);
  const no = new Set<number>();
  let hard: Hard = 1;
  for (;;) {
    // One island at a time, so that there is one reason to show.
    let changed = true;
    while (changed) {
      changed = false;
      for (let island = 0; island < sea.cells.length; island++) {
        const of = sea.of[island]!;
        const need = sea.needs[island]!;
        const least = sum(of, now.lo), most = sum(of, now.hi);
        for (const link of of) {
          const low = need - most + now.hi[link]!;
          if (low > now.lo[link]!) return { link, count: low, hard, rule: 'count', islands: [island], no: of.filter((one) => no.has(one)) };
          const high = need - least + now.lo[link]!;
          if (high >= now.hi[link]!) continue;
          now.hi[link] = high;
          changed = true;
        }
      }
    }
    const found = look(sea, now, 3);
    if (!found) return null;
    hard = Math.max(hard, found.hard) as Hard;
    if (found.way === 'lo' && found.rule !== 'apart') return { link: found.link, count: found.to, hard, rule: found.rule, islands: found.clash.islands, no: [], kind: found.clash.kind };
    learn(sea, now, found);
    no.add(found.link);
  }
}
