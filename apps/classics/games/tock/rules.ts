// Tock: four marbles each, a ring of hollows, and cards instead of dice. This
// file has the ring, what each card does on it, the hands, and a computer
// player that weighs where its card leaves every marble.
import {
  ACE, cardName, choice, defineGame, div, flag, isJoker, JACK, KING, pack, QUEEN, rank, refuse, take, type Card, type Result, type Rng, type Values,
} from '../../kit/rules/index.ts';

const options = {
  sides: choice('Sides', [['alone', 'Each alone'], ['two', 'Two pairs'], ['three', 'Three pairs']], 'two', 'Partners sit across from each other. Pairs win once both are home.'),
  give: flag('Swap a card', true, 'Partners each pass one card across before every hand.'),
  jack: choice('Jack', [['swap', 'Swaps'], ['steps', '11 steps']], 'swap', 'Swaps one of your marbles with someone else’s on the ring.'),
  seven: choice('Seven', [['split', 'Shared out'], ['steps', '7 steps']], 'split', 'Shares its seven steps among as many of your marbles as you like.'),
  jokers: flag('Jokers', false, 'Two in each pack. A joker is any card you want.'),
  marbles: choice('Marbles', [[4, 'Four'], [3, 'Three']], 4),
  ready: flag('One marble out', false, 'Everyone begins with one marble on their start.'),
};
export type O = Values<typeof options>;

/**
 * A card, and where it takes a marble; how many steps that is follows from it.
 * A card alone is thrown away. `as` is the rank a joker stands for.
 */
export type Move = { card: Card; as?: number; marble?: number; to?: number } | { give: Card };

/** A seven that is being shared out. */
export interface Seven {
  card: Card;
  as?: number;
  left: number;
  /** Marbles that had their share: each moves once. */
  moved: number[];
}
/** The last thing done, for the line that tells it. */
export interface Done {
  seat: number;
  card: Card;
  as: number;
  how: 'out' | 'steps' | 'home' | 'back' | 'swap' | 'away';
  steps: number;
  /** Where the marble was, and where it is; -1 when a card was thrown away. */
  from: number;
  to: number;
  /** Whose marble was sent back or swapped, or -1. */
  hit: number;
}
/** What everyone can see of the marbles. */
interface Ground {
  o: O;
  seats: number;
  /** Where each marble is. Marble `seat * o.marbles + k` is that seat's. */
  at: number[];
}
interface Shared extends Ground {
  /** Hands dealt so far, this one included. */
  no: number;
  turn: number;
  phase: 'give' | 'play';
  seven: Seven | null;
  done: Done | null;
  /** Nobody got home in all the hands there are. */
  tired: boolean;
}
export interface State extends Shared {
  hands: Card[][];
  stock: Card[];
  /** What each seat passes across, or -1; and what it got. */
  given: Card[];
  got: Card[];
}
export interface View extends Shared {
  hand: Card[];
  counts: number[];
  /** Who has passed their card. */
  gave: boolean[];
  /** The card you passed, until all have; and the one you got. */
  given: Card;
  got: Card;
}

// ---------- the board ----------

/** Hollows on the ring for each place at the table. */
export const PART = 18;
/** A seat's way home leaves the ring here; its marbles come out two further on. */
const OUT = 2;
/** Places 0 and up are the ring. Each seat has four of these, by seat. */
export const HOME = 200, YARD = 300;
/** A game that chance keeps going ends after this many hands. */
const HANDS = 60;
const SEVEN = 6, FOUR = 3;

