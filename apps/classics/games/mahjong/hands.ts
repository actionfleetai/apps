// What a hand is, and what it could be: how many tiles it is away from being
// complete, which tiles would help, and what it is worth once it is. The rules,
// the computer player and the help on the page all use this one count.
import { DRAGONS, isEnd, isHonour, KINDS, ownerOf, suitOf, WINDS, type Kind, type Tile } from './tiles.ts';

/** Three or four tiles that go together. */
export interface Group {
  chow: boolean;
  /** The kind, or the lowest of a chow. */
  kind: Kind;
}

// ---------- how far away ----------

/**
 * Of nine kinds in a row: the most half groups there can be beside so many
 * whole ones, at [groups * 2 + (1 with a pair kept apart)]. -1 where it cannot be.
 */
type Shape = readonly number[];
const kept = new Map<number, Shape>();
const NONE: Shape = [0, -1, -1, -1, -1, -1, -1, -1, -1, -1];

function shapeOf(counts: readonly number[], from: number, length: number, runs: boolean): Shape {
  let key = runs ? 1 : 0;
  let any = 0;
  for (let n = 0; n < length; n++) {
    key = key * 5 + counts[from + n]!;
    any += counts[from + n]!;
  }
  if (!any) return NONE;
  // The winds and dragons are seven in a row, and must not be taken for a suit.
  key = key * 2 + (length === 9 ? 0 : 1);
  const known = kept.get(key);
  if (known) return known;
  const left = counts.slice(from, from + length);
  const best: number[] = Array(10).fill(-1);
  const go = (n: number, groups: number, halves: number, pair: number): void => {
    while (n < length && !left[n]) n++;
    if (n >= length) {
      const at = groups * 2 + pair;
      if (halves > best[at]!) best[at] = halves;
      return;
    }
    const use = (tiles: readonly number[], groups: number, halves: number, pair: number) => {
      if (groups + halves > 4) return;
      for (const one of tiles) left[one]--;
      if (tiles.every((one) => left[one]! >= 0)) go(n, groups, halves, pair);
      for (const one of tiles) left[one]++;
    };
    if (left[n]! >= 3) use([n, n, n], groups + 1, halves, pair);
    if (left[n]! >= 2) {
      if (!pair) use([n, n], groups, halves, 1);
      use([n, n], groups, halves + 1, pair);
    }
    if (runs) {
      if (n + 2 < length && left[n + 1] && left[n + 2]) use([n, n + 1, n + 2], groups + 1, halves, pair);
      if (n + 1 < length && left[n + 1]) use([n, n + 1], groups, halves + 1, pair);
      if (n + 2 < length && left[n + 2]) use([n, n + 2], groups, halves + 1, pair);
    }
    // This one stays alone.
    const alone = left[n]!;
    left[n] = 0;
    go(n + 1, groups, halves, pair);
    left[n] = alone;
  };
  go(0, 0, 0, 0);
  if (kept.size > 30_000) kept.clear();
  kept.set(key, best);
  return best;
}
function both(a: Shape, b: Shape): Shape {
  if (a === NONE) return b;
  if (b === NONE) return a;
  const out: number[] = Array(10).fill(-1);
  for (let one = 0; one < 10; one++) {
    if (a[one]! < 0) continue;
    for (let two = 0; two < 10; two++) {
      if (b[two]! < 0 || (one & 1 && two & 1) || (one >> 1) + (two >> 1) > 4) continue;
      const at = one + two;
      const halves = a[one]! + b[two]!;
      if (halves > out[at]!) out[at] = halves;
    }
  }
  return out;
}

export interface Aim {
  /** Groups still to make: four, less those that lie on the table. */
  groups: number;
  chows: boolean;
  /** Seven pairs count too. */
  pairs: boolean;
  /** The suits it may hold: one bit each, winds and dragons the fourth. 15 is all. */
  suits?: number;
}
const FAR = 20;

