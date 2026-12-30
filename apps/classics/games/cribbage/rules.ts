// Cribbage, for two or three: lay cards away in the crib, play to 31, then
// count the hands and the crib. Whoever reaches the last hole wins at once, in
// the middle of a count too.
import { cardName, choice, defineGame, JACK, pack, rank, refuse, type Card, type PlayCtx, type Refusal, type Values } from '../../kit/rules/index.ts';
import { byRank, counts, fits, put, scoreOf, tally, total, worth, type Line, type Pegging } from './count.ts';
import { think } from './mind.ts';

const options = {
  to: choice('Played to', [[121, '121'], [61, '61']], 121, 'The last hole of the board. A game to 61 takes about ten minutes.'),
  cards: choice('Cards each', [[6, 'Six'], [5, 'Five']], 6, 'Five is the oldest game, for two: a short play, and small hands. Three players always get five.'),
  count: choice('Counting', [['self', 'Does itself'], ['muggins', 'Say it yourself']], 'self', 'Say it yourself, and what you miss goes to the next player.'),
};
export type O = Values<typeof options>;

/** Exactly one of these. */
export interface Move {
  /** These go to the crib. */
  lay?: Card[];
  /** Play this card. */
  card?: Card;
  /** The next hand is counted. */
  count?: true;
  /** What your hand comes to, as you see it. */
  say?: number;
  /** The next deal. */
  deal?: true;
}
/** A hand, or the crib, once it is counted. */
export interface Counted {
  seat: number;
  crib: boolean;
  cards: Card[];
  lines: Line[];
  points: number;
  /** What its owner said it was, where they say it. */
  said: number | null;
  /** Who took the difference. */
  taker: number;
}
/** What everyone at the table can see. */
interface Open {
  o: O;
  seats: number;
  /** Which deal this is, from 0. */
  no: number;
  dealer: number;
  /** The cards cut for the first deal, by seat. The lowest deals. */
  lots: Card[];
  phase: 'lay' | 'play' | 'show';
  /** How many cards each lays away. */
  lays: number;
  /** The card turned up, or -1. */
  starter: Card;
  /** Every card played, in order, and by whom. */
  table: { card: Card; seat: number }[];
  /** Where in it the last way to 31 began. */
  from: number;
  run: Card[];
  count: number;
  gone: boolean[];
  turn: number;
  once: boolean;
  /** By seat: whoever said go holds no card that counts this much or less. */
  lacks: number[];
  counted: Counted[];
  /** By seat: the holes its two pegs are in. 0 and -1 are before the start. */
  pegs: [number, number][];
  /** Who reached the last hole, or -1. */
  out: number;
}
export interface State extends Open, Pegging {
  /** The cards that count, by seat: all that were dealt until the crib is laid. */
  hands: Card[][];
  /** What each laid away. */
  laid: Card[][];
  /** With three players, a card of the pack that goes to the crib. */
  extra: Card[];
  stock: Card[];
}
export interface View extends Open {
  hand: Card[];
  /** Those of them not played yet. */
  left: Card[];
  /** What you laid away. */
  laid: Card[];
  /** How many cards everyone has left. */
  counts: number[];
  /** How many cards lie in the crib. */
  cribbed: number;
  hands: Card[][] | null;
  crib: Card[] | null;
}

const cribOf = (at: State): Card[] => byRank([...at.laid.flat(), ...at.extra]);

/** Every total there is: no five cards make 19, 25, 26 or 27. */
const TOTALS = Array.from({ length: 30 }, (_, n) => n).filter((n) => n !== 19 && !(n >= 25 && n <= 27));

function legal(at: State, seat: number): Move[] {
  if (at.phase === 'lay') {
    const hand = at.hands[seat]!;
    if (at.lays === 1) return hand.map((card) => ({ lay: [card] }));
    return hand.flatMap((a, n) => hand.slice(n + 1).map((b) => ({ lay: [a, b] })));
  }
  if (at.phase === 'play') return at.left[seat]!.filter((card) => fits(at, card)).map((card) => ({ card }));
  if (counts(at) < 0) return [{ deal: true }];
  return at.o.count === 'self' ? [{ count: true }] : TOTALS.map((say) => ({ say }));
}

/** Points for a seat: its back peg goes in front of the other. True when that ends the game. */
function score(at: State, seat: number, points: number): boolean {
  if (!points) return false;
  const pegs = at.pegs[seat]!;
  const hole = Math.min(at.o.to, Math.max(0, ...pegs) + points);
  pegs[pegs[0] < pegs[1] ? 0 : 1] = hole;
  if (hole === at.o.to) at.out = seat;
  return at.out >= 0;
}
function tell(at: State, seat: number, lines: Line[], ctx: PlayCtx): void {
  if (!lines.length) return;
  score(at, seat, total(lines));
  ctx.note('score', { seat, points: total(lines), lines });
}

