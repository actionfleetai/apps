// Old Maid: lay down pairs, draw one unseen card from a neighbour, and do not
// be the last with cards. One card of the pack has no partner, so somebody is.
// Hands, the pile of pairs and who is out are the engine's; what makes a pair,
// drawing by place and where a drawn card goes are here.
import { cardName, cardWords, choice, div, face, isJoker, isRed, QUEEN, rank, type Card, type PlayCtx, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { get, give, isIn, lay, nextIn, shedGame, type Move as Any, type Shed, type Table, type View as Seen } from '../../kit/engines/shedding/game.ts';

const JOKER = 52;
/** The queen of clubs is taken out, so that by colour the queen of spades is left alone. */
const TAKEN = QUEEN;

const options = {
  odd: choice('Odd card', [['queen', 'A queen'], ['joker', 'The joker'], ['mystery', 'A mystery']], 'queen', 'One queen is taken out; or a joker is put in; or a card is taken out that nobody has seen.'),
  pairs: choice('A pair is', [['rank', 'Same rank'], ['colour', 'Rank and colour']], 'rank', 'By colour, a red seven goes only with the other red seven.'),
  then: choice('After you', [['back', 'Whoever draws from you'], ['on', 'Whoever you drew from']], 'back', 'You always draw from the next player. The usual way, what you have just drawn may go straight on; the other way takes longer.'),
};
export type O = Values<typeof options>;

export interface Drawn {
  by: number;
  from: number;
  /** Which card of the hand it was, and how many there were. */
  at: number;
  of: number;
  /** Null for those who did not see it. */
  card: Card | null;
  pair: boolean;
}
export interface Own {
  /** Who has laid down their first pairs. */
  ready: boolean[];
  /** The card just drawn, until its new owner has put it somewhere in their hand. */
  held: Card[];
  /** The card that was taken out unseen. */
  aside: Card[];
  drew: Drawn | null;
}
export type State = Table<O, Own>;
export type View = Seen<State>;
/** Exactly one of: a pair; all your pairs; draw the card at this place; put the card you drew at this place. */
export interface Move extends Any {
  all?: true;
  draw?: number;
  put?: number;
}

const pack = (o: O): Card[] => Array.from({ length: o.odd === 'joker' ? JOKER + 1 : JOKER }, (_, card) => card).filter((card) => o.odd !== 'queen' || card !== TAKEN);
export const match = (o: O, a: Card, b: Card): boolean => a !== b && !isJoker(a) && !isJoker(b) && rank(a) === rank(b) && (o.pairs === 'rank' || isRed(a) === isRed(b));

/** Every pair in a hand, each by the numbers of its cards. */
function pairsIn(o: O, hand: readonly Card[]): Card[][] {
  const cards = [...hand].sort((a, b) => a - b);
  return cards.flatMap((a, n) => cards.slice(n + 1).filter((b) => match(o, a, b)).map((b) => [a, b]));
}
/** The pairs that a hand lays down at once: of three cards that match, one stays. */
function together(o: O, hand: readonly Card[]): Card[][] {
  const left = [...hand], pairs: Card[][] = [];
  for (let card = left.shift(); card !== undefined; card = left.shift()) {
    const n = left.findIndex((one) => match(o, card!, one));
    if (n >= 0) pairs.push([card, ...left.splice(n, 1)]);
  }
  return pairs;
}
/** How many cards would make a pair with this one and are not laid down yet, for all that everyone knows. */
export function partners(at: Pick<State, 'o' | 'pile'>, card: Card): number {
  const laid = new Set(at.pile.flatMap((play) => play.cards));
  return pack(at.o).filter((one) => match(at.o, one, card) && !laid.has(one)).length;
}
/** Whose cards a seat draws from: the next one's, whichever way the turns go. */
export const source = (at: Pick<State, 'out' | 'seats'>, seat: number): number => nextIn({ ...at, dir: 1 }, seat);

/** The only one who still has cards, or null while there are more. */
export function loser(at: Pick<State, 'out' | 'seats'>): number | null {
  return at.out.length === at.seats - 1 ? Array.from({ length: at.seats }, (_, seat) => seat).find((seat) => isIn(at, seat))! : null;
}

function layPair(at: State, seat: number, cards: Card[], ctx: PlayCtx): void {
  give(at, seat, cards);
  lay(at, { by: seat, cards });
  ctx.note('place', { seat, cards });
}
/** Whoever has no card left is safe. */
function leave(at: State, seats: number[], ctx: PlayCtx): void {
  for (const seat of seats) {
    if (!isIn(at, seat) || at.hands[seat]!.length) continue;
    at.out.push(seat);
    ctx.note('good', { seat });
  }
}

function over(at: State): Result | null {
  const last = loser(at);
  if (last !== null) return { winners: [...at.out], reason: `The ${cardWords(at.hands[last]![0]!)} is left without a partner` };
  // The odd card could go to and fro for ever.
  if (at.turns < 150 * at.seats) return null;
  const left = at.hands.map((hand, seat) => hand.length + (seat === at.turn ? at.own.held.length : 0));
  const most = Math.max(...left);
  return { winners: left.flatMap((n, seat) => (n < most ? [seat] : [])), reason: 'It went on too long, and the most cards lose' };
}

/** Where a careful player puts a card: what they want rid of in the middle, where most people draw, and the rest at the ends. */
function hide(view: View, places: number, rng: Rng): number {
  const [held] = view.own.held as [Card];
  if (rng.chance(1, 4)) return rng.below(places);
  const few = Math.min(...view.hand.map((card) => partners(view, card)));
  if (partners(view, held) > few) return rng.chance(1, 2) ? 0 : places - 1;
  const edge = div(places, 3);
  return edge + rng.below(places - 2 * edge);
}

const rules: Shed<typeof options, State, Move> = {
  options,
  seats: [2, 8],
  pack,
  order: (_at, card) => face(card),
  own: () => ({ ready: [], held: [], aside: [], drew: null }),
  deal(at, ctx) {
    at.dir = at.o.then === 'back' ? -1 : 1;
    at.own = { ready: at.hands.map(() => false), held: [], aside: at.o.odd === 'mystery' ? [at.stock.pop()!] : [], drew: null };
    // To begin, and to have a card more than others, is a disadvantage: chance decides who does.
    at.turn = ctx.rng.below(at.seats);
    for (let seat = at.turn; at.stock.length; seat = (seat + 1) % at.seats) at.hands[seat]!.push(at.stock.pop()!);
  },
  begin: (at) => void (at.phase = 'pairs'),
  turn: (at) => (at.phase === 'pairs' ? at.own.ready.flatMap((ready, seat) => (ready ? [] : [seat])) : [at.turn]),
  moves(at, seat) {
    const hand = at.hands[seat]!;
    if (at.phase === 'pairs') return [...pairsIn(at.o, hand).map((cards) => ({ cards })), { all: true as const }];
    if (at.own.held.length) return Array.from({ length: hand.length + 1 }, (_, put) => ({ put }));
    return at.hands[source(at, seat)]!.map((_, draw) => ({ draw }));
  },
  why: (at) => (at.own.held.length ? 'First put the card you drew into your hand.' : 'Draw one of your neighbour’s cards.'),
  play(at, seat, move, ctx) {
    const { own } = at, hand = at.hands[seat]!;
    if (at.phase === 'pairs') {
      for (const cards of move.cards ? [move.cards] : together(at.o, hand)) layPair(at, seat, cards, ctx);
      own.ready[seat] = !pairsIn(at.o, at.hands[seat]!).length;
      if (!own.ready.every((ready) => ready)) return;
      at.phase = 'play';
      leave(at, at.hands.map((_, n) => n), ctx);
      if (!isIn(at, at.turn)) at.turn = nextIn(at, at.turn);
      return;
    }
    if (move.put !== undefined) {
      hand.splice(move.put, 0, ...own.held.splice(0));
      at.turn = nextIn(at, seat);
      return;
    }
    const from = source(at, seat), there = at.hands[from]!;
    const card = there[move.draw!]!;
    const mate = hand.find((one) => match(at.o, one, card));
    own.drew = { by: seat, from, at: move.draw!, of: there.length, card, pair: mate !== undefined };
    ctx.note('draw', { seat, from });
    give(at, from, [card]);
    if (mate === undefined) {
      own.held = [card];
      leave(at, [from], ctx);
      // Only whoever has it now, and whoever is rid of it, know that it has no partner.
      if (!partners(at, card)) ctx.note('alert', { seat }, [seat, from]);
      return;
    }
    get(at, seat, [card]);
    layPair(at, seat, [card, mate], ctx);
    leave(at, [from, seat], ctx);
    at.turn = nextIn(at, seat);
  },
  over,
  places: (at) => [at.own.held, at.own.aside],
  hide({ own, turn }, seat) {
    const none = (cards: Card[]) => cards.map(() => null as unknown as Card);
    own.aside = none(own.aside);
    if (seat !== turn) own.held = none(own.held);
    if (own.drew && !own.drew.pair && seat !== own.drew.by && seat !== own.drew.from) own.drew.card = null;
  },
  say(before, seat, move) {
    if (move.put !== undefined) return '';
    if (move.cards) return move.cards.map(cardName).join(' ');
    const hand = before.hands[seat]!;
    if (move.draw === undefined) {
      const pairs = together(before.o, hand);
      return pairs.length === 1 ? pairs[0]!.map(cardName).join(' ') : `Lays ${pairs.length || 'no'} pairs`;
    }
    const card = before.hands[source(before, seat)]![move.draw]!;
    const mate = hand.find((one) => match(before.o, one, card));
    return mate === undefined ? 'No pair' : `${cardName(card)} ${cardName(mate)}`;
  },
  bot(view, { level, moves, rng }) {
    if (view.phase === 'pairs') return { all: true };
    return level === 3 && view.own.held.length ? { put: hide(view, moves!.length, rng) } : rng.pick(moves!);
  },
  fanned: true,
  // A card once drawn has been seen.
  undo: 'never',
  pace: (at) => (at.phase === 'pairs' ? 700 : at.own.held.length ? 700 : 1200),
};
export const game = shedGame<typeof options, State, Move>(rules);
