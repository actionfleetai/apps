// Crazy Eights, and the family of games that come from it. Match the suit or
// the rank; one rank is wild and names a suit; other ranks can be given a power.
// What a rank does is an option, so that Mau-Mau and Switch are only presets.
import {
  ACE, JACK, QUEEN, alike, cardName, choice, deal, defineGame, div, flag, pack, rank, refuse, sortHand, suit, take,
  type Card, type Refusal, type Rng, type Values,
} from '../../kit/rules/index.ts';
import { ONE, RANKS } from './words.ts';

const TWO = 1, SEVEN = 6, EIGHT = 7, NINE = 8, TEN = 9, NONE = -1;

const options = {
  cards: choice('Cards each', [[0, 'By seats'], [5, '5'], [6, '6'], [7, '7'], [8, '8']], 0, 'By seats: seven for two players, five for more.'),
  draw: choice('When nothing fits', [['one', 'Draw one'], ['three', 'Up to three'], ['until', 'Until it fits']], 'until', 'How many cards you draw in a turn.'),
  must: flag('Must play', false, 'Off: you may draw a card even when one of yours fits.'),
  refill: flag('Shuffle again', true, 'When the draw pile is empty, the played cards make a new one. Off: it stays empty, and a hand can get stuck.'),
  points: choice('Play to', [[0, 'One hand'], [100, '100 points'], [200, '200 points']], 0, 'Whoever goes out scores the cards left in the other hands.'),
  wild: choice('Wild cards', [[EIGHT, 'Eights'], [JACK, 'Jacks'], [ACE, 'Aces']], EIGHT, 'They go on anything, and whoever plays one names a suit.'),
  two: choice('Draw two', [[NONE, 'Off'], [TWO, 'Twos'], [SEVEN, 'Sevens']], NONE, 'The next player draws two cards and misses the turn.'),
  stack: flag('Pass it on', true, 'Answer a draw card with another: the next player draws for both.'),
  skip: choice('Skip', [[NONE, 'Off'], [QUEEN, 'Queens'], [EIGHT, 'Eights']], NONE, 'The next player misses a turn.'),
  turn: choice('Turn round', [[NONE, 'Off'], [ACE, 'Aces'], [NINE, 'Nines'], [QUEEN, 'Queens']], NONE, 'Play goes the other way. With two players it is a skip.'),
  again: choice('Go again', [[NONE, 'Off'], [JACK, 'Jacks'], [ACE, 'Aces']], NONE, 'Whoever plays one has another turn.'),
  pack: choice('Pack', [['full', '52 cards'], ['short', '32 cards']], 'full', 'The short pack has sevens to aces. Large tables play with more packs.'),
};
export type O = Values<typeof options>;

/** Exactly one of: a card, with the suit it names if it is wild; draw; pass; deal the next hand. */
export interface Move {
  card?: Card;
  suit?: number;
  draw?: true;
  pass?: true;
  deal?: true;
}
/** What a seat did last, when it was not playing a card. */
export type Did = { act: 'draw' | 'pass' | 'skip'; n: number } | null;
/** How a hand ended. */
export interface End {
  how: 'out' | 'stuck' | 'long';
  winners: number[];
  /** By seat: what the cards left count, and the points won with them. */
  left: number[];
  won: number[];
}
/** What everyone at the table can see. */
interface Open {
  o: O;
  seats: number;
  /** Face up. Its end is its top. */
  pile: Card[];
  /** The suit to follow: the top card's, or the one that was named. */
  suit: number;
  turn: number;
  dir: 1 | -1;
  /** Cards the player to move must draw, for the draw cards played. */
  due: number;
  /** The player to move has drawn for those, and may only pass. */
  spent: boolean;
  did: Did[];
  /** By seat, the suits it had none of when it last drew, one bit each. */
  lacks: number[];
  /** Seats in a row that could neither play nor draw. */
  passes: number;
  turns: number;
  /** Which hand this is, from 0. */
  no: number;
  scores: number[];
  end: End | null;
}
export interface State extends Open {
  hands: Card[][];
  /** Face down. Its end is its top. */
  stock: Card[];
  /** Cards drawn this turn. */
  fresh: Card[];
}
export interface View extends Open {
  /** Your cards, sorted: wild ones last. */
  hand: Card[];
  counts: number[];
  stock: number;
  fresh: Card[];
  drawn: number;
  /** Every hand, once this one is over. */
  hands: Card[][] | null;
}

