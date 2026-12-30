// The hard computer player: it deals the cards it does not see at random, in a
// way that fits what it knows, and plays the game out many times after each
// thing it could do. In these trials hands are only counts by rank, and
// everyone plays by a rough rule of thumb: that makes them quick.
import { div, rank, type Rng } from '../../kit/rules/index.ts';
import type { Move, View } from './rules.ts';

interface World {
  /** How many of each rank a seat holds, and in all. */
  hands: number[][];
  left: number[];
  pile: number[];
  size: number;
  /** The last play, while it may be doubted: `by` is -1 if there is none. */
  by: number;
  as: number;
  n: number;
  honest: boolean;
  asked: number[];
  turn: number;
  last: number;
}
interface Rules {
  me: number;
  seats: number;
  /** Cards of each rank, and in all. */
  each: number;
  all: number;
  most: number;
  steps: number[];
}

const K = 3;
/** Moves that the trials of one choice may take together. */
const BUDGET = 60_000;
const none = () => Array<number>(13).fill(0);
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const another = (w: World): World => ({ ...w, hands: w.hands.map((hand) => [...hand]), left: [...w.left], pile: [...w.pile] });

/** The cards that the seat does not see, dealt anew. `lie`, in a hundred: how likely the last play is one. */
function dealt(view: View, r: Rules, lie: number, rng: Rng): World {
  const unseen = Array<number>(13).fill(r.each);
  const w: World = {
    hands: view.hands.map(none), left: view.hands.map((hand) => hand.length), pile: none(), size: 0,
    by: -1, as: 0, n: 0, honest: true, asked: view.own.asked.filter((seat) => seat !== r.me), turn: view.turn, last: view.own.last,
  };
  const put = (to: number[], as: number): boolean => unseen[as]! > 0 && (unseen[as]!--, to[as]!++, true);
  const need = view.hands.map((hand) => hand.length);
  for (const card of view.hand) put(w.hands[r.me]!, rank(card));
  need[r.me] = 0;
  for (const play of view.pile) for (const card of play.cards) if (card !== null) put(w.pile, rank(card));
  for (const { card, who, odds } of view.own.glimpses) {
    if (need[who]! > 0 && rng.below(100) < odds && put(w.hands[who]!, rank(card))) need[who]!--;
  }
  // What was said of the cards on the pile is more often true than not.
  let blind = 0;
  for (const [k, { by, cards, as }] of view.pile.entries()) {
    w.size += cards.length;
    const open = k === view.pile.length - 1 && view.own.asked.length > 0;
    if (open) Object.assign(w, { by, as, n: cards.length, honest: rng.below(100) >= lie && unseen[as]! >= cards.length });
    if (by === r.me) continue;
    const honest = open ? w.honest : rng.chance(3, 5);
    for (let n = 0; n < cards.length; n++) if (!honest || !put(w.pile, as)) blind++;
  }
  const bag = rng.shuffle(unseen.flatMap((n, as) => Array<number>(n).fill(as)));
  for (let n = 0; n < blind; n++) w.pile[bag.pop()!]!++;
  for (const [seat, n] of need.entries()) for (let k = 0; k < n; k++) w.hands[seat]![bag.pop()!]!++;
  return w;
}

/** Whether a seat doubts the last play, by the rule of thumb. */
function doubts(w: World, r: Rules, seat: number, rng: Rng): boolean {
  const others = r.each - w.hands[seat]![w.as]!;
  if (!w.left[w.by] || w.n > others) return true;
  // How many of them that hand had, by chance; the more were said beyond that, the worse it looks.
  const chance = others * (w.left[w.by]! + w.n);
  return 10 * w.n * (r.all - w.left[seat]!) > chance * (15 + rng.below(50));
}
function settle(w: World, loser: number): void {
  for (let as = 0; as < 13; as++) w.hands[loser]![as]! += w.pile[as]!;
  w.left[loser]! += w.size;
  w.pile.fill(0);
  w.size = 0;
}
/** The last play is doubted or let go. True if that ends the game. */
function answered(w: World, r: Rules, rng: Rng): boolean {
  const from = rng.below(w.asked.length || 1);
  for (let k = 0; k < w.asked.length; k++) {
    const seat = w.asked[(from + k) % w.asked.length]!;
    if (!doubts(w, r, seat, rng)) continue;
    settle(w, w.honest ? seat : w.by);
    break;
  }
  return goOn(w, r);
}
function goOn(w: World, r: Rules): boolean {
  if (!w.left[w.by]) return true;
  w.turn = (w.by + 1) % r.seats;
  w.by = -1;
  return false;
}

