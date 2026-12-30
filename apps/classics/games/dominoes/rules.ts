// Dominoes: match an open end of the line, and be first to run out of tiles.
// Block, Draw and All Fives differ only in options: what to do when nothing
// fits, whether the ends score, and whether the first double makes a cross.
import {
  bestMove, choice, defineGame, div, flag, refuse, take,
  type Refusal, type Rng, type TwoSided, type Values,
} from '../../kit/rules/index.ts';
import { count, countWith, empty, ENDS, five, has, high, isDouble, lay, low, pips, tileName, type Line, type Tile } from './tiles.ts';

const options = {
  draw: choice('When nothing fits', [['until', 'Draw until it fits'], ['one', 'Draw one'], ['none', 'Pass']], 'until', 'Tiles that were not dealt lie face down to be drawn, or stay out of the hand.'),
  fives: flag('Count in fives', false, 'Score when the open ends add up to a multiple of five.'),
  cross: flag('First double crosses', false, 'Once both its sides are taken, tiles go above and below it too.'),
  set: choice('Set', [[6, 'Double six'], [9, 'Double nine']], 6, '28 tiles, or 55.'),
  each: choice('Tiles each', [[0, 'By seats'], [5, '5'], [6, '6'], [7, '7'], [9, '9']], 0, 'By seats: seven for two players or for partners, five for three or four. Double nine deals more.'),
  partners: flag('Partners', false, 'Four players, two against two. Partners sit opposite and score together.'),
  points: choice('Play to', [[0, 'One hand'], [50, '50'], [100, '100'], [150, '150'], [250, '250']], 0, 'Whoever wins a hand scores the pips left in the others’ hands.'),
  first: choice('Who starts', [['double', 'Highest double'], ['every', 'Highest double, every hand'], ['lot', 'By lot']], 'double', 'After the first hand its winner starts, unless the highest double always does.'),
  leave: choice('Last tiles', [[0, 'All can be drawn'], [2, 'Two stay hidden']], 0, 'Some never draw the last two, so that nobody knows every tile.'),
};
export type O = Values<typeof options>;

/** Exactly one of: a tile and the end it goes to; draw; pass; deal the next hand. */
export interface Move {
  tile?: Tile;
  end?: number;
  draw?: true;
  pass?: true;
  deal?: true;
}
/** What a seat did last, when it was not playing a tile at once. */
export type Did = { act: 'draw' | 'pass'; n: number } | null;
/** How a hand ended. */
export interface End {
  how: 'out' | 'stuck';
  /** Empty when the fewest pips were shared, and nobody scored. */
  winners: number[];
  /** By seat: the pips left, and the points won with them. */
  left: number[];
  won: number[];
}
/** What everyone at the table can see. */
interface Open {
  o: O;
  seats: number;
  line: Line;
  turn: number;
  /** The tile that must be played first, or -1. */
  opener: Tile;
  /** Tiles drawn this turn. */
  drawn: number;
  did: Did[];
  /** By seat, the halves it had none of when it last could not play, one bit each. */
  dry: number[];
  /** Which hand this is, from 0. */
  no: number;
  /** The seat that started it; once it is over, the one that starts the next. */
  lead: number;
  scores: number[];
  end: End | null;
}
export interface State extends Open {
  hands: Tile[][];
  /** Face down. Its end is drawn first. */
  stock: Tile[];
}
export interface View extends Open {
  hand: Tile[];
  counts: number[];
  stock: number;
  /** Every hand, once this one is over. */
  hands: Tile[][] | null;
}

const sum = (list: number[]): number => list.reduce((all, one) => all + one, 0);
/** The side a seat is on: itself, unless there are partners. */
const sideOf = (at: Pick<Open, 'o'>, seat: number): number => (at.o.partners ? seat % 2 : seat);
const all = (set: number): Tile[] => Array.from({ length: set + 1 }, (_, a) => Array.from({ length: set + 1 - a }, (_, k) => a * 10 + a + k)).flat();
const eachOf = (o: O, seats: number): number => o.each || (o.set === 9 ? (o.partners ? 10 : seats === 2 ? 9 : 7) : seats === 2 || o.partners ? 7 : 5);

