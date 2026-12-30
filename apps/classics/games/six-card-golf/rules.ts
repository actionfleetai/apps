// Golf, the card game of draw and swap. Everyone has a small grid of cards
// lying face down; the fewest points win. A game is some holes, one deal each.
// Which cards a seat knows is kept beside the cards: not even their owner may
// see those that lie face down.
import {
  cardName, choice, copy, defineGame, div, flag, isJoker, JACK, KING, pack, rank, refuse,
  type Card, type PlayCtx, type Refusal, type Rng, type Values,
} from '../../kit/rules/index.ts';
import { playedTo } from '../../kit/engines/melds/rules.ts';

const TWO = 1;

const options = {
  grid: choice('Cards each', [['2x3', 'Six'], ['2x2', 'Four'], ['3x3', 'Nine']], '2x3', 'Two rows of three, two rows of two, or three rows of three.'),
  holes: choice('Holes', [[1, 'One'], [3, 'Three'], [9, 'Nine']], 9, 'A hole is one deal. The points of all holes count together.'),
  start: choice('At the start', [['open', 'Turn two up'], ['look', 'Look once']], 'open', 'Look once: you see your nearest row, then every card stays face down, and you knock to end the hole.'),
  equal: choice('Equal cards', [['pair', 'Pair in a column'], ['line', 'A whole line'], ['none', 'No help']], 'pair', 'What counts nothing: equal cards in one column, or only a whole column or row of them.'),
  twos: choice('Twos', [[-2, '−2'], [2, '2']], -2, 'What a two counts.'),
  kings: choice('Kings', [[0, '0'], [10, '10']], 0, 'What a king counts.'),
  jokers: choice('Jokers', [[0, 'None'], [-2, '−2 each']], 0, 'Two in each pack.'),
  recall: flag('Show what you know', false, 'With Look once: cards you have seen stay in your sight. Off: remember them yourself.'),
};
export type O = Values<typeof options>;

/** Exactly one of these. `draw`, `take`, `throw` and `go` are those of the meld games. */
export interface Move {
  /** Turn this card of yours face up, before the first turn. */
  up?: number;
  /** You have looked at your nearest row. */
  seen?: true;
  draw?: true;
  take?: 1;
  /** Put the card in your hand in this place. */
  swap?: number;
  /** Do not use the card drawn. */
  throw?: Card;
  knock?: true;
  /** The score is read. 'all': everyone here has seen it, on one device. */
  go?: true | 'all';
}
type Phase = 'open' | 'look' | 'draw' | 'place' | 'count';

/** What everyone at the table can see. */
export interface Open {
  o: O;
  seats: number;
  sides: number[];
  /** Which hole this is, from 0. */
  no: number;
  phase: Phase;
  turn: number;
  turns: number;
  /** The discards: the end is the top. `from` is who threw each, or -1. */
  pile: Card[];
  from: number[];
  /** Which cards lie face up, by seat and place. */
  up: boolean[][];
  /** The place each seat changed last, or -1. */
  fresh: number[];
  /** The card in hand came from the discards, so everyone knows it. */
  taken: boolean;
  /** Who ended the hole, or -1; and the turns left after that. */
  out: number;
  left: number;
  /** How the hole ended, once it has. */
  end: 'open' | 'knock' | 'long' | null;
  scores: number[];
  /** Points of each hole, by seat. */
  sheet: number[][];
  /** Who is done, where all do something at once: looked, turned two up, or read the score. */
  ready: number[];
}
export interface State extends Open {
  grids: Card[][];
  /** Who knows a card that lies face down: nobody 0, its owner 1, everyone 2. */
  seen: (0 | 1 | 2)[][];
  /** Its end is its top. */
  stock: Card[];
  /** The card in hand, or -1. */
  held: Card;
}
export interface View extends Open {
  /** What can be seen on the table; null is a back. */
  grids: (Card | null)[][];
  /** The same, and what you have seen before. Empty for someone watching: they play no cards. */
  known: (Card | null)[][];
  stock: number;
  /** null: somebody holds a card you have not seen. */
  held: Card | null;
}

