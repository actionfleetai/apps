// What may be laid down, when the pile may be taken and how a hand can be
// played out. The rules, the computer player and the page all ask here, so the
// page can say why something does not go before it is tried.
import { cardLaw, type Law } from '../../kit/engines/melds/sets.ts';
import type { Laid, Open } from '../../kit/engines/melds/hand.ts';
import { cardName, face, isJoker, isRed, rank, type Card } from '../../kit/rules/cards.ts';

export interface Settings {
  to: number;
  out: number;
  draw: number;
  pile: 'free' | 'pair';
  foot: boolean;
}
/** How a side came out of a hand. */
export interface Tally {
  /** How many canastas. */
  natural: number;
  mixed: number;
  /** For every card laid down. */
  melds: number;
  reds: number;
  out: number;
  /** Lost for the cards still held. */
  left: number;
  total: number;
}
export interface Own {
  /** By side: the red threes laid out. */
  reds: Card[][];
  /** By side: what its first melds have to count in this hand, and what they count so far. */
  need: number[];
  down: number[];
  /** A red three was turned up under the pile: it stays frozen until it is taken. */
  iced: boolean;
  /** The seat to play took the pile in this turn. */
  took: boolean;
  /** It has laid something down in this turn, beside the top card of the pile. */
  busy: boolean;
  /** Who has asked their partner whether to go out, or -1; and whether the answer was no. */
  asks: number;
  no: boolean;
  /** By seat: its second hand is still to come. */
  foot: boolean[];
  /** Once the hand is over: by side, and the second hands that nobody took up. */
  count: Tally[] | null;
  feet: Card[][];
}
export type At = Open<Settings, Own> & { got: Card[] };
/** Cards of one rank to lay down. `on`: the rank of the meld they go on, when all of them are wild. */
export interface Lay {
  lay: Card[];
  on?: number;
}

const THREE = 2;
/** A canasta. */
export const FULL = 7;
export const MOST_WILD = 3;
/** What each canasta counts, without its cards. */
export const NATURAL = 500;
export const MIXED = 300;