/** How many tiles have to come before the hand is complete: 0 it is, 1 it waits for one. */
export function awayFrom(counts: readonly number[], { groups, chows, pairs, suits = 15 }: Aim): number {
  let shape: Shape = NONE;
  let held = 0;
  for (let suit = 0; suit < 4; suit++) {
    if (!((suits >> suit) & 1)) continue;
    const length = suit === 3 ? 7 : 9;
    shape = both(shape, shapeOf(counts, suit * 9, length, chows && suit < 3));
    for (let n = 0; n < length; n++) held += counts[suit * 9 + n]!;
  }
  let best = FAR;
  for (let at = 0; at < 10; at++) {
    const most = shape[at]!;
    const whole = at >> 1, pair = at & 1;
    if (most < 0 || whole > groups) continue;
    const halves = Math.min(most, groups - whole);
    const bare = groups - whole - halves + 1 - pair;
    // What is begun from nothing takes one loose tile: when there is none left, that has to come as well.
    const loose = held - whole * 3 - halves * 2 - pair * 2;
    best = Math.min(best, 2 * (groups - whole) - halves + 1 - pair + Math.max(0, bare - loose));
  }
  if (groups < 4) return best;
  if (pairs) {
    let two = 0, one = 0;
    for (let kind = 0; kind < KINDS; kind++) {
      if (!((suits >> suitOf(kind)) & 1)) continue;
      two += counts[kind]! >> 1;
      one += counts[kind]! & 1;
    }
    two = Math.min(7, two);
    best = Math.min(best, 7 - two + Math.max(0, 7 - two - one));
  }
  return suits === 15 ? Math.min(best, awayFromOrphans(counts)) : best;
}
const isOrphan = (kind: Kind) => isHonour(kind) || isEnd(kind);
function awayFromOrphans(counts: readonly number[]): number {
  let kinds = 0, pair = 0;
  for (let kind = 0; kind < KINDS; kind++) {
    if (!counts[kind] || !isOrphan(kind)) continue;
    kinds++;
    if (counts[kind]! > 1) pair = 1;
  }
  return 14 - kinds - pair;
}

/** The kinds that would bring the hand nearer. `counts` is as it is without a tile to throw away. */
export function helpful(counts: number[], aim: Aim, away = awayFrom(counts, aim)): Kind[] {
  const out: Kind[] = [];
  for (let kind = 0; kind < KINDS; kind++) {
    if (counts[kind]! >= 4) continue;
    counts[kind]++;
    if (awayFrom(counts, aim) < away) out.push(kind);
    counts[kind]--;
  }
  return out;
}

// ---------- what it is worth ----------

export interface Setting {
  /** The winner's own wind and that of the round: 0 east to 3 north. */
  own: number;
  round: number;
  /** Drawn by the winner, not thrown away by another. */
  self: boolean;
  /** With the last tile of the wall, or the last one thrown away. */
  last: boolean;
  /** With the tile drawn after a kong. */
  kong: boolean;
  /** With the tile another added to a pung. */
  robbed: boolean;
  /** The winner's flowers; null when none are played with. */
  flowers: readonly Tile[] | null;
  /** Nothing was claimed. */
  closed: boolean;
  chows: boolean;
  pairs: boolean;
}
export interface Fan {
  name: string;
  fan: number;
}
/** No hand counts for more. */
export const LIMIT = 10;
/** What a hand of so many fan is worth. It doubles up to four fan, then every second. */
export const BASE = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128] as const;

/** Every way to lay tiles out as groups and one pair. */
function layouts(counts: number[], chows: boolean): { groups: Group[]; pair: Kind }[] {
  const out: { groups: Group[]; pair: Kind }[] = [];
  const groups: Group[] = [];
  let pair = -1;
  const go = (kind: number): void => {
    while (kind < KINDS && !counts[kind]) kind++;
    if (kind >= KINDS) {
      if (pair >= 0) out.push({ groups: [...groups], pair });
      return;
    }
    if (counts[kind]! >= 3) {
      counts[kind] -= 3;
      groups.push({ chow: false, kind });
      go(kind);
      groups.pop();
      counts[kind] += 3;
    }
    if (chows && !isHonour(kind) && kind % 9 < 7 && counts[kind + 1] && counts[kind + 2]) {
      for (const one of [0, 1, 2]) counts[kind + one]--;
      groups.push({ chow: true, kind });
      go(kind);
      groups.pop();
      for (const one of [0, 1, 2]) counts[kind + one]++;
    }
    if (counts[kind]! >= 2 && pair < 0) {
      counts[kind] -= 2;
      pair = kind;
      go(kind);
      pair = -1;
      counts[kind] += 2;
    }
  };
  go(0);
  return out;
}

