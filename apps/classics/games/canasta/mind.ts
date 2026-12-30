// The computer player of Canasta, by rules of thumb: take a pile that is worth
// it, open with as little as will do, save wild cards to complete canastas, and
// throw what the next side cannot use. It sees what its seat sees.
import { div, isJoker, rank, type BotAsk, type Card } from '../../kit/rules/index.ts';
import { canastas, frozen, FULL, isNatural, isThree, isWild, lays, meldOf, MELDS, meldsOf, MOST_WILD, naturals, opened, sum, wilds, worth, wrong, type Lay } from './law.ts';
import type { Move, View } from './rules.ts';

/** What it costs to lay a card down: a card held is another chance to take the pile, and a wild card is worth three of them. */
const price = (cards: readonly Card[]): number => cards.reduce((all, card) => all + (isJoker(card) ? 9 : isWild(card) ? 5 : 2), 0);

/** The cheapest melds that count enough to be the first, or none. With a card of the pile to lay down, that one comes first. */
export function opening(at: View, hand: readonly Card[], seat: number): Lay[] {
  const side = at.sides[seat]!, lack = at.own.need[side]! - at.own.down[side]!;
  const twos = wilds(hand).filter((card) => !isJoker(card)), jokers = hand.filter(isJoker);
  const held = hand.filter((card) => card === at.owes || (!at.got.includes(card) || !at.own.took));
  const heaps = MELDS.map((of) => ({ of, real: naturals(held, of).sort((a, b) => Number(b === at.owes) - Number(a === at.owes)), meld: meldOf(at, side, of) }))
    .filter(({ real, meld }) => real.length > 1 || (meld && real.length))
    .sort((a, b) => Number(b.real.includes(at.owes)) - Number(a.real.includes(at.owes)) || sum(b.real) - sum(a.real)).slice(0, 7);
  let best: Lay[] = [], least = Infinity;
  const go = (n: number, a: number, b: number, points: number, cost: number, list: Lay[]) => {
    if (cost >= least) return;
    if (points >= lack && (at.owes < 0 || n > 0)) {
      if (list.length && wrong(at, hand, seat, list[0]!) === null) [best, least] = [list, cost];
      return;
    }
    const heap = heaps[n];
    if (!heap) return;
    const { real, meld } = heap;
    for (let x = 0; x <= Math.min(MOST_WILD, twos.length - a); x++) {
      for (let y = 0; y <= Math.min(MOST_WILD - x, jokers.length - b); y++) {
        if (x + y && meld) continue;
        if (!meld && real.length + x + y < 3) continue;
        const cards = [...real, ...twos.slice(a, a + x), ...jokers.slice(b, b + y)];
        go(n + 1, a + x, b + y, points + sum(cards), cost + price(cards), [...list, { lay: cards }]);
      }
    }
    if (!real.includes(at.owes)) go(n + 1, a, b, points, cost, list);
  };
  go(0, 0, 0, 0, 0, []);
  return best;
}

/** How sorely a hand would miss a card. */
function dear(at: View, hand: readonly Card[], seat: number, card: Card): number {
  if (isWild(card)) return isJoker(card) ? 95 : 60;
  if (isThree(card)) return 14;
  const meld = meldOf(at, at.sides[seat]!, rank(card));
  if (meld) return meld.cards.length < FULL ? 40 + meld.cards.length * 4 : 18;
  return [0, 4, 30, 55, 80][Math.min(4, naturals(hand, rank(card)).length)]! + div(worth(card), 5);
}

/** How likely another side is to take the pile for this card, from 0 to 100. */
function risk(at: View, hand: readonly Card[], seat: number, card: Card, level: number): number {
  if (isWild(card) || isThree(card)) return 0;
  const of = rank(card), side = at.sides[seat]!;
  const seen = naturals([...hand, ...(level > 2 ? at.pile : at.pile.slice(-2)), ...at.table.flatMap((meld) => meld.cards)], of).length;
  const packs = at.o.foot ? at.seats + 1 : 2;
  const about = packs * 4 - seen;
  let most = 0;
  for (let k = 1; k < at.seats; k++) {
    const other = (seat + k) % at.seats;
    if (at.sides[other] === side) continue;
    const known = naturals(at.known[other]!, of).length;
    const ice = frozen(at, at.sides[other]!);
    const pair = known > 1 ? 95 : known ? 45 + about * 3 : about < 2 ? 0 : about * div(28, packs) * Math.min(1, at.counts[other]!);
    const now = !ice && meldOf(at, at.sides[other]!, of) ? 100 : Math.min(90, ice ? pair : pair + 14);
    // Whoever is not next may never get to it.
    most = Math.max(most, k === 1 ? now : div(now, 3));
  }
  return most;
}

/** What a pile would bring. */
function gain(at: View, hand: readonly Card[], seat: number): number {
  const side = at.sides[seat]!, top = at.pile.at(-1)!;
  let all = meldOf(at, side, rank(top)) ? 14 : 0;
  for (const card of at.pile) {
    if (isWild(card)) all += isJoker(card) ? 30 : 20;
    else if (!isThree(card)) all += meldOf(at, side, rank(card)) ? 12 : naturals([...hand, ...at.pile], rank(card)).length > 2 ? 9 : 2;
  }
  return all;
}

