// The course of a hand in a game of draw, make melds and discard: the deal, the
// turns, the count. What differs from game to game comes in as a `Melds`;
// nothing here knows a game by name.
import { cardName, copy, refuse, take, type BotAsk, type Card, type PlayCtx, type Refusal, type Result, type Rng, type Specs, type Values } from '../../rules/index.ts';
import type { Look } from './mind.ts';
import { endsFor, extend, meldsIn, type Law, type Meld } from './sets.ts';

/** One of these. A game with more kinds of moves adds its own names. */
export interface Move {
  /** Draw from the stock. */
  draw?: true;
  /** Take so many cards from the top of the discard pile. */
  take?: number;
  /** The stock is gone, and you do not take the discard either: the hand ends. */
  stop?: true;
  /** Lay these cards down as a meld, in the order they stand in. */
  meld?: Card[];
  /** Lay this card off on a meld on the table: `to` is its number. `low`: before its first card, when both ends would do. */
  add?: Card;
  to?: number;
  low?: true;
  /** Discard this card: your turn is over. */
  throw?: Card;
  /** The score is read. 'all': everyone here has seen it, on one device. */
  go?: true | 'all';
}
/** A meld on the table. */
export interface Laid extends Meld {
  /** Whose it is. */
  seat: number;
  /** Who laid each of its cards. */
  by: number[];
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
  /** 'draw'; 'play' for melds and the discard; 'count' once the hand is over; or the name of a step. 'deal' throws the hand in. */
  phase: string;
  turn: number;
  /** Turns of this hand that are over. */
  turns: number;
  /** The discard pile: its end is its top. Everyone saw them go there. */
  pile: Card[];
  /** Who threw each, or -1 for a card turned up. */
  from: number[];
  table: Laid[];
  /** By seat: the turn in which it first laid something down in this hand, or -1. */
  first: number[];
  /** By seat: cards it took from the discard pile and still holds. Everyone knows those. */
  known: Card[][];
  /** The one card taken from the pile in this turn, which may not go straight back, or -1. */
  took: Card;
  /** A card taken from the pile that has to be laid down before anything else, or -1. */
  owes: Card;
  /** How many times the discards became the stock again. */
  again: number;
  /** How the hand ended. `by` is who ended it, or -1. */
  end: { by: number; how: string } | null;
  /** Points so far, by seat. */
  scores: number[];
  /** Points of each hand so far, by seat. */
  sheet: number[][];
  /** Who has read the score. */
  ready: number[];
  own: X;
}
export interface State<O = any, X = any> extends Open<O, X> {
  hands: Card[][];
  /** Its end is its top. */
  stock: Card[];
  /** What the seat to play drew or took in this turn. */
  got: Card[];
}
export interface View<O = any, X = any> extends Open<O, X> {
  hand: Card[];
  counts: number[];
  stock: number;
  /** Your own, while it is your turn. */
  got: Card[];
  /** Every hand, once it is over. */
  hands: Card[][] | null;
}

/** Things to do that the engine does not have: before the first turn, or in one. `at.phase = 'next'` passes the turn on. */
export interface Acts<S extends State = State, V extends View = View, M = any> {
  /** The legal ones, for the seat whose turn it is. While `at.owes` is a card, only those that lay it down. */
  moves(at: S, seat: number): M[];
  /** The move is one of them. `at.end = { by, how }` ends the hand. */
  play(at: S, seat: number, move: M, ctx: PlayCtx): void | Refusal;
  say(at: S, seat: number, move: M): string;
  /**
   * Of a move that is not listed: null if it is as good as one that is, when `moves` lists only one of each
   * kind, such as three sevens whatever their suits; or why it may not be made, in words for the player.
   * Left undefined for a move that is none of these. For `acts` and for steps.
   */
  judge?(at: S, seat: number, move: M): string | null | undefined;
  /** What the computer player does, by rule of thumb; null for none of them. Not asked when the game has a `bot`. */
  quick?(look: Look, at: V, moves: M[], rng: Rng): M | null;
}

/** What makes one game: see README.md. */
export interface Melds<O extends Specs = any, X = any, M = any> {
  options: O;
  check?(o: Values<O>): string | null;
  seats: readonly [number, number] | ((o: Values<O>) => readonly [number, number]);
  sides?(o: Values<O>, seats: number): number[];

