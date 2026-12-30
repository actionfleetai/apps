// The table of a game of getting rid of cards: whose cards are where, who is
// out, and what each seat knows. How cards are played is in climbing.ts and
// beating.ts, or in the game itself.
import { alike, copy, refuse, type BotAsk, type Card, type PlayCtx, type Refusal, type Rng, type Specs, type Undo, type Values } from '../../rules/index.ts';

/** Cards laid down together. */
export interface Play {
  by: number;
  cards: Card[];
}
export interface Table<O = any, Own = any, P extends Play = Play> {
  o: O;
  seats: number;
  /** The side each seat is on: its own, unless the game says otherwise. It may change from hand to hand. */
  sides: number[];
  /** Which hand this is, from 0. */
  no: number;
  /** 'play', 'count' once a hand of several is over, or the name of a step. 'deal' throws the hand in. */
  phase: string;
  turn: number;
  dir: 1 | -1;
  /** Moves so far in this hand. */
  turns: number;
  hands: Card[][];
  /** Face down. Its end is its top. */
  stock: Card[];
  /** What lies on the table, the last play at the end. */
  pile: P[];
  /** The pile is done with: beaten, burnt, or nobody went higher. It stays to be seen until the next play. */
  closed: boolean;
  /** Cards that are out of the game. Everyone saw them. */
  gone: Card[];
  /** The seats that are rid of their cards, the first first. */
  out: number[];
  /** What a seat did last, to show beside its name: 'pass', 'skip', 'take' and so on. */
  did: string[];
  /** Hidden cards that somebody knows: `by` is a seat, or -1 for everyone. Who holds it is where it lies. */
  known: { card: Card; by: number }[];
  scores: number[];
  /** Points of the last hand. */
  won: number[];
  /** What only this game keeps. */
  own: Own;
}
/** What one seat sees: the same table, with null for each card that it does not know. */
export type View<S extends Table = Table> = Omit<S, 'hands' | 'stock'> & {
  /** Your own cards, low to high. */
  hand: Card[];
  /** Everyone's. Of the others', those that you know come first. */
  hands: (Card | null)[][];
  stock: (Card | null)[];
};

/** All moves have one of these. A game adds its own beside them. */
export interface Move {
  cards?: Card[];
  /** Deal the next hand. */
  go?: true;
}

/** Something that comes between the deal and the play, such as bids or cards handed over. */
export interface Step<S extends Table = any, M = any> {
  phase: string;
  /** False when there is nothing to do this time. */
  start(at: S, ctx: PlayCtx): boolean | void;
  /** Who has something to do. The step is over when nobody has. */
  turn(at: S): number[];
  moves(at: S, seat: number): M[] | null;
  play(at: S, seat: number, move: M, ctx: PlayCtx): void | Refusal;
  /** The moves that a computer player weighs, where `moves` gives null. */
  tries?(at: S, seat: number): M[];
  /** For the computer player: how good each move is. */
  likes(at: S, seat: number): (move: M) => number;
}

/** What a game says of itself. */
export interface Shed<O extends Specs = any, S extends Table = any, M extends Move = any> {
  options: O;
  check?(o: Values<O>): string | null;
  seats: readonly [number, number] | ((o: Values<O>) => readonly [number, number]);
  /** Every card of a hand. The same ones each time it is asked. */
  pack(o: Values<O>, seats: number): Card[];
  /** The order of cards, whole numbers. Those with the same number are of one rank. */
  order(at: S, card: Card): number;
  /** What `at.own` starts as. */
  own?(o: Values<O>, seats: number): S['own'];
  /** Starts a hand: all cards are in `at.stock`, shuffled. `at.own` is as the last hand left it. */
  deal(at: S, ctx: PlayCtx): void;
  steps?: Step<S, M>[];
  /** After the steps: say who leads, in `at.turn`. */
  begin?(at: S, ctx: PlayCtx): void;
  /** `at.turn`, if left out. */
  turn?(at: S): number[];
  /** While cards are played. null if they are too many: then `play` has to check them. */
  moves(at: S, seat: number): M[] | null;
  /** The moves that a computer player weighs, where `moves` gives null. */
  tries?(at: S, seat: number): M[];
  play(at: S, seat: number, move: M, ctx: PlayCtx): void | Refusal;
  /** Why a move that is not in the list may not be made. */
  why?(at: S, seat: number, move: M): string;
  over(at: S): { winners: number[]; reason: string; scores?: number[] } | null;
  wake?(at: S, ctx: PlayCtx): void;
  /** Lists of cards in `at.own`, hidden or not. */
  places?(at: S): Card[][];
  /** Puts null for what a seat may not see in `at.own`, or on the pile. */
  hide?(view: View<S>, seat: number | null): void;
  say(before: S, seat: number, move: M): string;
  /** The computer player's rule of thumb: how good each move is. Passing is near 0. */
  likes?(at: S, seat: number): (move: M) => number;
  /** A computer player of the game's own, instead of `likes` and trials: where what was said counts for more than the cards. */
  bot?(view: View<S>, ask: BotAsk<O, M>): M | null;
  /** 'solo', if left out. 'never' where a move cannot be unseen. */
  undo?: Undo;
  /** Cards are drawn out of a hand by their place in it: a view keeps each hand in its own order, and does not say where a card is that somebody knows. */
  fanned?: true;
  /** How a hand is going for each seat, from 0 to 100. By who is out, and by the cards left, if left out. */
  worth?(at: S): number[];
  /** How many moves the trials of a hard computer player may take: 8000, and fewer where `likes` has much to weigh. */
  budget?: number;
  pace?(at: S, seat: number, level: number): number;
}

