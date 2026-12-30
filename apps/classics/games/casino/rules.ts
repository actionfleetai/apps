// Casino. A card takes cards of its rank and sets that add up to it, or builds
// such a set to take it later. What goes together is in sums.ts; the computer
// player is in bot.ts.
import { ACE, alike, cardOf, DIAMONDS, cardName, choice, defineGame, flag, pack, rank, refuse, sortHand, suit, SPADES, take, type Card, type PlayCtx, type Refusal, type Values } from '../../kit/rules/index.ts';
import { choose, guess } from './bot.ts';
import { builds, counts, holds, keeps, movesOf, setsOf, takes, WIDE, type Move, type Pile } from './sums.ts';

/** The ten of diamonds and the two of spades. */
export const BIG = cardOf(DIAMONDS, 9), LITTLE = cardOf(SPADES, 1);

const options = {
  to: choice('Play to', [[0, 'One deal'], [11, '11'], [21, '21']], 21, 'One deal is the whole pack, and has 11 points in it.'),
  build: flag('Builds', true, 'Put cards together now, to take them on a later turn.'),
  faces: choice('Jacks, queens, kings', [['pair', 'Only pair'], ['count', '11, 12, 13'], ['high', 'And aces 14']], 'pair', 'With numbers, they add up and can be built like the others. Aces are 1, and in the last choice also 14.'),
  sweeps: flag('Sweeps', false, 'A point each time you clear the table.'),
  four: choice('Four players', [['partners', 'Partners'], ['each', 'Each alone']], 'partners', 'Partners sit across from each other and count together.'),
};
export type O = Values<typeof options>;

/** The last card played and what came of it: seen until the next one. */
export interface Did {
  seat: number;
  act: 'take' | 'build' | 'trail';
  card: Card;
  /** The piles it took, as they lay. */
  piles: Pile[];
  /** Where the card, or the build, lies now; -1 when it took. */
  at: number;
  sweep: boolean;
  /** What was left on the table after the very last card, for whoever took last. */
  rest: Pile[];
}
/** What one side won in a deal. */
export interface Line {
  cards: number;
  spades: number;
  big: boolean;
  little: boolean;
  aces: number;
  sweeps: number;
  most: boolean;
  mostSpades: boolean;
  points: number;
}
/** What everyone can see. A side is one seat, or two partners. */
export interface Open {
  o: O;
  seats: number;
  table: Pile[];
  turn: number;
  /** Which deal this is, from 0. */
  no: number;
  /** By side. Whoever watched knows them all. */
  taken: Card[][];
  sweeps: number[];
  scores: number[];
  /** The seat that took last, or -1. */
  took: number;
  did: Did | null;
  end: Line[] | null;
}
export interface State extends Open {
  hands: Card[][];
  /** Its end is its top. */
  stock: Card[];
}
export interface View extends Open {
  hand: Card[];
  left: number[];
  stock: number;
}

/** No more deals than these: then the most points win, and those who are level share it. */
const DEALS = 30;
/** More moves than these are not listed. */
const LISTED = 300;

export const sidesOf = (o: O, seats: number): number[] => Array.from({ length: seats }, (_, seat) => (seats === 4 && o.four === 'partners' ? seat % 2 : seat));
export const sideOf = (at: Pick<Open, 'o' | 'seats'>, seat: number): number => sidesOf(at.o, at.seats)[seat]!;
const highest = (list: number[]): number => list.reduce((all, one) => Math.max(all, one), 0);

const placesOf = (at: Open, places: unknown): Pile[] | null => {
  if (!Array.isArray(places) || !places.length || places.some((one, n) => !Number.isSafeInteger(one) || (n > 0 && one <= places[n - 1]))) return null;
  const piles = at.table.filter((pile) => places.includes(pile.at));
  return piles.length === places.length ? piles : null;
};