/** A hole ends after so many turns each: two who only draw and throw would never stop. */
const LONGEST = 40;

export const colsOf = (o: O): number => (o.grid === '2x2' ? 2 : 3);
export const rowsOf = (o: O): number => (o.grid === '3x3' ? 3 : 2);
const sizeOf = (o: O): number => colsOf(o) * rowsOf(o);
const sum = (list: readonly number[]): number => list.reduce((all, one) => all + one, 0);

/** What a card counts by itself. */
export function worth(o: O, card: Card): number {
  if (isJoker(card)) return o.jokers;
  const of = rank(card);
  return of === TWO ? o.twos : of === KING ? o.kings : of >= JACK ? 10 : of + 1;
}
/** Two cards are equal if their rank is; all jokers are. */
const kind = (card: Card): number => (isJoker(card) ? 13 : rank(card));

/** Every line in which equal cards may count nothing. */
const linesOf = (o: O): number[][] => {
  const cols = colsOf(o), rows = rowsOf(o);
  const down = Array.from({ length: cols }, (_, col) => Array.from({ length: rows }, (_, row) => row * cols + col));
  const across = Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => row * cols + col));
  return o.equal === 'none' ? [] : o.equal === 'pair' ? down : [...down, ...across];
};
/** Which cards of a grid cancel each other. A card nobody sees (null) cancels nothing. */
export function cancelled(o: O, grid: readonly (Card | null)[]): boolean[] {
  const gone = grid.map(() => false);
  for (const line of linesOf(o)) {
    for (const at of line) {
      const same = grid[at] === null ? [] : line.filter((other) => grid[other] !== null && kind(grid[other]!) === kind(grid[at]!));
      if (o.equal === 'pair' ? same.length > 1 : same.length === line.length) gone[at] = true;
    }
  }
  return gone;
}
/** What the cards that can be seen count together. */
export function points(o: O, grid: readonly (Card | null)[]): number {
  const gone = cancelled(o, grid);
  return sum(grid.map((card, at) => (card === null || gone[at] ? 0 : worth(o, card))));
}

/** Whole packs, so that at least half of the cards are left to draw. */
const packsFor = (o: O, seats: number): number => div(2 * sizeOf(o) * seats - 1, 52) + 1;
const cardsOf = (o: O, seats: number, rng: Rng): Card[] => pack(rng, { decks: packsFor(o, seats), jokers: o.jokers ? 2 : 0 });

function dealOut(at: State, ctx: PlayCtx): void {
  const { o, seats } = at;
  const size = sizeOf(o);
  const stock = cardsOf(o, seats, ctx.rng);
  const looks = o.start === 'look';
  at.no++;
  Object.assign(at, {
    phase: looks ? 'look' : 'open', turn: at.no % seats, turns: 0, taken: false, held: -1, out: -1, left: 0, end: null, ready: [], fresh: Array(seats).fill(-1),
    grids: Array.from({ length: seats }, () => stock.splice(-size)),
    up: Array.from({ length: seats }, () => Array(size).fill(false)),
    seen: Array.from({ length: seats }, () => Array.from({ length: size }, (_, k) => (looks && k >= size - colsOf(o) ? 1 : 0))),
    pile: [stock.pop()!], from: [-1], stock,
  });
  ctx.note('deal');
}

function legal(at: State, seat: number): Move[] {
  const { o } = at;
  const places = at.up[seat]!.map((_, k) => k);
  if (at.phase === 'count') return at.ready.includes(seat) ? [] : [{ go: true }, { go: 'all' }];
  if (at.phase === 'look') return at.ready.includes(seat) ? [] : [{ seen: true }];
  if (at.phase === 'open') return at.ready.includes(seat) ? [] : places.filter((k) => !at.up[seat]![k]).map((up) => ({ up }));
  if (seat !== at.turn) return [];
  if (at.phase === 'place') return [...places.map((swap) => ({ swap })), ...(at.taken ? [] : [{ throw: at.held }])];
  return [{ draw: true }, { take: 1 }, ...(o.start === 'look' && at.out < 0 ? [{ knock: true as const }] : [])];
}