export const flowerFan = (flowers: readonly Tile[], own: number): Fan[] => {
  const out: Fan[] = [];
  if (!flowers.length) return [{ name: 'No flowers', fan: 1 }];
  const mine = flowers.filter((tile) => ownerOf(tile) === own).length;
  if (mine) out.push({ name: mine > 1 ? 'Both own flowers' : 'Own flower', fan: mine });
  for (const [name, season] of [['All four flowers', false], ['All four seasons', true]] as const) {
    if (flowers.filter((tile) => tile >= 140 === season).length === 4) out.push({ name, fan: 2 });
  }
  return out;
};

const sum = (list: readonly Fan[]): number => list.reduce((all, one) => all + one.fan, 0);

/**
 * What a complete hand is worth, with everything it counts for; null when it is
 * not complete. `counts` is what the winner holds with the last tile, `melds`
 * what lies on the table.
 */
export function worthOf(counts: number[], melds: readonly Group[], at: Setting): { fan: number; fans: Fan[] } | null {
  const luck: Fan[] = [];
  const add = (list: Fan[], yes: boolean, name: string, fan: number) => void (yes && list.push({ name, fan }));
  add(luck, at.self, 'Self-drawn', 1);
  add(luck, at.kong, 'After a kong', 1);
  add(luck, at.robbed, 'Robbing the kong', 1);
  add(luck, at.last, 'Last tile', 1);
  if (at.flowers) luck.push(...flowerFan(at.flowers, at.own));

  let suits = 0;
  const see = (kind: Kind) => void (suits |= 1 << suitOf(kind));
  for (let kind = 0; kind < KINDS; kind++) if (counts[kind]) see(kind);
  for (const one of melds) see(one.kind);
  const plain = suits & 7;
  const oneSuit = (list: Fan[]) => {
    if (suits === 8) list.push({ name: 'All winds and dragons', fan: LIMIT });
    else if ((plain & (plain - 1)) === 0) list.push(suits & 8 ? { name: 'One suit with honours', fan: 3 } : { name: 'One suit, no honours', fan: 7 });
  };

  const ways: Fan[][] = [];
  if (!melds.length) {
    if (awayFromOrphans(counts) === 0) ways.push([{ name: 'Thirteen orphans', fan: LIMIT }]);
    if (at.pairs && counts.every((count) => count % 2 === 0)) {
      const list = [{ name: 'Seven pairs', fan: 4 }];
      oneSuit(list);
      ways.push(list);
    }
  }
  for (const { groups, pair } of layouts(counts, at.chows)) {
    const all = [...melds, ...groups];
    if (all.length !== 4) continue;
    const pungs = all.filter((one) => !one.chow).map((one) => one.kind);
    const list: Fan[] = [];
    add(list, at.closed, 'Concealed hand', 1);
    add(list, pungs.length === 0, 'All chows', 1);
    add(list, pungs.length === 4, 'All pungs', 3);
    oneSuit(list);
    const dragons = pungs.filter((kind) => kind >= DRAGONS);
    if (dragons.length === 3) list.push({ name: 'Three great dragons', fan: 8 });
    else if (dragons.length === 2 && pair >= DRAGONS) list.push({ name: 'Three small dragons', fan: 5 });
    else for (const kind of dragons) list.push({ name: `Pung of ${['red', 'green', 'white'][kind - DRAGONS]} dragons`, fan: 1 });
    const winds = pungs.filter((kind) => kind >= WINDS && kind < DRAGONS);
    if (winds.length === 4) list.push({ name: 'Four great winds', fan: LIMIT });
    else if (winds.length === 3 && pair >= WINDS && pair < DRAGONS) list.push({ name: 'Four small winds', fan: 6 });
    else {
      add(list, winds.includes(WINDS + at.own), 'Pung of own wind', 1);
      add(list, winds.includes(WINDS + at.round), 'Pung of the round’s wind', 1);
    }
    ways.push(list);
  }
  if (!ways.length) return null;
  const best = ways.reduce((a, b) => (sum(b) > sum(a) ? b : a));
  const fans = [...best, ...luck];
  return { fan: Math.min(LIMIT, sum(fans)), fans: fans.length ? fans : [{ name: 'A plain hand', fan: 0 }] };
}