/** What to lay down now that the side has its melds, or null to keep the rest. */
function next(at: View, hand: readonly Card[], seat: number, level: number, list: Lay[]): Lay | null {
  const side = at.sides[seat]!, done = canastas(at, side) >= at.o.out || at.own.foot[seat]!;
  const size = (one: Lay) => meldOf(at, side, one.on ?? rank(one.lay[0]!))?.cards.length ?? 0;
  const plain = list.filter((one) => !one.lay.some(isWild));
  // Without a canasta yet, a hand of two or three cards can neither take a pile nor go out.
  const thin = (one: Lay) => level > 1 && !done && hand.length - one.lay.length < 4 && size(one) + one.lay.length < 5;
  const good = plain.filter((one) => !thin(one)).sort((a, b) => b.lay.length - a.lay.length);
  if (good.length) return good[0]!;
  const spare = wilds(hand).length;
  // A wild card is best spent on the canasta that lacks the least.
  const near = list.filter((one) => one.on !== undefined && size(one) < FULL && FULL - size(one) <= Math.min(spare, MOST_WILD - wilds(meldOf(at, side, one.on)!.cards).length)).sort((a, b) => size(b) - size(a) || price(a.lay) - price(b.lay));
  if (near.length && (level > 1 || size(near[0]!) === FULL - 1)) return near[0]!;
  if (done && level > 1) {
    const rest = list.filter((one) => one.on === undefined || size(one) < FULL || !isNatural(meldOf(at, side, one.on)!)).sort((a, b) => price(a.lay) - price(b.lay));
    // To be rid of the hand: only when the rest of it is small.
    if (rest.length && hand.length <= 6) return rest[0]!;
  }
  return null;
}

/** The cheapest way to lay down the card that the pile was taken for. */
const owed = (list: Lay[]): Lay => list.reduce((a, b) => (wilds(b.lay).length < wilds(a.lay).length || (wilds(b.lay).length === wilds(a.lay).length && b.lay.length > a.lay.length) ? b : a));

/** What is best laid down now: every step of it, for the first melds. */
export function advice(at: View, seat: number, level = 3): Lay[] {
  const hand = at.hand;
  if (!opened(at, at.sides[seat]!)) {
    const first = opening(at, hand, seat);
    if (first.length) return first;
  }
  const list = lays(at, hand, seat);
  if (!list.length) return [];
  if (at.owes >= 0) return [owed(list)];
  if (!opened(at, at.sides[seat]!)) return at.own.down[at.sides[seat]!] ? [list.reduce((a, b) => (sum(b.lay) > sum(a.lay) ? b : a))] : [];
  const one = next(at, hand, seat, level, list);
  return one ? [one] : [];
}

export function think(at: View, { seat, level, moves, rng }: BotAsk<any, Move>): Move {
  const list = moves!, { hand } = at, side = at.sides[seat]!;
  if (list.length === 1) return list[0]!;
  if (at.phase === 'asked') {
    // Yes, unless too much would be lost with the cards still held here.
    const lost = sum(hand) - (opened(at, side) ? 0 : 60);
    return { yes: level === 1 ? rng.chance(2, 3) : lost < 90 || meldsOf(at, 1 - side).filter((meld) => meld.cards.length > 5).length > 1 };
  }
  if (at.phase === 'draw') {
    const take = list.find((move) => move.take);
    if (!take) return list[0]!;
    const good = gain(at, hand, seat) - (opened(at, side) ? 0 : 8);
    if (level === 1) return rng.chance(at.pile.length > 3 ? 3 : 1, 4) ? take : list[0]!;
    return list[0]!.stop || good >= (level === 2 ? 40 : 30) ? take : list[0]!;
  }
  // Thousands of hands say: go out as soon as you can, and open as soon as you can.
  const out = list.find((move) => move.out);
  if (out) return out;
  const [first] = advice(at, seat, level);
  if (first) return first;
  const throws = list.flatMap((move) => (move.throw === undefined ? [] : [move.throw]));
  // Easy often throws without a thought, and Medium now and then.
  const plain = throws.filter((card) => !isWild(card));
  if (level < 3 && plain.length && rng.chance(1, level === 1 ? 2 : 5)) return { throw: rng.pick(plain) };
  const pile = sum(at.pile) + at.pile.length * 8;
  // To guard the pile costs a good hand. With a partner to take it as well, little is worth it.
  let best = throws[0]!, least = Infinity;
  for (const card of throws) {
    const cost = dear(at, hand, seat, card) + (level === 1 ? 0 : div(risk(at, hand, seat, card, level) * Math.min(at.seats === 4 ? 30 : 90, 20 + pile), 100));
    if (cost < least) [best, least] = [card, cost];
  }
  return { throw: best };
}