export const armsOf = (seats: number): number => (seats > 4 ? 6 : 4);
export const armOf = (seats: number, seat: number): number => (seats === 2 ? seat * 2 : seat);
const around = (g: Ground): number => armsOf(g.seats) * PART;
const wrap = (n: number, of: number): number => ((n % of) + of) % of;
export const doorOf = (seats: number, seat: number): number => armOf(seats, seat) * PART;
export const startOf = (seats: number, seat: number): number => doorOf(seats, seat) + OUT;
export const ownerOf = (g: Ground, marble: number): number => (marble / g.o.marbles) | 0;
const own = (g: Ground, seat: number): number[] => Array.from({ length: g.o.marbles }, (_, k) => seat * g.o.marbles + k);
const isHome = (place: number): boolean => place >= HOME && place < YARD;
const allHome = (g: Ground, at: number[], seat: number): boolean => own(g, seat).every((m) => isHome(at[m]!));
/** On its own start a marble is safe, and nobody gets past it. */
const isSafe = (g: Ground, at: number[], marble: number): boolean => at[marble] === startOf(g.seats, ownerOf(g, marble));

/** An odd number has nobody across: they play each alone. */
const pairs = (o: O, seats: number): boolean => o.sides !== 'alone' && seats % 2 === 0;
const sideOf = (o: O, seats: number, seat: number): number => (pairs(o, seats) ? seat % (seats / 2) : seat);
export const partnerOf = (o: O, seats: number, seat: number): number => (pairs(o, seats) ? (seat + seats / 2) % seats : -1);
/** Whose marbles a seat moves: its own, and its partner's once all of those are home. */
export function movesFor(g: Ground, at: number[], seat: number): number {
  const other = partnerOf(g.o, g.seats, seat);
  return other >= 0 && allHome(g, at, seat) ? other : seat;
}

/** The hollows a marble goes through, each way that so many steps can take it. The last one is where it ends. */
function ahead(g: Ground, at: number[], marble: number, steps: number): number[][] {
  const from = at[marble]!;
  const seat = ownerOf(g, marble);
  const home = HOME + seat * 4;
  const lane = (first: number, last: number): number[] | null => {
    if (last >= g.o.marbles) return null;
    const way = [];
    for (let k = first; k <= last; k++) {
      if (at.includes(home + k)) return null;
      way.push(home + k);
    }
    return way;
  };
  if (from >= YARD) return [];
  if (from >= HOME) {
    const way = lane(from - home + 1, from - home + steps);
    return way ? [way] : [];
  }
  const ways: number[][] = [];
  const round = around(g);
  const far = wrap(doorOf(g.seats, seat) - from, round);
  const way: number[] = [];
  for (let k = 0; k <= steps; k++) {
    if (k > 0) {
      const place = (from + k) % round;
      const there = at.indexOf(place);
      if (there >= 0 && isSafe(g, at, there)) return ways;
      way.push(place);
    }
    if (k === far && steps > far) {
      const end = lane(0, steps - far - 1);
      if (end) ways.push([...way, ...end]);
    }
  }
  const there = at.indexOf(way.at(-1)!);
  if (there < 0 || ownerOf(g, there) !== seat) ways.push(way);
  return ways;
}
function behind(g: Ground, at: number[], marble: number, steps: number): number[] | null {
  const from = at[marble]!;
  if (from >= HOME) return null;
  const way: number[] = [];
  for (let k = 1; k <= steps; k++) {
    const place = wrap(from - k, around(g));
    const there = at.indexOf(place);
    if (there >= 0 && (isSafe(g, at, there) || (k === steps && ownerOf(g, there) === ownerOf(g, marble)))) return null;
    way.push(place);
  }
  return way;
}

/** One thing a card can do. */
interface Use {
  marble: number;
  to: number;
  way: number[];
  how: Done['how'];
}
/** The marbles after it. One that is landed on goes back to its yard. */
function after(g: Ground, at: number[], { marble, to, how }: Use): number[] {
  const next = [...at];
  const there = at.indexOf(to);
  if (there >= 0) next[there] = how === 'swap' ? at[marble]! : YARD + ownerOf(g, there) * 4 + (there % g.o.marbles);
  next[marble] = to;
  return next;
}
const forward = (g: Ground, at: number[], marble: number, steps: number): Use[] =>
  ahead(g, at, marble, steps).map((way) => ({ marble, to: way.at(-1)!, way, how: isHome(way.at(-1)!) ? 'home' : 'steps' }));

