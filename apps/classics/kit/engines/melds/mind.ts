// The computer player of the meld games. It sees what its seat sees. A hand is
// as good as what would be left in it, and as the cards still about that would
// make it better: so it keeps near-melds that can still come true, and lets go
// of those that cannot.
import { div, type Card, type Rng } from '../../rules/index.ts';
import type { Melds, Move, View } from './hand.ts';
import { arrange, endsFor, meldsIn, type Arranged, type Law, type Meld } from './sets.ts';

/**
 * How much the cards to come count beside the points in hand now. Where melds
 * are laid on the table, going out first is nearly all; where they stay in the
 * hand, a knock may come at any time. Both are from thousands of games against itself.
 */
const HOPE = { lays: 20, holds: 4 };
/** With fewer cards than this in somebody's hand there is less time to hope: what is still held then costs. */
const SOON = 7;

/** What a computer player knows, counted for it. */
export class Look {
  readonly law: Law;
  readonly hand: Card[];
  readonly level: number;
  /** Cards that may still come: in the stock, or in a hand. */
  readonly unseen: Card[];
  /** Cards that the next player is known to hold. */
  readonly next: Card[];
  private readonly at: View;
  private readonly hope: number;
  /** The fewest cards that another player holds. */
  readonly fewest: number;

  constructor(g: Melds, at: View, seat: number, level: number) {
    this.at = at;
    this.law = g.law(at);
    this.hand = at.hand;
    this.level = level;
    this.fewest = Math.min(...at.counts.filter((count, n) => n !== seat && count > 0));
    this.hope = g.lays === false || level < 3 ? HOPE.holds : div(HOPE.lays * Math.min(this.fewest, SOON), SOON);
    // Only Hard remembers what lies under the top of the pile.
    const seen = new Set([...at.hand, ...(level === 3 ? at.pile : at.pile.slice(-3)), ...at.table.flatMap((meld) => meld.cards), ...at.known.flat()]);
    this.unseen = g.pack(at.o, at.seats).filter((card) => !seen.has(card));
    this.next = at.known[(seat + 1) % at.seats]!;
  }
  best(hand: readonly Card[] = this.hand): Arranged {
    return arrange(hand, this.law);
  }
  /** What a hand is worth keeping for: points left in it, times 100, less what the cards still about would save. Less is better. */
  cost(hand: readonly Card[]): number {
    const { left, dead } = this.best(hand);
    if (this.level === 1 || !dead.length || !this.unseen.length) return left * 100;
    const { law } = this;
    let saved = 0;
    const known = new Map<number, number>();
    for (const card of this.unseen) {
      if (law.wild(card)) continue;
      const of = law.rank(card), kind = law.suit(card), name = kind * 16 + of;
      let gain = known.get(name);
      if (gain === undefined) {
        // Only cards of its rank, or near it in its suit, can come together with it.
        const near = hand.filter((one) => {
          if (law.wild(one) || law.rank(one) === of) return true;
          const far = Math.abs(law.rank(one) - of);
          return law.suit(one) === kind && (far < 3 || (law.aces !== 'low' && far > 10));
        });
        gain = near.length < 2 || !meldsIn([...near, card], law, 3).some((meld) => meld.cards.includes(card)) ? 0 : Math.max(0, left - this.best([...hand, card]).left);
        known.set(name, gain);
      }
      saved += gain;
    }
    return left * 100 - div(saved * 100 * this.hope, this.unseen.length + 4);
  }
  /** How much a card may help the next player, from 0 to about 100: the melds it could still be part of. */
  danger(card: Card): number {
    const { law, next } = this;
    if (law.wild(card)) return 200;
    let sum = 0;
    if (this.at.table.some((meld) => endsFor(meld, card, law).length)) sum += 40;
    const near = [...this.unseen, ...next].filter((one) => !law.wild(one) && (law.rank(one) === law.rank(card) || (law.suit(one) === law.suit(card) && Math.abs(law.rank(one) - law.rank(card)) < 3)));
    for (const { cards } of meldsIn([...near, card], law, 3)) if (cards.includes(card)) sum += 3 + 14 * cards.filter((one) => next.includes(one)).length;
    return Math.min(sum, 100);
  }
  /** How much better the hand is for the top card of the pile: over 0, take it. Easy takes only what makes a meld at once. */
  wants(card: Card): number {
    const { hand, law, at } = this;
    const made = this.best([...hand, card]).melds.some((meld) => meld.cards.includes(card)) || at.table.some((meld) => endsFor(meld, card, law).length > 0);
    const saved = this.cost(hand) - this.toss([...hand, card], hand).cost;
    // Drawing from the stock may help as well, so a card that makes nothing yet has to be worth it.
    return made ? Math.max(saved, 1) : this.level === 3 ? saved - 1200 : 0;
  }
  /** The card to discard, and what the hand costs then. */
  toss(hand: readonly Card[], cards: readonly Card[]): { card: Card; cost: number } {
    // The five that leave the least are looked at closely.
    const some = cards.map((card) => ({ card, left: this.best(hand.filter((one) => one !== card)).left })).sort((a, b) => a.left - b.left || this.law.worth(b.card) - this.law.worth(a.card)).slice(0, this.level === 1 ? 2 : 6);
    let best = { card: some[0]!.card, cost: Infinity };
    for (const { card } of some) {
      const cost = this.cost(hand.filter((one) => one !== card)) + (this.level === 3 ? this.danger(card) * 3 : 0);
      if (cost < best.cost) best = { card, cost };
    }
    return best;
  }
}

