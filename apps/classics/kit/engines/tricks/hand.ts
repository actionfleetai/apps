// The course of a hand in a trick-taking game: the deal, the steps before play
// (passing, bids, trump), the tricks, the count. What differs from game to
// game comes in as a `Tricks` (rules.ts); nothing here knows a game by name.
import { copy, high, isJoker, refuse, suit, take, type Card, type PlayCtx, type Refusal, type Result, type Rng, type Specs, type Values } from '../../rules/index.ts';
import type { Look } from './mind.ts';

/** A bid that is none. */
export const PASS = -1;

/** One of these. A game with more kinds of moves adds its own names. */
export interface Move {
  /** Play this card. */
  card?: Card;
  /** Bid this, or PASS. */
  bid?: number;
  /** Hand these cards on. */
  give?: Card[];
  /** The score sheet is read. 'all': everyone here has seen it, on one device. */
  go?: true | 'all';
}
export interface Trick {
  /** In the order they were played: the first was led. */
  cards: Card[];
  /** Who played each. */
  seats: number[];
  /** How many play to it. */
  of: number;
  /** The suit that was led, and is to be followed. */
  led: number;
  /** Who took it, or -1 while it goes on. */
  won: number;
}
/** A card that someone knows the place of, though it is face down. */
export interface Sure {
  card: Card;
  /** Whose hand it is in, or -1 for the cards that were not dealt. */
  seat: number;
  /** Who knows, or -1 when everyone does. */
  by: number;
}

/** What everyone at the table can see. `X` is what only this game has. */
export interface Open<O = any, X = any> {
  o: O;
  seats: number;
  /** The side each seat is on. Without partners, each is its own. */
  sides: number[];
  /** Which hand this is, from 0. */
  no: number;
  dealer: number;
  /** The name of a step; then 'play'; then 'count', once the hand is over. 'deal' throws it in. */
  phase: string;
  /** Who plays or bids next. */
  turn: number;
  /** The suit that is trump, as far as everyone knows, or -1. */
  trump: number;
  /** The card turned up for all to see, or -1. */
  turned: Card;
  /** By seat: its last bid; null before it. */
  bids: (number | null)[];
  /** Whoever bid most, or -1. */
  maker: number;
  /** The trick on the table. Once taken it stays there until the next card is led. */
  trick: Trick | null;
  /** The one before it, to look at again. */
  last: Trick | null;
  /** Tricks taken, by seat. */
  tricks: number[];
  /** The cards in them. Everyone has seen those. */
  piles: Card[][];
  /** What those cards count. */
  taken: number[];
  /** By seat, the suits it has shown to have none of, one bit each. */
  lacks: number[];
  /** Points so far, by seat. Partners have the same. */
  scores: number[];
  /** Points of each hand so far, by seat. */
  sheet: number[][];
  /** Who has read the score sheet. */
  ready: number[];
  own: X;
}
export interface State<O = any, X = any> extends Open<O, X> {
  hands: Card[][];
  /** What was not dealt. Its end is its top. */
  rest: Card[];
  sure: Sure[];
  /** Cards handed on, by seat, while others still choose; null for who has not. */
  given: (Card[] | null)[];
  /** What each was handed. */
  got: Card[][];
}
export interface View<O = any, X = any> extends Open<O, X> {
  /** Your cards, sorted, trumps last. */
  hand: Card[];
  counts: number[];
  rest: number;
  sure: Sure[];
  /** Your own cards; an empty list for anyone else who has chosen. */
  given: (Card[] | null)[];
  got: Card[];
  /** What was left in every hand, once the game is over. */
  hands: Card[][] | null;
}

/** Something done before the first card is led. It is over when nobody's turn is left. */
export interface Step<S extends State = State, M extends Move = Move> {
  /** The `phase` while it lasts. */
  name: string;
  /** As it begins. It may do all there is to do itself: then `turn` gives nobody. */
  begin?(at: S, ctx: PlayCtx): void;
  turn(at: S): number[];
  moves(at: S, seat: number): M[] | null;
  /** The move is one of `moves`; when those are null, check it. `at.phase = 'deal'` throws the hand in. */
  play(at: S, seat: number, move: M, ctx: PlayCtx): void | Refusal;
  say(at: S, seat: number, move: M): string;
  /** What the computer player does, by rule of thumb. It may look at `at.hands[seat]` and what is open, no more. */
  quick(at: S, seat: number, rng: Rng): M;
  /** What it weighs at Hard, if that is fewer than all moves, or more than none. */
  tries?(at: S, seat: number, rng: Rng): M[];
}

