// The computer player of trick games. It counts cards, plays by rules of thumb
// that each game words as `likes`, and at Hard tries its moves out on deals
// that fit all it has seen.
import { copy, div, type Card, type PlayCtx, type Rng } from '../../rules/index.ts';
import { act, beats, bestOf, may, moves, open, pointsOf, powerOf, stepNow, suitOf, viewOf, type Move, type State, type Tricks, type View } from './hand.ts';

/** The chance, in a hundred, that somebody with `held` of `all` unseen cards has at least one of `wanted` of them. */
function holds(wanted: number, held: number, all: number): number {
  let none = 1000;
  for (let k = 0; k < wanted && none > 0; k++) none = all - k > 0 ? div(none * Math.max(0, all - k - held), all - k) : 0;
  return div(1000 - none, 10);
}

/** What one seat makes of its turn, from its own cards and what has been played. */
export class Look {
  readonly at: State;
  readonly seat: number;
  /** The suit that was led, or -1 when you lead. */
  readonly led: number;
  /** The best card so far, or -1. */
  readonly top: Card = -1;
  /** Whose it is, or -1. */
  readonly by: number = -1;
  /** It is your partner's. */
  readonly ours: boolean;
  /** Who plays after you. */
  readonly after: number[] = [];
  /** What the cards on the table count together. */
  readonly stake: number;
  readonly hand: Card[];
  private g: Tricks;
  private suits: number[] = [];
  private powers: number[] = [];
  private many = [0, 0, 0, 0, 0];

  constructor(g: Tricks, at: State, seat: number) {
    this.g = g;
    this.at = at;
    this.seat = seat;
    this.hand = at.hands[seat]!;
    const trick = open(at);
    this.led = trick ? trick.led : -1;
    if (trick) {
      const best = bestOf(g, at, trick);
      this.top = trick.cards[best]!;
      this.by = trick.seats[best]!;
    }
    this.stake = trick ? pointsOf(g, at, trick.cards) : 0;
    this.ours = this.by >= 0 && at.sides[this.by] === at.sides[seat];
    for (let k = 1; k < at.seats; k++) {
      const n = (seat + k) % at.seats;
      if (at.hands[n]!.length && !trick?.seats.includes(n)) this.after.push(n);
      if (n !== seat) for (const card of at.hands[n]!) this.unseen(card);
    }
    // A card that it knows to be out of play, such as the one turned up, is nothing to fear.
    const known = at.sure.flatMap((one) => (one.seat < 0 && (one.by < 0 || one.by === seat) ? [one.card] : []));
    for (const card of at.rest) if (!known.includes(card)) this.unseen(card);
  }
  /** All the others' cards together: who has which is not looked at. */
  private unseen(card: Card): void {
    const suit = suitOf(this.g, this.at, card);
    this.many[suit]!++;
    this.suits.push(suit);
    this.powers.push(powerOf(this.g, this.at, card));
  }
  suit(card: Card): number {
    return suitOf(this.g, this.at, card);
  }
  power(card: Card): number {
    return powerOf(this.g, this.at, card);
  }
  points(card: Card): number {
    return this.g.points?.(this.at, card) ?? 0;
  }
  /** Unseen cards of a suit, or only those higher than `power`. */
  left(suit: number, power = -1): number {
    if (power < 0) return this.many[suit]!;
    let count = 0;
    for (let n = 0; n < this.suits.length; n++) if (this.suits[n] === suit && this.powers[n]! > power) count++;
    return count;
  }
  /** Your cards of a suit. */
  mine(suit: number): Card[] {
    return this.hand.filter((card) => this.suit(card) === suit);
  }
  /** Unseen cards of its suit that beat this one. */
  above(card: Card): number {
    return this.left(this.suit(card), this.power(card));
  }