  /** What is a meld, and what a card counts. */
  law(at: Open<Values<O>, X>): Law;
  /** What a card is called, when it is not a playing card. */
  name?(card: Card): string;
  /** Every card of it. */
  pack(o: Values<O>, seats: number): Card[];
  each(at: State<Values<O>, X>, seat: number): number;
  /** The cards are dealt and the first one is turned up. Set up `at.own`; `at.phase` may be a step, or 'play' for who starts without a draw. `at.end`: this deal is over before it began. */
  dealt?(at: State<Values<O>, X>, ctx: PlayCtx): void;
  /** No card is turned up to start the discard pile. */
  bare?: boolean;
  /** What is done before the first turn, by the name of its phase. It sets the next phase itself. */
  steps?: Record<string, Acts<State<Values<O>, X>, View<Values<O>, X>, M>>;

  /** Whether a seat is still in the game. One that is not has no cards, no turn and no score to read. Left out, every seat is. */
  plays?(at: Open<Values<O>, X>, seat: number): boolean;

  /** Cards drawn from the stock at once. 1 if left out. */
  draws?(o: Values<O>): number;
  /** After cards came into a hand, from the stock or the pile: to lay out a red three, say, and draw another. */
  drawn?(at: State<Values<O>, X>, seat: number, ctx: PlayCtx): void;
  /** How many cards of the discard pile may be taken: the top one, all or none, or any number from the top. */
  reach?(o: Values<O>): 'top' | 'all' | 'any';
  /** Why a seat may not take so many now, or null. Not asked about a card that cannot be laid down though it must. */
  barred?(at: State<Values<O>, X>, seat: number, count: number): string | null;
  /** Of cards about to be taken, the one that has to be laid down at once, or -1. */
  owed?(at: State<Values<O>, X>, cards: Card[]): Card;

  /** Whether melds are laid on the table during play. Left out, they are. */
  lays?: boolean;
  /** Whether a seat may lay off cards on the melds there. Left out, it may, on any. */
  adds?(at: State<Values<O>, X>, seat: number, to: Laid): boolean;
  /** How a seat may get rid of its last card: in 'any' way, only by a discard ('throw'), or 'not' at all yet. */
  out?(at: State<Values<O>, X>, seat: number): 'any' | 'throw' | 'not';
  /** A hand is empty. Give it more cards, and play goes on; else its seat is out and the hand is over. */
  emptied?(at: State<Values<O>, X>, seat: number, ctx: PlayCtx): void;
  /** Something else that may be done in a turn, once a card is drawn: knock, say. */
  acts?: Acts<State<Values<O>, X>, View<Values<O>, X>, M>;

  /** What may be done in place of a draw: a knock that everyone answers with one more turn, say. */
  opens?: Acts<State<Values<O>, X>, View<Values<O>, X>, M>;
  /** The turn has come to the next seat. `at.end` ends the hand here, and `at.phase` may be a step. */
  turned?(at: State<Values<O>, X>, ctx: PlayCtx): void;

  /** Why a turn may not end with a discard yet, or null: a first meld that does not count enough so far, say. There has to be something else to do then. */
  tied?(at: State<Values<O>, X>, seat: number): string | null;

  /** The stock is spent when so many are left in it. 0 if left out. */
  spare?: number | ((at: State<Values<O>, X>) => number);
  /** How many times the discards are shuffled into a new stock. After that the hand ends. 0 if left out. */
  again?(o: Values<O>): number;
  /** With the stock spent, play goes on for as long as each player takes the discard. */
  goesOn?(o: Values<O>): boolean;
  /** Whether a seat that can take the discard then has to, and may not end the hand. */
  must?(at: State<Values<O>, X>, seat: number): boolean;
  /** Going out all at once is worth waiting for: at its best the computer player keeps its melds in hand, until it can go out or someone else nearly can. */
  patient?(o: Values<O>): boolean;
  /** Turns each, after which a hand ends: two who only swap the top card would never stop. 40 if left out. */
  longest?: number;

  /** The hand is over, `at.end` says how: what each seat scores. What the page shows besides goes in `at.own`. */
  score(at: State<Values<O>, X>): number[];
  /** Asked after each hand: whether that was the last. `playedTo` fits most. */
  ends(at: Open<Values<O>, X>): Result | null;

  /** A computer player of its own, for a game where it is not melds that count. It is not asked to read the score. */
  bot?(at: View<Values<O>, X>, ask: BotAsk<O, M>): M;
}

export const nameOf = (g: Melds, card: Card): string => (g.name ?? cardName)(card);
const spare = (g: Melds, at: State): number => (typeof g.spare === 'function' ? g.spare(at) : (g.spare ?? 0));
const spent = (g: Melds, at: State): boolean => at.stock.length <= spare(g, at);

/** Whether a seat is still in the game. */
export const playing = (g: Melds, at: Open, seat: number): boolean => g.plays?.(at, seat) ?? true;
/** The next seat that is. */
function next(g: Melds, at: Open, seat: number): number {
  do seat = (seat + 1) % at.seats;
  while (!playing(g, at, seat));
  return seat;
}