// ---------- seats ----------

export const isIn = (at: Pick<Table, 'out'>, seat: number): boolean => !at.out.includes(seat);
/** The next seat that still has cards, in the direction of play; `seat` itself when it is the only one. */
export function nextIn(at: Pick<Table, 'out' | 'dir' | 'seats'>, seat: number): number {
  for (let k = 1; k < at.seats; k++) {
    const n = (seat + at.dir * k + at.seats * k) % at.seats;
    if (isIn(at, n)) return n;
  }
  return seat;
}

// ---------- cards ----------

export interface Group {
  power: number;
  /** The lowest suit first. */
  cards: Card[];
}
/** A hand by its ranks, the lowest first. */
export function groups(hand: readonly Card[], order: (card: Card) => number): Group[] {
  const by = new Map<number, Card[]>();
  for (const card of hand) {
    const power = order(card), same = by.get(power);
    if (same) same.push(card);
    else by.set(power, [card]);
  }
  return [...by].map(([power, cards]) => ({ power, cards: cards.sort((a, b) => a - b) })).sort((a, b) => a.power - b.power);
}
/** Every set of one rank that a hand can lay down, once for each number, with the lowest suits. */
export const sets = (hand: readonly Card[], order: (card: Card) => number): Group[] => groups(hand, order).flatMap(({ power, cards }) => cards.map((_, n) => ({ power, cards: cards.slice(0, n + 1) })));

/** Every choice of `n` cards, each by the numbers of its cards, as `ChooseHand` sends them. The list is long from 4 on. */
export function choices(cards: readonly Card[], n: number): Card[][] {
  if (n === 0) return [[]];
  return [...cards].sort((a, b) => a - b).flatMap((card, k, all) => choices(all.slice(k + 1), n - 1).map((rest) => [card, ...rest]));
}

/** Cards that nobody but their holder knows any more. */
export function forget(at: Table, cards: readonly Card[]): void {
  at.known = at.known.filter((one) => !cards.includes(one.card));
}
/** Cards leave a hand. */
export function give(at: Table, seat: number, cards: readonly Card[]): void {
  at.hands[seat] = at.hands[seat]!.filter((card) => !cards.includes(card));
  forget(at, cards);
}
/** Cards come into a hand. `by` is who else knows them: a seat, -1 for everyone; left out, nobody. */
export function get(at: Table, seat: number, cards: readonly Card[], by?: number): void {
  at.hands[seat]!.push(...cards);
  forget(at, cards);
  if (by !== undefined) at.known.push(...cards.map((card) => ({ card, by })));
}
/** Cards are laid on the pile, or start a new one if the last is done with. */
export function lay<P extends Play>(at: Table<any, any, P>, play: P): void {
  if (at.closed) at.gone.push(...at.pile.splice(0).flatMap((one) => one.cards));
  at.closed = false;
  forget(at, play.cards);
  at.pile.push(play);
}
/** The cards that lie there now. */
export const lying = (at: Pick<Table, 'pile' | 'closed'>): Card[] => (at.closed ? [] : at.pile.flatMap((play) => play.cards));

/** The end of a hand of several: these points are added, and everyone looks at the count. */
export function count(at: Table, points: number[]): void {
  at.won = points;
  at.scores = at.scores.map((score, seat) => score + points[seat]!);
  at.phase = 'count';
}

// ---------- the course of a hand ----------

