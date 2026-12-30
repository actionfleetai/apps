// Sets and runs: which cards make one, the best way to arrange a hand, and
// where one more card fits. The rules, the computer player and the page all use
// it. What counts as a meld in a game is its `Law`.
import { rank, suit, type Card } from '../../rules/cards.ts';

/** What makes a meld in one game. `cardLaw` writes it for playing cards. */
export interface Law {
  /** Stands for any card. */
  wild(card: Card): boolean;
  /** 0 to 12, an ace is 0. */
  rank(card: Card): number;
  suit(card: Card): number;
  /** What it counts when it is left over. */
  worth(card: Card): number;
  /** Where an ace goes in a run: before the two, after the king, or either. */
  aces: 'low' | 'high' | 'both';
  /** A set may hold the same card twice, as from two packs. */
  twins?: boolean;
  /** Most cards in a set: 4 if left out, or 8 with twins. */
  set?: number;
  /** There are no runs. */
  runs?: false;
  /** Most wild cards in one meld. */
  wilds?: number;
  /** Fewest real cards in one meld: 2 if left out. */
  real?: number;
}
export const cardLaw = (law: Partial<Law> & Pick<Law, 'worth'>): Law => ({ wild: (card) => (card & 63) >= 52, rank, suit, aces: 'low', ...law });

export interface Meld {
  kind: 'set' | 'run';
  /** A run goes up. */
  cards: Card[];
  /** A run: where its first card stands, 0 for a low ace to 13 for a high one. A set: its rank. So a wild card's place says what it is. */
  low: number;
}
/** What the card at `n` stands for, 0 to 12: its rank, or a wild card's. */
export const standsFor = (meld: Meld, n: number): number => (meld.kind === 'set' ? meld.low : (meld.low + n) % 13);

/** Where in a run a rank may stand. */
const spotsOf = (law: Law, of: number): number[] => (of ? [of] : law.aces === 'low' ? [0] : law.aces === 'high' ? [13] : [0, 13]);
const LONGEST = 13;
const fewest = (law: Law): number => law.real ?? 2;
const largest = (law: Law): number => law.set ?? (law.twins ? 8 : 4);

/**
 * Every meld in these cards, up to `most` long. Wild cards are used from the
 * first one held on: which of two jokers it is makes no other meld.
 */
export function meldsIn(hand: readonly Card[], law: Law, most = LONGEST): Meld[] {
  const real = hand.filter((card) => !law.wild(card)).sort((a, b) => a - b);
  const wild = hand.filter((card) => law.wild(card)).sort((a, b) => a - b);
  const spare = Math.min(wild.length, law.wilds ?? wild.length);
  const melds: Meld[] = [];

  const ranks = new Map<number, Card[]>();
  const suits = new Map<number, Card[][]>();
  for (const card of real) {
    const of = law.rank(card), kind = law.suit(card);
    ranks.set(of, [...(ranks.get(of) ?? []), card]);
    if (!suits.has(kind)) suits.set(kind, Array.from({ length: 14 }, () => []));
    for (const at of spotsOf(law, of)) suits.get(kind)![at]!.push(card);
  }

  const full = Math.min(most, largest(law)), least = fewest(law);
  for (const [low, cards] of ranks) {
    if (cards.length < least || cards.length + spare < 3) continue;
    const pick = (from: number, some: Card[]) => {
      if (some.length >= least) for (let more = Math.max(0, 3 - some.length); more <= spare && some.length + more <= full; more++) melds.push({ kind: 'set', cards: [...some, ...wild.slice(0, more)], low });
      if (some.length === full) return;
      for (let n = from; n < cards.length; n++) if (law.twins || !some.some((one) => law.suit(one) === law.suit(cards[n]!))) pick(n + 1, [...some, cards[n]!]);
    };
    pick(0, []);
  }

  if (law.runs === false) return melds;
  const first = law.aces === 'high' ? 1 : 0, last = law.aces === 'low' ? 12 : 13;
  for (const at of suits.values()) {
    for (let low = first; low <= last - 2; low++) {
      const go = (spot: number, some: Card[], used: number) => {
        if (some.length >= 3 && some.length - used >= least) melds.push({ kind: 'run', cards: some, low });
        if (spot > last || some.length === Math.min(most, LONGEST)) return;
        for (const card of at[spot]!) go(spot + 1, [...some, card], used);
        if (used < spare) go(spot + 1, [...some, wild[used]!], used + 1);
      };
      go(low, [], 0);
    }
  }
  return melds;
}

export interface Arranged {
  melds: Meld[];
  /** The cards in none of them. */
  dead: Card[];
  /** What those count. */
  left: number;
}
/** More cards than this in melds, and the best is no longer sure to be found. */
const EXACT = 22;