/** What a player owes a trick, besides following suit. */
export interface Duty {
  /** Whoever cannot follow 'must' play a trump; or it 'may' be played even when you can follow. */
  trump?: 'must' | 'may';
  /** Play a card that beats the trick, if you can. */
  beat?: boolean;
  /** Any card at all, as while there is a stock to draw from. */
  free?: boolean;
}

/** What makes one trick game: see README.md. */
export interface Tricks<O extends Specs = any, X = any, M extends Move = Move> {
  options: O;
  check?(o: Values<O>): string | null;
  seats: readonly [number, number] | ((o: Values<O>) => readonly [number, number]);
  sides?(o: Values<O>, seats: number): number[];
  /** The fewest points win. */
  low?: boolean;

  /** Every card of the pack. */
  pack(o: Values<O>, seats: number): Card[];
  /** Cards that a seat is dealt. None: it sits this hand out. */
  each(at: State<Values<O>, X>, seat: number): number;
  /** The cards are dealt. Say what is trump, and set up `at.own`. */
  dealt(at: State<Values<O>, X>, ctx: PlayCtx): void;
  steps?: Step<State<Values<O>, X>, M>[];
  /** Who leads first. The seat after the dealer, if left out. */
  leads?(at: State<Values<O>, X>): number;

  /** The suit a card counts as, when that is not the one on it. */
  suit?(at: Open<Values<O>, X>, card: Card): number;
  /** Which card of a suit is higher. Aces are, if left out. At most 30. */
  power?(at: Open<Values<O>, X>, card: Card): number;
  /** A function when it changes in the course of a hand. */
  duty?: Duty | ((at: Open<Values<O>, X>) => Duty);
  /** Takes out cards that may not be played now. When none is left, all of them may. */
  limit?(at: State<Values<O>, X>, seat: number, cards: Card[]): Card[];
  /** Why `limit` took this card out, as a sentence for whoever tries it. */
  reason?(at: State<Values<O>, X>, seat: number, card: Card): string;
  /** After each card, once `at.trick.won` says who took the trick, if it is full. */
  played?(at: State<Values<O>, X>, seat: number, ctx: PlayCtx): void;
  /** Something else that may be done instead of playing a card, such as asking for the trump. `quick` gives null for no. */
  aside?: Pick<Step<State<Values<O>, X>, M>, 'play' | 'say'> & {
    moves(at: State<Values<O>, X>, seat: number): M[];
    quick(at: State<Values<O>, X>, seat: number, rng: Rng): M | null;
  };

  /** What a card counts for whoever takes it. */
  points?(at: Open<Values<O>, X>, card: Card): number;
  /** The hand is over: what each seat scores. What the sheet shows besides goes in `at.own`. */
  score(at: State<Values<O>, X>): number[];
  /** Asked after each hand: whether that was the last. `playedTo` fits most. */
  ends(at: Open<Values<O>, X>): Result | null;

  /** Takes out of a view what this seat may not know: `own` is a copy. */
  hide?(view: View<Values<O>, X>, at: State<Values<O>, X>, seat: number | null): void;
  /** Puts back something likely where `hide` took something out, for the computer player. */
  suppose?(at: State<Values<O>, X>, seat: number, rng: Rng): void;
  /** How much the computer player likes to play each card. Work out once what is the same for all of them. `plain` in mind.ts fits most. */
  likes(look: Look, at: State<Values<O>, X>): (card: Card) => number;
  /** What the hand was worth to each seat, for the computer player, if its score does not say it all. */
  worth?(at: State<Values<O>, X>): number[];
}

const none = (seats: number): number[] => Array(seats).fill(0);

export const suitOf = (g: Tricks, at: Open, card: Card): number => (g.suit ? g.suit(at, card) : suit(card));
export const powerOf = (g: Tricks, at: Open, card: Card): number => (g.power ? g.power(at, card) : isJoker(card) ? 15 : high(card));
export const pointsOf = (g: Tricks, at: Open, cards: Card[]): number => (g.points ? cards.reduce((sum, card) => sum + g.points!(at, card), 0) : 0);
const dutyOf = (g: Tricks, at: Open): Duty => (typeof g.duty === 'function' ? g.duty(at) : (g.duty ?? {}));
/** Whether a card takes the trick from the best one so far. */
export const beats = (g: Tricks, at: Open, card: Card, best: Card): boolean => {
  const mine = suitOf(g, at, card);
  return mine === suitOf(g, at, best) ? powerOf(g, at, card) > powerOf(g, at, best) : mine === at.trump;
};
/** Where in the trick its best card is. */
export function bestOf(g: Tricks, at: Open, trick: Trick): number {
  let best = 0;
  for (let n = 1; n < trick.cards.length; n++) if (beats(g, at, trick.cards[n]!, trick.cards[best]!)) best = n;
  return best;
}
/** The trick that waits for a card, or null when the next one is led. */
export const open = (at: Open): Trick | null => (at.trick && at.trick.won < 0 ? at.trick : null);
/** The next seat round the table that has cards. */
export function nextIn(at: State, seat: number): number {
  for (let k = 1; k <= at.seats; k++) if (at.hands[(seat + k) % at.seats]!.length) return (seat + k) % at.seats;
  return seat;
}
/** Leading, these cards without a suit that nobody has played yet, as hearts or spades must be broken. */
export const unbroken = (at: State, cards: Card[], closed: number): Card[] =>
  open(at) || at.piles.some((pile) => pile.some((card) => suit(card) === closed)) ? cards : cards.filter((card) => suit(card) !== closed);