function dealOut(at: State, ctx: PlayCtx): void {
  const { seats } = at;
  const cards = pack(ctx.rng);
  const each = seats === 3 ? 5 : at.o.cards;
  at.hands = at.pegs.map(() => byRank(cards.splice(0, each)));
  at.extra = seats === 3 ? cards.splice(0, 1) : [];
  at.stock = cards;
  Object.assign(at, {
    phase: 'lay', starter: -1, table: [], from: 0, run: [], count: 0, turn: -1, counted: [],
    laid: at.pegs.map(() => []), left: at.pegs.map(() => []), gone: at.pegs.map(() => false), lacks: at.pegs.map(() => 0),
  });
  ctx.note('deal');
}

/** Everyone has laid away: the pack is cut, and the play begins. */
function cut(at: State, ctx: PlayCtx): void {
  at.starter = at.stock.splice(ctx.rng.below(at.stock.length), 1)[0]!;
  at.phase = 'play';
  at.turn = (at.dealer + 1) % at.seats;
  at.left = at.hands.map((hand) => [...hand]);
  ctx.note('flip', { card: at.starter });
  if (rank(at.starter) === JACK) tell(at, at.dealer, [{ kind: 'heels', cards: [at.starter], points: 2 }], ctx);
}

function playCard(at: State, seat: number, card: Card, ctx: PlayCtx): void {
  // The cards of the last way to 31 stay in sight until the next one begins.
  if (!at.count) at.from = at.table.length;
  at.table.push({ card, seat });
  const count = at.count + worth(card);
  const { lines, goes } = put(at, card);
  ctx.note('discard', { seat, card, count });
  for (const other of goes) {
    at.lacks[other] = Math.max(at.lacks[other]!, 31 - count);
    ctx.note('pass', { seat: other });
  }
  tell(at, seat, lines, ctx);
  if (at.turn < 0 && at.out < 0) at.phase = 'show';
}

function countOne(at: State, seat: number, said: number | null, ctx: PlayCtx): void {
  const crib = at.counted.length === at.seats;
  const cards = crib ? cribOf(at) : at.hands[seat]!;
  const lines = tally(cards, at.starter, crib);
  const points = total(lines);
  // Too many costs as much as too few: nobody can try 29 and see.
  const missed = said === null ? 0 : Math.abs(points - said);
  const taker = missed ? (seat + 1) % at.seats : -1;
  at.counted.push({ seat, crib, cards, lines, points, said, taker });
  const own = said === null ? points : Math.min(points, said);
  ctx.note(own ? 'score' : 'pass', { seat, points: own });
  if (!score(at, seat, own) && missed) {
    score(at, taker, missed);
    ctx.note('chime', { seat: taker, points: missed });
  }
}