/** Why so many cards may not be taken from the pile, or null. */
export function noTake(g: Melds, at: State, seat: number, count: unknown): Refusal | null {
  const reach = g.reach?.(at.o) ?? 'top';
  if (!at.pile.length) return refuse('pile', 'There is no card to take.');
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > at.pile.length || (reach !== 'any' && count !== (reach === 'top' ? 1 : at.pile.length))) return refuse('pile', 'You cannot take that many.');
  const no = g.barred?.(at, seat, count);
  if (no) return refuse('pile', no);
  const cards = at.pile.slice(-count);
  const owes = g.owed?.(at, cards) ?? -1;
  if (owes < 0) return null;
  const then = { ...at, phase: 'play', owes, took: -1, hands: at.hands.map((hand, n) => (n === seat ? [...hand, ...cards] : hand)) };
  return turnMoves(g, then, seat).length ? null : refuse('pile', `You cannot lay down the ${nameOf(g, owes)}.`);
}

/** What may be done once a card is drawn. */
function turnMoves(g: Melds, at: State, seat: number): Move[] {
  const hand = at.hands[seat]!;
  const law = g.law(at);
  const list: Move[] = [];
  const keep = ({ any: 0, throw: 1, not: 2 })[g.out?.(at, seat) ?? 'any'];
  if (g.lays !== false) {
    for (const { cards } of meldsIn(hand, law)) if (cards.length + keep <= hand.length) list.push({ meld: cards });
    if (hand.length > keep) {
      at.table.forEach((meld, to) => {
        if (g.adds && !g.adds(at, seat, meld)) return;
        for (const add of hand) {
          const ends = endsFor(meld, add, law);
          if (ends.length) list.push({ add, to });
          if (ends.length > 1) list.push({ add, to, low: true });
        }
      });
    }
  }
  const acts: Move[] = g.acts?.moves(at, seat) ?? [];
  if (at.owes >= 0) return [...list.filter((move) => move.add === at.owes || move.meld?.includes(at.owes)), ...acts];
  return [...list, ...acts, ...(g.tied?.(at, seat) ? [] : hand).filter((card) => card !== at.took || hand.length === 1).map((card) => ({ throw: card }))];
}

export function moves(g: Melds, at: State, seat: number): Move[] {
  if (at.phase === 'count') return at.ready.includes(seat) ? [] : [{ go: true }, { go: 'all' }];
  if (seat !== at.turn) return [];
  const step = g.steps?.[at.phase];
  if (step) return step.moves(at, seat);
  if (at.phase === 'play') return turnMoves(g, at, seat);
  const list: Move[] = spent(g, at) ? [] : [{ draw: true }];
  const reach = g.reach?.(at.o) ?? 'top';
  for (let take = reach === 'all' ? Math.max(1, at.pile.length) : 1; take <= (reach === 'top' ? 1 : at.pile.length); take++) if (!noTake(g, at, seat, take)) list.push({ take });
  if (spent(g, at) && !(list.length && g.must?.(at, seat))) list.unshift({ stop: true });
  return [...list, ...(g.opens?.moves(at, seat) ?? [])];
}

/** Takes cards from the discard pile into a hand, and on to the melds. `owes` has to be laid down at once. */
export function pickUp(at: State, seat: number, count: number, ctx: PlayCtx, owes: Card = -1): void {
  const cards = at.pile.splice(-count);
  at.from.splice(-count);
  at.owes = owes;
  at.took = count === 1 && at.owes < 0 ? cards[0]! : -1;
  at.hands[seat]!.push(...cards);
  at.known[seat]!.push(...cards);
  at.got = cards;
  at.phase = 'play';
  ctx.note('take', { seat, cards });
}
/** Takes a card out of a hand, wherever it goes. */
export function letGo(at: State, seat: number, card: Card): void {
  take(at.hands[seat]!, card);
  take(at.known[seat]!, card);
  take(at.got, card);
}

/** The next seat's turn; or the hand is over, for want of cards. */
function onward(g: Melds, at: State, ctx: PlayCtx): void {
  at.turn = next(g, at, at.turn);
  at.turns++;
  Object.assign(at, { phase: 'draw', took: -1, owes: -1, got: [] });
  g.turned?.(at, ctx);
  if (at.end) return;
  if (at.turns >= (g.longest ?? 40) * at.seats) at.end = { by: -1, how: 'long' };
  else if (at.phase === 'draw' && spent(g, at)) {
    if (at.again < (g.again?.(at.o) ?? 0) && at.pile.length > 1) {
      const top = at.pile.pop()!, by = at.from.pop()!;
      at.stock.unshift(...ctx.rng.shuffle(at.pile));
      Object.assign(at, { pile: [top], from: [by], again: at.again + 1 });
      ctx.note('deal', { again: true });
    } else if (!g.goesOn?.(at.o) || !moves(g, at, at.turn).some((move) => move.take)) at.end = { by: -1, how: 'dry' };
  }
}