/** Why a move cannot be played, or null. */
function wrong(at: State, seat: number, move: Move): Refusal | null {
  const { o, table } = at;
  const hand = at.hands[seat]!;
  const { card } = move;
  if (card === undefined || !hand.includes(card)) return refuse('card', 'That card is not in your hand.');
  const rest = hand.filter((one) => one !== card);
  if (alike(move, { card })) return table.some((pile) => pile.by === seat) ? refuse('trail', 'You have a build on the table: take or build something.') : null;
  const piles = placesOf(at, move.take ?? move.with);
  if (!piles) return refuse('table', 'Choose cards that are on the table.');
  const left = table.filter((pile) => !piles.includes(pile));
  if (alike(move, { card, take: move.take })) {
    if (!takes(card, piles, o.faces)) return refuse('take', counts(card, o.faces).length ? 'Those do not add up to your card.' : 'A jack, queen or king takes one of its kind, or all three.');
  } else if (Number.isSafeInteger(move.build) && alike(move, { card, build: move.build, with: move.with })) {
    const value = move.build!;
    if (!o.build) return refuse('build', 'This game has no builds.');
    if (!holds(rest, value, o.faces)) return refuse('build', `You need another card in your hand that counts ${value}.`);
    if (left.some((pile) => pile.sets && pile.value === value)) return refuse('build', `There is a build of ${value} already: add to it.`);
    if (!builds(card, value, piles, o.faces)) return refuse('build', `Those do not add up to ${value}.`);
  } else return refuse('move', 'That is not a move.');
  return keeps(rest, left, seat, o.faces) ? null : refuse('keep', 'You need that card for your build.');
}

/** The first place on the table that is free. */
const free = (table: readonly Pile[]): number => {
  let at = 0;
  while (table.some((pile) => pile.at === at)) at++;
  return at;
};
const loose = (at: number, card: Card): Pile => ({ at, cards: [card], value: 0, by: -1, sets: 0 });

/** Four cards each from the top of the pack. */
function hands(at: State): void {
  for (let k = 0; k < 4; k++) for (let n = 1; n <= at.seats; n++) at.hands[(at.no + n - 1) % at.seats]!.push(at.stock.pop()!);
}
function dealOut(at: State, ctx: PlayCtx): void {
  const sides = highest(sidesOf(at.o, at.seats)) + 1;
  Object.assign(at, {
    stock: pack(ctx.rng), hands: Array.from({ length: at.seats }, () => []), table: [], turn: at.no % at.seats, took: -1, did: null, end: null,
    taken: Array.from({ length: sides }, () => []), sweeps: Array(sides).fill(0),
  });
  hands(at);
  at.table = [0, 1, 2, 3].map((n) => loose(n, at.stock.pop()!));
  ctx.note('deal');
}

/** What each side has won with the cards it took. */
export function count({ o, taken, sweeps }: Pick<Open, 'o' | 'taken' | 'sweeps'>): Line[] {
  const spades = taken.map((cards) => cards.filter((card) => suit(card) === SPADES).length);
  // Level is nobody's.
  const alone = (list: number[], n: number) => list[n]! > 0 && list.every((one, k) => k === n || one < list[n]!);
  return taken.map((cards, n) => {
    const line = {
      cards: cards.length, spades: spades[n]!, big: cards.includes(BIG), little: cards.includes(LITTLE), aces: cards.filter((card) => rank(card) === ACE).length,
      sweeps: o.sweeps ? sweeps[n]! : 0, most: alone(taken.map((one) => one.length), n), mostSpades: alone(spades, n),
    };
    return { ...line, points: (line.most ? 3 : 0) + (line.mostSpades ? 1 : 0) + (line.big ? 2 : 0) + (line.little ? 1 : 0) + line.aces + line.sweeps };
  });
}

/** Plays a legal move. The computer player's trials use it too, with nobody to tell. */
export function put(at: State, seat: number, move: Move, tell: (kind: string, data?: unknown) => void): void {
  const card = move.card!;
  const side = sideOf(at, seat);
  take(at.hands[seat]!, card);
  const places = move.take ?? move.with ?? [];
  const piles = at.table.filter((pile) => places.includes(pile.at));
  at.table = at.table.filter((pile) => !places.includes(pile.at));
  const did: Did = { seat, act: move.take ? 'take' : move.build ? 'build' : 'trail', card, piles, at: -1, sweep: false, rest: [] };
  if (move.take) {
    const won = [...piles.flatMap((pile) => pile.cards), card];
    at.taken[side]!.push(...won);
    at.took = seat;
    did.sweep = !at.table.length;
    tell('take', { seat });
    if (won.some((one) => one === BIG || one === LITTLE || rank(one) === ACE)) tell('chime');
    if (did.sweep && at.o.sweeps) {
      at.sweeps[side]!++;
      tell('good');
    }
  } else if (move.build) {
    const joined = piles.find((pile) => pile.sets) ?? piles[0]!;
    // What was there stays below, and the card from the hand goes on top.
    const order = [joined, ...piles.filter((pile) => pile !== joined)];
    did.at = joined.at;
    at.table.push({ at: did.at, cards: [...order.flatMap((pile) => pile.cards), card], value: move.build, by: seat, sets: setsOf(card, move.build, piles, at.o.faces) });
    tell('card');
    tell('tap');
  } else {
    did.at = free(at.table);
    at.table.push(loose(did.at, card));
    tell('card');
  }
  at.table.sort((a, b) => a.at - b.at);
  at.did = did;
  at.turn = (seat + 1) % at.seats;
  if (at.hands.some((hand) => hand.length)) return;
  if (at.stock.length) {
    hands(at);
    tell('deal');
    return;
  }
  // Whoever took last has what is left. That is no sweep.
  if (at.took >= 0) {
    did.rest = at.table;
    at.taken[sideOf(at, at.took)]!.push(...at.table.flatMap((pile) => pile.cards));
    at.table = [];
  }
  at.end = count(at);
  at.scores = at.scores.map((score, n) => score + at.end![n]!.points);
  tell('score');
}

