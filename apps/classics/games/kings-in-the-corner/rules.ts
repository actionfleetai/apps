// Kings in the Corner: patience for a whole table. Four piles lie round the
// stock and are built down in alternate colours; kings open the four corners.
// The engine has the deal, the count and the points; a whole turn, many small
// moves and then `done`, is one step of it.
import { cardLaw, leftIn, letGo, meldGame, playedTo, type Look, type State as EngineState, type View as EngineView } from '../../kit/engines/melds/rules.ts';
import { cardName, choice, div, isRed, KING, rank, type Card, type PlayCtx, type Rng, type Values } from '../../kit/rules/index.ts';

const options = {
  cards: choice('Cards each', [[7, '7'], [5, '5']], 7),
  corners: choice('Corners', [['kings', 'Kings only'], ['any', 'Any card']], 'kings', 'Which card may open an empty corner.'),
  draw: choice('Draw a card', [['start', 'First'], ['end', 'Last']], 'start', 'At the start of your turn, or at its end.'),
  to: choice('Play to', [[0, 'One hand'], [25, '25 points'], [50, '50 points']], 0, 'Cards left count against you. Once someone has so many points, the fewest win.'),
  solo: choice('Alone', [[0, 'Off'], [12, '12 cards'], [10, '10 cards'], [8, '8 cards']], 0, 'For one player: play the whole pack, and never end a turn with more cards than this in your hand.'),
};
type O = Values<typeof options>;

export interface Move {
  /** Put this card of yours on a place. */
  card?: Card;
  /** Move the whole pile of this place. */
  from?: number;
  to?: number;
  /** The turn is over. */
  done?: true;
}
export interface Own {
  /** Places 0 to 3 are above, right of, below and left of the stock; 4 to 7 the corners, from the top left round. The end of a pile is its top. */
  piles: Card[][];
  /** Places changed in this turn, and in the one before. */
  now: number[];
  before: number[];
  /** Cards put down from the hand in this turn. */
  put: number;
  /** Turns in a row, with the stock empty, in which nobody put a card down. */
  idle: number;
}
/** `at.end.how`: 'out', 'stuck', or 'full' for a lone player with too many cards in hand. */
export type State = EngineState<O, Own>;
export type View = EngineView<O, Own>;

const LAW = cardLaw({ worth: (card) => (rank(card) === KING ? 10 : 1) });
const SIDES = [0, 1, 2, 3], CORNERS = [4, 5, 6, 7], PLACES = [...SIDES, ...CORNERS];

const fits = (card: Card, on: Card): boolean => rank(card) === rank(on) - 1 && isRed(card) !== isRed(on);
const cornerFree = (piles: Card[][]): boolean => CORNERS.some((n) => !piles[n]!.length);

function mayPut(o: O, piles: Card[][], card: Card, to: number): boolean {
  const pile = piles[to]!;
  if (pile.length) return fits(card, pile.at(-1)!);
  // A king belongs in a corner. Only when other cards have filled them all does it lie elsewhere.
  return to < 4 ? rank(card) !== KING || !cornerFree(piles) : o.corners === 'any' || rank(card) === KING;
}
function mayShift(piles: Card[][], from: number, to: number): boolean {
  const [first] = piles[from]!, pile = piles[to]!;
  if (first === undefined || from === to) return false;
  return pile.length ? fits(first, pile.at(-1)!) : from < 4 && to >= 4 && rank(first) === KING;
}
function ways(o: O, piles: Card[][], hand: readonly Card[]): Move[] {
  return [
    ...hand.flatMap((card) => PLACES.filter((to) => mayPut(o, piles, card, to)).map((to) => ({ card, to }))),
    ...PLACES.flatMap((from) => PLACES.filter((to) => mayShift(piles, from, to)).map((to) => ({ from, to }))),
  ];
}

/** Why a move is not a legal one, in words for the player. */
function judge({ own: { piles }, hands }: State, seat: number, { card, from, to }: Move): string | undefined {
  const pile = piles[to!];
  if (!pile) return undefined;
  if (piles[from!]) return !piles[from!]!.length ? 'There is no pile to move.' : pile.length ? 'That pile does not fit there: its first card has to be one lower, in the other colour.' : 'An empty place is filled from your hand.';
  if (typeof card !== 'number') return undefined;
  if (!hands[seat]!.includes(card)) return 'That card is not in your hand.';
  if (!pile.length) return to! < 4 ? 'A king goes to a corner.' : 'Only a king opens a corner.';
  return fits(card, pile.at(-1)!) ? undefined : 'It has to be one lower, in the other colour.';
}

function draw(at: State, seat: number, ctx: PlayCtx): Card[] {
  const card = at.stock.pop();
  if (card === undefined) return [];
  at.hands[seat]!.push(card);
  ctx.note('draw', { seat });
  return [card];
}