/** A hand is stopped after this many turns for each seat: some would go round for ever. */
const LONGEST = 100;

export const isWild = (o: O, card: Card): boolean => rank(card) === o.wild;
export const worth = (o: O, card: Card): number => (isWild(o, card) ? 50 : Math.min(10, rank(card) + 1));
const sum = (list: number[]): number => list.reduce((all, one) => all + one, 0);
/** Cards in one pack. */
const size = (o: O): number => (o.pack === 'short' ? 32 : 52);
const shuffled = (o: O, decks: number, rng: Rng): Card[] => pack(rng, { decks, keep: (one) => o.pack === 'full' || rank(one) === ACE || rank(one) >= SEVEN });
/** Cards that can still be drawn: the played ones too, if they are shuffled again. */
const toDraw = (at: State): number => at.stock.length + (at.o.refill ? at.pile.length - 1 : 0);
const sorted = (o: O, hand: Card[]): Card[] => [...sortHand(hand.filter((card) => !isWild(o, card))), ...sortHand(hand.filter((card) => isWild(o, card)))];

export function fits(at: Open, card: Card): boolean {
  if (at.due) return at.o.stack && rank(card) === at.o.two;
  return isWild(at.o, card) || suit(card) === at.suit || rank(card) === rank(at.pile.at(-1)!);
}

function legal(at: State): Move[] {
  const { o, fresh } = at;
  if (at.end) return [{ deal: true }];
  if (at.spent) return [{ pass: true }];
  const hand = at.hands[at.turn]!;
  const plays = hand.filter((card) => fits(at, card));
  const moves = plays.flatMap((card): Move[] => (isWild(o, card) && hand.length > 1 ? [0, 1, 2, 3].map((named) => ({ card, suit: named })) : [{ card }]));
  const most = o.draw === 'one' ? 1 : o.draw === 'three' ? 3 : Infinity;
  // A first card may be drawn by choice, any more only while nothing fits.
  const more = toDraw(at) > 0 && (fresh.length ? !plays.length && fresh.length < most : !plays.length || !o.must);
  if (more) moves.push({ draw: true });
  else if (!plays.length || (fresh.length && !o.must && o.draw !== 'until')) moves.push({ pass: true });
  return moves;
}

/** What would do, to whoever tried another card: "Play a heart, a 6 or an 8". */
function wanted({ o, due, suit: on, pile }: Open): string {
  if (due) return o.stack ? `Only ${RANKS[o.two]} goes on that now.` : `Draw ${due} cards first.`;
  const top = rank(pile.at(-1)!);
  return `Play ${ONE[on]}${top === o.wild ? '' : `, ${RANKS[top]}`} or ${RANKS[o.wild]}.`;
}

function why(at: State, move: Move): Refusal {
  if (move.card === undefined) return refuse('move', move.draw ? 'You cannot draw now.' : move.pass ? 'You cannot pass now.' : 'That is not a move.');
  if (!at.hands[at.turn]!.includes(move.card)) return refuse('card', 'That card is not in your hand.');
  if (at.spent) return refuse('spent', 'You had to draw, and miss this turn.');
  if (!fits(at, move.card)) return refuse('fit', wanted(at));
  return refuse('suit', isWild(at.o, move.card) ? 'Name one suit for a wild card, unless it is your last.' : 'Only a wild card names a suit.');
}

/** A new hand: shuffled, dealt, and one card turned up. */
function dealOut(at: State, rng: Rng): void {
  const { o, seats } = at;
  const each = o.cards || (seats === 2 ? 7 : 5);
  // At least a quarter of the cards is left to draw.
  const decks = Math.max(seats >= 6 ? 2 : 1, div(4 * seats * each - 1, 3 * size(o)) + 1);
  const cards = shuffled(o, decks, rng);
  at.hands = deal(cards, seats, each);
  // A wild card is not turned up first: it goes back into the middle.
  while (isWild(o, cards.at(-1)!)) cards.splice(div(cards.length, 2), 0, cards.pop()!);
  at.pile = [cards.pop()!];
  at.stock = cards;
  at.suit = suit(at.pile[0]!);
  at.turn = at.no % seats;
  Object.assign(at, { dir: 1, due: 0, spent: false, fresh: [], passes: 0, turns: 0, end: null, did: Array(seats).fill(null), lacks: Array(seats).fill(0) });
}