function enter(g: Shed, at: Table, step: number, ctx: PlayCtx): void {
  for (const one of (g.steps ?? []).slice(step)) {
    at.phase = one.phase;
    if (one.start(at, ctx) !== false && one.turn(at).length) return;
  }
  at.phase = 'play';
  g.begin?.(at, ctx);
}
function newHand(g: Shed, at: Table, ctx: PlayCtx): void {
  const none = () => Array<number>(at.seats).fill(0);
  Object.assign(at, {
    phase: 'play', dir: 1, turns: 0, turn: at.no % at.seats, pile: [], closed: true, gone: [], out: [], known: [], won: none(),
    hands: none().map(() => []), did: none().map(() => ''), sides: none().map((_, seat) => seat), stock: ctx.rng.shuffle(g.pack(at.o, at.seats)),
  });
  g.deal(at, ctx);
  ctx.note('deal');
  enter(g, at, 0, ctx);
}
export function open(g: Shed, o: any, seats: number, ctx: PlayCtx): Table {
  const at = { o, seats, no: 0, scores: Array(seats).fill(0), own: g.own?.(o, seats) ?? {} } as Table;
  newHand(g, at, ctx);
  return at;
}

const stepOf = (g: Shed, at: Table): Step | undefined => g.steps?.find((one) => one.phase === at.phase);
/** Whose turn it is. Anyone may deal the next hand. */
export const turnOf = (g: Shed, at: Table): number[] => (at.phase === 'count' ? at.hands.map((_, seat) => seat) : (stepOf(g, at) ?? g).turn?.(at) ?? [at.turn]);
export const movesOf = (g: Shed, at: Table, seat: number): Move[] | null => (at.phase === 'count' ? [{ go: true }] : (stepOf(g, at) ?? g).moves(at, seat));
export const triesOf = (g: Shed, at: Table, seat: number): Move[] => (stepOf(g, at) ?? g).tries!(at, seat);
export const likesOf = (g: Shed, at: Table, seat: number): ((move: Move) => number) => (at.phase === 'count' ? () => 0 : (stepOf(g, at) ?? g).likes!(at, seat));

/** Plays a move that is in the list, or that nobody listed. */
export function act(g: Shed, at: Table, seat: number, move: Move, ctx: PlayCtx): void | Refusal {
  if (at.phase === 'count') {
    at.no++;
    return newHand(g, at, ctx);
  }
  const step = stepOf(g, at);
  const no = (step ?? g).play(at, seat, move, ctx);
  if (no) return no;
  at.turns++;
  if ((at.phase as string) === 'deal') newHand(g, at, ctx);
  else if (step && at.phase === step.phase && !step.turn(at).length) enter(g, at, g.steps!.indexOf(step) + 1, ctx);
}
export function send(g: Shed, at: Table, seat: number, move: Move, ctx: PlayCtx): void | Refusal {
  const list = movesOf(g, at, seat);
  if (list && !list.some((one) => alike(one, move))) return refuse('move', (at.phase === 'play' && g.why?.(at, seat, move)) || 'You cannot do that now.');
  return act(g, at, seat, move, ctx);
}

// ---------- what a seat knows ----------

/** Low to high. */
export const sorted = (g: Pick<Shed, 'order'>, at: Table, hand: readonly Card[]): Card[] => {
  const power = new Map(hand.map((card) => [card, g.order(at, card)]));
  return [...hand].sort((a, b) => power.get(a)! - power.get(b)! || a - b);
};
/** `ended`: it is over at the table, as when someone gave up, and so all is shown. */
export function viewOf(g: Shed, at: Table, seat: number | null, ended = false): View {
  const view = copy(at) as unknown as View;
  const shown = (hand: readonly Card[]) => (g.fanned ? [...hand] : sorted(g, at, hand));
  view.hand = seat === null ? [] : shown(at.hands[seat]!);
  view.known = [];
  if (ended || at.phase === 'count' || g.over(at)) {
    view.hands = at.hands.map(shown);
    return view;
  }
  const seen = new Set(g.fanned ? [] : at.known.flatMap((one) => (one.by === -1 || one.by === seat ? [one.card] : [])));
  view.hands = at.hands.map((hand, n) => {
    if (n === seat) return view.hand;
    const known = hand.filter((card) => seen.has(card));
    return [...sorted(g, at, known), ...Array<null>(hand.length - known.length).fill(null)];
  });
  view.stock = at.stock.map((card) => (seen.has(card) ? card : null));
  g.hide?.(view, seat);
  return view;
}
/** A whole table that fits what a seat sees: the cards it does not know are dealt anew. */
export function guess<S extends Table>(g: Shed, view: View<S>, rng: Rng): S {
  const { hand: _, ...rest } = copy(view);
  const at = rest as unknown as S;
  const places = [...at.hands, at.stock, at.gone, ...at.pile.map((play) => play.cards), ...(g.places?.(at) ?? [])] as (Card | null)[][];
  const seen = new Set(places.flat());
  const unseen = rng.shuffle(g.pack(at.o, at.seats).filter((card) => !seen.has(card)));
  for (const place of places) for (let n = 0; n < place.length; n++) if (place[n] === null) place[n] = unseen.pop()!;
  return at;
}