  /** The chance, in a hundred, that a seat has none of a suit. */
  out(seat: number, suit: number): number {
    return (this.at.lacks[seat]! >> suit) & 1 ? 100 : 100 - holds(this.left(suit), this.at.hands[seat]!.length, this.suits.length);
  }
  /** The chance, in a hundred, that this card stays the best to the end of the trick, if it is the best now. */
  stays(card: Card): number {
    const { at, g } = this;
    const suit = this.suit(card), led = this.led < 0 ? suit : this.led;
    const above = this.above(card), all = this.suits.length;
    const inLed = this.left(led);
    const trumps = at.trump >= 0 && led !== at.trump ? this.left(at.trump) : 0;
    let chance = 100;
    for (const n of this.after) {
      if (at.sides[n] === at.sides[this.seat]) continue;
      const held = at.hands[n]!.length;
      const out = this.out(n, led);
      const ruffs = trumps && !((at.lacks[n]! >> at.trump) & 1) ? holds(suit === at.trump ? above : trumps, held, all) : 0;
      let higher = suit === led && above ? holds(above, held, all) : 0;
      // Nobody wants it: a higher card falls only when there is no lower one.
      if (g.low) higher = div(higher * above, Math.max(1, inLed));
      chance = div(chance * (10000 - out * ruffs - (100 - out) * higher), 10000);
    }
    return chance;
  }
  /** The chance that you take the trick with this card. */
  takes(card: Card): number {
    return this.top < 0 || beats(this.g, this.at, card, this.top) ? this.stays(card) : 0;
  }
  /** The chance that your side takes it, if you play this card. */
  wins(card: Card): number {
    if (this.top < 0 || beats(this.g, this.at, card, this.top)) return this.stays(card);
    if (this.ours) return this.stays(this.top);
    const partner = this.after.find((n) => this.at.sides[n] === this.at.sides[this.seat]);
    return partner === undefined ? 0 : div(holds(this.above(this.top), this.at.hands[partner]!.length, this.suits.length), 2);
  }
  /** What a card is worth to keep, from 0 to 100: one that will win later, or a trump. */
  keep(card: Card): number {
    const above = this.above(card);
    const trump = this.at.trump >= 0 && this.suit(card) === this.at.trump;
    return Math.min(100, (trump ? 30 : 0) + (above === 0 ? 50 : above === 1 ? 34 : above === 2 ? 20 : 4) + this.power(card));
  }
}

/**
 * How good a card is for a side that wants this trick (`wish` up to 100), or
 * does not (down to -100). It wins cheaply, leaves a partner's trick alone,
 * and gives points to its own side.
 */
export function plain(look: Look, card: Card, wish = 100): number {
  const chance = look.wins(card);
  if (wish < 0) return look.keep(card) - div(-wish * look.takes(card) * 3, 100);
  return div(wish * chance * 2, 100) + look.points(card) * div(chance - 50, 10) - look.keep(card);
}

/** The card the rules of thumb choose. `noise` makes it careless. */
export function thumb(g: Tricks, at: State, seat: number, rng: Rng, noise = 4): Card {
  const cards = may(g, at, seat);
  if (cards.length === 1) return cards[0]!;
  const likes = g.likes(new Look(g, at, seat), at);
  let best = cards[0]!, most = -Infinity;
  for (const card of cards) {
    const much = likes(card) + rng.below(noise);
    if (much > most) [best, most] = [card, much];
  }
  return best;
}
const quick = (g: Tricks, at: State, seat: number, rng: Rng, noise?: number): Move =>
  stepNow(g, at)?.quick(at, seat, rng) ?? g.aside?.quick(at, seat, rng) ?? { card: thumb(g, at, seat, rng, noise) };

/** Deals like the one this seat sits in: what it cannot see is dealt anew each time, to who may have it. */
function deals(g: Tricks, view: View, seat: number, rng: Rng): () => State {
  const { hand, counts, rest, got, hands: _, ...shown } = view;
  const seen = new Set([...hand, ...view.piles.flat(), ...(view.trick && view.trick.won < 0 ? view.trick.cards : []), ...view.sure.map((one) => one.card)]);
  const unseen = g.pack(view.o, view.seats).filter((card) => !seen.has(card));
  // Its own cards too, if it has not looked at them yet.
  const looked = hand.length === counts[seat];
  const places = counts.flatMap((_, n) => (n === seat && looked ? [] : [n]));
  const sure = view.sure.filter((one) => one.seat !== seat || !looked);
  /** By card: how many seats cannot have it. Those are dealt first. */
  const tight = (card: Card) => places.filter((n) => (view.lacks[n]! >> suitOf(g, view, card)) & 1).length;
  const some = unseen.some(tight);
  return () => {
    let hands: Card[][] = [], left: Card[] = [];
    for (let round = 0; round < 12; round++) {
      hands = counts.map((_, n) => (n === seat && looked ? [...hand] : sure.flatMap((one) => (one.seat === n ? [one.card] : []))));
      left = sure.flatMap((one) => (one.seat < 0 ? [one.card] : []));
      rng.shuffle(unseen);
      if (some) unseen.sort((a, b) => tight(b) - tight(a));
      let stuck = false;
      for (const card of unseen) {
        const suit = suitOf(g, view, card);
        const able = (n: number) => round === 11 || !((view.lacks[n]! >> suit) & 1);
        const room = (n: number) => (able(n) ? counts[n]! - hands[n]!.length : 0);
        let spot = places.reduce((sum, n) => sum + room(n), 0) + rest - left.length;
        stuck ||= spot <= 0;
        if (stuck) break;
        spot = rng.below(spot);
        const to = places.find((n) => (spot -= room(n)) < 0);
        (to === undefined ? left : hands[to]!).push(card);
      }
      if (!stuck) break;
    }
    const at: State = { ...shown, own: copy(view.own), hands, rest: left, sure: view.sure, given: view.given.map((cards, n) => (n === seat ? cards : null)), got: [] };
    g.suppose?.(at, seat, rng);
    return at;
  };
}
/** The same table to this seat, with all that it cannot see dealt again: the tests look for leaks with it. */
export function redeal(g: Tricks, at: State, seat: number, rng: Rng): State {
  const { hands, rest, sure, own } = deals(g, viewOf(g, at, seat), seat, rng)();
  const chosen = (cards: Card[], n: number) => (n === seat ? cards : rng.shuffle([...hands[n]!]).slice(0, cards.length));
  return { ...at, hands, rest, sure, own, given: at.given.map((cards, n) => cards && chosen(cards, n)), got: at.got.map((cards, n) => (n === seat ? cards : [])) };
}