const fitting = (line: Line, hand: Tile[]): boolean => hand.some((tile) => ENDS.some((end) => line.ends[end]! >= 0 && has(tile, line.ends[end]!)));
/** Whether any tile is left that may be drawn. */
const stocked = (at: State): boolean => at.o.draw !== 'none' && at.stock.length > at.o.leave;

function legal(at: State): Move[] {
  if (at.end) return [{ deal: true }];
  const hand = at.hands[at.turn]!;
  const { line, opener } = at;
  if (!line.laid.length) return (opener >= 0 ? [opener] : hand).map((tile) => ({ tile, end: 0 }));
  const moves: Move[] = [];
  for (const tile of hand) for (const end of ENDS) if (line.ends[end]! >= 0 && has(tile, line.ends[end]!)) moves.push({ tile, end });
  if (moves.length) return moves;
  return stocked(at) && !(at.o.draw === 'one' && at.drawn) ? [{ draw: true }] : [{ pass: true }];
}

function why(at: State, move: Move): Refusal {
  if (at.end) return refuse('over', 'This hand is over. Deal the next one.');
  // Two may tap Deal at once: whoever is second only came late, and the page says nothing of that.
  if (move.deal) return refuse('stale', 'The next hand is dealt already, or this one is not over.');
  if (move.tile === undefined) return refuse('move', move.draw ? (legal(at)[0]!.pass ? 'There is no tile that you may draw.' : 'You can only draw when nothing fits.') : move.pass ? 'You cannot pass now.' : 'That is not a move.');
  if (!at.hands[at.turn]!.includes(move.tile)) return refuse('tile', 'That tile is not in your hand.');
  if (!at.line.laid.length && at.opener >= 0) return refuse('first', `The ${tileName(at.opener)} starts this hand.`);
  return refuse('fit', 'That tile does not match that end.');
}

/** A new hand: shuffled and dealt, and whoever starts it is found. */
function dealOut(at: State, rng: Rng): void {
  const { o, seats } = at;
  const tiles = rng.shuffle(all(o.set));
  at.hands = Array.from({ length: seats }, () => tiles.splice(-eachOf(o, seats)).sort((a, b) => low(a) - low(b) || high(a) - high(b)));
  at.stock = tiles;
  Object.assign(at, { line: empty(), turn: at.lead, opener: -1, drawn: 0, end: null, did: Array(seats).fill(null), dry: Array(seats).fill(0) });
  if (o.first === 'every' || (o.first === 'double' && at.no === 0)) {
    // Without a double in any hand, the heaviest tile starts.
    const rank = (tile: Tile) => (isDouble(tile) ? 1000 : 0) + pips(tile) * 10 + high(tile);
    at.opener = at.hands.flat().reduce((best, tile) => (rank(tile) > rank(best) ? tile : best));
    at.turn = at.lead = at.hands.findIndex((hand) => hand.includes(at.opener));
  }
}

function score(at: State, seat: number, points: number): void {
  const side = sideOf(at, seat);
  at.scores = at.scores.map((one, n) => (sideOf(at, n) === side ? one + points : one));
}

function finish(at: State, how: End['how'], seat: number): void {
  const left = at.hands.map((hand) => sum(hand.map(pips)));
  const sides = [...new Set(left.map((_, n) => sideOf(at, n)))];
  const held = sides.map((side) => sum(left.filter((_, n) => sideOf(at, n) === side)));
  const least = Math.min(...held);
  const side = how === 'out' ? sideOf(at, seat) : held.filter((one) => one === least).length > 1 ? -1 : held.indexOf(least);
  // Out: the pips of the other sides. Stuck: the same, less one's own.
  let points = side < 0 ? 0 : sum(held) - held[side]! - (how === 'out' ? 0 : held[side]!);
  if (at.o.fives) points = div(points + 2, 5) * 5;
  const winners = left.flatMap((_, n) => (sideOf(at, n) === side ? [n] : []));
  if (side >= 0) score(at, winners[0]!, points);
  at.lead = how === 'out' ? seat : winners.length ? winners.reduce((best, n) => (left[n]! < left[best]! ? n : best)) : (at.lead + 1) % at.seats;
  at.end = { how, winners, left, won: left.map((_, n) => (winners.includes(n) ? points : 0)) };
}