/** Lays down `ranks`, and says they are `as`. */
function laid(w: World, r: Rules, ranks: readonly number[], as: number): void {
  const seat = w.turn;
  for (const one of ranks) {
    w.hands[seat]![one]!--;
    w.pile[one]!++;
  }
  w.left[seat]! -= ranks.length;
  w.size += ranks.length;
  w.asked = [];
  for (let k = 1; k < r.seats; k++) w.asked.push((seat + k) % r.seats);
  Object.assign(w, { by: seat, as, n: ranks.length, honest: ranks.every((one) => one === as), last: as });
}

/** In how many of its turns a seat may next say a rank, as far as can be told. */
export function wait(r: Pick<Rules, 'steps' | 'seats'>, as: number, last: number): number {
  const up = (as - last + 13) % 13;
  if (r.steps.length > 1) return r.steps.length === 3 ? Math.min(up, 13 - up) : up;
  let turns = 1;
  while ((turns * r.seats) % 13 !== up) turns++;
  return turns;
}

/** Plays a turn by the rule of thumb: all it has of a rank, or a lie with what will be of use last. */
function turned(w: World, r: Rules, waits: number[], rng: Rng): void {
  const hand = w.hands[w.turn]!;
  let as = -1;
  for (const step of w.last < 0 ? [1] : r.steps) {
    const one = (w.last + step) % 13;
    if (as < 0 || hand[one]! > hand[as]!) as = one;
  }
  const true_ = Math.min(hand[as]!, r.most);
  const ranks = Array<number>(true_).fill(as);
  const more = true_ ? (true_ < r.most && w.left[w.turn]! > true_ + 1 && rng.chance(1, 8) ? 1 : 0) : r.most > 1 && w.left[w.turn]! > 2 && rng.chance(1, 5) ? 2 : 1;
  for (let k = 0; k < more; k++) {
    let worst = -1, least = 0;
    for (let one = 0; one < 13; one++) {
      const n = hand[one]! - (ranks.includes(one) ? 1 : 0);
      if (one === as || n <= 0) continue;
      const worth = 4 * n - 3 * waits[(one - as + 13) % 13]!;
      if (worst >= 0 && worth >= least) continue;
      worst = one;
      least = worth;
    }
    if (worst >= 0) ranks.push(worst);
  }
  laid(w, r, ranks, as);
}

/** The game played on to its end, or for long enough: how good that is, from 0 to 100. */
function ended(w: World, r: Rules, waits: number[], rng: Rng, spent: { n: number }): number {
  for (let turns = 3 * r.seats; turns > 0; turns--) {
    spent.n++;
    if (w.by >= 0 && answered(w, r, rng)) return w.by === r.me ? 1000 : 0;
    turned(w, r, waits, rng);
  }
  const good = w.left.map((n) => div(1e6, (n + K) * (n + K)));
  return div(1000 * good[r.me]!, sum(good));
}

/** The best of these moves by trial. The first is taken where they are alike. */
export function ponder(view: View, me: number, tries: Move[], steps: number[], lie: number, rng: Rng): Move {
  const all = sum(view.hands.map((hand) => hand.length)) + view.stock.length + sum(view.pile.map((play) => play.cards.length));
  const r: Rules = { me, seats: view.seats, each: div(all, 13), all, most: view.o.most, steps };
  const waits = none().map((_, up) => wait(r, up, 0));
  let field = tries.map((move) => ({ move, ranks: move.cards?.map(rank) ?? [], points: 0 }));
  const spent = { n: 0 };
  for (let round = 1; field.length > 1 && spent.n < BUDGET; round++) {
    spent.n += 10;
    const world = dealt(view, r, lie, rng);
    for (const one of field) {
      const w = another(world);
      if (one.move.cards) laid(w, r, one.ranks, one.move.as!);
      else if (one.move.doubt) {
        settle(w, w.honest ? me : w.by);
        goOn(w, r);
      }
      one.points += ended(w, r, waits, rng, spent);
    }
    // Those that do worst are given up on the way, for more trials of the rest.
    if (round % 40 === 0 && field.length > 2) field = field.sort((a, b) => b.points - a.points).slice(0, Math.ceil(field.length * 2 / 3));
  }
  return field.reduce((best, one) => (one.points > best.points ? one : best)).move;
}