/** The melds that leave the least in hand. Exact, up to 22 cards that fit somewhere. */
export function arrange(hand: readonly Card[], law: Law): Arranged {
  const wild = hand.filter((card) => law.wild(card)).sort((a, b) => a - b);
  // A longer run is two shorter ones; with wild cards in it, six may be the least that can be split.
  const all = meldsIn(hand, law, wild.length ? 6 : 5);
  const total = hand.reduce((sum, card) => sum + law.worth(card), 0);
  if (!all.length) return { melds: [], dead: [...hand], left: total };

  const bits = new Map<Card, number>();
  for (const { cards } of all) for (const card of cards) if (!law.wild(card) && !bits.has(card)) bits.set(card, bits.size);
  interface Item { mask: number; wilds: number; gain: number; meld: Meld }
  const items = all.filter((meld) => meld.cards.every((card) => law.wild(card) || bits.get(card)! < 31)).map((meld): Item => {
    let mask = 0, wilds = 0, gain = 0;
    for (const card of meld.cards) {
      if (law.wild(card)) wilds++;
      else mask |= 1 << bits.get(card)!;
      // Of two that leave as much, the one that uses more cards.
      gain += law.worth(card) * 64 + 1;
    }
    return { mask, wilds, gain, meld };
  });
  const chosen: Meld[] = [];
  if (bits.size > EXACT) {
    let used = 0, spare = wild.length;
    for (const item of items.sort((a, b) => b.gain - a.gain)) {
      if (item.mask & used || item.wilds > spare) continue;
      used |= item.mask;
      spare -= item.wilds;
      chosen.push(item.meld);
    }
  } else {
    // By the lowest card of each: it goes in one of these, or in none.
    const by: Item[][] = Array.from({ length: bits.size }, () => []);
    for (const item of items) by[31 - Math.clz32(item.mask & -item.mask)]!.push(item);
    const known = new Map<number, { gain: number; item: Item | null }>();
    const best = (free: number, spare: number): number => {
      if (!free) return 0;
      const key = free * 16 + spare;
      const seen = known.get(key);
      if (seen) return seen.gain;
      const low = free & -free;
      let gain = best(free ^ low, spare), item: Item | null = null;
      for (const one of by[31 - Math.clz32(low)]!) {
        if ((one.mask & free) !== one.mask || one.wilds > spare) continue;
        const sum = one.gain + best(free ^ one.mask, spare - one.wilds);
        if (sum > gain) [gain, item] = [sum, one];
      }
      known.set(key, { gain, item });
      return gain;
    };
    let free = 2 ** bits.size - 1, spare = wild.length;
    best(free, spare);
    while (free) {
      const { item } = known.get(free * 16 + spare)!;
      if (item) {
        chosen.push(item.meld);
        spare -= item.wilds;
      }
      free ^= item ? item.mask : free & -free;
    }
  }

  // Each takes its own wild cards; then runs that touch are one.
  let at = 0;
  const own = chosen.map((meld) => ({ ...meld, cards: meld.cards.map((card) => (law.wild(card) ? wild[at++]! : card)) }));
  const melds: Meld[] = [];
  for (const meld of own.sort((a, b) => a.low - b.low)) {
    const before = meld.kind === 'run' && melds.find((one) => one.kind === 'run' && one.low + one.cards.length === meld.low && suitIn(one, law) === suitIn(meld, law) && one.cards.length + meld.cards.length <= LONGEST && wildsIn([...one.cards, ...meld.cards], law) <= (law.wilds ?? 99));
    if (before) before.cards.push(...meld.cards);
    else melds.push(meld);
  }
  const used = new Set(melds.flatMap((meld) => meld.cards));
  const dead = hand.filter((card) => !used.has(card));
  return { melds, dead, left: dead.reduce((sum, card) => sum + law.worth(card), 0) };
}
const suitIn = (meld: Meld, law: Law): number => law.suit(meld.cards.find((card) => !law.wild(card))!);
const wildsIn = (cards: Card[], law: Law): number => cards.filter((card) => law.wild(card)).length;

/** The ends of a meld that a card fits: a set has only one, called 'high'. */
export function endsFor(meld: Meld, card: Card, law: Law): ('high' | 'low')[] {
  const { cards, low, kind } = meld;
  const wild = law.wild(card);
  if (wild && wildsIn(cards, law) >= (law.wilds ?? 99)) return [];
  if (kind === 'set') {
    if (cards.length >= largest(law)) return [];
    return wild || (law.rank(card) === low && (law.twins || !cards.some((one) => !law.wild(one) && law.suit(one) === law.suit(card)))) ? ['high'] : [];
  }
  if (cards.length >= LONGEST || (!wild && law.suit(card) !== suitIn(meld, law))) return [];
  const fits = (spot: number) => (wild ? spot >= (law.aces === 'high' ? 1 : 0) && spot <= (law.aces === 'low' ? 12 : 13) : spotsOf(law, law.rank(card)).includes(spot));
  return [...(fits(low + cards.length) ? ['high' as const] : []), ...(fits(low - 1) ? ['low' as const] : [])];
}
/** Puts a card there. */
export function extend(meld: Meld, card: Card, end: 'high' | 'low'): void {
  if (end === 'high') meld.cards.push(card);
  else {
    meld.cards.unshift(card);
    meld.low--;
  }
}

/** Whether two lists have the same cards, in any order and whichever of the wild cards. */
export function sameCards(a: readonly Card[], b: readonly Card[], law: Law): boolean {
  const names = (cards: readonly Card[]) => cards.map((card) => (law.wild(card) ? -1 : card)).sort((x, y) => x - y).join();
  return a.length === b.length && names(a) === names(b);
}
