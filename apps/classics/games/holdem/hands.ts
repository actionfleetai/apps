// What a hand of cards is worth. A hand becomes one whole number, and the
// higher number wins; equal numbers split. It looks at any 5 to 7 cards at
// once, by the bits of its ranks, because the computer players weigh many
// thousands of hands for one move.
import { high, suit, type Card } from '../../kit/rules/index.ts';

/** Which game the cards are for: 'holdem', 'omaha' or 'short'. */
export type Kind = string;
/** Kinds of hand from the worst up. In short deck the flush and the full house change places. */
export const NOTHING = 0, PAIR = 1, TWO_PAIR = 2, THREE = 3, STRAIGHT = 4, FLUSH = 5, FULL_HOUSE = 6, FOUR = 7, STRAIGHT_FLUSH = 8;

// Bit 0 is a two and bit 12 an ace. Below: the highest straight in a set of
// ranks (its top rank + 1, or 0), and the set's highest five.
const RUN = new Uint8Array(8192), RUN_SHORT = new Uint8Array(8192), MOST = new Uint16Array(8192), COUNT = new Uint8Array(8192);
const highest = (set: number, many: number): number => {
  let left = set, out = 0;
  for (let n = 0; n < many && left; n++) {
    const bit = 1 << (31 - Math.clz32(left));
    out |= bit;
    left ^= bit;
  }
  return out;
};
for (let set = 0; set < 8192; set++) {
  for (let left = set; left; left &= left - 1) COUNT[set]!++;
  MOST[set] = highest(set, 5);
  for (let top = 4; top < 13; top++) if (((set >> (top - 4)) & 31) === 31) RUN[set] = RUN_SHORT[set] = top + 1;
  // The ace is also the lowest card: below the two, or in short deck below the six.
  if (!RUN[set] && (set & 0b1000000001111) === 0b1000000001111) RUN[set] = 4;
  if (!RUN_SHORT[set] && (set & 0b1000011110000) === 0b1000011110000) RUN_SHORT[set] = 8;
}

/** The highest card of a set, or none of an empty one: a table of four cards may have nothing beside two pairs. */
const top = (set: number): number => set && 1 << (31 - Math.clz32(set));
const kindBits = (kind: number): number => kind << 26;

/** What the best five of these 5 to 7 cards are worth. */
export function score(cards: readonly Card[], short = false): number {
  let a = 0, b = 0, c = 0, d = 0;
  for (let n = 0; n < cards.length; n++) {
    const card = cards[n]! & 63;
    const s = (card / 13) | 0;
    const bit = 1 << ((card - s * 13 + 12) % 13);
    if (s === 0) a |= bit;
    else if (s === 1) b |= bit;
    else if (s === 2) c |= bit;
    else d |= bit;
  }
  const all = a | b | c | d;
  const run = short ? RUN_SHORT : RUN;
  const flush = COUNT[a]! > 4 ? a : COUNT[b]! > 4 ? b : COUNT[c]! > 4 ? c : COUNT[d]! > 4 ? d : 0;
  if (flush && run[flush]) return kindBits(STRAIGHT_FLUSH) | run[flush]!;
  const four = a & b & c & d;
  if (four) return kindBits(FOUR) | (four << 13) | top(all ^ four);
  const odd = a ^ b ^ c ^ d;
  const three = odd & ((a & b) | (c & d));
  const two = all ^ odd;
  const full = three && (two || three & (three - 1));
  if (full) {
    const best = top(three);
    return kindBits(short ? FLUSH : FULL_HOUSE) | (best << 13) | top(two | (three ^ best));
  }
  if (flush) return kindBits(short ? FULL_HOUSE : FLUSH) | MOST[flush]!;
  if (run[all]) return kindBits(STRAIGHT) | run[all]!;
  if (three) return kindBits(THREE) | (three << 13) | highest(all ^ three, 2);
  if (two) {
    const pairs = highest(two, 2);
    return pairs & (pairs - 1) ? kindBits(TWO_PAIR) | (pairs << 13) | top(all ^ pairs) : kindBits(PAIR) | (pairs << 13) | highest(all ^ pairs, 3);
  }
  return MOST[all]!;
}
/** One of the kinds above, whatever the pack. */
export function kindOf(worth: number, short = false): number {
  const kind = worth >> 26;
  return short && (kind === FLUSH || kind === FULL_HOUSE) ? FLUSH + FULL_HOUSE - kind : kind;
}

