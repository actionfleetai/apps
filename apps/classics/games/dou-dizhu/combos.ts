// What goes together in Dou Dizhu: reading any cards as a combination, finding
// those in a hand, and how a hand falls apart into the fewest plays. Suits
// never matter, so all of it counts cards by their power, 3 to 17.
import { cardName, face, high, isJoker, rank, type Card } from '../../kit/rules/index.ts';
import type { Combo } from '../../kit/engines/shedding/climbing.ts';

const ACE = 14, TWO = 15, SMALL = 16, BIG = 17;

/** Three is low, two is high, and the two jokers are on top, the red one last. */
export function power(card: Card): number {
  if (isJoker(card)) return face(card) === 52 ? BIG : SMALL;
  return rank(card) === 1 ? TWO : high(card);
}

/** How many cards of a rank, how many ranks in a row, and what goes along with each: 0 nothing, 1 a card, 2 a pair. */
interface Shape {
  size: number;
  long: number;
  extra: number;
}
const kindOf = ({ size, long, extra }: Shape): string => (size === 4 && !extra ? 'bomb' : `${size}x${long}+${extra}`);
const shapeOf = (kind: string): Shape => ({ size: Number(kind[0]), long: Number(kind.slice(2, -2)), extra: Number(kind.at(-1)) });
/** The fewest ranks in a row that make a run, by the number of cards of each. */
const SHORTEST = [0, 5, 3, 2];
/** Four of a rank take two extras, three take one for each rank. */
const extrasOf = ({ size, long }: Shape): number => (size === 4 ? 2 : long);
const count = (shape: Shape): number => shape.size * shape.long + extrasOf(shape) * shape.extra;

const SHAPES: Shape[] = [{ size: 1, long: 1, extra: 0 }, { size: 2, long: 1, extra: 0 }];
for (let long = 5; long <= 12; long++) SHAPES.push({ size: 1, long, extra: 0 });
for (let long = 3; long <= 10; long++) SHAPES.push({ size: 2, long, extra: 0 });
for (let long = 1; long <= 6; long++) for (const extra of [0, 1, 2]) SHAPES.push({ size: 3, long, extra });
SHAPES.push({ size: 4, long: 1, extra: 1 }, { size: 4, long: 1, extra: 2 });
const BOMB: Shape = { size: 4, long: 1, extra: 0 };

const POWERS = Array.from({ length: 54 }, (_, card) => power(card));
/** A hand by power, the lowest suit first: `by[7]` are its sevens. */
export function byPower(cards: readonly Card[]): Card[][] {
  const by: Card[][] = [];
  for (let p = 0; p <= BIG; p++) by.push([]);
  for (const card of cards) {
    const same = by[POWERS[card]!]!;
    let n = same.length;
    while (n > 0 && same[n - 1]! > card) n--;
    same.splice(n, 0, card);
  }
  return by;
}
/** How many of each power there are. */
export function tally(cards: readonly Card[], counts: number[] = Array<number>(BIG + 1).fill(0), by = 1): number[] {
  for (const card of cards) counts[POWERS[card]!]! += by;
  return counts;
}

/** The highest rank of every such row in these cards that is above `over`. */
export function rows(counts: readonly number[], { size, long }: Pick<Shape, 'size' | 'long'>, over = 0): number[] {
  const found: number[] = [];
  let run = 0;
  for (let p = 3; p <= (long > 1 ? ACE : BIG); p++) {
    run = counts[p]! >= size ? run + 1 : 0;
    if (run >= long && p > over) found.push(p);
  }
  return found;
}

// ---------- reading ----------

/** Extras may be anything but more of the ranks they go with, both jokers, or a bomb. */
function goAlong(counts: readonly number[], { long, extra }: Shape, top: number): boolean {
  for (let p = 3; p <= BIG; p++) {
    if (p <= top && p > top - long) continue;
    if (counts[p]! > 3 || (extra === 2 && counts[p]! % 2)) return false;
  }
  return !(counts[SMALL] && counts[BIG]);
}
/** Everything that these cards can be taken for, the plainest and highest first. */
export function readings(cards: readonly Card[]): Combo[] {
  const by = byPower(cards), counts = tally(cards), n = cards.length;
  if (n === 2 && counts[SMALL] && counts[BIG]) return [{ cards: [by[SMALL]![0]!, by[BIG]![0]!], kind: 'rocket', power: BIG }];
  const found: Combo[] = [];
  const take = (shape: Shape, top: number) => {
    const row = by.slice(top - shape.long + 1, top + 1).flat();
    found.push({ cards: [...row, ...by.flat().filter((card) => !row.includes(card))], kind: kindOf(shape), power: top });
  };
  if (n === 4 && counts.includes(4)) take(BOMB, counts.indexOf(4));
  for (const shape of SHAPES) {
    if (count(shape) !== n) continue;
    for (const top of rows(counts, shape).reverse()) {
      if (counts.slice(top - shape.long + 1, top + 1).every((many) => many === shape.size) && (!shape.extra || goAlong(counts, shape, top))) take(shape, top);
    }
  }
  return found.sort((a, b) => shapeOf(a.kind).extra - shapeOf(b.kind).extra);
}
/** A bomb goes on anything but a higher bomb, and the rocket on everything. */
export function beats(play: Combo, top: Combo): boolean {
  if (play.kind === top.kind) return play.power > top.power;
  return play.kind === 'rocket' || (play.kind === 'bomb' && top.kind !== 'rocket');
}
/** What the cards are, on what lies there: twelve cards in four ranks can be a row of four, or a row of three with extras. */
export function read(cards: readonly Card[], top: Combo | null): Combo | null {
  const all = readings(cards);
  return (top && all.find((one) => beats(one, top))) || (all[0] ?? null);
}

