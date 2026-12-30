// Durak: attack a neighbour, who beats each card or takes them all, and do not
// be the last with cards. Filling hands, taking up and who is out are the
// engine's; who may play when, and what beats what, is here.
import { cardName, choice, div, flag, high, rank, suit, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import {
  beatingGame, discard, give, groups, isIn, lay, leave, lying, nextIn, refill, takeUp,
  type Beating, type Move as Any, type Play as AnyPlay, type Table, type View as Seen,
} from '../../kit/engines/shedding/beating.ts';

const HOLD = 6;
const PACK = Array.from({ length: 52 }, (_, card) => card);

const options = {
  pack: choice('Pack', [[24, '24 cards'], [36, '36 cards'], [52, '52 cards']], 36, 'From the nines, the sixes or the twos up to the aces.'),
  throwers: choice('Throwing in', [['all', 'Everyone'], ['near', 'Neighbours']], 'all', 'Who may add to an attack: all, or only the two beside the defender.'),
  passing: flag('Passing on', false, 'A defender may add a card of the same rank, and the next player has to defend.'),
  five: flag('Gentle start', false, 'The first attack of the game has five cards at most, not six.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** The suit that beats the others. */
  trump: number;
  defender: number;
  /** Who began this attack: hands are filled from there. `turn` is the attacker, who changes when it is passed on. */
  led: number;
  /** The defender gives up. The others may still add cards. */
  taking: boolean;
  /** Who adds no more for now. */
  done: number[];
  /** Attacks that are over. */
  fought: number;
  /** The lowest trump dealt, which its holder showed to begin; -1 if nobody had one. */
  shown: Card;
}
/** One card each: an attack, or what beats the card `on`. */
export interface Play extends AnyPlay {
  on?: Card;
}
export type State = Table<O, Own, Play>;
export type View = Seen<State>;
/** Attack or throw in: `cards` of one rank. Beat: one card, `on` another. Pass on: `cards` and `pass`. Or take, or add no more. */
export interface Move extends Any {
  on?: Card;
  pass?: true;
  take?: true;
  done?: true;
}

type Fight = Pick<State, 'o' | 'pile' | 'closed' | 'own' | 'turn' | 'seats' | 'out' | 'dir'> & { hands: readonly (readonly unknown[])[] };

export function beats(card: Card, on: Card, trump: number): boolean {
  return suit(card) === suit(on) ? high(card) > high(on) : suit(card) === trump;
}
// These are asked several times for each move that the computer player tries out, so they make few lists.
/** The attack cards that lie there, each with what beats it, or null. */
export function pairs({ pile }: Pick<State, 'pile'>): { card: Card; by: Card | null }[] {
  const out: { card: Card; by: Card | null }[] = [];
  for (const { cards, on } of pile) {
    if (on === undefined) out.push({ card: cards[0]!, by: null });
    else out.find(({ card }) => card === on)!.by = cards[0]!;
  }
  return out;
}
/** The cards that still have to be beaten. */
export function open(at: Pick<State, 'pile' | 'closed'>): Card[] {
  const out: Card[] = [];
  if (!at.closed) for (const { card, by } of pairs(at)) if (by === null) out.push(card);
  return out;
}

const most = (at: Fight) => (at.o.five && !at.own.fought ? 5 : HOLD);
/** How many cards may still be added: never more than the defender had cards to beat them with. */
export function room(at: Fight): number {
  const lie = at.closed ? [] : pairs(at);
  return Math.min(most(at), at.hands[at.own.defender]!.length + lie.filter(({ by }) => by !== null).length) - lie.length;
}
/** Those who may add cards now and have not said that they are done, the attacker first. */
export function adders(at: Fight): number[] {
  const { defender, done } = at.own, last = at.o.throwers === 'all' ? -1 : nextIn(at, defender), out: number[] = [];
  for (let k = 0; k < at.seats; k++) {
    const seat = (at.turn + k) % at.seats;
    if (seat !== defender && at.hands[seat]!.length && !done.includes(seat) && (last < 0 || seat === at.turn || seat === last)) out.push(seat);
  }
  return out;
}

/** Every choice of up to `n` cards of one rank: here it matters which suits. */
function picks(cards: readonly Card[], n: number): Card[][] {
  const out: Card[][] = [];
  for (const { cards: same } of groups(cards, high)) {
    for (let k = 1; k < 1 << same.length; k++) {
      const some = same.length === 1 ? same : same.filter((_card, bit) => (k >> bit) & 1);
      if (some.length <= n) out.push(some);
    }
  }
  return out;
}

/** An attack is over: taken up, or beaten. */
function settle(at: State, ctx: PlayCtx): void {
  const { defender, led, taking } = at.own;
  if (taking) takeUp(at, defender, ctx);
  else discard(at, ctx);
  at.did = at.did.map((_, seat) => (seat === defender ? (taking ? 'took' : 'beat all') : ''));
  // From whoever began it, and the defender last.
  const line = [...Array.from({ length: at.seats }, (_, k) => (led + k) % at.seats).filter((seat) => seat !== defender && isIn(at, seat)), defender];
  refill(at, line, HOLD, ctx);
  leave(rules, at, line, ctx);
  at.turn = taking || !isIn(at, defender) ? nextIn(at, defender) : defender;
  Object.assign(at.own, { led: at.turn, defender: nextIn(at, at.turn), taking: false, done: [], fought: at.own.fought + 1 });
}
/** Once nothing is left to beat, and nobody can add or wants to. */
function look(at: State, ctx: PlayCtx): void {
  if ((at.own.taking || !open(at).length) && (room(at) <= 0 || !adders(at).length)) settle(at, ctx);
}

/** What it costs to part with a card. */
const price = (at: State, card: Card): number => high(card) + (suit(card) === at.own.trump ? 13 : 0);
const sum = (at: State, cards: readonly Card[]) => cards.reduce((all, card) => all + price(at, card), 0);
/** A cheap way to beat all that lies open, or null: the hardest first, each with the lowest card that will do. */
function answer(at: State, hand: readonly Card[]): Map<Card, Card> | null {
  const left = [...hand].sort((a, b) => price(at, a) - price(at, b)), plan = new Map<Card, Card>();
  for (const on of open(at).sort((a, b) => price(at, b) - price(at, a))) {
    const k = left.findIndex((card) => beats(card, on, at.own.trump));
    if (k < 0) return null;
    plan.set(on, left.splice(k, 1)[0]!);
  }
  return plan;
}

const rules: Beating<typeof options, State, Move> = {
  options,
  // Six cards each, and the pack has to be enough for it.
  seats: (o) => [2, Math.min(6, div(o.pack, HOLD))],
  pack: (o) => PACK.filter((card) => high(card) > 14 - div(o.pack, 4)),
  order: (at, card) => price(at, card),
  deal(at, ctx) {
    const last = at.stock[0]!;
    for (let n = 0; n < HOLD; n++) for (const hand of at.hands) hand.push(at.stock.pop()!);
    const trump = suit(last);
    const lowest = at.hands.flat().filter((card) => suit(card) === trump).sort((a, b) => high(a) - high(b))[0] ?? -1;
    at.turn = lowest < 0 ? ctx.rng.below(at.seats) : at.hands.findIndex((hand) => hand.includes(lowest));
    at.own = { trump, led: at.turn, defender: nextIn(at, at.turn), taking: false, done: [], fought: 0, shown: lowest };
    // The last card lies face up under the stock. When all are dealt, its holder has shown it.
    for (const card of new Set([last, lowest])) if (card >= 0) at.known.push({ card, by: -1 });
  },
  turn: (at) => (at.closed ? [at.turn] : at.own.taking || !open(at).length ? adders(at) : [at.own.defender]),
  moves(at, seat) {
    const hand = at.hands[seat]!, { defender, trump } = at.own;
    if (at.closed) return picks(hand, room(at)).map((cards) => ({ cards }));
    if (seat !== defender) {
      const ranks = new Set(lying(at).map(rank));
      return [...picks(hand.filter((card) => ranks.has(rank(card))), room(at)).map((cards) => ({ cards })), { done: true }];
    }
    const lie = pairs(at), list: Move[] = open(at).flatMap((on) => hand.filter((card) => beats(card, on, trump)).map((card) => ({ cards: [card], on })));
    if (at.o.passing && lie.every(({ by }) => by === null)) {
      const more = Math.min(most(at), at.hands[nextIn(at, defender)]!.length) - lie.length;
      list.push(...picks(hand.filter((card) => rank(card) === rank(lie[0]!.card)), more).map((cards) => ({ cards, pass: true as const })));
    }
    return [...list, { take: true }];
  },
  why(at, seat, move) {
    if (at.closed) return 'Attack with one card, or with more of one rank.';
    if (seat === at.own.defender) return move.pass ? 'You cannot pass this on.' : 'Beat it with a higher card of the suit, or with a trump.';
    return room(at) > 0 ? 'Throw in ranks that lie on the table.' : 'No more cards may be added.';
  },
  play(at, seat, move, ctx) {
    const { own } = at, cards = move.cards ?? [];
    if (at.closed) at.did = at.did.map(() => '');
    if (cards.length) {
      give(at, seat, cards);
      for (const card of cards) lay(at, { by: seat, cards: [card], ...(move.on !== undefined && { on: move.on }) });
      ctx.note('discard', { seat, cards });
    }
    if (move.take) {
      own.taking = true;
      // Nothing they give can help the defender now, so everyone may think again.
      own.done = [];
      at.did = at.did.map((_, n) => (n === seat ? 'takes' : ''));
      ctx.note('pass', { seat });
    } else if (move.done) {
      own.done.push(seat);
      at.did[seat] = 'done';
    } else if (move.pass) {
      at.turn = seat;
      own.defender = nextIn(at, seat);
      at.did[seat] = 'passed on';
    } else if (move.on !== undefined) {
      // Another card lies there now, so everyone may think again.
      own.done = [];
      at.did = at.did.map(() => '');
    }
    look(at, ctx);
  },
  longest: 200,
  say(_before, _seat, move) {
    if (move.take) return 'Takes';
    if (move.done) return '';
    const names = move.cards!.map(cardName).join(' ');
    return move.pass ? `Passes on ${names}` : move.on === undefined ? names : `${cardName(move.on)} – ${names}`;
  },
  likes(at, seat) {
    const hand = at.hands[seat]!, lies = lying(at), late = !at.stock.length;
    if (!at.closed && seat === at.own.defender) {
      const plan = answer(at, hand), ranks = new Set(lies.map(rank));
      const cost = plan && sum(at, [...plan.values()]);
      const gain = lies.filter((card) => suit(card) === at.own.trump).length;
      return (move) => {
        // While there is a stock, it can be cheaper to take a few than to part with the best trumps.
        if (move.take) return (late ? -40 : -4 - 2 * lies.length) + 5 * gain;
        if (move.pass) return 26 - div(sum(at, move.cards!), move.cards!.length) - 3 * (move.cards!.length - 1);
        if (!plan) return -90;
        const card = move.cards![0]!, extra = price(at, card) - price(at, plan.get(move.on!)!);
        // A rank that lies there already gives the others nothing new to add.
        return 20 - cost! - extra + (ranks.has(rank(card)) ? 3 : 0);
      };
    }
    const base = at.closed ? 30 : at.own.taking ? (late ? 21 : 11) : late ? 16 : 12;
    // A trump is not to go along with others of its rank while there is more to draw.
    const keeps = (cards: Card[]) => (late || !cards.some((card) => suit(card) === at.own.trump) ? 0 : 14);
    return (move) => (move.cards ? base - div(sum(at, move.cards), move.cards.length) + (at.closed ? 5 : 2) * (move.cards.length - 1) - keeps(move.cards) : 0);
  },
  // Time to see how an attack ended; then those who may add do not all speak at once.
  pace: (at, seat) => (at.closed ? 1900 : at.own.taking || !open(at).length ? 850 + 130 * seat : 1200),
};
export const game = beatingGame<typeof options, State, Move>(rules);
