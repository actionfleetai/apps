// What goes together in Casino: which cards on the table one card takes, and
// what can be built with it. The rules ask it whether a move is legal; the page
// asks it what to light.
import { rank, type Card } from '../../kit/rules/cards.ts';

/** 'pair': jacks, queens and kings only take their like. 'count': they are 11, 12, 13. 'high': an ace is 14 too. */
export type Faces = 'pair' | 'count' | 'high';

/** A card on the table, or a build. */
export interface Pile {
  /** Its place on the table. It keeps it, so that nothing moves that was not touched. */
  at: number;
  cards: Card[];
  /** What a build counts; 0 for a loose card. */
  value: number;
  /** Who built it last; -1 for a loose card. */
  by: number;
  /** How many sets of that value a build has: 0 for a loose card. With two or more it can no longer be raised. */
  sets: number;
}

/** What a card counts in a sum: nothing for a court card that only pairs. */
export function counts(card: Card, faces: Faces): number[] {
  const n = rank(card) + 1;
  if (n > 10 && faces === 'pair') return [];
  return n === 1 && faces === 'high' ? [1, 14] : [n];
}
/** What a card counts when it takes a build. Aces that are 1 or 14 are built as 14: were both open, one ace could owe two builds. */
const full = (card: Card, faces: Faces): number => counts(card, faces).at(-1) ?? 0;
export const holds = (hand: readonly Card[], value: number, faces: Faces): boolean => hand.some((card) => full(card, faces) === value);

const without = <T>(list: readonly T[], n: number): T[] => list.filter((_, k) => k !== n);

/** Whether these piles, in the order of `ordered`, go into sets of `value`, with none left over. `failed` has the ranks that did not, not to try them again. */
function covers(value: number, piles: readonly Pile[], faces: Faces, failed = new Set<string>()): boolean {
  if (!piles.length) return true;
  const [first, ...rest] = piles as [Pile, ...Pile[]];
  if (first.sets) return first.value === value && covers(value, rest, faces, failed);
  const key = piles.map((pile) => (pile.sets ? `=${pile.value}` : rank(pile.cards[0]!))).join();
  if (failed.has(key)) return false;
  if (counts(first.cards[0]!, faces).some((n) => fills(value - n, value, rest, faces, failed))) return true;
  failed.add(key);
  return false;
}
/** The same, with one set begun that still lacks `left`. */
function fills(left: number, value: number, piles: readonly Pile[], faces: Faces, failed = new Set<string>(), from = 0): boolean {
  if (left <= 0) return left === 0 && covers(value, piles, faces, failed);
  return piles.some((pile, k) => {
    // Of two alike the second does no better than the first.
    if (k < from || pile.sets || (k > from && !piles[k - 1]!.sets && rank(piles[k - 1]!.cards[0]!) === rank(pile.cards[0]!))) return false;
    return counts(pile.cards[0]!, faces).some((n) => fills(left - n, value, without(piles, k), faces, failed, k));
  });
}
/** Large cards first: they leave the fewest ways to go wrong. */
const ordered = (piles: readonly Pile[], faces: Faces): Pile[] => {
  const size = (pile: Pile) => pile.value || Math.max(0, ...counts(pile.cards[0]!, faces));
  return [...piles].sort((a, b) => size(b) - size(a));
};

/** Whether `card` takes just these piles. */
export function takes(card: Card, piles: readonly Pile[], faces: Faces): boolean {
  if (!piles.length) return false;
  const values = counts(card, faces);
  // One court card, or all three: with two left on the table the last pair could never be made.
  if (!values.length) return piles.length !== 2 && piles.every((pile) => rank(pile.cards[0]!) === rank(card));
  return values.some((value) => covers(value, ordered(piles, faces), faces));
}

/** Whether `card` makes a build of `value` with just these piles, whoever holds what. */
export function builds(card: Card, value: number, piles: readonly Pile[], faces: Faces): boolean {
  if (!piles.length) return false;
  const all = ordered(piles, faces);
  return counts(card, faces).some((n) => {
    // A set by itself, beside those that are there.
    if (n >= value) return n === value && covers(value, all, faces);
    return all.some((pile, k) => pile.sets === 1 && pile.value + n === value && covers(value, without(all, k), faces)) || fills(value - n, value, all, faces);
  });
}
/** How many sets of `value` there are, with `card` among them. */
export function setsOf(card: Card, value: number, piles: readonly Pile[], faces: Faces): number {
  const loose = [card, ...piles.filter((pile) => !pile.sets).map((pile) => pile.cards[0]!)];
  let sum = piles.reduce((all, pile) => all + pile.value * pile.sets, 0) + loose.reduce((all, one) => all + counts(one, faces)[0]!, 0);
  // Aces went in as 1. If that does not come out even, some of them are 14.
  while (sum % value) sum += 13;
  return sum / value;
}