// ---------- how a hand falls apart ----------

export interface Split {
  /** The fewest plays that get rid of it. */
  turns: number;
  /** How good the hand is: high plays count for it, and each play it takes against it. */
  worth: number;
  /** Ranks that are left as one card, and as a pair. */
  ones: number[];
  twos: number[];
}
/** A play costs as much as three and a half ranks are worth. */
const PLAY = 14;
const known = new Map<number, Split>();

/** The best way to lay down a hand, as if nobody else played. */
export function split(counts: readonly number[]): Split {
  let key = 0;
  for (let p = 3; p <= BIG; p++) key = key * (p > TWO ? 2 : 5) + counts[p]!;
  const kept = known.get(key);
  if (kept) return kept;

  const left = [...counts];
  const ones: number[] = [], twos: number[] = [];
  let best: Split | null = null;
  /** From rank `p` up: `size` and `long` keep rows that begin at the same rank in one order, so that no way is tried twice. */
  const go = (p: number, worth: number, plays: number, room: number, size: number, long: number): void => {
    while (p <= BIG && !left[p]) {
      p++;
      [size, long] = [1, 12];
    }
    if (p > BIG) {
      // Threes take the lowest cards and pairs along.
      let [a, b] = [0, 0];
      while (room > 0 && (a < ones.length || b < twos.length)) {
        const low = b >= twos.length || (a < ones.length && ones[a]! <= twos[b]!) ? ones[a++]! : twos[b++]!;
        if (low >= TWO) break;
        worth += PLAY - 2 * (low - 10);
        plays--;
        room--;
      }
      if (!best || worth > best.worth || (worth === best.worth && plays < best.turns)) best = { turns: plays, worth, ones: [...ones], twos: [...twos] };
      return;
    }
    for (let s = size; s <= 3; s++) {
      let most = 0;
      while (p + most <= ACE && left[p + most]! >= s) most++;
      for (let n = Math.min(most, s === size ? long : 12); n >= SHORTEST[s]!; n--) {
        for (let k = 0; k < n; k++) left[p + k]! -= s;
        const top = p + n - 1;
        go(p, worth - PLAY + (s === 1 ? 2 * (top - 10) : top - 10), plays + 1, room + (s === 3 ? n : 0), s, n);
        for (let k = 0; k < n; k++) left[p + k]! += s;
      }
    }
    const n = left[p]!, high = 2 * (p - 10) - PLAY;
    if (p === SMALL && left[BIG]) return go(BIG + 1, worth + 40 - PLAY, plays + 1, room, 1, 12);
    if (n === 1) ones.push(p);
    if (n === 2) twos.push(p);
    go(p + 1, worth + (n === 4 ? 2 * (p + 4) - PLAY : high), plays + 1, room + (n === 3 ? 1 : 0), 1, 12);
    if (n === 1) ones.pop();
    if (n === 2) twos.pop();
  };
  go(3, 0, 0, 0, 1, 12);
  if (known.size > 40_000) known.clear();
  known.set(key, best!);
  return best!;
}
export const splitOf = (cards: readonly Card[]): Split => split(tally(cards));

// ---------- finding ----------

/**
 * One combination out of a hand: the row that ends at `top`, with the extras
 * that the hand misses least. `must` are cards that have to be in it.
 */