function why(at: State, move: Move): Refusal {
  if (at.phase === 'draw' && (move.swap !== undefined || move.throw !== undefined)) return refuse('draw', 'Draw a card first, or take the top discard.');
  if (at.phase === 'draw' && move.knock) return refuse('knock', at.o.start === 'look' ? 'Someone has knocked before you.' : 'A hole ends when someone has every card face up.');
  if (at.phase === 'place' && move.throw !== undefined && at.taken) return refuse('taken', 'A card from the discards has to be used: choose a place for it.');
  if (at.phase === 'place' && (move.draw || move.take)) return refuse('place', 'You have a card in your hand. Choose a place for it.');
  if (at.phase === 'open' && move.up !== undefined) return refuse('up', 'That card is face up already.');
  return refuse('move', 'That is not a move you can make now.');
}
const only = (move: Move, one: Move): boolean => Object.keys(move).length === 1 && Object.entries(one).every(([name, value]) => (move as Record<string, unknown>)[name] === value);

type Tell = (kind: string, data?: unknown) => void;

/** A turn is over. The hole may be too: every card is turned up then, and counted. */
function onward(at: State, seat: number, tell: Tell): void {
  at.taken = false;
  at.held = -1;
  at.turns++;
  if (at.out >= 0) at.left--;
  else if (at.up[seat]!.every(Boolean)) {
    Object.assign(at, { out: seat, left: at.seats - 1 });
    tell('alert', { seat });
  }
  if (at.turns >= LONGEST * at.seats && at.out < 0) at.end = 'long';
  else if (at.out >= 0 && at.left === 0) at.end = at.o.start === 'look' ? 'knock' : 'open';
  if (!at.end) {
    at.turn = (seat + 1) % at.seats;
    at.phase = 'draw';
    return;
  }
  const won = at.grids.map((grid) => points(at.o, grid));
  at.up = at.up.map((row) => row.map(() => true));
  at.scores = at.scores.map((score, n) => score + won[n]!);
  at.sheet.push(won);
  at.phase = 'count';
  at.ready = [];
  tell('score', { points: won });
}

/** Does a legal move of a turn. The rules and the computer player's trials both use it. */
function put(at: State, seat: number, move: Move, rng: Rng, tell: Tell): void {
  const { o } = at;
  if (move.knock) {
    // This turn counts as over, and the others have one more each.
    Object.assign(at, { out: seat, left: at.seats });
    at.fresh[seat] = -1;
    tell('alert', { seat });
    return onward(at, seat, tell);
  }
  if (move.draw) {
    if (!at.stock.length) {
      const top = at.pile.pop()!, by = at.from.pop()!;
      at.stock = rng.shuffle(at.pile);
      Object.assign(at, { pile: [top], from: [by] });
      tell('shuffle');
    }
    at.held = at.stock.pop()!;
    at.phase = 'place';
    tell('draw', { seat });
    return;
  }
  if (move.take) {
    at.held = at.pile.pop()!;
    at.from.pop();
    at.taken = true;
    at.phase = 'place';
    tell('take', { seat, card: at.held });
    return;
  }
  const grid = at.grids[seat]!;
  if (move.swap === undefined) {
    at.pile.push(at.held);
    at.fresh[seat] = -1;
    tell('discard', { seat, card: at.held });
  } else {
    const k = move.swap;
    at.pile.push(grid[k]!);
    grid[k] = at.held;
    at.fresh[seat] = k;
    tell('place', { seat, at: k });
    if (o.start === 'look') at.seen[seat]![k] = at.taken ? 2 : 1;
    else {
      at.up[seat]![k] = true;
      if (cancelled(o, seenOf(at, seat))[k]) tell('pop', { seat });
    }
  }
  at.from.push(seat);
  onward(at, seat, tell);
}
/** A seat's cards as they lie. */
const seenOf = (at: State, seat: number): (Card | null)[] => at.grids[seat]!.map((card, k) => (at.up[seat]![k] ? card : null));