/** The shares a seven can begin with, so that all its steps are used in the end. */
function shares(g: Ground, at: number[], seat: number, left: number, moved: number[]): Use[] {
  const out: Use[] = [];
  for (const marble of own(g, movesFor(g, at, seat))) {
    if (moved.includes(marble)) continue;
    for (let steps = left; steps > 0; steps--) for (const use of forward(g, at, marble, steps)) if (usable(g, after(g, at, use), seat, left - steps, [...moved, marble])) out.push(use);
  }
  return out;
}
function usable(g: Ground, at: number[], seat: number, left: number, moved: number[]): boolean {
  if (!left) return true;
  for (const marble of own(g, movesFor(g, at, seat))) {
    if (moved.includes(marble)) continue;
    for (let steps = left; steps > 0; steps--) for (const use of forward(g, at, marble, steps)) if (usable(g, after(g, at, use), seat, left - steps, [...moved, marble])) return true;
  }
  return false;
}

/** All that a card of a rank can do for a seat. */
function uses(g: Ground, at: number[], seat: number, of: number): Use[] {
  const mover = movesFor(g, at, seat);
  const mine = own(g, mover);
  const walk = (steps: number) => mine.flatMap((marble) => forward(g, at, marble, steps));
  const start = startOf(g.seats, mover);
  const out = (): Use[] => {
    const there = at.indexOf(start);
    if (there >= 0 && ownerOf(g, there) === mover) return [];
    return mine.filter((marble) => at[marble]! >= YARD).map((marble) => ({ marble, to: start, way: [start], how: 'out' }));
  };
  if (of === ACE) return [...out(), ...walk(1), ...walk(11)];
  if (of === KING) return [...out(), ...walk(13)];
  if (of === QUEEN) return walk(12);
  if (of === JACK) {
    if (g.o.jack === 'steps') return walk(11);
    return mine.filter((marble) => at[marble]! < HOME).flatMap((marble) =>
      at.flatMap((to, other): Use[] => (to < HOME && ownerOf(g, other) !== mover && !isSafe(g, at, other) ? [{ marble, to, way: [to], how: 'swap' }] : [])));
  }
  if (of === FOUR) return mine.flatMap((marble): Use[] => {
    const way = behind(g, at, marble, 4);
    return way ? [{ marble, to: way.at(-1)!, way, how: 'back' }] : [];
  });
  if (of === SEVEN && g.o.seven === 'split') return shares(g, at, seat, 7, []);
  return walk(of + 1);
}

// ---------- the moves ----------

const RANKS = Array.from({ length: 13 }, (_, n) => n);
/** The ranks a card can stand for. A joker is no jack when a jack only walks: an ace does that too. */
const standsFor = (o: O, card: Card): number[] => (isJoker(card) ? RANKS.filter((of) => of !== JACK || o.jack === 'swap') : [rank(card)]);
const named = (card: Card, of: number): { card: Card; as?: number } => (isJoker(card) ? { card, as: of } : { card });

type Playing = Pick<Shared, 'o' | 'seats' | 'at' | 'phase' | 'seven'>;
interface Listed {
  move: Move;
  use: Use | null;
  of: number;
}
function listed(s: Playing, seat: number, hand: Card[]): Listed[] {
  if (s.phase === 'give') return hand.map((give) => ({ move: { give }, use: null, of: -1 }));
  if (s.seven) {
    const { card, as, left, moved } = s.seven;
    return shares(s, s.at, seat, left, moved).map((use) => ({ move: { card, ...(as !== undefined && { as }), marble: use.marble, to: use.to }, use, of: SEVEN }));
  }
  const all = hand.flatMap((card) => standsFor(s.o, card).flatMap((of) => uses(s, s.at, seat, of).map((use): Listed => ({ move: { ...named(card, of), marble: use.marble, to: use.to }, use, of }))));
  return all.length ? all : hand.map((card) => ({ move: { card }, use: null, of: isJoker(card) ? -1 : rank(card) }));
}
const same = (a: any, b: any): boolean => a.give === b.give && a.card === b.card && a.as === b.as && a.marble === b.marble && a.to === b.to;

