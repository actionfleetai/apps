// Melds and points in gin. The page uses it too, so it stands apart from the
// rules: to say how much deadwood is in a hand.
import { arrange, cardLaw, endsFor, extend, meldsIn, type Meld } from '../../kit/engines/melds/sets.ts';
import { rank, type Card } from '../../kit/rules/cards.ts';

export const PACK: readonly Card[] = Array.from({ length: 52 }, (_, card) => card);
export const LAW = cardLaw({ worth: (card) => Math.min(rank(card) + 1, 10) });

/** How a hand lies on the table at the end. */
export interface Shown {
  melds: Meld[];
  /** Laid off on the melds of whoever knocked: `to` is which. */
  adds: { card: Card; to: number }[];
  dead: Card[];
  /** What the dead cards count. */
  left: number;
}

/**
 * How whoever knocks lays their hand down. Where two ways leave as little, it is
 * the one that gives the other player the fewest points to lay off: what they
 * hold is not looked at, as nobody at a table could.
 */
export function spread(hand: readonly Card[]): Shown {
  const { left } = arrange(hand, LAW);
  const all = meldsIn(hand, LAW);
  const others = PACK.filter((card) => !hand.includes(card));
  let best: Shown | null = null, least = Infinity;
  const go = (from: number, melds: Meld[], dead: Card[]) => {
    if (dead.reduce((sum, card) => sum + LAW.worth(card), 0) === left) {
      const open = others.filter((card) => melds.some((meld) => endsFor(meld, card, LAW).length));
      // Of a long run and the same in two parts, the long one.
      const cost = open.reduce((sum, card) => sum + LAW.worth(card), 0) * 10 + melds.length;
      if (cost < least) [best, least] = [{ melds, dead, left, adds: [] }, cost];
    }
    for (let n = from; n < all.length; n++) {
      const { cards } = all[n]!;
      if (cards.every((card) => dead.includes(card))) go(n + 1, [...melds, all[n]!], dead.filter((card) => !cards.includes(card)));
    }
  };
  go(0, [], [...hand]);
  return best!;
}

/** The best that can be made of a hand against the melds of whoever knocked: its own melds, and cards laid off on theirs. */
export function answer(hand: readonly Card[], theirs: readonly Meld[]): Shown {
  let best: Shown | null = null;
  const go = (to: number, melds: Meld[], rest: Card[], adds: Shown['adds']) => {
    if (to === melds.length) {
      const mine = arrange(rest, LAW);
      if (!best || mine.left < best.left) best = { ...mine, adds };
      return;
    }
    go(to + 1, melds, rest, adds);
    for (const card of rest) {
      const last = adds.at(-1);
      for (const end of endsFor(melds[to]!, card, LAW)) {
        // Down first and then up, so that each way is tried once.
        if (end === 'low' && last?.to === to && LAW.rank(last.card) > LAW.rank(card) + 1) continue;
        const longer = melds.map((meld, n) => (n === to ? { ...meld, cards: [...meld.cards] } : meld));
        extend(longer[to]!, card, end);
        go(to, longer, rest.filter((one) => one !== card), [...adds, { card, to }]);
      }
    }
  };
  go(0, [...theirs], [...hand], []);
  return best!;
}