function finish(at: State, how: End['how'], out: number): void {
  const left = at.hands.map((hand) => sum(hand.map((card) => worth(at.o, card))));
  const least = Math.min(...left);
  const winners = out >= 0 ? [out] : left.flatMap((points, seat) => (points === least ? [seat] : []));
  const each = div(sum(left.map((points) => points - (out >= 0 ? 0 : least))), winners.length);
  const won = left.map((_, seat) => (winners.includes(seat) ? each : 0));
  at.scores = at.scores.map((score, seat) => score + won[seat]!);
  at.end = { how, winners, left, won };
}

/** The turn moves on by so many seats. */
function go(at: State, seats: number): void {
  if (seats === 2) at.did[nextTo(at)] = { act: 'skip', n: 0 };
  at.turn = (at.turn + at.dir * seats + 2 * at.seats) % at.seats;
  at.fresh = [];
  at.spent = false;
  if (++at.turns >= LONGEST * at.seats) finish(at, 'long', -1);
}
/** The seat that plays after the one to move. */
export const nextTo = (at: Pick<Open, 'turn' | 'dir' | 'seats'>): number => (at.turn + at.dir + at.seats) % at.seats;

type Tell = (kind: string, data?: unknown) => void;

/** Plays a legal move. The rules and the computer player's trials both use it. */
function put(at: State, move: Move, rng: Rng, tell: Tell): void {
  const { o, turn: seat } = at;
  const hand = at.hands[seat]!;
  if (move.draw) {
    let count = 0;
    for (const wanted = at.due || 1; count < wanted; count++) {
      if (!at.stock.length && o.refill && at.pile.length > 1) {
        at.stock = rng.shuffle(at.pile.splice(0, at.pile.length - 1));
        tell('deal');
      }
      if (!at.stock.length) break;
      const card = at.stock.pop()!;
      hand.push(card);
      at.fresh.push(card);
    }
    at.lacks[seat] = at.due ? 0 : 1 << at.suit;
    at.did[seat] = { act: 'draw', n: at.fresh.length };
    at.spent = at.due > 0;
    at.due = 0;
    at.passes = 0;
    for (let n = 0; n < count; n++) tell('draw', { seat });
    return;
  }
  if (move.pass) {
    if (!at.fresh.length) at.did[seat] = { act: 'pass', n: 0 };
    // Missing a turn for a draw card says nothing about what could be played.
    at.passes = at.fresh.length || at.due ? 0 : at.passes + 1;
    at.due = 0;
    tell('pass', { seat });
    if (at.passes >= at.seats) finish(at, 'stuck', -1);
    else go(at, 1);
    return;
  }
  const card = move.card!;
  take(hand, card);
  at.pile.push(card);
  at.suit = move.suit ?? suit(card);
  at.passes = 0;
  at.did[seat] = null;
  tell('discard', { card, seat });
  if (!hand.length) return finish(at, 'out', seat);
  if (move.suit !== undefined) tell('chime', { suit: move.suit });
  if (hand.length === 1) tell('alert', { seat });
  const does = rank(card);
  if (does === o.two) {
    at.due += 2;
    tell('thud', { due: at.due });
    go(at, 1);
  } else if (does === o.skip || (does === o.turn && at.seats === 2)) {
    tell('pop', { seat: nextTo(at) });
    go(at, 2);
  } else if (does === o.turn) {
    at.dir = at.dir === 1 ? -1 : 1;
    tell('flip');
    go(at, 1);
  } else go(at, does === o.again ? 0 : 1);
}

// ---------- the computer player ----------