function build(by: readonly Card[][], counts: readonly number[], shape: Shape, top: number, must: readonly Card[]): Combo | null {
  const { size, long, extra } = shape;
  const row: Card[] = [];
  if (!extra && !must.length) {
    for (let p = top - long + 1; p <= top; p++) for (let k = 0; k < size; k++) row.push(by[p]![k]!);
    return { cards: row, kind: kindOf(shape), power: top };
  }
  const wanted = byPower(must), rest = [...counts];
  for (let p = top - long + 1; p <= top; p++) {
    if (wanted[p]!.length > size) return null;
    row.push(...[...wanted[p]!, ...by[p]!.filter((card) => !must.includes(card))].slice(0, size).sort((a, b) => a - b));
    // What is left of these ranks may not go along.
    [rest[p], wanted[p]] = [rest[p]! - size, []];
  }
  let need = extra ? extrasOf(shape) : 0;
  const along = rest.map(() => 0);
  const take = (p: number): boolean => {
    if (need <= 0 || (p > top - long && p <= top) || rest[p]! - along[p]! < extra || along[p]! + extra > 3 || (p >= SMALL && along[SMALL]! + along[BIG]!)) return false;
    along[p]! += extra;
    need--;
    return true;
  };
  for (let p = 3; p <= BIG; p++) while (wanted[p]!.length > along[p]!) if (!take(p)) return null;
  if (need) {
    const { ones, twos } = split(rest);
    // Loose cards first. Then whatever there is, the smallest sets first.
    if (extra === 1) for (const p of ones) if (p < TWO) take(p);
    for (const p of twos) if (p < TWO) for (let k = 0; k < 3 - extra; k++) take(p);
    for (let many = extra; many <= 4; many++) for (let p = 3; p <= BIG; p++) if (rest[p] === many) while (take(p));
    if (need) return null;
  }
  const extras = along.flatMap((n, p) => [...wanted[p]!, ...by[p]!.filter((card) => !must.includes(card))].slice(0, n).sort((a, b) => a - b));
  return { cards: [...row, ...extras], kind: kindOf(shape), power: top };
}
/** What was found is not read again: the computer player looks at the same lists of cards over and over. */
const kinds = new WeakMap<readonly Card[], Combo>();
/** What a play is, on what lies there. */
export const playOf = (cards: readonly Card[], top: Combo | null): Combo => kinds.get(cards) ?? read(cards, top)!;

/**
 * The combinations in a hand that go on `top`, or all if nothing lies there:
 * every row of every length, each with one choice of extras, bombs last.
 */
export function find(hand: readonly Card[], top: Combo | null, must: readonly Card[] = []): Combo[] {
  const by = byPower(hand), counts = tally(hand), found: Combo[] = [];
  const add = (shape: Shape, over: number) => {
    if (count(shape) > hand.length || count(shape) < must.length) return;
    for (const p of rows(counts, shape, over)) {
      const one = build(by, counts, shape, p, must);
      if (!one) continue;
      found.push(one);
      kinds.set(one.cards, one);
    }
  };
  if (top?.kind === 'rocket') return [];
  if (!top) for (const shape of SHAPES) add(shape, 0);
  else if (top.kind !== 'bomb') add(shapeOf(top.kind), top.power);
  add(BOMB, top?.kind === 'bomb' ? top.power : 0);
  if (counts[SMALL] && counts[BIG] && must.every((card) => power(card) >= SMALL)) found.push({ cards: [by[SMALL]![0]!, by[BIG]![0]!], kind: 'rocket', power: BIG });
  return found;
}

/** What the cards picked so far could become: with the fewest more, or else with the most of them, but not a single card. */
export function complete(hand: readonly Card[], picked: readonly Card[], top: Combo | null): Combo | null {
  const least = (found: Combo[]) => found.reduce<Combo | null>((best, one) => (!best || one.cards.length < best.cards.length ? one : best), null);
  const with_ = least(find(hand, top, picked));
  if (with_) return with_;
  const within = find(picked, top);
  return within.reduce<Combo | null>((best, one) => (one.cards.length > (best?.cards.length ?? 1) ? one : best), null);
}

/** What a hint goes through: what costs the hand least comes first, bombs last. */
export function hints(hand: readonly Card[], top: Combo | null): Combo[] {
  const dear = (one: Combo) => (one.kind === 'rocket' ? 2 : one.kind === 'bomb' ? 1 : 0);
  const after = new Map<Combo, number>();
  const found = find(hand, top);
  for (const one of found) after.set(one, splitOf(hand.filter((card) => !one.cards.includes(card))).worth);
  return found.sort((a, b) => dear(a) - dear(b) || after.get(b)! - after.get(a)! || a.power - b.power);
}

// ---------- words ----------

const NAMES = ['', '', '', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
/** One rank in a word: "7", "small joker". */
export const rankName = (p: number): string => (p === SMALL ? 'small joker' : p === BIG ? 'big joker' : NAMES[p]!);
const COURT = ['jacks', 'queens', 'kings', 'aces'];
const many = (p: number): string => COURT[p - 11] ?? `${NAMES[p]}s`;
/** "Pair of 7s", "Run 3 to 8", "Three 5s and a pair". */
export function nameOf(play: Combo): string {
  const { kind, power: top } = play;
  if (kind === 'rocket') return 'Rocket';
  if (kind === 'bomb') return `Bomb of ${many(top)}`;
  const { size, long, extra } = shapeOf(kind);
  const first = NAMES[top - long + 1], last = NAMES[top];
  if (size === 1) return long > 1 ? `Run ${first} to ${last}` : top >= SMALL ? (top === BIG ? 'Big joker' : 'Small joker') : cardName(play.cards[0]!);
  if (size === 2) return long > 1 ? `Pairs ${first} to ${last}` : `Pair of ${many(top)}`;
  if (size === 4) return `Four ${many(top)} and ${extra === 1 ? 'two cards' : 'two pairs'}`;
  if (long === 1) return `Three ${many(top)}${['', ' and one', ' and a pair'][extra]}`;
  return `Plane ${first} to ${last}${['', ` and ${long} cards`, ` and ${long} pairs`][extra]}`;
}