/** The cards a seat may play. */
export function may(g: Tricks, at: State, seat: number): Card[] {
  const hand = at.hands[seat]!;
  const trick = open(at);
  const duty = dutyOf(g, at);
  let cards = hand;
  if (trick && !duty.free) {
    const { led } = trick;
    const same = hand.filter((card) => suitOf(g, at, card) === led);
    const trumps = () => (at.trump < 0 || led === at.trump ? [] : hand.filter((card) => suitOf(g, at, card) === at.trump));
    if (same.length) cards = duty.trump === 'may' ? [...same, ...trumps()] : same;
    else if (duty.trump === 'must') cards = trumps();
    if (!cards.length) cards = hand;
    if (duty.beat) {
      const best = trick.cards[bestOf(g, at, trick)]!;
      const over = cards.filter((card) => beats(g, at, card, best));
      if (over.length) cards = over;
    }
  }
  const some = g.limit?.(at, seat, cards) ?? cards;
  return some.length ? some : cards;
}

export function moves(g: Tricks, at: State, seat: number): Move[] | null {
  if (at.phase === 'count') return at.ready.includes(seat) ? [] : [{ go: true }, { go: 'all' }];
  const step = stepNow(g, at);
  if (step) return step.moves(at, seat);
  return [...may(g, at, seat).map((card) => ({ card })), ...(g.aside?.moves(at, seat) ?? [])];
}
export const stepNow = (g: Tricks, at: Open): Step | undefined => g.steps?.find((one) => one.name === at.phase);

/** Puts a card on the table. */
function lay(g: Tricks, at: State, seat: number, card: Card, ctx: PlayCtx): void {
  let trick = open(at);
  if (trick) {
    const { led } = trick, mine = suitOf(g, at, card), duty = dutyOf(g, at);
    if (mine !== led && !duty.free && !(duty.trump === 'may' && mine === at.trump)) {
      at.lacks[seat] |= 1 << led;
      if (duty.trump === 'must' && at.trump >= 0 && mine !== at.trump) at.lacks[seat] |= 1 << at.trump;
    }
  } else {
    at.last = at.trick;
    trick = at.trick = { cards: [], seats: [], of: at.hands.filter((hand) => hand.length).length, led: suitOf(g, at, card), won: -1 };
  }
  take(at.hands[seat]!, card);
  if (at.sure.length) at.sure = at.sure.filter((one) => one.card !== card);
  trick.cards.push(card);
  trick.seats.push(seat);
  ctx.note('play', { card, seat });
  if (trick.cards.length < trick.of) at.turn = nextIn(at, seat);
  else {
    at.turn = trick.won = trick.seats[bestOf(g, at, trick)]!;
    at.tricks[trick.won]!++;
    at.piles[trick.won]!.push(...trick.cards);
    at.taken[trick.won]! += pointsOf(g, at, trick.cards);
    ctx.note('take', { seat: trick.won });
  }
  g.played?.(at, seat, ctx);
  if (trick.won >= 0 && at.hands.every((hand) => !hand.length)) settle(g, at, ctx);
}
/** The hand is over: its score. A step does this itself when a hand is given up before it is played. */
export function settle(g: Tricks, at: State, ctx: PlayCtx): void {
  const points = g.score(at);
  at.scores = at.scores.map((score, n) => score + points[n]!);
  at.sheet.push(points);
  at.phase = 'count';
  ctx.note('score', { points });
}

/** On to the next step that has something to do, or to the first trick. */
function goOn(g: Tricks, at: State, ctx: PlayCtx): void {
  const steps = g.steps ?? [];
  for (let k = steps.findIndex((one) => one.name === at.phase) + 1; k < steps.length; k++) {
    const step = steps[k]!;
    at.phase = step.name;
    step.begin?.(at, ctx);
    if (at.phase === 'deal' || step.turn(at).length) return;
  }
  at.phase = 'play';
  at.turn = g.leads?.(at) ?? nextIn(at, at.dealer);
}

