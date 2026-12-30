// Scopa, with the forty cards of an Italian pack: ace to seven, then three
// courts worth 8, 9 and 10. Coins are the diamonds. Scopone, and the games
// where an ace takes everything, are only other options.
import {
  ACE, DIAMONDS, JACK, alike, bestByTrial, choice, deal, defineGame, div, flag, pack, rank, refuse, suit, take,
  type Card, type Refusal, type Rng, type Values,
} from '../../kit/rules/index.ts';

const options = {
  target: choice('Play to', [[0, 'One hand'], [11, '11 points'], [16, '16 points']], 11, 'Hands are played until a side has that many, and more than the others.'),
  deal: choice('Deal', [['three', 'Three at a time'], ['nine', 'Nine each'], ['ten', 'Ten each']], 'three', 'Nine or ten each is Scopone, for four: all cards are dealt at once. With ten, the table starts empty.'),
  single: flag('Single card first', true, 'When one card has the value you play, take that one, not a set that adds up to it.'),
  ace: flag('Ace takes all', false, 'An ace takes the whole table, which is no scopa. If an ace lies there, it takes only that ace.'),
  napola: flag('Napola', false, 'Ace, two and three of coins are 3 points together, and each next coin without a gap is 1 more.'),
};
export type O = Values<typeof options>;

/** Either a card with the cards it takes, none when it is laid down; or the deal of the next hand. */
export interface Move {
  card?: Card;
  /** In rising order of the card's number. */
  take?: Card[];
  deal?: true;
}
/** The last card played, and all that is needed to show it once more. */
export interface Play {
  seat: number;
  card: Card;
  take: Card[];
  /** It cleared the table, and that counts. */
  sweep: boolean;
  /** The table before it. */
  before: Card[];
  /** New cards were dealt after it. */
  dealt: boolean;
  /** At the end of a hand: what was left, for the seat that took last. */
  rest: Card[];
  to: number;
}
/** How a hand was counted, side by side. A point nobody won is -1. */
export interface End {
  cards: number[];
  coins: number[];
  /** The best card of each suit counted up; 0 for a side that lacks a suit. */
  prime: number[];
  sweeps: number[];
  napola: number[];
  most: { cards: number; coins: number; seven: number; prime: number };
  won: number[];
}
/** What everyone at the table can see. What was taken lay open once, so that is no secret. */
interface Open {
  o: O;
  seats: number;
  /** The open cards, in the order they came. */
  table: Card[];
  /** By side. */
  taken: Card[][];
  sweeps: number[];
  scores: number[];
  turn: number;
  /** The seat that took last, or -1. */
  taker: number;
  last: Play | null;
  /** Which hand this is, from 0. */
  no: number;
  end: End | null;
}
export interface State extends Open {
  hands: Card[][];
  /** Face down. Its end is its top. */
  stock: Card[];
}
export interface View extends Open {
  /** Your cards, the lowest first. */
  hand: Card[];
  counts: number[];
  stock: number;
}

/** A game that is still level after this many hands ends so. */
const LONGEST = 60;
const SEVEN = 6;
export const SEVEN_OF_COINS: Card = DIAMONDS * 13 + SEVEN;

/** 1 to 7, and 8, 9 and 10 for the courts. */
export const value = (card: Card): number => (rank(card) >= JACK ? rank(card) - 2 : rank(card) + 1);
export const isCoin = (card: Card): boolean => suit(card) === DIAMONDS;
/** Four play as two pairs, and a pair has one heap. */
export const sideOf = (seat: number, seats: number): number => (seats === 4 ? seat % 2 : seat);
const sidesAt = (seats: number): number => (seats === 4 ? 2 : seats);
const sum = (list: readonly number[]): number => list.reduce((all, one) => all + one, 0);
const byValue = (a: Card, b: Card): number => value(a) - value(b) || a - b;

/** By value: what a card counts for the primiera. */
const PRIME = [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10];
const primeOf = (card: Card): number => PRIME[value(card)]!;