/** What a card does goes by its rank alone, so the hand lies in that order. */
const byRank = (hand: Card[]): Card[] => hand.sort((a, b) => Number(isJoker(a)) - Number(isJoker(b)) || rank(a) - rank(b) || a - b);
const handSize = (no: number): number => (no % 3 === 1 ? 5 : 4);
const packs = ({ seats, o }: Ground) => ({ decks: seats > 4 ? 2 : 1, jokers: o.jokers ? 2 : 0 });
/** Deals a hand: five cards, then four, then four, which is a whole pack for four players. */
function dealHands(s: State, rng: Rng): void {
  s.no++;
  const each = handSize(s.no);
  if (s.stock.length < each * s.seats) s.stock = pack(rng, packs(s));
  s.hands = s.hands.map(() => byRank(s.stock.splice(-each)));
  s.turn = (s.no - 1) % s.seats;
  s.phase = pairs(s.o, s.seats) && s.o.give ? 'give' : 'play';
  s.given = s.hands.map(() => -1);
  s.got = s.hands.map(() => -1);
}

/** How far a side has come, for a game that stops before anyone is home. */
const farAlong = (g: Ground, seat: number): number =>
  own(g, seat).reduce((sum, m) => sum + (g.at[m]! >= YARD ? 0 : isHome(g.at[m]!) ? 1000 : around(g) - wrap(doorOf(g.seats, seat) - g.at[m]!, around(g))), 0);

/** Who has won, once a side is home or the hands have run out. */
function result(s: State): Result | null {
  const all = Array.from({ length: s.seats }, (_, seat) => seat);
  const side = (seat: number) => all.filter((one) => sideOf(s.o, s.seats, one) === sideOf(s.o, s.seats, seat));
  const first = all.find((seat) => side(seat).every((one) => allHome(s, s.at, one)));
  if (first !== undefined) return { winners: side(first), reason: 'All marbles are home' };
  if (!s.tired) return null;
  const far = all.map((seat) => side(seat).reduce((sum, one) => sum + farAlong(s, one), 0));
  const most = Math.max(...far);
  const best = all.filter((seat) => far[seat] === most);
  // Sides level with each other share nothing: that is a draw.
  const level = best.length > side(best[0]!).length;
  return { winners: level ? [] : best, reason: `${HANDS} hands were played, and ${level ? 'the best are level' : 'the marbles furthest along win'}` };
}

// ---------- the computer player ----------

/** What a marble is worth where it is. */
function marbleWorth(g: Ground, at: number[], marble: number): number {
  const place = at[marble]!;
  if (place >= YARD) return 0;
  if (isHome(place)) return 94 + 3 * (place % 4);
  const round = around(g);
  return 16 + div((round - wrap(doorOf(g.seats, ownerOf(g, marble)) - place, round)) * 62, round);
}
/** How likely it is, in a hundred, that someone lands on it before it can go on. */
function risk(g: Ground, at: number[], marble: number): number {
  const place = at[marble]!;
  if (place >= HOME || isSafe(g, at, marble)) return 0;
  const side = sideOf(g.o, g.seats, ownerOf(g, marble));
  let sum = 0;
  for (let other = 0; other < at.length; other++) {
    const seat = ownerOf(g, other);
    if (sideOf(g.o, g.seats, seat) === side || at[other]! >= HOME) continue;
    const far = wrap(place - at[other]!, around(g));
    if (far <= 13 && far !== 4) sum += far < 8 ? 11 : 8;
    else if (far === around(g) - 4) sum += 8;
  }
  for (let seat = 0; seat < g.seats; seat++) if (startOf(g.seats, seat) === place && own(g, seat).some((m) => at[m]! >= YARD)) sum += 22;
  return Math.min(sum, 60);
}
const WON = 100_000;
function worth(g: Ground, at: number[], seat: number, wary: boolean): number {
  const mine = sideOf(g.o, g.seats, seat);
  const sums = Array<number>(pairs(g.o, g.seats) ? g.seats / 2 : g.seats).fill(0);
  for (let m = 0; m < at.length; m++) {
    const side = sideOf(g.o, g.seats, ownerOf(g, m));
    const value = marbleWorth(g, at, m);
    sums[side]! += value * 4 - (wary && side === mine ? div(value * risk(g, at, m) * 4, 100) : 0);
  }
  const others = sums.filter((_, side) => side !== mine);
  const won = Array.from({ length: g.seats }, (_, n) => n).every((n) => sideOf(g.o, g.seats, n) !== mine || allHome(g, at, n));
  return (won ? WON : 0) + sums[mine]! * 2 - Math.max(...others) - div(others.reduce((a, b) => a + b, 0), others.length);
}

