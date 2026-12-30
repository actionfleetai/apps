// The computer player of Thirty-One. Easy and Medium look at their own three
// cards. Hard deals out what it cannot see many times over, and plays each of
// its moves on from there, with everyone at the table playing as Medium does.
import { div, type BotAsk, type Card, type Rng } from '../../kit/rules/index.ts';
import { best, FULL, losses, packOf } from './law.ts';
import type { Move, View } from './rules.ts';

/** How many deals Hard looks at, and how many turns each it plays on. */
const DEALS = 60, ROUNDS = 6;

type Swap = Pick<Move, 'give' | 'get' | 'all' | 'pass'>;

const without = (hand: readonly Card[], card: Card): Card[] => hand.filter((one) => one !== card);
/** A good hand to knock with, in halves. The short pack has higher ones. */
const enough = (at: View): number => (at.o.pack === 'short' ? 50 : 46);

/** The three to keep of four. Those in `stay` cannot go. */
function keep(cards: readonly Card[], trio: boolean, stay: readonly Card[]): { points: number; hand: Card[] } {
  let top = { points: -1, hand: [] as Card[] };
  for (const card of cards) {
    if (stay.includes(card)) continue;
    const hand = without(cards, card), { points } = best(hand, trio);
    if (points > top.points) top = { points, hand };
  }
  return top;
}
function swapped(hand: readonly Card[], open: readonly Card[], way: Swap): Card[] {
  return way.all ? [...open] : way.give === undefined ? [...hand] : [...without(hand, way.give), way.get!];
}
/** The swap that makes most points at once, or a pass. */
function swapFor(hand: readonly Card[], open: readonly Card[], trio: boolean): Swap {
  let top: Swap = { pass: true }, most = best(hand, trio).points;
  for (const way of [...hand.flatMap((give) => open.map((get) => ({ give, get }))), { all: true as const }]) {
    const { points } = best(swapped(hand, open, way), trio);
    if (points > most) [top, most] = [way, points];
  }
  return top;
}

/** A table as it may be, all cards known. `open` is the top discard, or the three in the middle. */
interface Guess {
  hands: Card[][];
  stock: Card[];
  open: Card[];
  knocker: number;
  passes: number;
}
/** Deals what `seat` cannot see. The others have had turns to better their hands, and whoever knocked had a reason. */
function guess(at: View, seat: number, unseen: readonly Card[], rng: Rng): Guess {
  const stock = rng.shuffle([...unseen]), { knocker } = at.own, { trio } = at.o;
  const rounds = div(at.turns, at.counts.filter(Boolean).length) + 1;
  const hands = at.counts.map((count, one) => {
    if (one === seat) return [...at.hand];
    let hand = [...at.known[one]!];
    while (hand.length < count) hand.push(stock.pop()!);
    for (let n = one === knocker ? -4 : 0; n < rounds && hand.length && stock.length; n++) {
      if (one === knocker && best(hand, trio).points >= enough(at)) break;
      const all = [...hand, stock.pop()!];
      hand = keep(all, trio, at.known[one]!).hand;
      stock.unshift(all.find((card) => !hand.includes(card))!);
    }
    return hand;
  });
  return { hands, stock, open: at.pile.slice(at.o.middle ? -3 : -1), knocker, passes: at.own.passes };
}
/** One turn as Medium plays it. `move` comes first, if it is given. */
function turn(at: View, now: Guess, seat: number, move: Move | null): void {
  const { trio } = at.o, hand = now.hands[seat]!;
  if (move ? move.knock : now.knocker < 0 && best(hand, trio).points >= enough(at)) return void (now.knocker = seat);
  if (at.o.middle) {
    const way = move ?? swapFor(hand, now.open, trio);
    now.hands[seat] = swapped(hand, now.open, way);
    if (way.pass) now.passes++;
    else {
      now.passes = 0;
      now.open = way.all ? hand : [...without(now.open, way.get!), way.give!];
    }
    return;
  }
  let all = hand, stay: Card[] = [];
  if (hand.length < 4) {
    const top = now.open[0]!;
    const take = move ? move.take : keep([...hand, top], trio, [top]).points > best(hand, trio).points;
    if (take) stay = [top];
    all = [...hand, take ? top : now.stock.pop()!];
  }
  now.hands[seat] = move?.throw === undefined ? keep(all, trio, stay).hand : without(all, move.throw);
  now.open = [all.find((card) => !now.hands[seat]!.includes(card))!];
}

/** Plays the hand on from a move: how much better it goes for `seat` than for the others. */
function trial(at: View, now: Guess, seat: number, move: Move): number {
  const left = at.counts.flatMap((count, one) => (count ? [one] : []));
  let on = left.indexOf(seat), first: Move | null = move;
  for (let n = left.length * ROUNDS; n > 0 && (at.o.middle || now.stock.length); n--) {
    const one = left[on]!;
    turn(at, now, one, first);
    first = null;
    if (best(now.hands[one]!, at.o.trio).points === FULL) break;
    on = (on + 1) % left.length;
    if (left[on] === now.knocker) break;
    if (now.passes >= left.length && now.knocker < 0) {
      if (now.stock.length < 3) break;
      now.open = now.stock.splice(-3);
      now.passes = 0;
    }
  }
  const lost = losses(at, now.hands, now.knocker);
  return lost.reduce((sum, much) => sum + much, 0) - left.length * lost[seat]!;
}
function hard(at: View, seat: number, moves: Move[], rng: Rng): Move {
  const seen = new Set([...at.hand, ...at.known.flat(), ...at.pile]);
  const unseen = packOf(at.o).filter((card) => !seen.has(card));
  // Of many swaps, only those that count most at once.
  let some = moves;
  if (moves.length > 6) {
    const open = at.pile.slice(-3), worth = (way: Swap) => best(swapped(at.hand, open, way), at.o.trio).points;
    const isSwap = (move: Move) => !move.pass && !move.knock;
    some = [...moves.filter((move) => !isSwap(move)), ...moves.filter(isSwap).sort((a, b) => worth(b) - worth(a)).slice(0, 4)];
  }
  const sums = some.map(() => 0);
  for (let n = 0; n < DEALS; n++) {
    const now = guess(at, seat, unseen, rng);
    some.forEach((move, k) => (sums[k]! += trial(at, { ...now, hands: [...now.hands], stock: [...now.stock] }, seat, move)));
  }
  return some[sums.indexOf(Math.max(...sums))]!;
}

export function think(at: View, { seat, level, moves, rng }: BotAsk<any, Move>): Move {
  const { trio } = at.o, { hand } = at;
  if (moves!.length === 1) return moves![0]!;
  if (level === 3) return hard(at, seat, moves!, rng);
  const { points } = best(hand, trio);
  if (moves!.some((move) => move.knock) && (points >= (level === 2 ? enough(at) : 56) || (level === 1 && points >= 38 && rng.chance(1, 8)))) return { knock: true };
  if (at.phase === 'swap') return level === 1 && rng.chance(1, 4) ? rng.pick(moves!.filter((move) => !move.knock)) : swapFor(hand, at.pile.slice(-3), trio);
  if (at.phase === 'draw') {
    const top = at.pile.at(-1)!;
    return keep([...hand, top], trio, [top]).points > points && (level === 2 || rng.chance(2, 3)) ? { take: 1 } : { draw: true };
  }
  if (level === 1 && rng.chance(1, 5)) return rng.pick(moves!);
  const kept = keep(hand, trio, [at.took]).hand;
  return { throw: hand.find((card) => !kept.includes(card))! };
}