/** Every set of cards, two or more, that adds up to `wanted`. */
function sets(cards: readonly Card[], wanted: number): Card[][] {
  const found: Card[][] = [];
  const add = (from: number, left: number, set: Card[]) => {
    for (let n = from; n < cards.length; n++) {
      const rest = left - value(cards[n]!);
      if (rest > 0) add(n + 1, rest, [...set, cards[n]!]);
      else if (rest === 0 && set.length) found.push([...set, cards[n]!]);
    }
  };
  add(0, wanted, []);
  return found;
}
/** What a card may take. An empty list when it takes nothing and is laid down. */
function takes(o: O, open: readonly Card[], card: Card): Card[][] {
  const wanted = value(card);
  const same = open.filter((one) => value(one) === wanted).map((one) => [one]);
  if (o.ace && wanted === 1 && !same.length) return open.length ? [[...open]] : [];
  return same.length && o.single ? same : [...same, ...sets(open, wanted)];
}
function legal(at: State, seat: number): Move[] {
  if (at.end) return [{ deal: true }];
  const open = [...at.table].sort((a, b) => a - b);
  return at.hands[seat]!.flatMap((card): Move[] => {
    const found = takes(at.o, open, card);
    return found.length ? found.map((set) => ({ card, take: set })) : [{ card, take: [] }];
  });
}
/** Whether a capture is a scopa: the table is bare, by an ordinary capture, and it is not the last card of the hand. */
function sweeps(o: O, table: readonly Card[], card: Card, taken: readonly Card[], lastCard: boolean): boolean {
  if (!taken.length || lastCard || table.length > taken.length) return false;
  return !(o.ace && value(card) === 1 && value(taken[0]!) !== 1);
}
const isLast = (at: State): boolean => !at.stock.length && sum(at.hands.map((hand) => hand.length)) === 1;

function why(at: State, seat: number, move: Move): Refusal {
  if (at.end) return refuse('move', 'This hand is over. Deal the next one.');
  // Another player pressed it a moment sooner: 'stale' keeps the page quiet.
  if (move?.deal) return refuse('stale', 'The next hand has been dealt.');
  if (typeof move?.card !== 'number' || !Array.isArray(move.take)) return refuse('move', 'Play a card, and say what it takes.');
  if (!at.hands[seat]!.includes(move.card)) return refuse('card', 'That card is not in your hand.');
  const found = takes(at.o, at.table, move.card);
  if (!found.length) return refuse('take', 'That card takes nothing: lay it down.');
  if (!move.take.length) return refuse('take', 'That card can take, so it has to.');
  if (at.o.ace && value(move.card) === 1) return refuse('take', 'An ace takes the whole table. If an ace lies there, it takes only that ace.');
  if (at.o.single && found[0]!.length === 1) return refuse('single', 'A single card of the same value comes first.');
  return refuse('take', 'Those cards do not add up to the card you play.');
}

/** A new hand: shuffled, dealt, and four cards laid open, unless all are dealt out. */
function dealOut(at: State, rng: Rng): void {
  const { o, seats } = at;
  let cards: Card[];
  // With three kings on the table there could be no scopa: shuffle again.
  do cards = pack(rng, { keep: (one) => rank(one) <= SEVEN || rank(one) >= JACK });
  while (o.deal !== 'ten' && cards.slice(-4).filter((card) => value(card) === 10).length >= 3);
  at.table = o.deal === 'ten' ? [] : cards.splice(-4);
  at.hands = deal(cards, seats, o.deal === 'three' ? 3 : div(cards.length, seats));
  at.stock = o.deal === 'three' ? cards : [];
  at.turn = at.no % seats;
  const none = () => Array(sidesAt(seats)).fill(0) as number[];
  Object.assign(at, { taken: none().map(() => []), sweeps: none(), taker: -1, last: null, end: null });
}

/** The side with the most, or -1 when it is shared or nobody has any. */
function ahead(list: readonly number[]): number {
  const best = Math.max(...list);
  return best > 0 && list.filter((one) => one === best).length === 1 ? list.indexOf(best) : -1;
}
/** A side's best card of each suit, or fewer than four when it lacks a suit. */
function primeCards(taken: readonly Card[]): Card[] {
  return [0, 1, 2, 3].flatMap((of) => {
    const best = taken.filter((card) => suit(card) === of).sort((a, b) => primeOf(b) - primeOf(a))[0];
    return best === undefined ? [] : [best];
  });
}
/** Points for the lowest coins in a row: three or more of them, from the ace. */
function napola(taken: readonly Card[]): number {
  let run = 0;
  while (run < 10 && taken.some((card) => isCoin(card) && value(card) === run + 1)) run++;
  return run >= 3 ? run : 0;
}
function count(at: Pick<State, 'o' | 'taken' | 'sweeps'>): End {
  const cards = at.taken.map((heap) => heap.length);
  const coins = at.taken.map((heap) => heap.filter(isCoin).length);
  const prime = at.taken.map((heap) => {
    const best = primeCards(heap);
    return best.length === 4 ? sum(best.map(primeOf)) : 0;
  });
  const runs = at.taken.map((heap) => (at.o.napola ? napola(heap) : 0));
  const most = { cards: ahead(cards), coins: ahead(coins), seven: at.taken.findIndex((heap) => heap.includes(SEVEN_OF_COINS)), prime: ahead(prime) };
  const won = at.taken.map((_, side) => at.sweeps[side]! + runs[side]! + Object.values(most).filter((one) => one === side).length);
  return { cards, coins, prime, sweeps: [...at.sweeps], napola: runs, most, won };
}