/** How good each move is, by rule of thumb: keep wild cards, get rid of points, stay in suits you hold. */
function liking(at: State, moves: Move[]): number[] {
  const { o } = at;
  const suits = [0, 0, 0, 0], ranks = Array<number>(13).fill(0);
  for (const card of at.hands[at.turn]!) {
    if (isWild(o, card)) continue;
    suits[suit(card)]!++;
    ranks[rank(card)]!++;
  }
  const next = nextTo(at);
  // Powers are worth most against someone about to go out.
  const near = at.hands[next]!.length <= 2;
  return moves.map((move) => {
    if (move.card === undefined) return -200;
    const on = move.suit ?? suit(move.card);
    // The next player drew for this suit not long ago.
    const dry = (at.lacks[next]! >> on) & 1 ? 20 : 0;
    if (isWild(o, move.card)) return suits[on]! * 6 + dry - 90;
    const does = rank(move.card);
    const follow = suits[on]! - 1, same = ranks[does]! - 1;
    const power = does === o.two || does === o.skip ? (near ? 40 : -4) : does === o.again ? (follow || same ? 12 : -12) : does === o.turn ? (near ? 14 : 0) : 0;
    return follow * 6 + same * 3 + worth(o, move.card) + power + dry;
  });
}
function thumb(at: State, moves: Move[], rng: Rng, noise: number): Move {
  if (moves.length === 1) return moves[0]!;
  let best = moves[0]!, most = -Infinity;
  liking(at, moves).forEach((much, n) => {
    much += rng.below(noise);
    if (much > most) [best, most] = [moves[n]!, much];
  });
  return best;
}

/** The whole table as it may be, from what one seat sees: the cards it cannot see are dealt anew. */
function guess(view: View, seat: number, rng: Rng): State {
  const { o, seats, counts } = view;
  const all = sum(counts) + view.stock + view.pile.length;
  const seen = new Set([...view.hand, ...view.pile]);
  const unseen = shuffled(o, div(all - 1, size(o)) + 1, rng).filter((card) => !seen.has(card));
  const hands = counts.map((_, n) => (n === seat ? [...view.hand] : []));
  for (let n = 0; n < seats; n++) {
    if (n === seat) continue;
    // Someone who drew had none of that suit, and no wild card.
    const never = view.lacks[n]!;
    for (let k = unseen.length - 1; never && k >= 0 && hands[n]!.length < counts[n]!; k--) {
      const card = unseen[k]!;
      if (!isWild(o, card) && !((never >> suit(card)) & 1)) hands[n]!.push(...unseen.splice(k, 1));
    }
    while (hands[n]!.length < counts[n]!) hands[n]!.push(unseen.pop()!);
  }
  return { ...view, pile: [...view.pile], did: [...view.did], lacks: [...view.lacks], scores: [...view.scores], hands, stock: unseen, fresh: [...view.fresh] };
}
/** How a trial went for each seat, from 0 to 100. */
function value(at: State): number[] {
  if (!at.end) {
    // Cut short: a share of the win, more for those with fewer cards.
    const few = Math.min(...at.hands.map((hand) => hand.length));
    const shares = at.hands.map((hand) => Math.max(1, 8 - 2 * (hand.length - few)));
    return shares.map((share) => div(100 * share, sum(shares)));
  }
  const { winners, left, won } = at.end;
  if (!at.o.points) return left.map((_, seat) => (winners.includes(seat) ? 100 : 0));
  // Playing for points, a loss with few left costs less, and a rich win is worth more.
  return left.map((points, seat) => (winners.includes(seat) ? Math.min(100, 70 + div(won[seat]!, 4)) : Math.max(0, 30 - div(points, 3))));
}
const quiet: Tell = () => {};

/**
 * Tries the likeliest moves on the same tables, dealt as they may be, and plays
 * each out by rule of thumb. The thumb still counts for something: with so much
 * luck in the cards, trials alone cannot tell two good moves apart.
 */