type Tell = (kind: string, data?: unknown) => void;

/** The seat to move has nothing that fits: everyone now knows what it lacks. */
function lacks(at: State): void {
  const seat = at.turn;
  let bits = 0;
  for (const half of at.line.ends) if (half >= 0) bits |= 1 << half;
  // A tile just drawn does not fit now, but may have what the hand lacked before.
  at.dry[seat] = at.drawn ? bits : at.dry[seat]! | bits;
}

/** Plays a legal move. The rules and the computer player's trials both use it. */
function put(at: State, move: Move, tell: Tell): void {
  const { o, turn: seat } = at;
  if (move.tile === undefined) {
    lacks(at);
    if (move.draw) {
      at.hands[seat]!.push(at.stock.pop()!);
      at.drawn++;
      at.did[seat] = { act: 'draw', n: at.drawn };
      tell('draw', { seat });
      if (!stocked(at) && !at.hands.some((hand) => fitting(at.line, hand))) finish(at, 'stuck', -1);
    } else {
      at.did[seat] = { act: 'pass', n: at.drawn };
      tell('pass', { seat });
      at.turn = (seat + 1) % at.seats;
      at.drawn = 0;
    }
    return;
  }
  const hand = at.hands[seat]!;
  take(hand, move.tile);
  lay(at.line, move.tile, move.end!, o.cross);
  if (!at.drawn) at.did[seat] = null;
  tell('place', { seat, tile: move.tile });
  if (o.fives) {
    const points = five(count(at.line));
    if (points) {
      score(at, seat, points);
      tell('coin', { seat, points });
    }
  }
  if (!hand.length) return finish(at, 'out', seat);
  // When nobody can ever play again there is no need to pass all round.
  if (!stocked(at) && !at.hands.some((one) => fitting(at.line, one))) return finish(at, 'stuck', -1);
  at.turn = (seat + 1) % at.seats;
  at.drawn = 0;
}

// ---------- the computer player ----------

/** How good a tile is to play, by rule of thumb: get rid of pips and doubles, keep many different halves, take points. */
function liking(at: State, hand: Tile[], move: Move): number {
  if (move.tile === undefined) return 0;
  const { line, o } = at;
  const rest = hand.filter((tile) => tile !== move.tile);
  const kept = new Set(rest.flatMap((tile) => [low(tile), high(tile)])).size;
  // What the ends will take, and how many tiles are left to go on with.
  const out = line.laid.length ? (low(move.tile) === line.ends[move.end!] ? high(move.tile) : low(move.tile)) : -1;
  const ends = line.ends.map((half, end) => (end === move.end || out < 0 ? out : half));
  const next = rest.filter((tile) => (out < 0 ? has(tile, low(move.tile!)) || has(tile, high(move.tile!)) : ends.some((half) => half >= 0 && has(tile, half)))).length;
  const after = (at.turn + 1) % at.seats;
  const shut = ends.filter((half) => half >= 0 && (at.dry[after]! >> half) & 1).length;
  const points = o.fives ? five(countWith(line, move.tile, move.end!, o.cross)) : 0;
  return pips(move.tile) + (isDouble(move.tile) ? 5 : 0) + kept * 2 + next * 4 + shut * 4 + points * 4;
}
function thumb(at: State, moves: Move[], rng: Rng, noise: number): Move {
  if (moves.length < 2) return moves[0]!;
  let best = moves[0]!, most = -Infinity;
  for (const move of moves) {
    const much = liking(at, at.hands[at.turn]!, move) + rng.below(noise);
    if (much > most) [best, most] = [move, much];
  }
  return best;
}
const clone = (at: State): State => ({
  ...at, line: { laid: [...at.line.laid], ends: [...at.line.ends], cross: at.line.cross }, hands: at.hands.map((hand) => [...hand]), stock: [...at.stock],
  did: [...at.did], dry: [...at.dry],
});