const countOf = (melds: Meld[], law: Law): number => melds.reduce((sum, { cards }) => sum + cards.reduce((part, card) => part + law.worth(card), 0), 0);

/** Which cards of the pile are worth taking, if any. */
function takes(at: View, look: Look, moves: Move[], rng: Rng): Move | null {
  const now = look.best();
  let best: Move | null = null, most = 0;
  for (const move of moves) {
    if (!move.take) continue;
    const cards = at.pile.slice(-move.take);
    const then = look.best([...at.hand, ...cards]);
    const good = move.take === 1 ? look.wants(cards[0]!) : (countOf(then.melds, look.law) - countOf(now.melds, look.law)) * 100 - (then.left - now.left) * 30;
    if (good > most) [best, most] = [move, good];
  }
  return look.level === 1 && rng.chance(1, 3) ? null : best;
}

export function think(g: Melds, at: View, seat: number, level: number, moves: Move[], rng: Rng): Move {
  if (at.phase === 'count') return { go: true };
  if (moves.length === 1) return moves[0]!;
  const look = new Look(g, at, seat, level);
  const step = g.steps?.[at.phase];
  if (step) return step.quick?.(look, at, moves as any[], rng) ?? moves[0]!;
  if (at.phase === 'draw') return g.opens?.quick?.(look, at, moves as any[], rng) ?? takes(at, look, moves, rng) ?? moves[0]!;

  const own = g.acts?.quick?.(look, at, moves as any[], rng);
  if (own) return own;
  const { melds, dead } = look.best();
  const throws = moves.flatMap((move) => (move.throw === undefined ? [] : [move.throw]));
  // Cards that would still be left if all that fits were laid down.
  const loose = dead.filter((card) => !at.table.some((meld) => endsFor(meld, card, look.law).length));
  if (level === 3 && g.patient?.(at.o) && at.owes < 0 && throws.length && loose.length > 1 && look.fewest > 3) return { throw: look.toss(at.hand, throws).card };
  const lays = moves.filter((move) => move.meld);
  // The melds of its best arrangement, the largest first; or the largest there is, if it owes one.
  const planned = lays.filter((move) => melds.some((meld) => meld.cards.length === move.meld!.length && meld.cards.every((card, n) => look.law.wild(card) || card === move.meld![n])));
  // All of the hand is one meld, but its last card has to be thrown: one card less goes out.
  const short = planned.length || dead.length ? [] : lays.filter((move) => move.meld!.length === at.hand.length - 1);
  const some = planned.length || at.owes < 0 ? [...planned, ...short] : lays;
  if (some.length) return some.reduce((a, b) => (b.meld!.length > a.meld!.length ? b : a));
  // A wild card is too good for the end of somebody's run, unless there is little else left.
  const adds = moves.filter((move) => move.add !== undefined && (move.add === at.owes || (dead.includes(move.add) && (!look.law.wild(move.add) || dead.length <= 2))));
  if (adds.length && (level > 1 || at.owes >= 0 || rng.chance(2, 3))) return adds[0]!;
  if (!throws.length) return moves[0]!;
  if (level === 1 && rng.chance(1, 4)) return { throw: rng.pick(throws) };
  return { throw: look.toss(at.hand, throws).card };
}