function weigh(view: View, seat: number, moves: Move[], steps: number, rng: Rng): Move {
  const likes = liking(guess(view, seat, rng), moves);
  let field = moves.map((move, n) => ({ move, liking: likes[n]!, total: 0 })).sort((a, b) => b.liking - a.liking).slice(0, 5);
  if (field[0]!.liking > 0) field = field.filter((one) => one.move.card !== undefined);
  const best = (rounds: number) => field.sort((a, b) => 4 * (b.total - a.total) + rounds * (b.liking - a.liking));
  let left = steps, round = 0;
  while (field.length > 1 && left > 0) {
    round++;
    const deal = guess(view, seat, rng);
    for (const one of field) {
      const at = { ...deal, pile: [...deal.pile], stock: [...deal.stock], fresh: [...deal.fresh], did: [...deal.did], lacks: [...deal.lacks], hands: deal.hands.map((hand) => [...hand]) };
      put(at, one.move, rng, quiet);
      let n = 0;
      for (; n < 10 * at.seats && !at.end; n++) put(at, thumb(at, legal(at), rng, 6), rng, quiet);
      one.total += value(at)[seat]!;
      left -= n + 5;
    }
    // The weakest drops out, to look longer at the others.
    if (round % 100 === 0) field = best(round).slice(0, -1);
  }
  return best(round)[0]!.move;
}
export const game = defineGame<typeof options, State, Move, View>({
  options,
  check(o) {
    const powers = [o.wild, o.two, o.skip, o.turn, o.again].filter((one) => one !== NONE);
    if (new Set(powers).size < powers.length) return 'One rank cannot do two things.';
    return o.pack === 'short' && o.two === TWO ? 'There are no twos in the short pack.' : null;
  },
  seats: [2, 7],
  setup(o, seats, ctx) {
    const at = { o, seats, no: 0, scores: Array(seats).fill(0) } as unknown as State;
    dealOut(at, ctx.rng);
    ctx.note('deal');
    return at;
  },
  // Once a hand is over, anyone may deal the next.
  turn: (at) => (at.end ? at.hands.map((_, seat) => seat) : [at.turn]),
  moves: (at) => legal(at),
  play(at, _seat, move, ctx) {
    if (!legal(at).some((one) => alike(one, move))) return why(at, move);
    if (move.deal) {
      at.no++;
      dealOut(at, ctx.rng);
      ctx.note('deal');
      return;
    }
    put(at, move, ctx.rng, ctx.note);
    if (at.end) ctx.note('score', at.end);
  },
  over(at) {
    if (!at.end) return null;
    const { how, winners } = at.end;
    if (!at.o.points) return { winners, reason: how === 'out' ? 'All cards played' : `${how === 'stuck' ? 'Nobody could play' : 'The hand went on too long'}, and the fewest points left win` };
    const best = Math.max(...at.scores);
    if (best < at.o.points) return null;
    return { winners: at.scores.flatMap((score, seat) => (score === best ? [seat] : [])), reason: `Played to ${at.o.points} points`, scores: at.scores };
  },
  view(at, seat) {
    const { hands, stock, fresh, ...open } = at;
    return {
      ...open,
      hand: seat === null ? [] : sorted(at.o, hands[seat]!),
      counts: hands.map((hand) => hand.length),
      stock: stock.length,
      fresh: seat === at.turn ? fresh : [],
      drawn: fresh.length,
      hands: at.end ? hands.map((hand) => sorted(at.o, hand)) : null,
    };
  },
  bot(view, { seat, level, rng, moves }) {
    const able = moves!;
    if (able.length <= 1) return able[0] ?? null;
    if (level === 1) {
      // Plays whatever fits, wild cards too, and now and then does not see that it could.
      const plays = able.filter((move) => move.card !== undefined);
      return plays.length && !rng.chance(1, 5) ? rng.pick(plays) : rng.pick(able);
    }
    if (level === 2) return thumb(guess(view, seat, rng), able, rng, 30);
    return weigh(view, seat, able, 40000, rng);
  },
  pace: (at) => (at.end ? 7000 : at.spent || at.fresh.length ? 650 : 1150),
  say(before, _seat, move) {
    if (move.deal) return 'Deals again';
    if (move.draw) return before.due ? `Draws ${Math.min(before.due, toDraw(before))}` : 'Draws';
    if (move.pass) return before.fresh.length ? '' : 'Passes';
    return cardName(move.card!) + (move.suit === undefined ? '' : ` to ${'♣♦♥♠'[move.suit]}`);
  },
  undo: 'solo',
  hidden: true,
  redeal(at, seat, rng) {
    // At the end of a hand every hand lies open.
    const known = (n: number) => n === seat || !!at.end;
    const unseen = rng.shuffle([...at.stock, ...at.hands.filter((_, n) => !known(n)).flat()]);
    at.stock = unseen.splice(0, at.stock.length);
    at.hands = at.hands.map((hand, n) => (known(n) ? hand : unseen.splice(0, hand.length)));
    // The cards someone else just drew are the last in that hand.
    if (!known(at.turn)) at.fresh = at.hands[at.turn]!.slice(at.hands[at.turn]!.length - at.fresh.length);
    return at;
  },
});