type Tell = (kind: string, data?: unknown) => void;
const quiet: Tell = () => {};

/** Plays a legal card. The rules and the computer player's trials both use it. */
function put(at: State, card: Card, taken: readonly Card[], tell: Tell): void {
  const { seats, turn: seat } = at;
  const side = sideOf(seat, seats);
  const lastCard = isLast(at);
  const sweep = sweeps(at.o, at.table, card, taken, lastCard);
  const last: Play = { seat, card, take: [...taken], sweep, before: [...at.table], dealt: false, rest: [], to: -1 };
  at.last = last;
  take(at.hands[seat]!, card);
  if (taken.length) {
    at.table = at.table.filter((one) => !taken.includes(one));
    at.taken[side]!.push(...taken, card);
    at.taker = seat;
    tell('take', { seat, card, take: last.take });
    if (sweep) {
      at.sweeps[side]!++;
      tell('good', { seat });
    } else if (card === SEVEN_OF_COINS || taken.includes(SEVEN_OF_COINS)) tell('coin', { seat });
  } else {
    at.table.push(card);
    tell('discard', { seat, card });
  }
  at.turn = (seat + 1) % seats;
  if (lastCard) {
    if (at.taker >= 0) {
      last.rest = at.table;
      last.to = at.taker;
      at.taken[sideOf(at.taker, seats)]!.push(...last.rest);
      at.table = [];
    }
    at.end = count(at);
    at.scores = at.scores.map((score, n) => score + at.end!.won[n]!);
  } else if (at.stock.length && at.hands.every((hand) => !hand.length)) {
    at.hands = deal(at.stock, seats, 3);
    last.dealt = true;
    tell('deal');
  }
}

// ---------- the computer player ----------

