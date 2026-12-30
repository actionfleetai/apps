// What cards score, in a hand and as they are played: every combination on a
// line of its own, so that the page can light them one after another.
import { cardLaw, meldsIn } from '../../kit/engines/melds/sets.ts';
import { JACK, rank, suit, type Card } from '../../kit/rules/cards.ts';

/** One thing that scores. */
export interface Line {
  kind: 'fifteen' | 'thirtyone' | 'pair' | 'run' | 'flush' | 'nobs' | 'heels' | 'go' | 'last' | 'start';
  /** What makes it. */
  cards: Card[];
  points: number;
}
/** Runs here take no notice of suits: to the engine, every card is of one suit. */
const LAW = cardLaw({ worth: (card) => Math.min(rank(card) + 1, 10), suit: () => 0, wild: () => false });
export const worth = LAW.worth;

/** 2 for a pair, 6 for three of a kind, 12 for four: one for each card with each other. */
const pairs = (many: number): number => many * (many - 1);
export const total = (lines: readonly Line[]): number => lines.reduce((sum, one) => sum + one.points, 0);
export const byRank = (cards: readonly Card[]): Card[] => [...cards].sort((a, b) => rank(a) - rank(b) || a - b);

/** What a hand or a crib scores with the starter, in the order it is counted. */
export function tally(hand: readonly Card[], starter: Card, crib = false): Line[] {
  const all = byRank([...hand, starter]);
  const lines: Line[] = [];
  for (let mask = 1; mask < 1 << all.length; mask++) {
    const cards = all.filter((_, n) => (mask >> n) & 1);
    if (cards.reduce((sum, card) => sum + worth(card), 0) === 15) lines.push({ kind: 'fifteen', cards, points: 2 });
  }
  for (const first of all) {
    const cards = all.filter((card) => rank(card) === rank(first));
    if (cards.length > 1 && cards[0] === first) lines.push({ kind: 'pair', cards, points: pairs(cards.length) });
  }
  // Only the longest runs count, not the shorter ones in them. Five cards never hold two that lie apart.
  const runs = meldsIn(all, LAW);
  const long = Math.max(0, ...runs.map((run) => run.cards.length));
  for (const { cards } of runs) if (cards.length === long) lines.push({ kind: 'run', cards, points: long });
  const same = (card: Card) => suit(card) === suit(hand[0]!);
  // Four of the hand will do without the starter; in the crib all five have to be of one suit.
  if (hand.every(same) && (!crib || same(starter))) {
    const cards = all.filter(same);
    lines.push({ kind: 'flush', cards, points: cards.length });
  }
  const nobs = hand.find((card) => rank(card) === JACK && suit(card) === suit(starter));
  if (nobs !== undefined) lines.push({ kind: 'nobs', cards: [nobs, starter], points: 1 });
  return lines;
}

// ---------- the play ----------

/** What the play goes by. The rules have it in their state, the computer player deals one for each trial. */
export interface Pegging {
  /** By seat: cards not played yet. */
  left: Card[][];
  /** The cards on the way to 31, in order. */
  run: Card[];
  count: number;
  /** Who said go on this way to 31. */
  gone: boolean[];
  /** Whose turn it is; -1 when the play is over. */
  turn: number;
  /** The play is over at the first 31 or go, as with five cards each for two. */
  once: boolean;
}
export const fits = ({ count }: Pick<Pegging, 'count'>, card: Card): boolean => count + worth(card) <= 31;

/** What the last card of a run scores with those just before it. */
function scored(run: readonly Card[], count: number): Line[] {
  const lines: Line[] = [];
  if (count === 15) lines.push({ kind: 'fifteen', cards: [...run], points: 2 });
  if (count === 31) lines.push({ kind: 'thirtyone', cards: [...run], points: 2 });
  let same = 1;
  while (same < run.length && rank(run.at(-1 - same)!) === rank(run.at(-1)!)) same++;
  if (same > 1) lines.push({ kind: 'pair', cards: run.slice(-same), points: pairs(same) });
  for (let long = run.length; long >= 3; long--) {
    const ranks = run.slice(-long).map(rank);
    if (new Set(ranks).size < long || Math.max(...ranks) - Math.min(...ranks) !== long - 1) continue;
    lines.push({ kind: 'run', cards: run.slice(-long), points: long });
    break;
  }
  return lines;
}

/** The seat to play puts down a card that fits. Changes `at`; gives what it scores, and who then has to say go. */
export function put(at: Pegging, card: Card): { lines: Line[]; goes: number[] } {
  const seat = at.turn, seats = at.left.length;
  const round = Array.from({ length: seats }, (_, n) => (seat + 1 + n) % seats);
  at.left[seat] = at.left[seat]!.filter((one) => one !== card);
  at.run.push(card);
  at.count += worth(card);
  const lines = scored(at.run, at.count);
  const goes: number[] = [];
  for (const next of round) {
    if (at.left[next]!.some((one) => fits(at, one))) {
      at.turn = next;
      return { lines, goes };
    }
    // Nobody says go to 31, and whoever is out of cards has nothing to say.
    if (next !== seat && at.count < 31 && at.left[next]!.length && !at.gone[next]) {
      at.gone[next] = true;
      goes.push(next);
    }
  }
  const more = !at.once && round.find((next) => at.left[next]!.length);
  if (at.count < 31) lines.push({ kind: at.left.some((hand) => hand.length) ? 'go' : 'last', cards: [card], points: 1 });
  at.turn = more === undefined || more === false ? -1 : more;
  at.run = [];
  at.count = 0;
  at.gone = at.gone.map(() => false);
  return { lines, goes };
}

// ---------- what stands ----------

/** Points are where the front peg is. */
export const scoreOf = ({ pegs }: { pegs: [number, number][] }, seat: number): number => Math.max(0, ...pegs[seat]!);
/** Whose hand is counted next, from the dealer's left; then the dealer's crib. -1: all are counted. */
export const counts = ({ counted, seats, dealer }: { counted: unknown[]; seats: number; dealer: number }): number =>
  counted.length < seats ? (dealer + 1 + counted.length) % seats : counted.length === seats ? dealer : -1;