interface Idea {
  move: Move;
  at: number[];
  score: number;
}
/** Every way to share out what is left of a seven among `most` marbles, told by its first share. */
function sharings(g: Ground, at: number[], seat: number, left: number, moved: number[], most: number, end: (at: number[], first: Use) => void, first?: Use): void {
  for (const marble of own(g, movesFor(g, at, seat))) {
    if (moved.includes(marble)) continue;
    for (let steps = left; steps > 0; steps--) {
      for (const use of forward(g, at, marble, steps)) {
        const next = after(g, at, use);
        if (steps === left) end(next, first ?? use);
        else if (most > 1) sharings(g, next, seat, left - steps, [...moved, marble], most - 1, end, first ?? use);
      }
    }
  }
}
/** What a rank could do for a seat at best, compared with nothing at all. A joker is -1. */
function gain(g: Ground, at: number[], seat: number, of: number): number {
  const now = worth(g, at, seat, false);
  let best = 0;
  for (const one of of < 0 ? [ACE, SEVEN, QUEEN] : [of]) for (const use of one === SEVEN ? own(g, movesFor(g, at, seat)).flatMap((m) => forward(g, at, m, 7)) : uses(g, at, seat, one)) best = Math.max(best, worth(g, after(g, at, use), seat, false) - now);
  return best;
}
const rankOf = (card: Card): number => (isJoker(card) ? -1 : rank(card));

/** Every way that a hand can go, each rank once: the card, the rank it stands for, its first step and the marbles after it. */
function ways(g: Ground, at: number[], seat: number, hand: Card[], most: number, see: (card: Card, of: number, first: Use, at: number[]) => void): void {
  hand.forEach((card, n) => {
    if (hand.findIndex((one) => rankOf(one) === rankOf(card)) < n) return;
    for (const of of standsFor(g.o, card)) {
      if (of === SEVEN && g.o.seven === 'split') sharings(g, at, seat, 7, [], most, (next, first) => see(card, of, first, next));
      else for (const use of uses(g, at, seat, of)) see(card, of, use, after(g, at, use));
    }
  });
}
/** What a joker is worth in the hand: it takes this much to play one. */
const spends = (card: Card): number => (isJoker(card) ? 60 : 0);

/** How many of the best ideas are tried, with how many deals, for how many rounds; and no new deal after so many positions. */
const TRIED = 8, DEALS = 12, ROUNDS = 2, POSITIONS = 6000;
/** Deals the cards it cannot see a few times, and plays its best ideas on: everyone does what looks best at once. */
function tryOut(v: View, seat: number, ideas: Idea[], rng: Rng): Move {
  // Two ways to share a seven often end alike.
  const boards = new Set<string>();
  const few = ideas.filter(({ at }) => boards.size < boards.add(at.join()).size).slice(0, TRIED);
  if (few.length === 1) return few[0]!.move;
  const sums = few.map(() => 0);
  let looked = 0;
  for (let deal = 0; deal < DEALS && looked < POSITIONS; deal++) {
    const unseen = pack(rng, packs(v)).filter((card) => !v.hand.includes(card));
    const dealt = v.counts.map((count, n) => (n === seat ? v.hand : unseen.splice(0, count)));
    few.forEach(({ move, at }, n) => {
      const hands = dealt.map((hand) => hand.filter((card) => !('card' in move) || card !== move.card));
      for (let turn = 1; turn <= ROUNDS * v.seats; turn++) {
        const one = (seat + turn) % v.seats;
        const hand = hands[one]!;
        let best = -Infinity, played = hand[0], next = at;
        ways(v, at, one, hand, 2, (card, _, _first, then) => {
          looked++;
          const score = worth(v, then, one, false) - spends(card);
          if (score > best) [best, played, next] = [score, card, then];
        });
        at = next;
        if (played !== undefined) take(hand, played);
        if (best > WON / 2) break;
      }
      // What is left in the hand counts too, the best of it most.
      const gains = hands[seat]!.map((card) => gain(v, at, seat, rankOf(card))).sort((a, b) => b - a);
      sums[n]! += gains.reduce((sum, one, m) => sum + div(one, m + 2), worth(v, at, seat, true));
    });
  }
  return few[sums.indexOf(Math.max(...sums))]!.move;
}

