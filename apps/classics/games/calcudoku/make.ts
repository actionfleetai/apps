// Making calcudoku: a Latin square cut into cages, mended until it gives way to
// the reasoning its level asks for, and so has one answer.
import { type Rng } from '../../kit/rules/index.ts';
import { bit, fieldOf, fill, lines, single, solve, until, type Area, type Field, type Hard, type Law } from '../../kit/engines/grids/rules.ts';
import { resultOf, signsOf, waysOf, type Cage, type Clues, type Sign } from './cages.ts';

export type Signs = 'plus' | 'minus' | 'all' | 'hidden';

// ---------- what the clues say ----------

/** All the ways of a cage, whatever its sign. */
function each(size: number, cage: Cage, open: readonly number[], found: (digits: readonly number[]) => void): void {
  for (const sign of signsOf(cage)) waysOf(size, cage, sign, open, found);
}
function kept(size: number, cage: Cage, open: readonly number[]): number[] {
  const left = open.map(() => 0);
  each(size, cage, open, (digits) => {
    for (let k = 0; k < left.length; k++) left[k]! |= bit(digits[k]!);
  });
  return left;
}
function alone(size: number, cage: Cage): Law[] {
  const { cells } = cage;
  const every = (1 << size) - 1;
  if (cells.length < 3) return [{ rule: cells.length === 1 ? 'one' : 'cage', hard: 1, cells, narrow: (open) => kept(size, cage, open) }];
  return [
    // Which digits make the result at all, with those that stand already.
    { rule: 'cage', hard: 1, cells, narrow: (open) => kept(size, cage, open.map((bits) => (single(bits) ? bits : every))).map((bits, k) => bits & open[k]!) },
    { rule: 'ways', hard: 2, cells, narrow: (open) => kept(size, cage, open) },
  ];
}
/** A digit that every way of a cage puts in this line is nowhere else in the line. */
function holds(size: number, cage: Cage, line: Area): Law[] {
  const inside = cage.cells.flatMap((at, k) => (line.cells.includes(at) ? [k] : []));
  if (inside.length < 2 || inside.length === size) return [];
  const others = line.cells.filter((at) => !cage.cells.includes(at));
  const n = cage.cells.length;
  return [{
    rule: 'holds', hard: 2, cells: [...cage.cells, ...others], own: cage.cells,
    narrow(open) {
      let always = -1;
      each(size, cage, open.slice(0, n), (digits) => {
        let bits = 0;
        for (const k of inside) bits |= bit(digits[k]!);
        always &= bits;
      });
      return always === -1 ? open.map(() => 0) : open.map((bits, k) => (k < n ? bits : bits & ~always));
    },
  }];
}
/** The cages that lie in one line, all together: its digits are each used once. */
function shared(size: number, cages: Cage[], line: Area): Law[] {
  const own = cages.filter((cage) => cage.cells.length > 1 && cage.cells.every((at) => line.cells.includes(at)));
  if (!own.length) return [];
  const parts = [
    ...own.map((cage) => ({ cage, places: cage.cells.map((at) => line.cells.indexOf(at)) })),
    ...line.cells.flatMap((at, k) => (own.some((cage) => cage.cells.includes(at)) ? [] : [{ cage: null, places: [k] }])),
  ];
  return [{
    rule: 'line', hard: 3, cells: line.cells,
    narrow(open) {
      // Which digits each part can take, as sets; then which sets go together.
      const takes = parts.map(({ cage, places }) => {
        const sets = new Map<number, number[]>();
        const add = (digits: readonly number[]) => {
          const used = digits.reduce((bits, digit) => bits | bit(digit), 0);
          const by = sets.get(used) ?? places.map(() => 0);
          digits.forEach((digit, k) => (by[k]! |= bit(digit)));
          sets.set(used, by);
        };
        if (cage) each(size, cage, places.map((k) => open[k]!), add);
        else for (let digit = 1; digit <= size; digit++) if (open[places[0]!]! & bit(digit)) add([digit]);
        return sets;
      });
      const before: Set<number>[] = [new Set([0])];
      for (const sets of takes) {
        const next = new Set<number>();
        for (const used of before.at(-1)!) for (const set of sets.keys()) if (!(used & set)) next.add(used | set);
        before.push(next);
      }
      const left = open.map(() => 0);
      let after = new Set([(1 << size) - 1]);
      for (let n = takes.length - 1; n >= 0; n--) {
        const good = new Set<number>();
        for (const [set, by] of takes[n]!) {
          let any = false;
          for (const used of after) {
            if ((used & set) !== set || !before[n]!.has(used & ~set)) continue;
            good.add(used & ~set);
            any = true;
          }
          if (any) parts[n]!.places.forEach((place, k) => (left[place]! |= by[k]!));
        }
        after = good;
      }
      return left;
    },
  }];
}
export function fieldFor({ size, cages }: Clues): Field {
  const areas = lines(size);
  return fieldOf(size, size * size, areas, [
    ...cages.flatMap((cage) => alone(size, cage)),
    ...cages.flatMap((cage) => areas.flatMap((line) => holds(size, cage, line))),
    ...areas.flatMap((line) => shared(size, cages, line)),
  ]);
}