/** What it is worth to have a card in the heap, in twentieths of a point. */
function worth(card: Card): number {
  return 2 + (isCoin(card) ? 4 : 0) + (card === SEVEN_OF_COINS ? 20 : 0) + [0, 2, 0, 0, 1, 1, 4, 8, 0, 0, 0][value(card)]!;
}
/** How many cards of each value this seat has not seen. */
function unseen(at: Pick<State, 'table' | 'taken'>, hand: readonly Card[]): number[] {
  const left = [0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
  for (const heap of [...at.taken, hand, at.table]) for (const card of heap) left[value(card)]!--;
  return left;
}
/** By rule of thumb: what it wins now, less what it leaves for the next player to win. */
function liking(at: Pick<State, 'o' | 'table' | 'taken'>, left: readonly number[], card: Card, taken: readonly Card[], lastCard: boolean): number {
  const gain = taken.length ? sum(taken.map(worth)) + worth(card) : 0;
  const open = at.table.filter((one) => !taken.includes(one));
  if (!taken.length) open.push(card);
  const many = Math.max(1, sum(left));
  const total = sum(open.map(value));
  // Whether somebody holds the one value that clears the table; and what they would take besides.
  const bare = open.length && total <= 10 ? div(20 * Math.min(many, 3 * left[total]!), many) : 0;
  let loss = 0;
  for (const one of open) loss += div(worth(one) * Math.min(many, 2 * left[value(one)]! + 2), many + 4);
  if (at.o.ace) loss += div(sum(open.map(worth)) * 2 * left[1]!, many + 4);
  // An ace that would take little is better kept.
  const kept = at.o.ace && value(card) === 1 && open.length < 3 && taken.length < 3 ? 14 : 0;
  return gain + (sweeps(at.o, at.table, card, taken, lastCard) ? 20 : 0) - (lastCard ? 0 : bare + loss) - kept;
}
function thumb(at: Pick<State, 'o' | 'table' | 'taken'>, hand: readonly Card[], moves: readonly Move[], rng: Rng, noise: number, lastCard: boolean): Move {
  const left = unseen(at, hand);
  let best = moves[0]!, most = -Infinity;
  for (const move of moves) {
    const much = 4 * liking(at, left, move.card!, move.take!, lastCard) + rng.below(noise);
    if (much > most) [best, most] = [move, much];
  }
  return best;
}
/** The whole table as it may be, from what one seat sees: the cards it cannot see are dealt anew. */
function guess(view: View, seat: number, rng: Rng): State {
  const { hand, counts, stock, ...open } = view;
  const seen = new Set([...hand, ...open.table, ...open.taken.flat()]);
  const rest = pack(rng, { keep: (one) => (rank(one) <= SEVEN || rank(one) >= JACK) && !seen.has(one) });
  const hands = counts.map((many, n) => (n === seat ? [...hand] : rest.splice(0, many)));
  return { ...open, table: [...open.table], taken: open.taken.map((heap) => [...heap]), sweeps: [...open.sweeps], scores: [...open.scores], hands, stock: rest.splice(0, stock) };
}
/** How a hand went for each seat, from 0 to 100: a point more or less is a step of eight. */
function share(at: State): number[] {
  const { won } = at.end ?? count(at);
  return at.hands.map((_, seat) => {
    const side = sideOf(seat, at.seats);
    const best = Math.max(...won.filter((_, n) => n !== side));
    return Math.max(0, Math.min(100, 50 + 8 * (won[side]! - best)));
  });
}
const plan = {
  turn: (at: State) => (at.end ? -1 : at.turn),
  moves: (at: State) => legal(at, at.turn),
  play: (at: State, move: Move) => put(at, move.card!, move.take!, quiet),
  clone: (at: State) => at,
  value: share,
  hunch: (at: State, moves: Move[], rng: Rng) => (moves.length === 1 ? moves[0]! : thumb(at, at.hands[at.turn]!, moves, rng, 12, isLast(at))),
};

const name = (card: Card): string => `${value(card)}${isCoin(card) ? ' of coins' : ''}`;

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: (o) => (o.deal === 'three' ? [2, 4] : [4, 4]),
  sides: (_, seats) => Array.from({ length: seats }, (_, seat) => sideOf(seat, seats)),
  setup(o, seats, ctx) {
    const at = { o, seats, no: 0, scores: Array(sidesAt(seats)).fill(0) } as unknown as State;
    dealOut(at, ctx.rng);
    ctx.note('deal');
    return at;
  },
  // Once a hand is over, anyone may deal the next.
  turn: (at) => (at.end ? at.hands.map((_, seat) => seat) : [at.turn]),
  moves: legal,
  play(at, seat, move, ctx) {
    if (!legal(at, seat).some((one) => alike(one, move))) return why(at, seat, move);
    if (move.deal) {
      at.no++;
      dealOut(at, ctx.rng);
      ctx.note('deal');
      return;
    }
    put(at, move.card!, move.take!, ctx.note);
    if (at.end) ctx.note('score', { won: at.end.won });
  },
  over(at) {
    if (!at.end) return null;
    const { scores, o, seats } = at;
    const best = Math.max(...scores);
    const top = scores.filter((score) => score === best).length;
    if (o.target && (best < o.target || top > 1) && at.no + 1 < LONGEST) return null;
    const bySeat = at.hands.map((_, seat) => scores[sideOf(seat, seats)]!);
    return {
      winners: top === scores.length ? [] : bySeat.flatMap((score, seat) => (score === best ? [seat] : [])),
      reason: !o.target ? (top === scores.length ? 'The hand was even' : 'Most points in the hand') : best >= o.target ? `Played to ${o.target} points` : `Stopped after ${LONGEST} hands`,
      scores: bySeat,
    };
  },
  view(at, seat) {
    const { hands, stock, ...open } = at;
    return { ...open, hand: seat === null ? [] : [...hands[seat]!].sort(byValue), counts: hands.map((hand) => hand.length), stock: stock.length };
  },
  bot(view, { seat, level, rng, moves }) {
    const able = moves!;
    if (able.length <= 1) return able[0] ?? null;
    // A child plays any card, and sees a capture only half of the time.
    if (level === 1) {
      const good = able.filter((move) => move.take!.length);
      return good.length && rng.chance(1, 2) ? rng.pick(good) : rng.pick(able);
    }
    if (level === 2) return thumb(view, view.hand, able, rng, 40, false);
    return bestByTrial(plan, (luck) => guess(view, seat, luck), { steps: 9000, length: 60 }, rng, (move) => `${move.card}:${move.take}`);
  },
  // Long enough to see what the card before took.
  pace: (at) => (at.end ? 15000 : at.last?.sweep ? 3200 : at.last?.take.length || !at.last ? 2300 : 1300),
  say(before, seat, move) {
    if (move.deal) return 'Deals the next hand';
    if (!move.take!.length) return `Lays ${name(move.card!)}`;
    const clears = sweeps(before.o, before.table, move.card!, move.take!, isLast(before));
    return `${name(move.card!)} takes ${move.take!.length > 4 ? `${move.take!.length} cards` : [...move.take!].sort(byValue).map(name).join(' + ')}${clears ? ', scopa' : ''}`;
  },
  undo: 'solo',
  hidden: true,
  redeal(at, seat, rng) {
    const others = at.hands.filter((_, n) => n !== seat);
    const cards = rng.shuffle([...at.stock, ...others.flat()]);
    at.stock = cards.splice(0, at.stock.length);
    at.hands = at.hands.map((hand, n) => (n === seat ? hand : cards.splice(0, hand.length)));
    return at;
  },
});