/** Does a legal move. */
export function act(g: Melds, at: State, seat: number, move: Move, ctx: PlayCtx): void | Refusal {
  const hand = at.hands[seat]!;
  const step = g.steps?.[at.phase];
  if (at.phase === 'count') {
    if (move.go === true) at.ready.push(seat);
    if (move.go === 'all' || at.hands.every((_, one) => at.ready.includes(one) || !playing(g, at, one))) at.phase = 'deal';
    return;
  }
  if (step) {
    const no = step.play(at, seat, move, ctx);
    if (no) return no;
  } else if (move.draw) {
    at.got = at.stock.splice(-Math.min(g.draws?.(at.o) ?? 1, at.stock.length - spare(g, at)));
    hand.push(...at.got);
    at.phase = 'play';
    ctx.note('draw', { seat });
    g.drawn?.(at, seat, ctx);
  } else if (move.stop) at.end = { by: -1, how: 'dry' };
  else if (at.phase === 'draw' && move.take === undefined) {
    const no = g.opens!.play(at, seat, move, ctx);
    if (no) return no;
  }
  else if (at.phase === 'draw') {
    pickUp(at, seat, move.take!, ctx, g.owed?.(at, at.pile.slice(-move.take!)));
    g.drawn?.(at, seat, ctx);
  } else if (move.meld) {
    const { kind, low } = meldsIn(move.meld, g.law(at)).find((one) => one.cards.join() === move.meld!.join())!;
    at.table.push({ kind, low, cards: [...move.meld], seat, by: move.meld.map(() => seat) });
    for (const card of move.meld) letGo(at, seat, card);
    laid(at, seat);
    ctx.note('stack', { seat, cards: move.meld });
  } else if (move.add !== undefined) {
    const meld = at.table[move.to!]!;
    const end = move.low ? 'low' : endsFor(meld, move.add, g.law(at))[0]!;
    extend(meld, move.add, end);
    if (end === 'low') meld.by.unshift(seat);
    else meld.by.push(seat);
    letGo(at, seat, move.add);
    laid(at, seat);
    ctx.note('place', { seat, card: move.add });
  } else if (move.throw !== undefined) {
    letGo(at, seat, move.throw);
    at.pile.push(move.throw);
    at.from.push(seat);
    ctx.note('discard', { seat, card: move.throw });
  } else {
    const no = g.acts!.play(at, seat, move, ctx);
    if (no) return no;
  }
  if (!at.end && !at.hands[seat]!.length && at.phase !== 'deal') {
    g.emptied?.(at, seat, ctx);
    if (!at.hands[seat]!.length) at.end = { by: seat, how: 'out' };
  }
  if ((move.throw !== undefined || at.phase === 'next') && !at.end) onward(g, at, ctx);
  if (at.end) finish(g, at, ctx);
}
/** The hand is over: what each seat scores. */
function finish(g: Melds, at: State, ctx: PlayCtx): void {
  const points = g.score(at);
  at.scores = at.scores.map((score, n) => score + points[n]!);
  at.sheet.push(points);
  Object.assign(at, { phase: 'count', ready: [], owes: -1, got: [] });
  ctx.note('score', { points });
}
/** A seat has put something on the table. */
export function laid(at: State, seat: number): void {
  at.owes = -1;
  if (at.first[seat]! < 0) at.first[seat] = at.turns;
}

/** The next hand, as soon as one is asked for. */
export function dealOut(g: Melds, at: State, ctx: PlayCtx): void {
  while (at.phase === 'deal') {
    const { seats } = at;
    const lists = () => Array.from({ length: seats }, (): Card[] => []);
    at.no++;
    at.dealer = next(g, at, at.dealer);
    Object.assign(at, {
      phase: 'draw', turn: next(g, at, at.dealer), turns: 0, stock: ctx.rng.shuffle(g.pack(at.o, seats)), pile: [], from: [], table: [], first: Array(seats).fill(-1),
      known: lists(), took: -1, owes: -1, again: 0, end: null, ready: [], got: [],
    });
    at.hands = lists();
    at.hands.forEach((hand, seat) => playing(g, at, seat) && hand.push(...at.stock.splice(-g.each(at, seat))));
    if (!g.bare) {
      at.pile.push(at.stock.pop()!);
      at.from.push(-1);
    }
    ctx.note('deal');
    g.dealt?.(at, ctx);
    if (at.end) finish(g, at, ctx);
  }
}