// ---------- making ----------

export interface Made {
  puzzle: Clues;
  givens: number[];
  answer: number[];
}
/** By level: how often a cage is meant to have one, two, three or four cells. */
const SIZES: Record<Hard, readonly number[]> = { 1: [1, 7, 3, 0], 2: [0, 5, 6, 1], 3: [0, 2, 5, 4] };
/** Longer results do not fit the corner of a cell. */
const MOST = 999;

const near = (size: number, at: number): number[] => [...(at % size ? [at - 1] : []), ...(at % size < size - 1 ? [at + 1] : []), ...(at >= size ? [at - size] : []), ...(at < size * (size - 1) ? [at + size] : [])];
function whole(size: number, cells: readonly number[]): boolean {
  const met = [cells[0]!];
  for (const at of met) for (const next of near(size, at)) if (cells.includes(next) && !met.includes(next)) met.push(next);
  return met.length === cells.length;
}

function attempt(size: number, signs: Signs, hard: Hard, enough: number, rng: Rng): Made & { took: Hard; ones: number } {
  const all = size * size;
  const answer = fill(fieldOf(size, all, lines(size), []), Array(all).fill(0), rng);
  const most = hard === 1 ? 3 : 4;
  const sign = (cells: number[]): Cage => {
    const digits = cells.map((at) => answer[at]!);
    const can = (cells.length === 2 && signs !== 'plus' ? (signs === 'minus' ? ['+', '−', '−'] : ['+', '−', '×', '÷', '÷']) : cells.length > 1 && signs !== 'plus' && signs !== 'minus' ? ['+', '×', '×'] : ['+']) as Sign[];
    const one = rng.pick(can.filter((sign) => resultOf(sign, digits) > 0 && resultOf(sign, digits) <= MOST));
    return { cells, result: resultOf(one, digits), sign: cells.length === 1 || signs === 'hidden' ? null : one };
  };

  // Cages grow from cells at random. What is left alone joins a neighbour with room.
  const home: number[] = Array(all).fill(-1);
  let groups: number[][] = [];
  const weights = SIZES[hard].flatMap((often, k) => Array<number>(often).fill(k + 1));
  for (const from of rng.shuffle([...home.keys()])) {
    if (home[from]! >= 0) continue;
    const cells = [from];
    home[from] = groups.length;
    for (const wanted = rng.pick(weights); cells.length < wanted; ) {
      const edge = cells.flatMap((at) => near(size, at)).filter((at) => home[at]! < 0);
      if (!edge.length) break;
      const next = rng.pick(edge);
      home[next] = groups.length;
      cells.push(next);
    }
    groups.push(cells);
  }
  for (const [n, cells] of groups.entries()) {
    const host = cells.length === 1 ? near(size, cells[0]!).map((at) => home[at]!).filter((one) => groups[one]!.length < most) : [];
    if (!host.length || (hard === 1 && rng.chance(1, 2))) continue;
    const to = rng.pick(host);
    groups[to]!.push(cells[0]!);
    home[cells[0]!] = to;
    groups[n] = [];
  }
  groups = groups.filter((cells) => cells.length);
  const caged = (cells: number[]) => sign([...cells].sort((a, b) => a - b));
  let cages = groups.map(caged);
  const givens: number[] = Array(all).fill(0);
  const look = (cages: Cage[]) => solve(fieldFor({ size, cages }), givens, hard)!;
  let now = look(cages);

  /** The cages with one cell gone over to a neighbour that has room. A cage of one is gone with it. */
  const passed = (from: Cage): Cage[] | null => {
    const loose = from.cells.filter((one) => from.cells.length < 3 || whole(size, from.cells.filter((other) => other !== one)));
    const one = rng.pick(loose);
    const to = cages.filter((cage) => cage !== from && cage.cells.length < most && near(size, one).some((other) => cage.cells.includes(other)));
    if (!to.length) return null;
    const host = rng.pick(to);
    return cages.flatMap((cage) => (cage === from ? (from.cells.length > 1 ? [caged(from.cells.filter((other) => other !== one))] : []) : [cage === host ? caged([...host.cells, one]) : cage]));
  };
  // Mending: where it does not give way, a cage gets another sign or passes a cell on; after a while cells come loose.
  for (let n = 0; now.left.length; n++) {
    const at = rng.pick(now.left);
    const from = cages.find((cage) => cage.cells.includes(at))!;
    const late = n >= size * 4;
    let next: Cage[] | null;
    if (late) {
      const one = rng.pick(from.cells.filter((one) => from.cells.length < 3 || whole(size, from.cells.filter((other) => other !== one))));
      next = cages.flatMap((cage) => (cage === from ? [caged(from.cells.filter((other) => other !== one)), caged([one])] : [cage]));
    } else next = from.cells.length > 2 && rng.chance(1, 2) ? passed(from) : cages.map((cage) => (cage === from ? caged(from.cells) : cage));
    if (!next) continue;
    const then = look(next);
    if (!late && then.left.length > now.left.length) continue;
    [cages, now] = [next, then];
  }
  // Then it gives less away, for as long as it still gives way: cells that stand alone join a neighbour, and an easy one gets harder.
  const ones = () => cages.filter((cage) => cage.cells.length === 1);
  for (let n = 0; n < POLISH[size]! * (signs === 'all' || signs === 'hidden' ? 2 : 1) && (now.hard < hard || ones().length > enough); n++) {
    const next = passed(rng.pick(ones().length > enough ? ones() : cages));
    if (!next) continue;
    const then = look(next);
    if (!then.left.length && then.hard >= now.hard) [cages, now] = [next, then];
  }
  cages.sort((a, b) => a.cells[0]! - b.cells[0]!);
  return { puzzle: { size, cages }, givens, answer, took: now.hard, ones: ones().length };
}

/** By size: so many are made at most until one is as hard as asked and gives little away. */
const TRIES: Record<number, number> = { 3: 20, 4: 20, 5: 16, 6: 6, 7: 2, 8: 1 };
/** And so many changes are tried on each to get it there; twice as many where products make them quick to weigh. */
const POLISH: Record<number, number> = { 3: 6, 4: 10, 5: 25, 6: 30, 7: 40, 8: 40 };
export function make(size: number, signs: Signs, hard: Hard, rng: Rng): Made {
  const enough = hard === 1 ? size - 1 : size >> 1;
  const { puzzle, givens, answer } = until(TRIES[size]!, () => attempt(size, signs, hard, enough, rng), (one) => (hard - one.took) * 10 + Math.max(0, one.ones - enough));
  return { puzzle, givens, answer };
}