const pair: Card[] = [0, 0, 0, 0, 0];
/** What a hand is worth with the cards on the table: any five of all, or in Omaha two of the hand and three of the table. */
export function worth(hole: readonly Card[], board: readonly Card[], cards: Kind): number {
  if (cards !== 'omaha') return score([...hole, ...board], cards === 'short');
  let best = 0;
  for (let i = 1; i < hole.length; i++) for (let j = 0; j < i; j++) {
    pair[0] = hole[i]!;
    pair[1] = hole[j]!;
    for (let x = 2; x < board.length; x++) for (let y = 1; y < x; y++) for (let z = 0; z < y; z++) {
      pair[2] = board[x]!;
      pair[3] = board[y]!;
      pair[4] = board[z]!;
      const found = score(pair);
      if (found > best) best = found;
    }
  }
  return best;
}

/** The five cards that make the hand. */
export function five(hole: readonly Card[], board: readonly Card[], cards: Kind): Card[] {
  const want = worth(hole, board, cards);
  const all = [...hole, ...board];
  const pick = (from: number, got: Card[]): Card[] | null => {
    if (got.length === 5) return score(got, cards === 'short') === want && (cards !== 'omaha' || got.filter((card) => hole.includes(card)).length === 2) ? got : null;
    for (let n = from; n < all.length; n++) {
      const found = pick(n + 1, [...got, all[n]!]);
      if (found) return found;
    }
    return null;
  };
  return pick(0, []) ?? [];
}

const ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const one = (bits: number): string => ONE[31 - Math.clz32(bits)]!;
const some = (bits: number): string => `${one(bits)}${one(bits) === 'six' ? 'es' : 's'}`;
/** "Two pair, kings and fives". */
export function handName(worth: number, short = false): string {
  const main = (worth >> 13) & 8191, low = worth & 8191;
  const name = [
    () => `${one(low)} high`,
    () => `pair of ${some(main)}`,
    () => `two pair, ${some(main)} and ${some(main ^ top(main))}`,
    () => `three ${some(main)}`,
    () => `straight, ${ONE[low - 1]} high`,
    () => `flush, ${one(low)} high`,
    () => `full house, ${some(main)} and ${some(low)}`,
    () => `four ${some(main)}`,
    () => (low === 13 ? 'royal flush' : `straight flush, ${ONE[low - 1]} high`),
  ][kindOf(worth, short)]!();
  return name[0]!.toUpperCase() + name.slice(1);
}

/** What two cards are worth before any lie on the table, as players count it: high cards, pairs, one suit, close together. From 0 to about 40. */
function pairWorth(a: Card, b: Card): number {
  const up = Math.max(high(a), high(b)), down = Math.min(high(a), high(b));
  const points = up === 14 ? 20 : up === 13 ? 16 : up === 12 ? 14 : up === 11 ? 12 : up;
  if (up === down) return Math.max(10, points * 2);
  const gap = up - down - 1;
  const apart = [0, 2, 4, 8][gap] ?? 10;
  return Math.max(0, points + (suit(a) === suit(b) ? 4 : 0) - apart + (gap < 2 && up < 12 ? 2 : 0) + (down >> 2));
}
/** The same for a hand of two or four. */
export function startWorth(hole: readonly Card[]): number {
  let sum = 0;
  for (let i = 1; i < hole.length; i++) for (let j = 0; j < i; j++) sum += pairWorth(hole[i]!, hole[j]!);
  return sum;
}
/** The faces a pack leaves out: short deck starts at the six. */
export const inPack = (cards: Kind) => (face: number): boolean => cards !== 'short' || high(face) > 5;