/** The whole table as it may be, from what one seat sees: the tiles it cannot see are dealt anew. */
function guess(view: View, seat: number, rng: Rng): State {
  const seen = new Set([...view.hand, ...view.line.laid.map((one) => one.tile)]);
  const unseen = rng.shuffle(all(view.o.set).filter((tile) => !seen.has(tile)));
  const hands = view.counts.map((_, n) => (n === seat ? [...view.hand] : []));
  // Everyone was told who holds the tile that must start.
  if (!view.line.laid.length && take(unseen, view.opener)) hands[view.turn]!.push(view.opener);
  const others = hands.map((_, n) => n).filter((n) => n !== seat);
  for (const n of others) {
    // Someone who could not play had none of those halves; only the tile drawn a moment ago may have.
    const dry = view.dry[n]!, known = view.counts[n]! - (n === view.turn && view.drawn ? 1 : 0);
    for (let k = unseen.length - 1; dry && k >= 0 && hands[n]!.length < known; k--) {
      const tile = unseen[k]!;
      if (!(((dry >> low(tile)) | (dry >> high(tile))) & 1)) hands[n]!.push(...unseen.splice(k, 1));
    }
  }
  for (const n of others) while (hands[n]!.length < view.counts[n]!) hands[n]!.push(unseen.pop()!);
  return clone({ ...view, hands, stock: unseen });
}
const quiet: Tell = () => {};
/** How far ahead of the best other side a seat is, for this hand. */
function margin(at: State, seat: number, before: number[]): number {
  const side = sideOf(at, seat);
  const gain = at.scores.map((one, n) => one - before[n]!);
  const others = gain.filter((_, n) => sideOf(at, n) !== side);
  // For a single hand, winning it matters more than by how much.
  const won = at.o.points || at.o.fives || !at.end ? 0 : at.end.winners.includes(seat) ? 60 : at.end.winners.length ? -60 : 0;
  return gain[seat]! - Math.max(...others) + won;
}

/** Tries each move on the same tables, dealt as they may be, and plays each out by rule of thumb. */
function weigh(view: View, seat: number, moves: Move[], steps: number, rng: Rng): Move {
  const first = guess(view, seat, rng);
  let field = moves.map((move) => ({ move, total: 0, liking: liking(first, view.hand, move) })).sort((a, b) => b.liking - a.liking).slice(0, 8);
  const best = () => field.sort((a, b) => b.total - a.total || b.liking - a.liking);
  let left = steps, round = 0;
  while (field.length > 1 && left > 0) {
    round++;
    const deal = guess(view, seat, rng);
    for (const one of field) {
      const at = clone(deal);
      put(at, one.move, quiet);
      for (; !at.end; left--) put(at, thumb(at, legal(at), rng, 5), quiet);
      one.total += margin(at, seat, view.scores);
      left -= 3;
    }
    // The weakest drops out, to look longer at the others.
    if (round % 25 === 0 && field.length > 2) field = best().slice(0, -1);
  }
  return best()[0]!.move;
}