/** Low to high: that is how one looks for sums. */
const sorted = (hand: Card[]): Card[] => sortHand([...hand]).sort((a, b) => rank(a) - rank(b));

/** What a seat may know; null for someone watching. */
function seen(at: State, seat: number | null): View {
  const { hands, stock, ...open } = at;
  return { ...open, hand: seat === null ? [] : sorted(hands[seat]!), left: hands.map((hand) => hand.length), stock: stock.length };
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: [2, 4],
  sides: sidesOf,
  setup(o, seats, ctx) {
    const at = { o, seats, no: 0, scores: Array(highest(sidesOf(o, seats)) + 1).fill(0) } as unknown as State;
    dealOut(at, ctx);
    return at;
  },
  // Once a deal is counted, anyone may deal the next.
  turn: (at) => (at.end ? at.hands.map((_, seat) => seat) : [at.turn]),
  moves(at, seat) {
    if (at.end) return [{ deal: true }];
    if (at.table.length > WIDE) return null;
    const all = movesOf(at, sorted(at.hands[seat]!), seat, LISTED);
    // One of them may have been the empty way, which is none.
    return all.length < LISTED - 1 ? all : null;
  },
  play(at, seat, move, ctx) {
    if (at.end) {
      if (!alike(move, { deal: true })) return refuse('deal', 'This deal is over.');
      at.no++;
      return dealOut(at, ctx);
    }
    // Another player pressed it a moment sooner: 'stale' keeps the page quiet.
    if (move.deal) return refuse('stale', 'The next deal has begun.');
    const no = wrong(at, seat, move);
    if (no) return no;
    put(at, seat, move, ctx.note);
  },
  over(at) {
    if (!at.end) return null;
    const best = highest(at.scores);
    const first = at.scores.filter((score) => score === best).length;
    const there = best >= at.o.to;
    // Level at the top: another deal decides.
    if (at.o.to && at.no < DEALS - 1 && (!there || first > 1)) return null;
    const sides = sidesOf(at.o, at.seats);
    const winners = first === at.scores.length ? [] : sides.flatMap((side, seat) => (at.scores[side] === best ? [seat] : []));
    const reason = !winners.length ? 'The points are level' : !at.o.to ? 'Most points in one deal' : there ? `Played to ${at.o.to} points` : `Most points in ${DEALS} deals`;
    return { winners, scores: sides.map((side) => at.scores[side]!), reason };
  },
  view: seen,
  bot: (view, ask) => (view.end ? { deal: true } : choose(view, ask)),
  // Long enough to see what was taken before the table changes again.
  pace: (at) => (at.end ? 12_000 : at.did?.act === 'take' ? 2100 : 1300),
  say(before, _seat, move) {
    if (move.deal) return 'Deals again';
    const card = cardName(move.card!);
    if (!move.take) return move.build ? `${card} builds ${move.build}` : `Trails ${card}`;
    const won = before.table.filter((pile) => move.take!.includes(pile.at)).flatMap((pile) => pile.cards);
    return `${card} takes ${won.length > 3 ? `${won.length} cards` : won.map(cardName).join(' ')}`;
  },
  undo: 'solo',
  hidden: true,
  redeal: (at, seat, rng) => guess(seen(at, seat), seat, rng),
});