function think(v: View, seat: number, level: number, rng: Rng): Move {
  const all = listed(v, seat, v.hand);
  if (all.length === 1 || rng.chance([55, 6, 0][level - 1]!, 100)) return rng.pick(all).move;
  if (v.phase === 'give') {
    // The card that helps the partner more than it is missed. Of two that bring a marble out, one can go.
    const other = partnerOf(v.o, v.seats, seat);
    const outs = v.hand.filter((card) => [-1, ACE, KING].includes(rankOf(card))).length;
    const ranked = v.hand.map((give) => {
      const of = rankOf(give);
      const spare = outs > 1 && (of === ACE || of === KING);
      return { give, score: gain(v, v.at, other, of) - (spare ? 0 : gain(v, v.at, seat, of)) - (of === -1 ? 200 : 0) };
    });
    return { give: ranked.sort((a, b) => b.score - a.score || a.give - b.give)[0]!.give };
  }
  if (!all[0]!.use) {
    // Nothing can be played, so out goes what is least likely to be missed.
    const keep = (card: Card) => [90, 0, 0, 30, 0, 0, 50, 0, 0, 0, 40, 5, 80][rankOf(card)] ?? 99;
    return { card: [...v.hand].sort((a, b) => keep(a) - keep(b) || a - b)[0]! };
  }
  const wary = level > 1;
  const ideas: Idea[] = [];
  const add = (move: Move, at: number[]) => void ideas.push({ move, at, score: worth(v, at, seat, wary) - ('card' in move ? spends(move.card) : 0) });
  if (v.seven) {
    const { card, as, left, moved } = v.seven;
    sharings(v, v.at, seat, left, moved, v.o.marbles, (at, { marble, to }) => add({ card, ...(as !== undefined && { as }), marble, to }, at));
  } else ways(v, v.at, seat, v.hand, v.o.marbles, (card, of, { marble, to }, at) => add({ ...named(card, of), marble, to }, at));
  ideas.sort((a, b) => b.score - a.score);
  return level < 3 ? ideas[0]!.move : tryOut(v, seat, ideas, rng);
}