/** Two players and nothing left to draw: every tile is known, and can be played out to the end. */
const ending = (before: number[]): TwoSided<State, Move> => ({
  moves: (at) => (at.end ? [] : legal(at).sort((a, b) => liking(at, at.hands[at.turn]!, b) - liking(at, at.hands[at.turn]!, a))),
  play(at, move) {
    const next = clone(at);
    put(next, move, quiet);
    // `finish` leaves the turn where it was; the search takes turns.
    if (next.end) next.turn = 1 - at.turn;
    return next;
  },
  over: (at) => !!at.end,
  worth: (at) => margin(at, at.turn, before),
});

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check(o) {
    const most = o.partners ? 4 : 2;
    return most * eachOf(o, most) > (o.set === 9 ? 55 : 28) ? 'There are not enough tiles for that many each.' : null;
  },
  // As many as there are tiles for.
  seats: (o) => (o.partners ? [4, 4] : [2, Math.min(4, div(o.set === 9 ? 55 : 28, eachOf(o, 4)))]),
  sides: (o, seats) => Array.from({ length: seats }, (_, seat) => (o.partners ? seat % 2 : seat)),
  setup(o, seats, ctx) {
    const at = { o, seats, no: 0, lead: ctx.rng.below(seats), scores: Array(seats).fill(0) } as unknown as State;
    dealOut(at, ctx.rng);
    ctx.note('deal');
    return at;
  },
  // Once a hand is over, anyone may deal the next.
  turn: (at) => (at.end ? at.hands.map((_, seat) => seat) : [at.turn]),
  moves: (at) => legal(at),
  play(at, _seat, move, ctx) {
    if (!legal(at).some((one) => one.tile === move.tile && one.end === move.end && one.draw === move.draw && one.pass === move.pass && one.deal === move.deal)) return why(at, move);
    if (move.deal) {
      at.no++;
      dealOut(at, ctx.rng);
      ctx.note('deal');
      return;
    }
    put(at, move, ctx.note);
    if (at.end) ctx.note(at.end.how === 'out' ? 'score' : 'thud');
  },
  over(at) {
    if (!at.end) return null;
    const { how, winners } = at.end;
    const best = Math.max(...at.scores);
    const top = at.scores.flatMap((one, seat) => (one === best ? [seat] : []));
    // Partners share a score. Any other tie at the top is one.
    const tied = new Set(top.map((seat) => sideOf(at, seat))).size > 1;
    if (at.o.points) return best >= at.o.points && !tied ? { winners: top, reason: `Played to ${at.o.points} points`, scores: at.scores } : null;
    if (at.o.fives) return { winners: top.length === at.seats ? [] : top, reason: how === 'out' ? 'All tiles played, and the most points win' : 'Nobody could play, and the most points win', scores: at.scores };
    return { winners, reason: how === 'out' ? 'All tiles played' : winners.length ? 'Nobody could play, and the fewest pips win' : 'Nobody could play, and the fewest pips are shared' };
  },
  view(at, seat) {
    const { hands, stock, ...open } = at;
    return { ...open, hand: seat === null ? [] : hands[seat]!, counts: hands.map((hand) => hand.length), stock: stock.length, hands: at.end ? hands : null };
  },
  bot(view, { seat, level, rng, moves }) {
    const able = moves!;
    if (able.length <= 1) return able[0] ?? null;
    if (level === 1) return rng.pick(able);
    const at = guess(view, seat, rng);
    if (level === 2) return thumb(at, able, rng, 9);
    // The opponent's tiles are all that is left, when none are hidden.
    if (view.seats === 2 && !view.stock) return bestMove(ending(view.scores), at, { nodes: 5000, depth: 24 }, rng);
    return weigh(view, seat, able, 14000, rng);
  },
  pace: (at) => (at.end ? 9000 : at.drawn ? 750 : 1150),
  say(before, seat, move) {
    if (move.deal) return 'Deals again';
    if (move.draw) return 'Draws';
    if (move.pass) return 'Passes';
    const points = before.o.fives ? five(countWith(before.line, move.tile!, move.end!, before.o.cross)) : 0;
    return tileName(move.tile!) + (points ? ` +${points}` : '');
  },
  redeal(at, seat, rng) {
    if (at.end) return { ...at, stock: rng.shuffle(at.stock) };
    const { hands, stock } = guess(game.view!(at, seat), seat, rng);
    return { ...at, hands, stock };
  },
  undo: 'solo',
  hidden: true,
});