function viewOf(at: State, seat: number | null, ended = false): View {
  const { grids, seen, stock, held, ...open } = at;
  const knows = (of: number, k: number) => ended || at.up[of]![k] || seen[of]![k] === 2 || (of === seat && seen[of]![k] === 1);
  const known = grids.map((grid, of) => grid.map((card, k) => (knows(of, k) ? card : null)));
  const looking = at.phase === 'look' && seat !== null && !at.ready.includes(seat);
  return {
    ...open, known: seat === null ? [] : known, stock: stock.length,
    grids: grids.map((_, of) => (ended || (looking && of === seat) ? known[of]! : seenOf(at, of))),
    held: held < 0 ? -1 : ended || at.taken || seat === at.turn ? held : null,
  };
}

// ---------- the computer player ----------
//
// Points are in tenths here, so that whole numbers can hold an average, and a
// card is only its kind: 0 an ace to 12 a king, 13 a joker, -1 not known.

const kindsOf = (grid: readonly (Card | null)[]): number[] => grid.map((card) => (card === null ? -1 : kind(card)));

/** What a seat can tell of the cards. */
interface Mind {
  lines: number[][];
  /** How many equal cards a line needs, 0 for all of them. */
  need: number;
  /** What each kind counts. */
  value: number[];
  /** How many of each kind are not seen, and how many in all. */
  count: number[];
  all: number;
  /** What a card not seen counts on average. */
  mean: number;
}
function mindOf(o: O, seats: number, seen: readonly (Card | null)[]): Mind {
  const packs = packsFor(o, seats);
  const count = Array.from({ length: 14 }, (_, of) => (of < 13 ? 4 * packs : o.jokers ? 2 * packs : 0));
  for (const card of seen) if (card !== null && card >= 0) count[kind(card)]!--;
  const all = Math.max(1, sum(count));
  const value = count.map((_, of) => 10 * worth(o, of === 13 ? 52 : of));
  return { lines: linesOf(o), need: o.equal === 'pair' ? 2 : 0, value, count, all, mean: div(sum(count.map((many, of) => many * value[of]!)), all) };
}

/**
 * What a grid will count, as far as can be told: a card not known counts the
 * average, or less while there are turns left to change it; a high card counts
 * less while an equal one may still come to lie beside it.
 */
function cost(mind: Mind, grid: readonly number[], ending: boolean, hopes = !ending): number {
  const { lines, need, value, count, all } = mind;
  const unknown = ending ? mind.mean : div(mind.mean * 3, 4);
  let total = 0, gone = 0;
  for (const of of grid) total += of < 0 ? unknown : value[of]!;
  for (const line of lines) {
    // The kind that is nearest to filling this line, and what it would save.
    let hope = 0;
    for (const at of line) {
      const of = grid[at]!;
      if (of < 0) continue;
      let same = 0;
      for (const k of line) if (grid[k] === of) same++;
      const missing = (need || line.length) - same;
      if (missing <= 0) {
        // It may stand in another line too, and is taken off once.
        if (!((gone >> at) & 1)) total -= value[of]!;
        gone |= 1 << at;
      } else if (missing === 1 && hopes && value[of]! > 0) hope = Math.max(hope, div(same * value[of]! * Math.min(60, div(550 * count[of]!, all)), 100));
    }
    total -= hope;
  }
  return total;
}

/** What a seat knows of the table: enough to choose a move by rule of thumb. */
interface Look {
  at: Open;
  seat: number;
  grids: number[][];
  held: Card;
  mind: Mind;
  /** Plays each card for what it counts now: no thought of pairs to come, or of when to end the hole. */
  plain?: boolean;
  /** One of thousands of moves in trials: a rounder guess will do. */
  quick?: true;
}
/** How far ahead of the best of the others a seat is, if the hole ended with one more turn for them. */
function ahead({ at, seat, grids, mind }: Look, own: number): number {
  let best = Infinity;
  for (let n = 0; n < at.seats; n++) if (n !== seat) best = Math.min(best, cost(mind, grids[n]!, true) - 25);
  return best - own + (at.o.holes > 1 ? 5 : 0);
}