/** The turn is over: the next seat's begins, or the hand ends for want of anything to play. */
function pass(at: State, seat: number, ctx: PlayCtx): void {
  const { own, o } = at;
  own.idle = at.stock.length || own.put ? 0 : own.idle + 1;
  at.turns++;
  if (o.solo && at.hands[seat]!.length > o.solo) at.end = { by: -1, how: 'full' };
  else if (own.idle >= at.seats) at.end = { by: -1, how: 'stuck' };
  if (at.end) return;
  if (o.draw === 'end') draw(at, seat, ctx);
  Object.assign(own, { before: own.now, now: [], put: 0 });
  at.turn = (seat + 1) % at.seats;
  at.got = o.draw === 'start' ? draw(at, at.turn, ctx) : [];
}

export const game = meldGame<typeof options, Own, Move>({
  options,
  check: (o) => (o.solo && o.to ? 'Alone you play one hand: there are no points.' : null),
  seats: (o) => (o.solo ? [1, 1] : [2, 6]),
  law: () => LAW,
  pack: () => Array.from({ length: 52 }, (_, card) => card),
  each: ({ o }) => o.cards,
  bare: true,
  dealt(at, ctx) {
    const piles: Card[][] = PLACES.map(() => []);
    for (const n of SIDES) {
      // A king turned up goes to a corner at once, and another card takes its place.
      while (rank(at.stock.at(-1)!) === KING) piles.find((pile, to) => to >= 4 && !pile.length)!.push(at.stock.pop()!);
      piles[n]!.push(at.stock.pop()!);
    }
    at.own = { piles, now: [], before: [], put: 0, idle: 0 };
    at.phase = 'turn';
    if (at.o.draw === 'start') at.got = draw(at, at.turn, ctx);
  },
  // Alone, the whole pack is to be played: an empty hand draws, and the turn goes on.
  emptied: (at, seat, ctx) => void (at.o.solo && at.got.push(...draw(at, seat, ctx))),
  steps: {
    turn: {
      moves: (at, seat) => [...ways(at.o, at.own.piles, at.hands[seat]!), { done: true }],
      judge,
      play(at, seat, { card, from, to, done }, ctx) {
        if (done) return pass(at, seat, ctx);
        const { piles, now } = at.own;
        if (card !== undefined) {
          letGo(at, seat, card);
          piles[to!]!.push(card);
          at.own.put++;
          ctx.note('play', { seat, card, to });
          if (rank(card) === KING) ctx.note('king');
          if (at.hands[seat]!.length === 1) ctx.note('alert', { seat });
        } else {
          piles[to!]!.push(...piles[from!]!.splice(0));
          ctx.note('slide', { seat, from, to });
        }
        at.own.now = [...now.filter((n) => n !== from && n !== to), to!];
      },
      say({ own: { piles, put } }, _seat, { card, from, to, done }) {
        if (done) return put ? '' : 'plays nothing';
        const on = piles[to!]!.at(-1);
        return `${card === undefined ? `pile of ${cardName(piles[from!]![0]!)}` : cardName(card)} ${on === undefined ? (to! < 4 ? 'to an empty place' : 'to a corner') : `on ${cardName(on)}`}`;
      },
      quick: (look, at, moves, rng) => think(look, at, moves, rng),
    },
  },
  score: (at) => at.hands.map((_, seat) => leftIn(at, seat, LAW)),
  ends(at) {
    if (at.o.to) return playedTo(at, { to: at.o.to, low: true });
    const { by, how } = at.end!;
    if (at.o.solo) return { winners: by < 0 ? [] : [by], reason: { out: 'The whole pack is played', full: 'Too many cards left in the hand', stuck: 'Nothing left to play' }[how]! };
    return { winners: playedTo(at, { low: true })!.winners, reason: how === 'out' ? 'All cards played' : 'Nobody could play, and the fewest points win' };
  },
});

// ---------- the computer player ----------

/** Positions it looks at to find how its turn could end. */
const LOOKS = 600;
/** Of those ends, how many Hard tries out, and for how many turns of play in all. */
const TRIED = 16, TURNS = 12_000;

/** One way to end the turn: what lies there and is still held then, and the first move towards it. */
interface End { piles: Card[][]; hand: Card[]; move: Move }

/** Does a move with piles of which only the first and the last card are kept: no others count for what fits. */
function shift(piles: Card[][], { card, from, to }: Move): void {
  const pile = piles[to!]!, moved = card === undefined ? piles[from!]! : [card];
  if (card === undefined) piles[from!] = [];
  piles[to!] = pile.length ? [pile[0]!, moved.at(-1)!] : moved;
}

