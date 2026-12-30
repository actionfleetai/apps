// The computer player. It lays away what leaves the best hand on average over
// every starter, with what its cards are worth in the crib; and it plays to 31
// by looking ahead at hands the others may have.
import { byRank, fits, put, tally, total, worth, type Pegging } from './count.ts';
import { div, rank, type Card, type Rng } from '../../kit/rules/index.ts';
import type { Move, View } from './rules.ts';

// What cards laid away bring in the crib on average, in hundredths of a point, by
// rank: from 70,000 deals in which both laid away with these same tables. A line
// for the higher of two, ace to king, and in it the lower. The dealer's own crib
// first, and then what a card given to somebody else's brings them.
const OWN = [
  524,
  421, 563,
  444, 699, 592,
  542, 449, 482, 567,
  546, 544, 602, 640, 876,
  375, 379, 369, 375, 655, 565,
  372, 379, 370, 369, 597, 482, 581,
  369, 358, 388, 382, 544, 461, 643, 534,
  335, 362, 370, 370, 541, 507, 393, 462, 506,
  339, 347, 364, 356, 659, 307, 305, 373, 410, 463,
  367, 379, 383, 382, 691, 332, 338, 333, 387, 439, 530,
  337, 355, 362, 356, 659, 303, 312, 315, 295, 331, 473, 464,
  340, 350, 364, 358, 657, 305, 314, 314, 302, 280, 393, 342, 454,
];
const THEIRS = [
  601,
  494, 630,
  505, 720, 665,
  570, 528, 596, 646,
  605, 615, 674, 721, 934,
  488, 500, 477, 534, 745, 699,
  483, 500, 504, 477, 692, 643, 703,
  481, 491, 494, 491, 625, 577, 762, 657,
  462, 473, 470, 470, 613, 623, 525, 575, 635,
  444, 459, 467, 452, 740, 439, 437, 493, 541, 609,
  474, 487, 491, 478, 770, 464, 466, 460, 498, 557, 662,
  438, 452, 454, 444, 732, 423, 432, 427, 410, 467, 551, 588,
  430, 444, 448, 432, 722, 421, 426, 425, 412, 396, 486, 455, 556,
];
/** The same for the one card that each of three lays away. */
const OWN_ONE = [412, 423, 436, 436, 661, 412, 407, 415, 409, 395, 449, 405, 404];
const THEIRS_ONE = [430, 456, 471, 459, 676, 448, 446, 445, 432, 426, 476, 438, 423];


const PACK = Array.from({ length: 52 }, (_, card) => card);
/** What it is worth to lay these away: less than nothing in another's crib. */
function cribWorth(laid: readonly Card[], own: boolean): number {
  const [low, high] = byRank(laid).map(rank) as [number, number?];
  if (high === undefined) return own ? OWN_ONE[low]! : -THEIRS_ONE[low]!;
  return (own ? 1 : -1) * (own ? OWN : THEIRS)[div(high * (high + 1), 2) + low]!;
}

function layAway(view: View, seat: number, level: number, moves: Move[], rng: Rng): Move {
  const own = view.dealer === seat;
  // Hard tries every starter, Medium six of them, and Easy one, without a thought for the crib.
  const starters = rng.shuffle(PACK.filter((card) => !view.hand.includes(card))).slice(0, [1, 6, 52][level - 1]);
  let best = moves[0]!, most = -Infinity;
  for (const move of moves) {
    const keep = view.hand.filter((card) => !move.lay!.includes(card));
    const hand = div(100 * starters.reduce((sum, starter) => sum + total(tally(keep, starter)), 0), starters.length);
    const good = hand + (level > 1 ? cribWorth(move.lay!, own) : 0);
    if (good > most) [best, most] = [move, good];
  }
  return best;
}

/** How well a seat does with these points, by seat: its own against those of the others. */
const share = (points: number[], seat: number): number => points.length * points[seat]! - points.reduce((sum, one) => sum + one, 0);

/** What the play brings every seat, so many cards ahead, if each plays for itself. */
function ahead(at: Pegging, depth: number, spend: () => boolean): number[] {
  let best = at.left.map(() => 0);
  if (at.turn < 0 || !depth || !spend()) return best;
  let most = -Infinity;
  const tried: number[] = [];
  for (const card of at.left[at.turn]!) {
    if (!fits(at, card) || tried.includes(rank(card))) continue;
    tried.push(rank(card));
    const { next, points } = after(at, card);
    const all = ahead(next, depth - 1, spend);
    all[at.turn]! += points;
    const much = share(all, at.turn);
    if (much > most) [best, most] = [all, much];
  }
  return best;
}
function after(at: Pegging, card: Card): { next: Pegging; points: number } {
  const next = { ...at, left: [...at.left], run: [...at.run], gone: [...at.gone] };
  return { next, points: total(put(next, card).lines) };
}

function playOut(view: View, seat: number, level: number, moves: Move[], rng: Rng): Move {
  const { counts, table, starter, lacks, count, gone, turn, once } = view;
  const seen = new Set([...view.hand, ...view.laid, starter, ...table.map((one) => one.card)]);
  const unseen = PACK.filter((card) => !seen.has(card));
  const field = moves.map((move) => ({ move, sum: level === 1 ? rng.below(5) * 100 : 0 }));
  let left = level === 3 ? 9000 : level === 2 ? 150 : 1;
  const spend = () => left-- > 0;
  let rounds = 0;
  while (left > 0) {
    rounds++;
    rng.shuffle(unseen);
    // Who said go told what they do not hold.
    const taken = new Set<Card>();
    const deal = (n: number): Card[] => {
      const hand = unseen.filter((card) => !taken.has(card) && worth(card) > lacks[n]!).slice(0, counts[n]);
      for (const card of hand) taken.add(card);
      return hand;
    };
    const at: Pegging = { left: counts.map((_, n) => (n === seat ? view.left : deal(n))), run: view.run, count, gone, turn, once };
    for (const one of field) {
      const { next, points } = after(at, one.move.card!);
      const all = ahead(next, [0, 1, 8][level - 1]!, spend);
      all[seat]! += points;
      one.sum += 100 * share(all, seat);
      spend();
    }
  }
  // Between two that bring as much, the higher card: small ones are good to have near 31.
  return field.reduce((a, b) => (b.sum + rounds * worth(b.move.card!) > a.sum + rounds * worth(a.move.card!) ? b : a)).move;
}

/** What it says a hand comes to: whoever is not so good at it misses a line now and then. */
function sayIt(view: View, level: number, moves: Move[], rng: Rng): Move {
  const { counted, seats, hands, crib, starter, dealer } = view;
  const last = counted.length === seats;
  const lines = tally(last ? crib! : hands![(dealer + 1 + counted.length) % seats]!, starter, last);
  const saw = total(lines.filter(() => level === 3 || !rng.chance(1, level === 2 ? 14 : 5)));
  return moves.find((move) => move.say === saw) ?? { say: total(lines) };
}

export function think(view: View, seat: number, level: number, moves: Move[], rng: Rng): Move {
  if (moves.length < 2) return moves[0]!;
  if (moves[0]!.lay) return layAway(view, seat, level, moves, rng);
  return moves[0]!.card !== undefined ? playOut(view, seat, level, moves, rng) : sayIt(view, level, moves, rng);
}