/** What a seat's own grid will count, as it sees that. */
const costOf = ({ at, seat, grids, mind, plain }: Look): number => cost(mind, grids[seat]!, at.out >= 0, at.out < 0 && !plain);
/** What each place would save for a card, and what comes of ending the hole there. */
function gainAt(look: Look, of: number, k: number, now: number): number {
  const { at, seat, mind, plain } = look;
  const grid = look.grids[seat]!, up = at.up[seat]!;
  const old = grid[k]!;
  grid[k] = of;
  let gain = now - costOf(look);
  // The last card up gives the others one turn more, and you none: only when that wins.
  if (!plain && at.o.start === 'open' && at.out < 0 && up.every((one, n) => one || n === k)) {
    const lead = ahead(look, cost(mind, grid, true));
    gain += lead >= 0 ? 30 + lead : 2 * lead - 20;
  }
  grid[k] = old;
  return gain;
}
/** The best use of a card: its place, or -1 to throw it, and what that saves. */
function useOf(look: Look, of: number, forced: boolean): { k: number; gain: number } {
  const grid = look.grids[look.seat]!;
  const now = costOf(look);
  let best = forced ? { k: 0, gain: -Infinity } : { k: -1, gain: 0 };
  for (let k = 0; k < grid.length; k++) {
    const gain = gainAt(look, of, k, now);
    if (gain > best.gain) best = { k, gain };
  }
  return best;
}
/** What a card from the stock would save, on average. */
function drawn(look: Look): number {
  const { count, all } = look.mind;
  let gains = 0;
  for (let of = 0; of < 14; of++) if (count[of]! > 0) gains += count[of]! * useOf(look, of, false).gain;
  return div(gains, all);
}
/** How much better a knock is than one more turn: over 0, knock. Nobody can see how the others stand, but each turn they had makes them better. */
function knocks({ at, seat, grids, mind }: Look): number {
  const theirs = Math.max(20, mind.mean * grids[seat]!.length - 30 * div(at.turns, at.seats));
  return div(theirs, 2) - 9 - cost(mind, grids[seat]!, true);
}
/** A move by rule of thumb, for a turn that has begun. */
function thumb(look: Look): Move {
  const { at, held } = look;
  if (at.phase === 'place') {
    const { k } = useOf(look, kind(held), at.taken);
    return k < 0 ? { throw: held } : { swap: k };
  }
  if (at.o.start === 'look' && at.out < 0 && knocks(look) > 0) return { knock: true };
  const taken = useOf(look, kind(at.pile.at(-1)!), true).gain;
  // In trials, about what a card from the stock saves in most tables.
  return taken > 0 && taken >= (look.quick ? 25 : drawn(look)) ? { take: 1 } : { draw: true };
}

/** The whole table as it may be: what this seat cannot see is dealt again. */
function guess(view: View, seat: number, rng: Rng): State {
  const { known, grids: _, stock: many, held, ...open } = view;
  const seen = new Set([...known.flat(), ...view.pile, held]);
  const unseen = cardsOf(view.o, view.seats, rng).filter((card) => !seen.has(card));
  const grids = known.map((grid) => grid.map((card) => card ?? unseen.pop()!));
  const mine = held ?? unseen.pop()!;
  return {
    ...copy(open), grids, held: mine, stock: unseen.slice(0, many),
    // What the others have seen of their own is not known. They play as if it were what lies open.
    seen: known.map((grid, of) => grid.map((card, k) => (card === null || view.up[of]![k] ? 0 : of === seat ? 1 : 2))),
  };
}