export const isWild = (card: Card): boolean => isJoker(card) || rank(card) === 1;
export const isThree = (card: Card): boolean => !isJoker(card) && rank(card) === THREE;
export const isRedThree = (card: Card): boolean => isThree(card) && isRed(card);
export const worth = (card: Card): number => {
  if (isJoker(card)) return 50;
  const of = rank(card);
  return of < 2 ? 20 : of > 6 ? 10 : 5;
};
export const sum = (cards: readonly Card[]): number => cards.reduce((all, card) => all + worth(card), 0);
export const wilds = (cards: readonly Card[]): Card[] => cards.filter(isWild);
export const naturals = (cards: readonly Card[], of: number): Card[] => cards.filter((card) => !isWild(card) && !isThree(card) && rank(card) === of);
/** Every rank that melds, four to ace. */
export const MELDS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0];
const PLURALS = ['aces', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings'];
export const plural = (of: number): string => PLURALS[of]!;

/** No two threes are of one rank here: they never meld in a turn. */
export const LAW: Law = cardLaw({ worth, wild: isWild, rank: (card) => (isThree(card) ? 100 + face(card) : rank(card)), twins: true, runs: false, set: 99, wilds: MOST_WILD });

/** What a side has to lay down first, by its score. */
export const firstMeld = (score: number): number => (score < 0 ? 15 : score < 1500 ? 50 : score < 3000 ? 90 : 120);

/** Two to a side: their melds, canastas and points are one. */
export const partners = (at: Pick<At, 'sides' | 'seats'>): boolean => new Set(at.sides).size < at.seats;
export const meldOf = (at: At, side: number, of: number): Laid | undefined => at.table.find((meld) => meld.low === of && at.sides[meld.seat] === side);
export const meldsOf = (at: At, side: number): Laid[] => at.table.filter((meld) => at.sides[meld.seat] === side);
export const isCanasta = (meld: Pick<Laid, 'cards'>): boolean => meld.cards.length >= FULL;
export const isNatural = (meld: Pick<Laid, 'cards'>): boolean => !meld.cards.some(isWild);
export const opened = (at: At, side: number): boolean => at.own.down[side]! >= at.own.need[side]!;
export const canastas = (at: At, side: number): number => meldsOf(at, side).filter(isCanasta).length;

/** Why the pile takes a natural pair from this side: it has no melds yet, a wild card or a red three lies in it, or it always does. */
export function frozen(at: At, side: number): 'first' | 'ice' | 'always' | null {
  // While its top card waits to be laid down, the pile is in a hand already.
  if (at.own.iced || [...at.pile, ...(at.owes >= 0 ? at.got : [])].some(isWild)) return 'ice';
  return at.o.pile === 'pair' ? 'always' : opened(at, side) ? null : 'first';
}

/** What of a hand may be laid down now. The rest of the pile has to wait for its top card, and for the first melds to count enough. */
function free(at: At, hand: readonly Card[], seat: number): Card[] {
  if (at.owes < 0 && (!at.own.took || opened(at, at.sides[seat]!))) return [...hand];
  return hand.filter((card) => card === at.owes || !(at.pile.includes(card) || at.got.includes(card)));
}

/** The most that these cards can still add to the first melds, laying down no more than `most` of them. */
function reach(at: At, side: number, cards: readonly Card[], most: number, fresh: { of: number; wild: number } | null): number {
  const wild = wilds(cards).map(worth).sort((a, b) => b - a);
  // By cards used and wild cards among them: the most that the others count.
  let best = new Map<number, number>([[0, 0]]);
  for (const of of MELDS) {
    const count = naturals(cards, of).length;
    const meld = meldOf(at, side, of);
    const lies = !!meld || fresh?.of === of;
    const room = MOST_WILD - (meld ? wilds(meld.cards).length : 0) - (fresh?.of === of ? fresh.wild : 0);
    if (!lies && count < 2) continue;
    const next = new Map(best);
    for (const [key, points] of best) {
      const used = key >> 5, spent = key & 31;
      for (let some = lies ? 0 : 2; some <= count; some++) {
        for (let more = lies ? 0 : Math.max(0, 3 - some); more <= room && spent + more <= wild.length && used + some + more <= most; more++) {
          const to = ((used + some + more) << 5) | (spent + more), sums = points + some * worth(of);
          if ((next.get(to) ?? -1) < sums) next.set(to, sums);
        }
      }
    }
    best = next;
  }
  return Math.max(...[...best].map(([key, points]) => points + wild.slice(0, key & 31).reduce((all, one) => all + one, 0)));
}

/** What a seat has laid down so far and could, with this too. `counts` is what it may come to before the turn is over. */
function counts(at: At, hand: readonly Card[], seat: number, cards: readonly Card[], of: number, keep: number): number {
  const side = at.sides[seat]!;
  const laid = at.own.down[side]! + sum(cards);
  if (laid >= at.own.need[side]!) return laid;
  const rest = free(at, hand, seat).filter((card) => !cards.includes(card));
  return laid + reach(at, side, rest, hand.length - cards.length - keep, { of, wild: wilds(cards).length });
}

/** Whether a seat may play its last card, were one more canasta complete or not. */
const mayOut = (at: At, seat: number, more: boolean): boolean => at.own.foot[seat]! || (!at.own.no && canastas(at, at.sides[seat]!) + Number(more) >= at.o.out);

/** Why these cards may not be laid down now, in words for the player; null if they may. Undefined: no such cards. */
export function wrong(at: At, hand: readonly Card[], seat: number, { lay, on }: Lay): string | null | undefined {
  if (!Array.isArray(lay) || !lay.length || new Set(lay).size !== lay.length || lay.some((card) => !hand.includes(card))) return undefined;
  const side = at.sides[seat]!;
  const real = lay.filter((card) => !isWild(card)), wild = lay.length - real.length;
  if (real.some(isThree)) return 'Black threes are laid down only to go out.';
  if (new Set(real.map(rank)).size > 1) return 'A meld is cards of one rank, and wild cards.';
  if (on !== undefined && (real.length || !MELDS.includes(on))) return undefined;
  const of = real.length ? rank(real[0]!) : on;
  const meld = of === undefined ? undefined : meldOf(at, side, of);
  if (at.owes >= 0 && !lay.includes(at.owes)) return `First lay down the ${cardName(at.owes)} that you took.`;
  if (of === undefined || (!real.length && !meld)) return 'Wild cards go on a meld of your side, or with a pair.';
  const may = free(at, hand, seat);
  if (lay.some((card) => !may.includes(card))) return at.owes >= 0 ? `Lay the ${cardName(at.owes)} with cards you had before you took the pile.` : 'Those cards came with the pile. They wait until your first melds are down.';
  if (!meld && real.length < 2) return 'A new meld needs two natural cards at least.';
  if (!meld && lay.length < 3) return 'A new meld needs three cards.';
  if (wild + (meld ? wilds(meld.cards).length : 0) > MOST_WILD) return 'A meld takes three wild cards at most.';
  if (at.owes >= 0 && real.length < 3 && frozen(at, side)) return `Lay the ${cardName(at.owes)} with two natural ${plural(of)} from your hand.`;
  const size = meld?.cards.length ?? 0;
  const ends = mayOut(at, seat, size < FULL && size + lay.length >= FULL);
  if (!ends && hand.length - lay.length < 2) return at.own.no ? 'Your partner said no. Keep two cards: one to discard and one to hold.' : `Keep two cards: ${partners(at) ? 'your side needs' : 'you need'} ${at.o.out === 1 ? 'a canasta' : `${at.o.out} canastas`} to go out.`;
  if (!opened(at, side)) {
    const most = counts(at, hand, seat, lay, of, ends ? 0 : 2);
    if (most < at.own.need[side]!) return `Your first melds have to count ${at.own.need[side]}. This way you reach ${most}.`;
  }
  return null;
}

/** `most` wild cards or fewer, one way for each number of twos and of jokers. */
function some(wild: readonly Card[], most: number): Card[][] {
  const twos = wild.filter((card) => !isJoker(card)), jokers = wild.filter(isJoker);
  const list: Card[][] = [];
  for (let a = 0; a <= Math.min(most, twos.length); a++) for (let b = 0; b <= Math.min(most - a, jokers.length); b++) list.push([...twos.slice(0, a), ...jokers.slice(0, b)]);
  return list;
}
/** Everything that may be laid down now: one of each kind, whatever the suits. */
export function lays(at: At, hand: readonly Card[], seat: number): Lay[] {
  const list: Lay[] = [];
  const may = free(at, hand, seat).sort((a, b) => Number(b === at.owes) - Number(a === at.owes) || a - b);
  const wild = wilds(may);
  for (const of of MELDS) {
    const cards = naturals(may, of);
    const meld = meldOf(at, at.sides[seat]!, of);
    if (meld) {
      cards.forEach((_, n) => list.push({ lay: cards.slice(0, n + 1) }));
      for (const one of some(wild, 1)) if (one.length) list.push({ lay: one, on: of });
    } else for (let n = 2; n <= cards.length; n++) for (const more of some(wild, MOST_WILD)) list.push({ lay: [...cards.slice(0, n), ...more] });
  }
  return list.filter((one) => wrong(at, hand, seat, one) === null);
}

/** The table as it would be with the pile in the hand. */
const taken = (at: At): At => ({ ...at, phase: 'play', owes: at.pile.at(-1)!, got: [] });

/** Why a seat cannot take the pile, in words for the player; null if it can. */
export function noPile(at: At, hand: readonly Card[], seat: number): string | null {
  const top = at.pile.at(-1);
  if (top === undefined) return 'There is no card to take.';
  if (isWild(top)) return 'A wild card is on top. Nobody can take the pile now.';
  if (isThree(top)) return 'A black three is on top. Nobody can take the pile now.';
  if (hand.length === 1 && at.pile.length === 1) return 'With one card left, you cannot take a pile of one.';
  const then = taken(at), all = [...hand, ...at.pile.filter((card) => !isRedThree(card))];
  if (lays(then, all, seat).length) return null;
  const side = at.sides[seat]!, of = rank(top), name = plural(of);
  const mine = naturals(hand, of).length, ice = frozen(at, side);
  if (ice && mine < 2) {
    const pair = `two natural ${name} from your hand`;
    return ice === 'ice' ? `The pile is frozen. It takes ${pair}.` : ice === 'first' ? `${partners(at) ? 'Your side has' : 'You have'} no melds yet, so the pile takes ${pair}.` : `The pile always takes ${pair}.`;
  }
  if (!ice && !meldOf(at, side, of) && mine + Math.min(1, mine) * wilds(hand).length < 2) return `It takes two ${name}, one and a wild card, or a meld of ${name}.`;
  if (!opened(at, side)) {
    const most = Math.max(...some(wilds(hand), MOST_WILD).map((wild) => counts(then, all, seat, [top, ...naturals(hand, of), ...wild], of, 2)));
    if (most < at.own.need[side]!) return `Your first melds have to count ${at.own.need[side]}. With the ${cardName(top)} you reach ${most}.`;
  }
  return `Keep two cards: ${partners(at) ? 'your side needs' : 'you need'} ${at.o.out === 1 ? 'a canasta' : `${at.o.out} canastas`} to go out.`;
}

/** A way to play every card of a hand. */
export interface Finish {
  lays: { of: number; cards: Card[] }[];
  /** Black threes: a meld of their own. */
  threes: Card[];
  /** The last card, or -1 when it goes without. */
  throws: Card;
}
/** The best way to go out now, or null. A whole hand in one turn needs no count, unless the pile was taken for it. */
export function finish(at: At, hand: readonly Card[], seat: number): Finish | null {
  const side = at.sides[seat]!, { own } = at;
  if (at.owes >= 0 || own.no || own.foot[seat] || !hand.length || (!opened(at, side) && (own.took || own.busy))) return null;
  const kinds = new Map(hand.map((card) => [isJoker(card) ? 60 : isThree(card) ? 50 : rank(card), card]));
  let best: Finish | null = null, most = -1;
  for (const throws of [-1, ...kinds.values()]) {
    const cards = hand.filter((card) => card !== throws);
    const threes = cards.filter(isThree);
    if (threes.length === 1 || threes.length === 2) continue;
    const wild = wilds(cards).sort((a, b) => a - b);
    const heaps = MELDS.map((of) => {
      const meld = meldOf(at, side, of), more = naturals(cards, of);
      return { of, more, size: (meld?.cards.length ?? 0) + more.length, room: MOST_WILD - (meld ? wilds(meld.cards).length : 0), pure: !meld || isNatural(meld), lies: !!meld };
    }).filter((heap) => heap.size);
    const give = (heap: (typeof heaps)[number]) => {
      heap.more.push(wild.pop()!);
      heap.size++;
      heap.room--;
      heap.pure = false;
    };
    if (heaps.some((heap) => !heap.lies && heap.more.length < 2) || heaps.filter((heap) => heap.size < 3).length > wild.length) continue;
    for (const heap of heaps) if (heap.size < 3) give(heap);
    // Wild cards first where they complete a canasta, last where they spoil a natural one.
    for (const heap of [...heaps].sort((a, b) => b.size - a.size)) {
      const lacks = FULL - heap.size;
      if (lacks > 0 && lacks <= Math.min(heap.room, wild.length)) for (let n = 0; n < lacks; n++) give(heap);
    }
    for (const heap of [...heaps].sort((a, b) => Number(a.pure && a.size >= FULL) - Number(b.pure && b.size >= FULL))) while (wild.length && heap.room > 0) give(heap);
    const full = heaps.filter((heap) => heap.size >= FULL);
    if (wild.length || full.length < at.o.out) continue;
    const value = sum(cards) + full.reduce((all, heap) => all + (heap.pure ? NATURAL : MIXED), 0);
    if (value > most) [best, most] = [{ lays: heaps.filter((heap) => heap.more.length).map(({ of, more }) => ({ of, cards: more })), threes, throws }, value];
  }
  return best;
}