/** A copy for a trial. What a hand never changes is shared. */
const twin = (at: State): State => ({
  ...at, hands: at.hands.map((hand) => [...hand]), rest: [...at.rest], piles: at.piles.map((pile) => [...pile]), trick: at.trick && { ...at.trick, cards: [...at.trick.cards], seats: [...at.trick.seats] },
  tricks: [...at.tricks], taken: [...at.taken], lacks: [...at.lacks], bids: [...at.bids], given: [...at.given], sure: [...at.sure], sheet: [...at.sheet], ready: [], own: copy(at.own),
});

/** How a hand went for a seat: what its side got more than the others, and the game if that was the end of it. */
function worth(g: Tricks, at: State, seat: number): number {
  const got = g.worth?.(at) ?? at.sheet.at(-1)!;
  const others = got.filter((_, n) => at.sides[n] !== at.sides[seat]);
  const sum = others.reduce((all, one) => all + one, 0);
  const more = (got[seat]! * others.length - sum) * (g.low ? -1 : 1);
  const spread = (Math.max(...got) - Math.min(...got)) * others.length;
  return more * 2 + (g.ends(at)?.winners.includes(seat) ? spread : 0);
}

/**
 * Plays each move to the end of the hand on the same deals, everyone by rule
 * of thumb, and takes the one that did best. The weaker half drops out again
 * and again. `steps` is how many cards it may play in all.
 */
export function weigh(g: Tricks, view: View, seat: number, tries: Move[], steps: number, rng: Rng): Move {
  const ctx: PlayCtx = { rng, now: 0, note() {}, wake() {} };
  const deal = deals(g, view, seat, rng);
  let field = tries.map((move) => ({ move, total: 0 }));
  for (let round = Math.ceil(Math.log2(field.length)); round > 0; round--) {
    let left = div(steps, round);
    steps -= left;
    for (const one of field) one.total = 0;
    while (left > 0) {
      const table = deal();
      for (const one of field) {
        const at = twin(table);
        act(g, at, seat, one.move, ctx);
        for (; at.phase !== 'count' && at.phase !== 'deal'; left--) {
          const next = stepNow(g, at)?.turn(at)[0] ?? at.turn;
          act(g, at, next, quick(g, at, next, rng), ctx);
        }
        left--;
        if (at.phase === 'count') one.total += worth(g, at, seat);
      }
    }
    field.sort((a, b) => b.total - a.total);
    field = field.slice(0, Math.ceil(field.length / 2));
  }
  return field[0]!.move;
}

/** Cards it may play in its head at Hard: about 100 ms. */
const STEPS = 9000;

export function think(g: Tricks, view: View, seat: number, level: 1 | 2 | 3, rng: Rng, steps = STEPS): Move {
  if (view.phase === 'count') return { go: true };
  const at = deals(g, view, seat, rng)();
  const step = stepNow(g, at);
  const all = moves(g, at, seat);
  if (all?.length === 1) return all[0]!;
  // Easy plays what comes to hand, one card in three.
  if (level === 1 && !step && rng.chance(1, 3)) return { card: rng.pick(may(g, at, seat)) };
  const tries = level === 3 ? (step?.tries?.(at, seat, rng) ?? all) : null;
  return tries && tries.length > 1 ? weigh(g, view, seat, tries, steps, rng) : quick(g, at, seat, rng, [60, 4, 4][level - 1]);
}