// ---------- the game ----------

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: (o) => (o.sides === 'alone' ? [2, 6] : o.sides === 'two' ? [4, 4] : [6, 6]),
  sides: (o, seats) => Array.from({ length: seats }, (_, seat) => sideOf(o, seats, seat)),
  setup(o, seats, ctx) {
    const at = Array.from({ length: seats * o.marbles }, (_, m) => {
      const seat = (m / o.marbles) | 0;
      return o.ready && m % o.marbles === 0 ? startOf(seats, seat) : YARD + seat * 4 + (m % o.marbles);
    });
    const state: State = { o, seats, at, no: 0, turn: 0, phase: 'play', seven: null, done: null, tired: false, hands: Array.from({ length: seats }, () => []), stock: [], given: [], got: [] };
    dealHands(state, ctx.rng);
    return state;
  },
  turn: (s) => (s.phase === 'give' ? s.given.flatMap((card, seat) => (card < 0 ? [seat] : [])) : [s.turn]),
  moves: (s, seat) => listed(s, seat, s.hands[seat]!).map(({ move }) => move),
  play(s, seat, move, ctx) {
    if (typeof move !== 'object' || move === null) return refuse('move', 'Choose a card.');
    const hand = s.hands[seat]!;
    const found = listed(s, seat, hand).find((one) => same(one.move, move));
    if (!found) return refuse('move', s.phase === 'give' ? 'Choose a card of yours to pass.' : s.seven ? 'Share out the rest of the seven first.' : 'That card cannot do that now.');
    if ('give' in move) {
      take(hand, move.give);
      s.given[seat] = move.give;
      ctx.note('pass', { seat });
      if (s.given.includes(-1)) return;
      s.hands.forEach((one, to) => {
        const card = s.given[partnerOf(s.o, s.seats, to)]!;
        one.push(card);
        byRank(one);
        s.got[to] = card;
      });
      s.phase = 'play';
      ctx.note('card');
      return;
    }
    const { use, of } = found;
    if (!s.seven) {
      take(hand, move.card);
      ctx.note('card', { seat });
    }
    if (!use) s.done = { seat, card: move.card, as: of, how: 'away', steps: 0, from: -1, to: -1, hit: -1 };
    else {
      const from = s.at[use.marble]!;
      const there = s.at.indexOf(use.to);
      s.at = after(s, s.at, use);
      s.done = { seat, card: move.card, as: of, how: use.how, steps: use.how === 'out' || use.how === 'swap' ? 0 : use.way.length, from, to: use.to, hit: there < 0 ? -1 : ownerOf(s, there) };
      // The page walks the marble along its way, and sounds each step of it as it goes.
      ctx.note('walk', { marble: use.marble, way: use.way });
      if (of === SEVEN && s.o.seven === 'split') {
        const left = (s.seven?.left ?? 7) - use.way.length;
        s.seven = left ? { ...named(move.card, of), left, moved: [...(s.seven?.moved ?? []), use.marble] } : null;
        if (left) return;
      }
    }
    s.turn = (seat + 1) % s.seats;
    if (s.hands.some((one) => one.length) || result(s)) return;
    if (s.no >= HANDS) s.tired = true;
    else {
      dealHands(s, ctx.rng);
      ctx.note('deal');
    }
  },
  over: result,
  view(s, seat) {
    const { hands, stock: _, given, got, ...shared } = s;
    return { ...shared, hand: seat === null ? [] : hands[seat]!, counts: hands.map((hand) => hand.length), gave: given.map((card) => card >= 0), given: seat === null || s.phase !== 'give' ? -1 : given[seat]!, got: seat === null ? -1 : got[seat]! };
  },
  bot: (v, { seat, level, rng }) => think(v, seat, level, rng),
  // The marble before it is on its way for longer, the further it goes.
  pace: (s, seat) => (s.phase === 'give' ? 700 + seat * 170 : 850 + 75 * (s.done?.steps ?? 0) + (s.seven ? 0 : 250)),
  say(s, seat, move) {
    if ('give' in move) return '';
    const { use, of } = listed(s, seat, s.hands[seat]!).find((one) => same(one.move, move))!;
    const name = isJoker(move.card) ? `Joker ${of < 0 ? '' : ['A', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'][of]}`.trim() : cardName(move.card);
    if (!use) return `${name} thrown away`;
    const steps = use.way.length;
    return `${name} ${use.how === 'out' ? 'out' : use.how === 'swap' ? 'swap' : use.how === 'home' ? 'home' : use.how === 'back' ? '−4' : `+${steps}`}`;
  },
  undo: 'solo',
  hidden: true,
  redeal(s, seat, rng) {
    const giving = s.phase === 'give';
    const others = s.hands.map((_, n) => n).filter((n) => n !== seat);
    const unseen = rng.shuffle([...s.stock, ...others.flatMap((n) => [...s.hands[n]!, ...(giving && s.given[n]! >= 0 ? [s.given[n]!] : [])])]);
    for (const n of others) {
      s.hands[n] = byRank(unseen.splice(0, s.hands[n]!.length));
      if (giving && s.given[n]! >= 0) s.given[n] = unseen.pop()!;
      s.got[n] = -1;
    }
    s.stock = unseen;
    return s;
  },
});