/** Does a legal move. The table and the computer player's trials both use it. */
export function act(g: Tricks, at: State, seat: number, move: Move, ctx: PlayCtx): void | Refusal {
  const step = stepNow(g, at);
  if (step) {
    const no = step.play(at, seat, move, ctx);
    if (no) return no;
    if (at.phase === step.name && !step.turn(at).length) goOn(g, at, ctx);
  } else if (at.phase === 'count') {
    if (move.go === true) at.ready.push(seat);
    if (move.go === 'all' || at.ready.length === at.seats) at.phase = 'deal';
  } else if (move.card !== undefined) lay(g, at, seat, move.card, ctx);
  else g.aside!.play(at, seat, move, ctx);
}

/** The next hand, as soon as one is asked for. */
export function dealOut(g: Tricks, at: State, ctx: PlayCtx): void {
  while (at.phase === 'deal') {
    const { seats } = at;
    at.no++;
    at.dealer = (at.dealer + 1) % seats;
    const cards = ctx.rng.shuffle(g.pack(at.o, seats));
    Object.assign(at, {
      trump: -1, turned: -1, bids: Array(seats).fill(null), maker: -1, trick: null, last: null, tricks: none(seats), taken: none(seats), piles: none(seats).map(() => []),
      lacks: none(seats), ready: [], sure: [], given: [], got: [],
    });
    at.hands = none(seats).map((_, seat) => cards.splice(0, g.each(at, seat)));
    at.rest = cards;
    // Somebody out of the game does not deal.
    if (!at.hands[at.dealer]!.length) at.dealer = nextIn(at, at.dealer);
    at.turn = nextIn(at, at.dealer);
    ctx.note('deal');
    g.dealt(at, ctx);
    goOn(g, at, ctx);
  }
}

/** Your cards in the order you hold them: suit by suit, colours in turn, low to high, trumps last. */
export function sorted(g: Tricks, at: Open, hand: Card[]): Card[] {
  const order = { [-1]: [0, 1, 3, 2], 0: [1, 3, 2, 0], 1: [0, 2, 3, 1], 2: [0, 1, 3, 2], 3: [1, 0, 2, 3] }[at.trump]!;
  const place = (card: Card) => (order.indexOf(suitOf(g, at, card)) + 5) % 5 * 100 + powerOf(g, at, card);
  return [...hand].sort((a, b) => place(a) - place(b) || a - b);
}

export function viewOf(g: Tricks, at: State, seat: number | null): View {
  const { hands, rest, sure, given, got, ...shown } = at;
  const view: View = {
    ...shown, own: copy(at.own),
    hand: seat === null ? [] : sorted(g, at, hands[seat]!), counts: hands.map((hand) => hand.length), rest: rest.length,
    sure: sure.filter((one) => one.by < 0 || one.by === seat), given: given.map((cards, n) => cards && (n === seat ? cards : [])), got: seat === null ? [] : (got[seat] ?? []),
    hands: at.phase === 'count' && g.ends(at) ? hands.map((hand) => sorted(g, at, hand)) : null,
  };
  g.hide?.(view, at, seat);
  return view;
}

/**
 * Whether the game is over: a side has `to` points, or `hands` were played. A
 * tie at the target is played on; a tie after the last hand is shared.
 */
export function playedTo(at: Open, { to = 0, hands = to ? 30 : 1, low = false }: { to?: number; hands?: number; low?: boolean }): Result | null {
  const best = low ? Math.min(...at.scores) : Math.max(...at.scores);
  const winners = at.scores.flatMap((score, seat) => (score === best ? [seat] : []));
  const full = at.sheet.length >= hands;
  if (!full && (!to || at.scores.every((score) => score < to) || winners.some((seat) => at.sides[seat] !== at.sides[winners[0]!]))) return null;
  return { winners, reason: hands === 1 ? 'One hand played' : full ? `${at.sheet.length} hands played` : `Played to ${to} points`, scores: at.scores };
}

/** Why a card may not be played. */
export function why(g: Tricks, at: State, seat: number, move: Move): Refusal {
  if (move.card === undefined) return refuse('move', 'That is not a move you can make now.');
  if (at.phase !== 'play') return refuse('phase', 'Cards are not played yet.');
  if (!at.hands[seat]!.includes(move.card)) return refuse('card', 'That card is not in your hand.');
  const duty = dutyOf(g, at);
  const led = open(at)?.led ?? -1;
  if (led >= 0 && suitOf(g, at, move.card) !== led && at.hands[seat]!.some((card) => suitOf(g, at, card) === led)) return refuse('follow', `Play a card of the suit that was led${duty.trump === 'may' ? ', or a trump' : ''}.`);
  return refuse('rule', g.reason?.(at, seat, move.card) ?? 'That card cannot be played now.');
}
