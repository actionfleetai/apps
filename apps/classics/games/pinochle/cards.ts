// What the cards of Pinochle are worth, and the melds in them. The rules, the
// computer player and the page all count with this.
import { ACE, cardOf, CLUBS, DIAMONDS, face, HEARTS, JACK, KING, QUEEN, rank, SPADES, type Card } from '../../kit/rules/cards.ts';

const NINE = 8, TEN = 9;
/** Low to high: the ten is above the king. */
export const ORDER = [NINE, JACK, QUEEN, KING, TEN, ACE];
export const power = (card: Card): number => ORDER.indexOf(rank(card));

/** What counting needs to know of the options. */
export interface Count {
  counting: string;
  doubles: string;
}
/** Counting in tens, every meld, bid and target is ten times as much. */
export const scale = ({ counting }: Count): number => (counting === 'tens' ? 10 : 1);
const OLD = [0, 2, 3, 4, 10, 11];
/** What a card counts for whoever takes it. */
export const points = (o: Count, card: Card): number => (o.counting === 'tens' ? OLD[power(card)]! : power(card) >= 3 ? 1 : 0);
/** What all the tricks of a hand count together, the last one included. */
export const inTricks = (o: Count): number => 25 * scale(o);

export interface Meld {
  kind: 'run' | 'marriage' | 'around' | 'pinochle' | 'nine';
  /** Its suit; for one around, the rank; for a pinochle, spades. */
  of: number;
  /** Two of the same count as one large meld. */
  twice: boolean;
  cards: Card[];
  points: number;
}
const AROUND: Record<number, number> = { [ACE]: 10, [KING]: 8, [QUEEN]: 6, [JACK]: 4 };
/** What a meld counts. */
export function price(o: Count, kind: Meld['kind'], of: number, trump: number, twice = false): number {
  const once = kind === 'run' ? 15 : kind === 'marriage' ? (of === trump ? 4 : 2) : kind === 'around' ? AROUND[of]! : kind === 'pinochle' ? 4 : 1;
  return scale(o) * (!twice ? once : o.doubles === 'plain' ? once * 2 : kind === 'pinochle' ? 30 : once * 10);
}

const SUITS = [HEARTS, SPADES, DIAMONDS, CLUBS];
/** The faces that a meld asks for. */
const RUNS = [CLUBS, DIAMONDS, HEARTS, SPADES].map((one) => [ACE, TEN, KING, QUEEN, JACK].map((r) => cardOf(one, r)));
const PAIRS = [CLUBS, DIAMONDS, HEARTS, SPADES].map((one) => [KING, QUEEN].map((r) => cardOf(one, r)));
const ROUNDS = Object.fromEntries([ACE, KING, QUEEN, JACK].map((r) => [r, SUITS.map((one) => cardOf(one, r))]));
export const PINOCHLE = [cardOf(SPADES, QUEEN), cardOf(DIAMONDS, JACK)];
const asks = (kind: Meld['kind'], of: number): Card[] => ({ run: RUNS, marriage: PAIRS, around: ROUNDS })[kind as 'run']?.[of] ?? (kind === 'nine' ? [cardOf(of, NINE)] : PINOCHLE);

/** The cards of a hand by their face: none, one or both of a kind. */
function byFace(hand: readonly Card[]): Card[][] {
  const out: Card[][] = Array(52);
  for (const card of hand) (out[face(card)] ??= []).push(card);
  return out;
}

