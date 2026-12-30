// The computer player. It works out what each move is worth, for whichever
// options are played, from how often each card comes up in a full pack: that is
// what is known as basic strategy, and what the hint teaches. It sees no more
// than anyone at the table, and does not count the cards that have gone.
import { div, type Rng } from '../../kit/rules/index.ts';
import { START, STAKES, dealerDraws, free, isDone, isNatural, isTrick, mayDouble, mayStand, pip, plus, sumOf, total, type O, type Sum } from './hand.ts';
import type { Act, Move, View } from './rules.ts';

/** Of thirteen cards, how many count so much. */
const WEIGHT = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 4];
const VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const NONE: Sum = { hard: 0, ace: false, size: 0 };
/** One stake, in the numbers used here. */
const ONE = 10_000;
const OVER = 5, TRICK = 6;

/** How the dealer ends, in millionths: 17 to 21, over, five cards. `up` is the card that shows, or 0 for none. */
function dealerEnds(o: O, up: number): number[] {
  const ends = Array<number>(7).fill(0);
  const go = (often: number, sum: Sum): void => {
    if (!often) return;
    if (sum.size < 2 || (sum.hard <= 21 && dealerDraws(o, sum))) {
      // The dealer has looked: it is not a natural.
      for (const value of VALUES) if (sum.size !== 1 || total(plus(sum, value)) !== 21) go(div(often * WEIGHT[value]!, 13), plus(sum, value));
    } else ends[sum.hard > 21 ? OVER : isTrick(o, sum) ? TRICK : total(sum) - 17]! += often;
  };
  go(1_000_000_000_000, up ? plus(NONE, up) : NONE);
  const per = div(ends.reduce((all, one) => all + one, 0), 1_000_000);
  return ends.map((one) => div(one, per));
}

/** What a hand is worth: `most` is how many stakes its player can put on it. */
class Odds {
  private o: O;
  private ends: number[];
  private known = new Map<string, number>();
  constructor(o: O, up: number) {
    this.o = o;
    this.ends = dealerEnds(o, up);
  }
  /** Standing with it, for one stake. */
  stands(sum: Sum): number {
    const trick = isTrick(this.o, sum), mine = total(sum);
    if (mine > 21) return -ONE;
    const tie = this.o.tie === 'dealer' ? -1 : 0;
    let all = 0;
    this.ends.forEach((often, end) => {
      const theirs = end === TRICK ? 100 : end === OVER ? 0 : end + 17;
      const own = trick ? 100 : mine;
      all += often * (own > theirs ? (trick ? 2 : 1) : own === theirs ? tie : -1);
    });
    return div(all, 100);
  }
  /** After one more card, with `stakes` on the hand. `last`: no more may follow. */
  card(sum: Sum, stakes: number, hit: boolean, most: number, last: boolean): number {
    let all = 0;
    for (const value of VALUES) {
      const next = plus(sum, value);
      all += WEIGHT[value]! * (last || isDone(this.o, next) ? stakes * this.stands(next) : this.best(next, stakes, hit, most));
    }
    return div(all, 13);
  }
  double(sum: Sum, stakes: number, most: number): number {
    return this.card(sum, stakes + 1, false, most, this.o.double !== 'buy');
  }
  best(sum: Sum, stakes: number, hit: boolean, most: number): number {
    const key = `${sum.hard},${sum.ace},${Math.min(5, sum.size)},${stakes},${hit},${most}`;
    let worth = this.known.get(key);
    if (worth === undefined) {
      worth = this.card(sum, stakes, true, most, false);
      if (mayStand(this.o, sum)) worth = Math.max(worth, stakes * this.stands(sum));
      if (stakes < most && mayDouble(this.o, sum, hit)) worth = Math.max(worth, this.double(sum, stakes, most));
      this.known.set(key, worth);
    }
    return worth;
  }
}

/** The moves for the hand being played, the best first, with what each is worth. */
export function weigh(view: View, seat: number, moves: Move[]): { move: Move; worth: number }[] {
  const { o } = view;
  const player = view.seats[seat]!;
  const { cards, stake, base, hit } = player.hands[view.hand]!;
  const sum = sumOf(cards);
  const stakes = base ? div(stake, base) : 1;
  const most = base ? stakes + Math.min(3, div(free(player), base)) : 1;
  const odds = new Odds(o, view.dealer[0] === null || view.dealer[0] === undefined ? 0 : pip(view.dealer[0]));
  const worth = (act: Act): number => {
    if (act === 'stand') return stakes * odds.stands(sum);
    if (act === 'hit') return odds.card(sum, stakes, true, most, false);
    if (act === 'double') return odds.double(sum, stakes, most);
    const one = plus(NONE, pip(cards[0]!));
    return 2 * odds.card(one, stakes, false, stakes + div(most - stakes, 2), one.ace);
  };
  return moves.map((move) => ({ move, worth: worth(move.act!) })).sort((a, b) => b.worth - a.worth);
}

/** Small stakes lose least to the dealer; larger ones are for catching up. */
function stakeFor(view: View, seat: number, able: number[]): number {
  const others = view.seats.filter((_, n) => n !== seat).map((one) => one.score);
  const behind = Math.max(START, ...others) - view.seats[seat]!.score;
  const left = view.o.hands - view.no;
  // About half the hands left will be won.
  return able.find((stake) => stake * div(left + 1, 2) > behind) ?? able.at(-1)!;
}

export function choose(view: View, seat: number, level: number, moves: Move[], rng: Rng): Move {
  if (moves.length === 1) return moves[0]!;
  if (view.phase === 'stake') {
    const able = STAKES.filter((stake) => moves.some((move) => move.stake === stake));
    return { stake: level === 1 ? rng.pick(able) : level === 2 ? able[Math.min(able.length - 1, rng.pick([0, 1, 1, 2]))]! : stakeFor(view, seat, able) };
  }
  // A ten comes less than once in three cards, and insurance pays two to one.
  if (view.phase === 'insure') return { insure: level === 1 ? rng.chance(1, 2) : level === 2 && isNatural(view.seats[seat]!.hands[0]!.cards) };
  if (level === 1) {
    if (rng.chance(1, 5)) return rng.pick(moves);
    const want: Act = total(sumOf(view.seats[seat]!.hands[view.hand]!.cards)) >= 15 ? 'stand' : 'hit';
    return moves.find((move) => move.act === want) ?? moves[0]!;
  }
  const field = weigh(view, seat, moves);
  // A player of some experience gets the close ones wrong.
  if (level === 2 && field[0]!.worth - field[1]!.worth < ONE / 6 && rng.chance(1, 3)) return field[1]!.move;
  return field[0]!.move;
}