/** All ways to put disjoint sets of `value` together, as bits, the first given first. At most `most` of them. */
function unions(groups: readonly number[], begun: readonly number[], most: number): number[] {
  const found = new Set<number>(), seen = new Set<number>();
  const add = (mask: number) => {
    if (seen.has(mask)) return;
    seen.add(mask);
    for (let k = 0; k < groups.length && found.size < most; k++) if (!(mask & groups[k]!)) add(mask | groups[k]!);
    if (found.size < most) found.add(mask);
  };
  for (const mask of begun) add(mask);
  return [...found];
}
/** Every set of loose cards that comes to `value`, as bits. */
function sums(piles: readonly Pile[], value: number, faces: Faces): number[] {
  const found = new Set<number>();
  const add = (left: number, mask: number, from: number) => {
    if (left === 0) return void found.add(mask);
    for (let k = from; k < piles.length; k++) {
      if (piles[k]!.sets) continue;
      for (const n of counts(piles[k]!.cards[0]!, faces)) if (n <= left) add(left - n, mask | (1 << k), k + 1);
    }
  };
  add(value, 0, 0);
  return [...found];
}

/** Each pile is a bit, so no more than these are looked at together. */
export const WIDE = 30;
/** Builds are always among them: whoever made one must find it again. */
function near(table: readonly Pile[]): readonly Pile[] {
  if (table.length <= WIDE) return table;
  return [...table].sort((a, b) => b.sets - a.sets).slice(0, WIDE).sort((a, b) => a.at - b.at);
}

/** The piles that `card` can take, each way once; the ways that take the best sets come first. */
function waysToTake(card: Card, table: readonly Pile[], faces: Faces, most: number, worth: (pile: Pile) => number): number[][] {
  const piles = near(table);
  const values = counts(card, faces);
  if (!values.length) {
    const like = piles.filter((pile) => rank(pile.cards[0]!) === rank(card)).map((pile) => pile.at);
    return like.length === 3 ? [like, ...like.map((at) => [at])] : like.map((at) => [at]);
  }
  const all = new Set<number>();
  for (const value of values) for (const mask of unions(best(groupsOf(piles, value, faces), piles, worth), [0], most)) if (mask) all.add(mask);
  return [...all].map((mask) => places(piles, mask));
}
/** The piles that `card` can build `value` with. A build of that value is always joined. */
function waysToBuild(card: Card, value: number, table: readonly Pile[], faces: Faces, most: number, worth: (pile: Pile) => number): number[][] {
  const piles = near(table);
  const there = piles.reduce((mask, pile, k) => (pile.sets && pile.value === value ? mask | (1 << k) : mask), 0);
  const groups = best(groupsOf(piles, value, faces), piles, worth).filter((mask) => !(mask & there));
  const begun = new Set<number>();
  for (const n of counts(card, faces)) {
    if (n === value) begun.add(there);
    if (n >= value) continue;
    piles.forEach((pile, k) => pile.sets === 1 && pile.value + n === value && begun.add(there | (1 << k)));
    for (const mask of sums(piles, value - n, faces)) begun.add(there | mask);
  }
  return unions(groups, [...begun], most).filter((mask) => mask).map((mask) => places(piles, mask));
}
const groupsOf = (piles: readonly Pile[], value: number, faces: Faces): number[] => [...piles.flatMap((pile, k) => (pile.sets && pile.value === value ? [1 << k] : [])), ...sums(piles, value, faces)];
const places = (piles: readonly Pile[], mask: number): number[] => piles.flatMap((pile, k) => (mask & (1 << k) ? [pile.at] : []));
function best(groups: number[], piles: readonly Pile[], worth: (pile: Pile) => number): number[] {
  const much = new Map(groups.map((mask) => [mask, piles.reduce((all, pile, k) => all + (mask & (1 << k) ? worth(pile) : 0), 0)]));
  return groups.sort((a, b) => much.get(b)! - much.get(a)!);
}

/**
 * One of: a card that takes the piles at these places; a card that builds a
 * value with them; a card alone, which is laid down; or the next deal. Places
 * are in rising order.
 */
export interface Move {
  card?: Card;
  take?: number[];
  build?: number;
  with?: number[];
  deal?: true;
}

/** Whether a seat could still take each of its builds, were this its hand and that the table. */
export const keeps = (hand: readonly Card[], table: readonly Pile[], seat: number, faces: Faces): boolean => table.every((pile) => !pile.sets || pile.by !== seat || holds(hand, pile.value, faces));

/** The moves of a hand, those that take or build the best first. At most `cap` ways for each card and value. */
export function movesOf({ table, o }: { table: readonly Pile[]; o: { faces: Faces; build: boolean } }, hand: readonly Card[], seat: number, cap: number, worth: (pile: Pile) => number = (pile) => pile.cards.length): Move[] {
  const free = table.every((pile) => pile.by !== seat);
  const out: Move[] = [];
  for (const card of hand) {
    const rest = hand.filter((one) => one !== card);
    const left = (gone: number[]) => table.filter((pile) => !gone.includes(pile.at));
    for (const ways of waysToTake(card, table, o.faces, cap, worth)) if (keeps(rest, left(ways), seat, o.faces)) out.push({ card, take: ways });
    if (o.build) {
      for (const value of new Set(rest.map((one) => full(one, o.faces)).filter(Boolean))) {
        for (const ways of waysToBuild(card, value, table, o.faces, cap, worth)) if (keeps(rest, left(ways), seat, o.faces)) out.push({ card, build: value, with: ways });
      }
    }
    if (free) out.push({ card });
  }
  return out;
}