/** Every meld in a hand, the largest first. A card counts once among runs and marriages, once around, once in a pinochle. */
export function melds(hand: readonly Card[], trump: number, o: Count): Meld[] {
  const out: Meld[] = [], have = byFace(hand);
  const add = (kind: Meld['kind'], of: number, from = 0): number => {
    const sets = asks(kind, of).map((one) => have[one]);
    let many = 2;
    for (const set of sets) many = Math.min(many, set?.length ?? 0);
    if (many === 2 && kind !== 'marriage' && kind !== 'nine') out.push({ kind, of, twice: true, cards: sets.flatMap((set) => set!), points: price(o, kind, of, trump, true) });
    else for (let n = from; n < many; n++) out.push({ kind, of, twice: false, cards: sets.map((set) => set![n]!), points: price(o, kind, of, trump) });
    return many;
  };
  const runs = add('run', trump);
  for (const one of [ACE, KING, QUEEN, JACK]) add('around', one);
  add('pinochle', SPADES);
  // The king and queen of a run are not a marriage besides.
  add('marriage', trump, runs);
  for (const one of SUITS) if (one !== trump) add('marriage', one);
  add('nine', trump);
  return out;
}
export const sum = (list: readonly Meld[]): number => list.reduce((all, one) => all + one.points, 0);

/** Only what the melds of a hand count together: the computer player asks thousands of times. */
export function meldIn(hand: readonly Card[], trump: number, o: Count): number {
  const have = new Uint8Array(52);
  for (const card of hand) have[face(card)]!++;
  const many = (faces: Card[]) => {
    let least = 2;
    for (const one of faces) if (have[one]! < least) least = have[one]!;
    return least;
  };
  const of = (kind: Meld['kind'], what: number) => {
    const n = many(asks(kind, what));
    return n && price(o, kind, what, trump, n === 2);
  };
  let all = of('run', trump) + of('pinochle', SPADES) + have[cardOf(trump, NINE)]! * price(o, 'nine', trump, trump) - many(RUNS[trump]!) * price(o, 'marriage', trump, trump);
  for (const one of SUITS) all += many(PAIRS[one]!) * price(o, 'marriage', one, trump);
  for (const one of [ACE, KING, QUEEN, JACK]) all += of('around', one);
  return all;
}

/** Two players lay melds down one at a time. What may come next: a new card in each, and no card again in the same kind of meld, unless that is worth more. */
export function nextMelds(hand: readonly Card[], laid: readonly Meld[], trump: number, o: Count): Meld[] {
  const have = byFace(hand), shown = laid.flatMap((one) => one.cards);
  const group = (kind: Meld['kind']) => (kind === 'marriage' ? 'run' : kind);
  const out: Meld[] = [];
  const consider = (kind: Meld['kind'], of: number, twice = false) => {
    const faces = asks(kind, of);
    for (const one of faces) if (!have[one] || (twice && have[one]!.length < 2)) return;
    const worth = price(o, kind, of, trump, twice);
    const used = laid.flatMap((one) => (group(one.kind) === group(kind) && one.points >= worth ? one.cards : []));
    const cards: Card[] = [];
    let spare: Card = -1, at = -1;
    for (const one of faces) {
      // Cards that lie on the table already come first: what stays in the hand can still be laid down.
      const able = have[one]!.filter((card) => !used.includes(card)).sort((a, b) => Number(shown.includes(b)) - Number(shown.includes(a)) || a - b);
      if (able.length < (twice ? 2 : 1)) return;
      if (!twice && able.length === 2 && shown.includes(able[0]!) && !shown.includes(able[1]!)) [spare, at] = [able[1]!, cards.length];
      cards.push(...able.slice(0, twice ? 2 : 1));
    }
    if (cards.every((card) => shown.includes(card))) {
      if (at < 0) return;
      cards[at] = spare;
    }
    out.push({ kind, of, twice, cards, points: worth });
  };
  // Counted plainly, a second one is simply laid down after the first.
  for (const twice of o.doubles === 'plain' ? [false] : [true, false]) {
    consider('run', trump, twice);
    for (const one of [ACE, KING, QUEEN, JACK]) consider('around', one, twice);
    consider('pinochle', SPADES, twice);
  }
  consider('marriage', trump);
  for (const one of SUITS) if (one !== trump) consider('marriage', one);
  return out;
}
