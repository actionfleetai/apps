// Go Fish. Ask one player for a rank you hold: they give all they have of it,
// or you fish a card from the pond. Books of four, or pairs; most books win.
// All that is said aloud is kept in `own`, as anyone at the table could
// remember it: the computer player and the reminders live on that.
import { get, give, groups, isIn, nextIn, shedGame, type Move as Any, type Table, type View as Seen } from '../../kit/engines/shedding/game.ts';
import { cardOf, choice, div, flag, rank, refuse, suit, SUITS, type BotAsk, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';

const options = {
  set: choice('A book is', [[4, 'Four of a kind'], [2, 'A pair']], 4, 'What you collect and lay down.'),
  ask: choice('Ask for', [['rank', 'A rank'], ['card', 'One exact card']], 'rank', 'All the sevens someone holds, or only the seven of hearts.'),
  cards: choice('Cards each', [[0, 'By seats'], [4, '4'], [5, '5'], [7, '7']], 0, 'By seats: seven for two or three players, five for more.'),
  ranks: choice('Pack', [[13, 'Ace to king'], [10, 'Ace to ten'], [7, 'Ace to seven']], 13, 'Fewer ranks make a shorter game.'),
  again: flag('Lucky fish', true, 'Fish what you asked for, show it, and go again. Off: your turn ends.'),
  next: choice('After a miss', [['left', 'Next player'], ['asked', 'Whoever you asked']], 'left', 'Whose turn it is once you have fished.'),
  fill: choice('Out of cards', [[1, 'Draw one'], [5, 'Draw five']], 1, 'What you draw when your hand is empty and there are cards left.'),
  end: choice('It ends when', [['all', 'All books are down'], ['first', 'One hand is empty']], 'all', 'The most books win either way.'),
  recall: flag('Reminders', false, 'Beside each player stand the ranks that everyone knows they hold.'),
};
export type O = Values<typeof options>;

/** Ask `of` for a rank, 0 for aces to 12 for kings; `suit` too where one exact card is asked for. */
export interface Move extends Any {
  ask: number;
  of: number;
  suit?: number;
}
export interface Book {
  by: number;
  rank: number;
  cards: Card[];
}
/** The last question, and all that came of it. */
export interface Asked {
  by: number;
  of: number;
  ask: number;
  /** -1 when a whole rank was asked for. */
  suit: number;
  got: Card[];
  /** Whether a card was fished, and that card if it was the one asked for, and shown. */
  fished: boolean;
  wish: Card | null;
  /** Ranks laid down after it, and by whom. */
  laid: { by: number; rank: number }[];
  /** Who ran out of cards and drew new ones. */
  drew: number[];
}
interface Own {
  books: Book[];
  last: Asked | null;
  /** The card just fished, for whoever fished it alone. */
  fished: { by: number; card: Card } | null;
  /** By seat and rank: this many cards at least, as everyone knows. */
  has: number[][];
  /** Who is known to have none: of a rank, or of an exact card. `since` counts the cards they have drawn after that. */
  none: { seat: number; what: number; since: number }[];
  /** Questions in a row that led nowhere: no card fished and no book. */
  quiet: number;
  end: string;
}
export type State = Table<O, Own>;
export type View = Seen<State>;

/** After this many questions for each seat without a fish or a book, the game stops: with an empty pond it could go round for ever. */
const QUIET = 20;
/** At least this many cards stay in the pond. */
const POND = 7;

export const NAMES = ['aces', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings'];
const signOf = (of: number, suitOf: number): string => `${of ? (['J', 'Q', 'K'][of - 10] ?? of + 1) : 'A'}${'♣♦♥♠'[suitOf]}`;

const each = (o: O, seats: number): number => o.cards || (seats <= 3 && 4 * o.ranks - 7 * seats >= POND ? 7 : 5);
const fits = (o: O, seats: number): boolean => 4 * o.ranks - seats * each(o, seats) >= POND;
export const booksOf = (at: Pick<State, 'own'>, seat: number): Book[] => at.own.books.filter((book) => book.by === seat);
const whatOf = ({ ask, suit: one }: Pick<Move, 'ask' | 'suit'>): number => (one === undefined ? ask : cardOf(one, ask));

/** The cards of a rank that are neither in this hand nor laid down: what can still be asked for by name. */
export function missing(at: { own: Own }, hand: readonly Card[], ask: number): Card[] {
  const down = new Set(at.own.books.flatMap((book) => book.cards));
  return SUITS.map((_, one) => cardOf(one, ask)).filter((card) => !hand.includes(card) && !down.has(card));
}

// ---------- what everyone knows ----------

function lacks(own: Own, seat: number, what: number): void {
  own.none = [...own.none.filter((one) => one.seat !== seat || one.what !== what), { seat, what, since: 0 }];
}
/** Cards that nobody else saw come into a hand. */
function draw(at: State, seat: number, many: number, ctx: PlayCtx): Card[] {
  const cards = at.stock.splice(Math.max(0, at.stock.length - many));
  get(at, seat, cards);
  for (const one of at.own.none) if (one.seat === seat) one.since += cards.length;
  cards.forEach(() => ctx.note('draw', { seat }));
  return cards;
}

// ---------- books ----------

function layBooks(at: State, seat: number, ctx: PlayCtx): void {
  const { own, o } = at;
  for (const { cards, power } of groups(at.hands[seat]!, rank)) {
    while (cards.length >= o.set) {
      own.quiet = 0;
      const book = { by: seat, rank: power, cards: cards.splice(0, o.set) };
      give(at, seat, book.cards);
      own.books.push(book);
      own.has[seat]![power] = Math.max(0, own.has[seat]![power]! - o.set);
      own.last?.laid.push({ by: seat, rank: power });
      ctx.note('score', { seat, rank: power });
    }
  }
}
/** Whoever has no card draws, or is out once the pond is empty. */
function fill(at: State, ctx: PlayCtx): void {
  for (let k = 0; k < at.seats; k++) {
    const seat = (at.turn + k) % at.seats;
    while (!at.hands[seat]!.length && at.stock.length) {
      draw(at, seat, at.o.fill, ctx);
      at.own.last?.drew.push(seat);
      layBooks(at, seat, ctx);
    }
    if (!at.hands[seat]!.length && isIn(at, seat)) at.out.push(seat);
  }
}

// ---------- the computer player ----------

/**
 * How likely someone has it, in a thousand: known if it was said aloud, else by
 * counting the cards that nobody has seen, and the places where they may be.
 */
function chance({ own, o, hands, hand, stock }: View, seat: number, move: Move, sure: number[][], none: Own['none']): number {
  const { ask, of } = move;
  const others = hands.map((_, n) => n).filter((n) => n !== seat);
  /** Cards drawn since they were known to have none. */
  const since = (n: number, what: number) => none.find((one) => one.seat === n && one.what === what)?.since ?? 99;
  /** How many cards of a hand could be what is asked for. */
  const free = (n: number) => Math.min(since(n, whatOf(move)), Math.max(0, hands[n]!.length - sure[n]!.reduce((sum, many) => sum + many, 0)));
  let left = 1;
  if (move.suit === undefined) {
    if (sure[of]![ask]) return 1000;
    const down = own.books.filter((book) => book.rank === ask).length * o.set;
    left = Math.max(0, 4 - down - hand.filter((card) => rank(card) === ask).length - others.reduce((sum, n) => sum + sure[n]![ask]!, 0));
  } else {
    const holder = (card: Card) => others.find((n) => sure[n]![ask] && hands[n]!.includes(card));
    const known = holder(whatOf(move));
    if (known !== undefined) return known === of ? 1000 : 0;
    // They hold one of this rank, and nobody knows which.
    if (sure[of]![ask]! > hands[of]!.filter((card) => card !== null && rank(card) === ask).length) {
      const may = missing({ own }, hand, ask).filter((card) => since(of, card) && holder(card) === undefined);
      return may.includes(whatOf(move)) ? div(1000, may.length) : 0;
    }
  }
  const places = stock.length + others.reduce((sum, n) => sum + free(n), 0);
  return places ? div(1000 * (places ** left - (places - free(of)) ** left), places ** left) : 0;
}

/** Easy asks anyone for anything. Medium forgets half of what it heard. Hard forgets nothing. */
function bot(view: View, { seat, level, moves, rng }: BotAsk<any, Move>): Move | null {
  const able = moves!;
  if (level === 1) return rng.pick(able);
  const keeps = () => level === 3 || rng.chance(1, 2);
  const sure = view.own.has.map((ranks) => ranks.map((many) => (many && keeps() ? many : 0)));
  const none = view.own.none.filter(keeps);
  // What a card held already is worth. Hard goes for the book that is nearest: a rank asked for in vain is lost to the others.
  const near = level === 3 && view.o.ask === 'rank' ? 300 : 100;
  let best = able[0]!, most = -Infinity;
  for (const move of able) {
    const held = view.hand.filter((card) => rank(card) === move.ask).length;
    const much = chance(view, seat, move, sure, none) + near * held + rng.below(level === 3 ? 20 : 250);
    if (much > most) [best, most] = [move, much];
  }
  return best;
}

// ---------- the game ----------

const seatsFor = (o: O): readonly [number, number] => [2, [6, 5, 4, 3].find((seats) => fits(o, seats)) ?? 2];
const others = (at: State, seat: number): number[] => at.hands.flatMap((hand, n) => (n !== seat && hand.length ? [n] : []));

export const game = shedGame<typeof options, State, Move>({
  options,
  seats: seatsFor,
  pack: (o) => Array.from({ length: 52 }, (_, card) => card).filter((card) => rank(card) < o.ranks),
  order: (_at, card) => rank(card),
  own: (_o, seats) => ({ books: [], last: null, fished: null, has: Array.from({ length: seats }, () => Array<number>(13).fill(0)), none: [], quiet: 0, end: '' }),
  deal(at, ctx) {
    for (let k = each(at.o, at.seats); k > 0; k--) for (const hand of at.hands) hand.push(at.stock.pop()!);
    at.hands.forEach((_, seat) => layBooks(at, seat, ctx));
    fill(at, ctx);
  },
  moves(at, seat) {
    const hand = at.hands[seat]!;
    return groups(hand, rank).flatMap(({ power: ask }) =>
      others(at, seat).flatMap((of): Move[] => (at.o.ask === 'rank' ? [{ ask, of }] : missing(at, hand, ask).map((card) => ({ ask, of, suit: suit(card) })))),
    );
  },
  why(at, seat, { ask, of, suit: one }) {
    if (!Number.isInteger(ask) || !Number.isInteger(of) || !at.hands[of]) return 'Ask one player for one rank.';
    if (of === seat) return 'Ask another player.';
    if (!at.hands[seat]!.some((card) => rank(card) === ask)) return 'Ask only for a rank that you hold.';
    if (!at.hands[of]!.length) return 'They have no cards left.';
    return at.o.ask === 'rank' ? 'Ask for the whole rank.' : one === undefined ? 'Say which suit.' : 'You cannot ask for that card.';
  },
  play(at, seat, move, ctx) {
    const { own, o } = at;
    const { ask, of } = move;
    const isWish = (card: Card) => rank(card) === ask && (move.suit === undefined || suit(card) === move.suit);
    const got = at.hands[of]!.filter(isWish).sort((a, b) => a - b);
    const last: Asked = { by: seat, of, ask, suit: move.suit ?? -1, got, fished: false, wish: null, laid: [], drew: [] };
    const mine = own.has[seat]!, theirs = own.has[of]!;
    Object.assign(own, { last, fished: null, quiet: own.quiet + 1 });
    mine[ask] = Math.max(1, mine[ask]!);
    if (move.suit !== undefined) lacks(own, seat, whatOf(move));
    lacks(own, of, whatOf(move));
    theirs[ask] = move.suit === undefined ? 0 : Math.max(0, theirs[ask]! - got.length);
    let again = got.length > 0;
    if (again) {
      give(at, of, got);
      get(at, seat, got, -1);
      mine[ask] += got.length;
      ctx.note('take', { seat, of, cards: got });
    } else {
      ctx.note('splash', { seat });
      if (at.stock.length) {
        own.quiet = 0;
        last.fished = true;
        const [card] = draw(at, seat, 1, ctx) as [Card];
        again = o.again && isWish(card);
        if (again) {
          last.wish = card;
          mine[ask]++;
          at.known.push({ card, by: -1 });
          ctx.note('chime', { seat });
        } else own.fished = { by: seat, card };
      }
    }
    layBooks(at, seat, ctx);
    if (o.end === 'first' && at.hands.some((hand) => !hand.length)) own.end = 'One hand is empty';
    else fill(at, ctx);
    if (own.books.length * o.set === 4 * o.ranks) own.end = o.set === 4 ? 'All books are down' : 'All pairs are down';
    else if (own.quiet >= QUIET * at.seats) own.end = 'No new book for a long time';
    if (!again || !isIn(at, seat)) at.turn = !again && o.next === 'asked' && isIn(at, of) ? of : nextIn(at, seat);
  },
  over(at) {
    if (!at.own.end) return null;
    const scores = at.hands.map((_, seat) => booksOf(at, seat).length);
    const best = Math.max(...scores);
    const winners = scores.flatMap((books, seat) => (books === best ? [seat] : []));
    return { winners: winners.length === at.seats ? [] : winners, reason: at.own.end, scores };
  },
  places: (at) => at.own.books.map((book) => book.cards),
  hide(view, seat) {
    if (view.own.fished?.by !== seat) view.own.fished = null;
  },
  say(before, _seat, move) {
    const name = move.suit === undefined ? NAMES[move.ask]!.replace(/^./, (letter) => letter.toUpperCase()) : signOf(move.ask, move.suit);
    const is = (card: Card) => rank(card) === move.ask && (move.suit === undefined || suit(card) === move.suit);
    const got = before.hands[move.of]!.filter(is).length;
    if (got) return `${name}: got ${move.suit === undefined ? got : 'it'}`;
    if (!before.stock.length) return `${name}: none`;
    return `${name}: ${before.o.again && is(before.stock.at(-1)!) ? 'fished' : 'go fish'}`;
  },
  bot,
  // Time to read the answer, and longer when a book came of it.
  pace: (at) => (at.own.last ? 2100 + (at.own.last.laid.length ? 900 : 0) : 1400),
  undo: 'never',
});