function why(at: State, seat: number, move: Move): Refusal {
  if (at.phase === 'lay') return refuse('lay', at.lays === 1 ? 'Choose one of your cards for the crib.' : 'Choose two of your cards for the crib.');
  if (at.phase === 'play') return at.left[seat]!.includes(move.card!) ? refuse('over', 'That goes past 31.') : refuse('card', 'That card is not in your hand.');
  return refuse('move', 'That is not a move you can make now.');
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: (o) => (o.cards === 5 ? [2, 2] : [2, 3]),
  setup(o, seats, ctx) {
    let lots: Card[], low: number;
    do {
      lots = pack(ctx.rng).slice(0, seats);
      low = Math.min(...lots.map(rank));
    } while (lots.filter((card) => rank(card) === low).length > 1);
    const dealer = lots.findIndex((card) => rank(card) === low);
    const at = { o, seats, no: 0, dealer, lots, lays: seats === 3 ? 1 : 2, once: o.cards === 5, pegs: lots.map(() => [0, -1]), out: -1 } as unknown as State;
    dealOut(at, ctx);
    // With so few cards the first crib is worth a lot, and this makes up for it.
    if (o.cards === 5) tell(at, (dealer + 1) % seats, [{ kind: 'start', cards: [], points: 3 }], ctx);
    return at;
  },
  turn(at) {
    if (at.out >= 0) return [];
    if (at.phase === 'lay') return at.laid.flatMap((cards, seat) => (cards.length ? [] : [seat]));
    if (at.phase === 'play') return [at.turn];
    const next = counts(at);
    // Anyone may turn over the next hand or deal: it goes on when somebody has seen enough.
    // Whoever holds a shared device is first, so that it is not passed on for this.
    const holds = at.table.at(-1)!.seat;
    return next >= 0 && at.o.count === 'muggins' ? [next] : at.hands.map((_, n) => (holds + n) % at.seats);
  },
  moves: legal,
  play(at, seat, move, ctx) {
    const { lay, card, say } = move;
    if (Object.keys(move).length !== 1) return refuse('move', 'One thing at a time.');
    if (at.phase === 'lay') {
      const hand = at.hands[seat]!;
      if (!Array.isArray(lay) || lay.length !== at.lays || new Set(lay).size !== lay.length || !lay.every((one) => hand.includes(one))) return why(at, seat, move);
      at.laid[seat] = byRank(lay);
      at.hands[seat] = hand.filter((one) => !lay.includes(one));
      ctx.note('card', { seat });
      if (at.laid.every((cards) => cards.length)) cut(at, ctx);
      return;
    }
    if (!legal(at, seat).some((one) => one.card === card && one.count === move.count && one.say === say && one.deal === move.deal)) return why(at, seat, move);
    if (card !== undefined) return playCard(at, seat, card, ctx);
    if (move.deal) {
      at.no++;
      at.dealer = (at.dealer + 1) % at.seats;
      return dealOut(at, ctx);
    }
    countOne(at, counts(at), say ?? null, ctx);
  },
  over(at) {
    if (at.out < 0) return null;
    const { to } = at.o;
    const scores = at.pegs.map((_, seat) => scoreOf(at, seat));
    const least = Math.min(...scores);
    const skunk = at.seats > 2 || least >= to - 30 ? '' : to > 100 && least < to - 60 ? ', and a double skunk' : ', and a skunk';
    return { winners: [at.out], reason: `First to ${to}${skunk}`, scores };
  },
  view(at, seat) {
    const { hands, laid, extra, stock, left, ...open } = at;
    const shown = at.phase === 'show' || at.out >= 0;
    const crib = at.out >= 0 || at.counted.length >= at.seats;
    return {
      ...open,
      hand: seat === null ? [] : hands[seat]!,
      left: seat === null ? [] : at.phase === 'lay' ? hands[seat]! : left[seat]!,
      laid: seat === null ? [] : laid[seat]!,
      counts: at.phase === 'lay' ? hands.map((hand) => hand.length) : left.map((hand) => hand.length),
      cribbed: laid.flat().length + extra.length,
      hands: shown ? hands : null,
      crib: crib ? cribOf(at) : null,
    };
  },
  bot: (view, ask) => think(view, ask.seat, ask.level, ask.moves!, ask.rng),
  pace(at) {
    if (at.phase === 'lay') return 1400;
    // A look at the 31, or at what was laid down last, before the next card.
    if (at.phase === 'play') return !at.count && at.table.length ? 2100 : 1250;
    // The page counts one line after another, and a player reads them at leisure: nobody hurries them.
    return counts(at) < 0 || at.o.count === 'self' ? 60_000 : 1800 + 700 * (at.counted.at(-1)?.lines.length ?? 0);
  },
  say(before, _seat, move) {
    if (move.lay || move.deal) return '';
    if (move.card !== undefined) {
      const { left, run, count, gone, turn, once } = before;
      const { lines } = put({ left: [...left], run: [...run], count, gone: [...gone], turn, once }, move.card);
      const points = total(lines);
      return `${cardName(move.card)} · ${count + worth(move.card)}${points ? ` for ${points}` : ''}`;
    }
    // Where it counts itself, whoever turned the hand over is not whose it is.
    if (move.say === undefined) return '';
    const crib = before.counted.length === before.seats;
    const points = total(tally(crib ? cribOf(before) : before.hands[counts(before)]!, before.starter, crib));
    return `${crib ? 'crib' : 'hand'} ${points}${move.say === points ? '' : `, said ${move.say}`}`;
  },
  undo: 'solo',
  hidden: true,
  redeal(at, seat, rng) {
    const open = at.phase === 'show', crib = at.counted.length >= at.seats;
    const other = (n: number) => n !== seat;
    const hidden = [
      ...at.stock, ...(crib ? [] : at.extra),
      ...at.laid.flatMap((cards, n) => (other(n) && !crib ? cards : [])),
      ...at.hands.flatMap((_, n) => (other(n) && !open ? (at.phase === 'lay' ? at.hands[n]! : at.left[n]!) : [])),
    ];
    rng.shuffle(hidden);
    const some = (cards: Card[]) => hidden.splice(0, cards.length);
    if (!crib) {
      at.extra = some(at.extra);
      at.laid = at.laid.map((cards, n) => (other(n) ? byRank(some(cards)) : cards));
    }
    if (!open) {
      for (let n = 0; n < at.seats; n++) {
        if (!other(n)) continue;
        if (at.phase === 'lay') at.hands[n] = byRank(some(at.hands[n]!));
        else {
          at.left[n] = byRank(some(at.left[n]!));
          at.hands[n] = byRank([...at.left[n]!, ...at.table.flatMap((one) => (one.seat === n ? [one.card] : []))]);
        }
      }
    }
    at.stock = hidden;
    return at;
  },
});