/** All the ways to end this turn, or as many as LOOKS allows. */
function endsOf({ o, own, hand }: View): End[] {
  const seen = new Set<string>(), list: End[] = [];
  const go = (end: End): void => {
    const name = `${end.piles.join('|')}/${end.hand}`;
    if (seen.has(name) || seen.size >= LOOKS) return;
    seen.add(name);
    list.push(end);
    // Empty places of a kind are all the same: the first will do.
    const free = [SIDES, CORNERS].map((some) => some.find((n) => !end.piles[n]!.length));
    const next = ways(o, end.piles, end.hand).filter(({ to }) => end.piles[to!]!.length || free.includes(to));
    // Whole piles first: they make room, and cost no card.
    for (const move of next.sort((a, b) => Number(a.from === undefined) - Number(b.from === undefined))) {
      const piles = [...end.piles];
      shift(piles, move);
      go({ piles, hand: end.hand.filter((card) => card !== move.card), move: end.move.done ? move : end.move });
    }
  };
  go({ piles: own.piles.map((pile) => (pile.length > 1 ? [pile[0]!, pile.at(-1)!] : pile)), hand, move: { done: true } });
  return list;
}

/** What a player does without much thought: whole piles, cards that fit, a king, then the highest card to an empty place. */
function plain(o: O, piles: Card[][], hand: Card[]): Move | null {
  for (const from of PLACES) if (piles[from]!.length) for (const to of PLACES) if (mayShift(piles, from, to)) return { from, to };
  let best: Move | null = null, most = -1;
  for (const card of hand) {
    for (const to of PLACES) {
      if (!mayPut(o, piles, card, to)) continue;
      if (piles[to]!.length) return { card, to };
      if (rank(card) > most) [best, most] = [{ card, to }, rank(card)];
    }
  }
  return best;
}

/** Plays the hand on from the end of a turn, everybody without much thought. How good it came out for that seat, and the turns it took. */
function trial({ o, turn, seats }: View, piles: Card[][], hands: Card[][], stock: Card[]): { good: number; turns: number } {
  let seat = turn, idle = 0, turns = 0;
  const draw = () => void (stock.length && hands[seat]!.push(stock.pop()!));
  const out = () => !hands[seat]!.length && !(o.solo && stock.length);
  while (!out() && idle < seats && !(o.solo && hands[seat]!.length > o.solo)) {
    if (o.draw === 'end') draw();
    seat = (seat + 1) % seats;
    if (o.draw === 'start') draw();
    const hand = hands[seat]!;
    idle = stock.length ? 0 : idle + 1;
    turns++;
    for (let move = plain(o, piles, hand); move; move = plain(o, piles, hand)) {
      shift(piles, move);
      idle = 0;
      if (move.card !== undefined) hand.splice(hand.indexOf(move.card), 1);
      if (!hand.length) {
        if (out()) break;
        draw();
      }
    }
  }
  if (o.solo) return { good: out() ? 100 : -stock.length, turns };
  const left = hands.map((hand) => hand.reduce((sum, card) => sum + LAW.worth(card), 0));
  const mine = left[turn]!, least = Math.min(...left);
  const good = o.to ? left.reduce((sum, one) => sum + one - mine, 0) : mine > least ? 0 : div(60, left.filter((one) => one === least).length);
  return { good, turns };
}

/** Tries the best looking ends of the turn against the same deals of the unseen cards, and goes for the one that does best. */
function tryOut(at: View, unseen: Card[], rng: Rng): Move {
  const { o, counts, turn } = at;
  const cost = ({ piles, hand }: End): number => {
    if (!hand.length) return -100_000;
    const kings = hand.filter((card) => rank(card) === KING).length;
    // Cards that the piles would take: a gift to the others, but alone to oneself.
    const gifts = unseen.filter((card) => rank(card) !== KING && PLACES.some((to) => mayPut(o, piles, card, to))).length;
    return o.solo ? hand.length * 100 - gifts * 10 : (hand.length - kings) * 100 + kings * 20 + gifts * 60;
  };
  const ends = endsOf(at).map((end) => ({ ...end, cost: cost(end), good: 0 })).sort((a, b) => a.cost - b.cost).slice(0, TRIED);
  if (ends.length === 1 || !ends[0]!.hand.length) return ends[0]!.move;
  for (let left = TURNS; left > 0; left -= ends.length) {
    const cards = rng.shuffle([...unseen]);
    for (const end of ends) {
      const stock = [...cards];
      const hands = counts.map((count, seat) => (seat === turn ? [...end.hand] : stock.splice(0, count)));
      const { good, turns } = trial(at, [...end.piles], hands, stock);
      end.good += good;
      left -= turns;
    }
  }
  return ends.reduce((a, b) => (b.good > a.good ? b : a)).move;
}

function think(look: Look, at: View, moves: Move[], rng: Rng): Move {
  if (look.level === 1) {
    // Sees one move at a time, seldom that a whole pile could move, and stops too soon.
    const cards = moves.filter((move) => move.card !== undefined);
    if (cards.length && !rng.chance(1, 4)) return rng.pick(cards);
    const shifts = moves.filter((move) => move.from !== undefined);
    return shifts.length && rng.chance(1, 4) ? rng.pick(shifts) : { done: true };
  }
  // Gets rid of as many cards as it can, whatever that leaves for the others.
  if (look.level === 2) return endsOf(at).reduce((a, b) => (b.hand.length < a.hand.length ? b : a)).move;
  return tryOut(at, look.unseen.filter((card) => !at.own.piles.some((pile) => pile.includes(card))), rng);
}