/** Tries the likeliest moves on the same tables, and plays each of them to the end of the hole. */
function weigh(view: View, seat: number, moves: Move[], steps: number, rng: Rng): Move {
  const { o } = view;
  const look = lookAt(view, seat);
  const now = costOf(look);
  const liking = (move: Move): number =>
    move.swap !== undefined ? gainAt(look, kind(view.held!), move.swap, now)
    : move.take ? useOf(look, kind(view.pile.at(-1)!), true).gain
    : move.draw ? drawn(look)
    : move.knock ? drawn(look) + knocks(look)
    : 0;
  let field = moves.map((move) => ({ move, like: liking(move), total: 0 })).sort((a, b) => b.like - a.like).slice(0, 4);
  if (field.length < 2) return field[0]!.move;
  const last = view.no + 1 >= o.holes;
  let left = steps, round = 0;
  while (left > 0) {
    round++;
    const deal = guess(view, seat, rng);
    for (const one of field) {
      const at: State = { ...deal, grids: deal.grids.map((grid) => [...grid]), up: deal.up.map((row) => [...row]), seen: deal.seen.map((row) => [...row]), pile: [...deal.pile], from: [...deal.from], stock: [...deal.stock], fresh: [...deal.fresh], scores: [...deal.scores], sheet: [] };
      put(at, seat, one.move, rng, quiet);
      let n = 0;
      for (; n < 24 * at.seats && !at.end; n++) put(at, at.turn, thumb({ at, seat: at.turn, grids: at.grids.map((grid, of) => grid.map((card, k) => (at.up[of]![k] || at.seen[of]![k] ? kind(card) : -1))), held: at.held, mind: look.mind, quick: true }), rng, quiet);
      const all = at.end ? at.scores : at.scores.map((score, of) => score + points(o, at.grids[of]!));
      const others = all.filter((_, of) => of !== seat);
      const best = Math.min(...others);
      // The margin, and in the last hole above all who wins.
      one.total += Math.max(-30, Math.min(30, div(sum(others), others.length) - all[seat]!)) + (last ? (all[seat]! < best ? 30 : all[seat]! === best ? 15 : 0) : 0);
      left -= n + 2;
    }
    if (round % 40 === 0 && field.length > 2) field = field.sort((a, b) => b.total - a.total).slice(0, -1);
  }
  // So few trials cannot tell two good moves apart: the rule of thumb has a say too.
  const worthOf = (one: (typeof field)[number]) => 10 * one.total + 2 * round * one.like;
  return field.reduce((a, b) => (worthOf(b) > worthOf(a) ? b : a)).move;
}
const quiet: Tell = () => {};