export function viewOf(at: State, seat: number | null): View {
  const { hands, stock, got, ...shown } = at;
  return {
    ...shown, own: copy(at.own), hand: seat === null ? [] : [...hands[seat]!], counts: hands.map((hand) => hand.length), stock: stock.length,
    got: seat === at.turn ? got : [], hands: at.phase === 'count' ? hands : null,
  };
}
/** The same table to a seat, with all that it cannot see dealt again. */
export function redeal(at: State, seat: number, rng: Rng): State {
  if (at.phase === 'count') {
    rng.shuffle(at.stock);
    return at;
  }
  const others = at.hands.map((hand, n) => (n === seat ? [] : hand.filter((card) => !at.known[n]!.includes(card))));
  const unseen = rng.shuffle([...others.flat(), ...at.stock]);
  at.hands = at.hands.map((hand, n) => (n === seat ? hand : [...hand.filter((card) => at.known[n]!.includes(card)), ...unseen.splice(0, others[n]!.length)]));
  // What the seat to play drew is its own secret.
  if (seat !== at.turn) at.got = at.got.filter((card) => at.known[at.turn]!.includes(card));
  at.stock = unseen;
  return at;
}

/** What the cards left in a hand count. */
export const leftIn = (at: State, seat: number, law: Law): number => at.hands[seat]!.reduce((sum, card) => sum + law.worth(card), 0);

/** Whether the game is over: someone has `to` points, or `hands` were played. A tie at the target is played on; a tie after the last hand is shared. `low`: points count against you, and the fewest win. */
export function playedTo(at: Pick<Open, 'scores' | 'sheet' | 'sides'>, { to = 0, hands = to ? 30 : 1, low = false }: { to?: number; hands?: number; low?: boolean } = {}): Result | null {
  const best = low ? Math.min(...at.scores) : Math.max(...at.scores);
  const winners = at.scores.flatMap((score, seat) => (score === best ? [seat] : []));
  const full = at.sheet.length >= hands;
  if (!full && (!to || Math.max(...at.scores) < to || winners.some((seat) => at.sides[seat] !== at.sides[winners[0]!]))) return null;
  return { winners, reason: hands === 1 ? 'One hand played' : to && Math.max(...at.scores) >= to ? `Played to ${to} points` : `${at.sheet.length} hands played`, scores: at.scores };
}

/** Why a move is not one. It says nothing but what this seat can see. */
export function why(g: Melds, at: State, seat: number, move: Move): Refusal {
  const { throw: card, meld, add } = move ?? {};
  if (at.phase === 'draw' && move?.take !== undefined) return noTake(g, at, seat, move.take) ?? refuse('move', 'That is not a move you can make now.');
  if (at.phase === 'draw' && (card !== undefined || meld || add !== undefined)) return refuse('draw', 'Draw a card first.');
  if (at.phase === 'play' && at.owes >= 0 && (card !== undefined || meld || add !== undefined)) return refuse('owes', `First lay down the ${nameOf(g, at.owes)} that you took.`);
  const tied = at.phase === 'play' && card !== undefined && at.hands[seat]!.includes(card) && g.tied?.(at, seat);
  if (tied) return refuse('tied', tied);
  if (at.phase === 'play' && card !== undefined) return card === at.took ? refuse('took', 'You just took that card. Discard another one.') : refuse('card', 'That card is not in your hand.');
  if (at.phase === 'play' && g.lays !== false) {
    if (Array.isArray(meld)) return (g.out?.(at, seat) ?? 'any') !== 'any' && meld.length === at.hands[seat]!.length ? refuse('throw', 'Keep one card to discard.') : refuse('meld', 'Those cards are not a set or a run.');
    if (add !== undefined && at.hands[seat]!.length === 1) return refuse('throw', 'Your last card has to be discarded.');
    if (add !== undefined) return refuse('add', 'That card does not fit there.');
  }
  return refuse('move', 'That is not a move you can make now.');
}
/** Of a move that is not listed: null if the game takes it all the same, or why not. */
export function unlisted(g: Melds, at: State, seat: number, move: Move): Refusal | null {
  const acts = at.phase === 'play' ? g.acts : g.steps?.[at.phase];
  const said = seat === at.turn && typeof move === 'object' && move !== null ? acts?.judge?.(at, seat, move) : undefined;
  return said === null ? null : said ? refuse('move', said) : why(g, at, seat, move);
}