function lookAt(view: View, seat: number): Look {
  return { at: view, seat, grids: view.known.map(kindsOf), held: view.held ?? -1, mind: mindOf(view.o, view.seats, [...view.known.flat(), ...view.pile, view.held]) };
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check(o) {
    if (o.recall && o.start !== 'look') return 'Showing what you know is for Look once.';
    return null;
  },
  seats: [2, 6],
  setup(o, seats, ctx) {
    const at = { o, seats, no: -1, sides: Array.from({ length: seats }, (_, n) => n), scores: Array(seats).fill(0), sheet: [] } as unknown as State;
    dealOut(at, ctx);
    return at;
  },
  turn: (at) => (at.phase === 'draw' || at.phase === 'place' ? [at.turn] : at.sides.filter((seat) => !at.ready.includes(seat))),
  moves: legal,
  play(at, seat, move, ctx) {
    if (!move || typeof move !== 'object' || !legal(at, seat).some((one) => only(move, one))) return why(at, move ?? {});
    if (move.go) {
      at.ready.push(seat);
      if (move.go === 'all' || at.ready.length === at.seats) dealOut(at, ctx);
    } else if (move.seen || move.up !== undefined) {
      if (move.up !== undefined) {
        at.up[seat]![move.up] = true;
        ctx.note('flip', { seat, at: move.up });
        if (at.up[seat]!.filter(Boolean).length < 2) return;
      }
      at.ready.push(seat);
      if (at.ready.length === at.seats) at.phase = 'draw';
    } else put(at, seat, move, ctx.rng, ctx.note);
  },
  over(at) {
    if (at.phase !== 'count') return null;
    const result = playedTo(at, { hands: at.o.holes, low: true });
    const how = { open: 'All cards face up', knock: 'A knock ended the hole', long: 'The hole went on too long' }[at.end!];
    return result && {
      ...result,
      // All of them equal is a draw.
      winners: result.winners.length === at.seats ? [] : result.winners,
      reason: at.o.holes === 1 ? `${how}, and the fewest points win` : `${at.o.holes} holes played, and the fewest points win`,
    };
  },
  view: viewOf,
  bot(view, { seat, level, moves, rng }) {
    const able = moves!;
    if (view.phase === 'count') return { go: true };
    if (view.phase === 'open') {
      // One in each of two columns tells most about where a pair may come.
      const cols = colsOf(view.o);
      const wide = able.filter((move) => !view.up[seat]!.some((up, k) => up && k % cols === move.up! % cols));
      return rng.pick(level > 1 && wide.length ? wide : able);
    }
    if (able.length <= 1) return able[0] ?? null;
    const look = lookAt(view, seat);
    if (level === 1) {
      const grid = view.known[seat]!;
      if (view.phase === 'draw') return worth(view.o, view.pile.at(-1)!) <= 2 && !rng.chance(1, 4) ? { take: 1 } : able.find((move) => move.knock) && rng.chance(div(view.turns, view.seats), 14) ? { knock: true } : { draw: true };
      // Keeps low cards and throws high ones, with no thought of pairs or of the others.
      if (worth(view.o, view.held!) > 5 && !view.taken) return { throw: view.held! };
      const high = grid.flatMap((card, k) => (card !== null && worth(view.o, card) > worth(view.o, view.held!) + 2 ? [k] : []));
      const down = grid.flatMap((card, k) => (card === null ? [k] : []));
      const some = high.length && rng.chance(1, 2) ? high : down.length ? down : high;
      return some.length ? { swap: rng.pick(some) } : view.taken ? { swap: rng.below(grid.length) } : { throw: view.held! };
    }
    return level === 2 ? thumb({ ...look, plain: true }) : weigh(view, seat, able, 3500, rng);
  },
  pace: (at, seat) => (at.phase === 'count' ? 400 + seat * 60 : at.phase === 'look' ? 1200 + seat * 200 : at.phase === 'open' ? 500 + seat * 130 : at.phase === 'draw' ? 1000 : 1200),
  say(before, seat, move) {
    if (move.up !== undefined) return `turns up ${cardName(before.grids[seat]![move.up]!)}`;
    if (move.knock) return 'knocks';
    if (move.throw !== undefined) return `throws ${cardName(move.throw)}`;
    if (move.swap === undefined) return '';
    const old = cardName(before.grids[seat]![move.swap]!);
    return before.o.start === 'open' || before.taken ? `${cardName(before.held)} for ${old}` : `throws out ${old}`;
  },
  // A card once turned up cannot be forgotten.
  undo: 'never',
  hidden: true,
  redeal(at, seat, rng) {
    if (at.phase === 'count') {
      rng.shuffle(at.stock);
      return at;
    }
    const hides = (of: number, k: number) => !at.up[of]![k] && at.seen[of]![k] !== 2 && !(of === seat && at.seen[of]![k]);
    const secret = at.held >= 0 && !at.taken && seat !== at.turn;
    const unseen = rng.shuffle([...at.stock, ...at.grids.flatMap((grid, of) => grid.filter((_, k) => hides(of, k))), ...(secret ? [at.held] : [])]);
    at.grids = at.grids.map((grid, of) => grid.map((card, k) => (hides(of, k) ? unseen.pop()! : card)));
    if (secret) at.held = unseen.pop()!;
    at.stock = unseen;
    return at;
  },
});
