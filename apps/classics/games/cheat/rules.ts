import { choice, div, rank, range, refuse, type BotAsk, type Card, type PlayCtx, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { ponder, wait } from './mind.ts';
import { get, give, lay, lying, nextIn, shedGame, type Move as Any, type Play as Laid, type Table, type View as Seen } from '../../kit/engines/shedding/game.ts';

const options = {
  ranks: choice('What you say', [['up', 'One rank up'], ['next', 'Same or up'], ['near', 'Same, up or down']], 'up', 'The rank after the one said before: always the next, or as you choose'),
  most: range('Cards at most', 1, 4, 4, 'How many you may play at once'),
  time: choice('Time to doubt', [[3, '3 s'], [5, '5 s'], [8, '8 s'], [0, 'No limit']], 5, 'After each play. On one shared device, choose no limit'),
  deal: choice('Cards each', [[0, 'All'], [7, '7'], [10, '10'], [13, '13']], 0, 'The rest lie aside, unseen. Two players need some aside'),
  packs: choice('Packs', [[0, 'By players'], [1, 'One'], [2, 'Two']], 0, 'By players: two packs from six on'),
};
type Options = Values<typeof options>;

/** Cards laid face down, and the rank they were said to be, 0 for an ace to 12 for a king. */
export interface Play extends Laid {
  as: number;
}
/**
 * A card that somebody saw go into a hand: `by` is who saw it, or -1 for
 * everyone. It stays here when that hand plays on, for nobody sees which cards
 * leave it: `odds`, in a hundred, says how likely it is still there.
 */
interface Glimpse {
  card: Card;
  who: number;
  by: number;
  odds: number;
}
interface Own {
  /** The seats that may still doubt the last play. */
  asked: number[];
  /** A play was doubted, and lies open for a moment before it is taken up. */
  shown: { doubter: number; loser: number; honest: boolean } | null;
  /** The rank said last, or -1. */
  last: number;
  /** Plays so far. */
  plays: number;
  glimpses: Glimpse[];
}
export type State = Table<Options, Own, Play>;
export type View = Seen<State>;
export interface Move extends Any {
  /** With `cards`: the rank they are said to be. */
  as?: number;
  doubt?: true;
  trust?: true;
}

/** Plays for each seat before a game is stopped. Most take 15 to 40. */
const LONGEST = 100;
const packsOf = (o: Options, seats: number): number => o.packs || (seats > 5 ? 2 : 1);

const steps = (o: Options): number[] => ({ up: [1], next: [0, 1], near: [12, 0, 1] })[o.ranks];
/** The ranks that may be said now. */
export function claims({ o, own }: Pick<State, 'o' | 'own'>): number[] {
  return own.last < 0 ? [0] : steps(o).map((step) => (own.last + step) % 13);
}

const NAMES = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king'];
/** "one seven", "two sixes"; "sevens" without a number. */
export function said(as: number, n?: number): string {
  const many = `${NAMES[as]}${as === 5 ? 'es' : 's'}`;
  return n === undefined ? many : n === 1 ? `one ${NAMES[as]}` : `${['', '', 'two', 'three', 'four'][n]} ${many}`;
}

export const game = shedGame<typeof options, State, Move>({
  options,
  // When two hold every card, each knows what the other has, and no lie can be told.
  seats: (o) => [o.deal ? 2 : 3, 8],
  undo: 'never',
  pack: (o, seats) => Array.from({ length: 52 * packsOf(o, seats) }, (_, n) => div(n, 52) * 64 + (n % 52)),
  order: (_at, card) => rank(card),
  own: () => ({ asked: [], shown: null, last: -1, plays: 0, glimpses: [] }),
  deal(at, ctx) {
    const first = ctx.rng.below(at.seats);
    // Dealt from the first player on, so that whoever has a card more also begins.
    const cards = Math.min(at.stock.length, at.o.deal ? at.o.deal * at.seats : at.stock.length);
    for (let n = 0; n < cards; n++) at.hands[(first + n) % at.seats]!.push(at.stock.pop()!);
    at.turn = first;
  },
  turn: (at) => (at.own.shown ? [] : at.own.asked.length ? at.own.asked : [at.turn]),
  moves: (at) => (at.own.asked.length ? [{ doubt: true }, { trust: true }] : null),
  play(at, seat, move, ctx) {
    const { own } = at;
    if (!own.asked.length) return laid(at, seat, move, ctx);
    if (move.trust) {
      own.asked = own.asked.filter((one) => one !== seat);
      at.did[seat] = 'trust';
      ctx.note('pass', { seat });
      if (!own.asked.length) goOn(at, ctx);
      return;
    }
    const { by, cards, as } = at.pile.at(-1)!;
    const honest = cards.every((card) => rank(card) === as);
    own.asked = [];
    own.shown = { doubter: seat, honest, loser: honest ? seat : by };
    at.did[seat] = 'doubt';
    ctx.note('alert', { seat });
    ctx.note('flip', { by, cards, as });
    ctx.wake(2600 + 300 * cards.length);
  },
  wake(at, ctx) {
    if (at.own.shown) take(at, at.own.shown.loser, ctx);
    at.own.asked = [];
    goOn(at, ctx);
  },
  over(at) {
    if (at.out.length) return { winners: [...at.out], reason: 'First to play every card' };
    if (at.own.plays < LONGEST * at.seats || at.own.asked.length || at.own.shown) return null;
    const held = at.hands.map((hand) => hand.length), least = Math.min(...held);
    return { winners: held.flatMap((n, seat) => (n === least ? [seat] : [])), reason: `Fewest cards after ${LONGEST} turns each` };
  },
  hide(view, seat) {
    const { shown, glimpses } = view.own;
    for (const [n, play] of view.pile.entries()) if (play.by !== seat && !(shown && n === view.pile.length - 1)) play.cards = play.cards.map(() => null as unknown as Card);
    view.own.glimpses = glimpses.filter((one) => one.by === -1 || one.by === seat);
  },
  say: (_before, _seat, move) => (move.cards ? said(move.as!, move.cards.length).replace(/^./, (letter) => letter.toUpperCase()) : move.doubt ? 'Doubts it' : ''),
  bot: (view, ask) => (view.own.asked.length ? answer(view, ask) : lead(view, ask)),
  // Never by what it holds or thinks: how long it takes would tell.
  pace(at, seat, level) {
    const n = (at.own.plays * 7 + seat * 5 + at.turns * 3) % 8;
    if (!at.own.asked.length) return 900 + n * 130;
    const all = at.o.time * 1000 || 5000;
    return div(all * (32 - level * 3 + n * 3), 100);
  },
});

// ---------- the turn ----------

function laid(at: State, seat: number, { cards, as }: Move, ctx: PlayCtx): void | Refusal {
  const { own, o } = at;
  if (!Array.isArray(cards) || !cards.length) return refuse('move', 'Choose the cards to play.');
  if (new Set(cards).size !== cards.length || !cards.every((card) => at.hands[seat]!.includes(card))) return refuse('move', 'Play cards from your hand.');
  if (cards.length > o.most) return refuse('move', `Play ${o.most === 1 ? 'one card' : `${o.most} cards at most`}.`);
  if (!claims(at).includes(as!)) return refuse('move', `Say ${claims(at).map((one) => said(one)).join(' or ')}.`);
  const held = at.hands[seat]!.length;
  for (const one of own.glimpses) {
    if (one.who !== seat) continue;
    one.odds = div(one.odds * (held - cards.length), held);
    // One of the rank that was said most likely went with it.
    if (rank(one.card) === as) one.odds = div(one.odds, 5);
  }
  give(at, seat, cards);
  // In order of their numbers: how they were picked is nobody's business.
  lay(at, { by: seat, cards: [...cards].sort((a, b) => a - b), as: as! });
  own.last = as!;
  own.plays++;
  own.asked = at.hands.flatMap((_, other) => (other === seat ? [] : [other]));
  at.did = at.did.map(() => '');
  ctx.note('discard', { seat, n: cards.length, as });
  if (o.time) ctx.wake(o.time * 1000);
}

/** Nobody doubts the last play any more: whoever played it is out if that was all, or the next one plays. */
function goOn(at: State, ctx: PlayCtx): void {
  ctx.wake(0);
  if (!at.hands[at.turn]!.length) return void at.out.push(at.turn);
  at.turn = nextIn(at, at.turn);
}

function take(at: State, loser: number, ctx: PlayCtx): void {
  const { own } = at;
  const cards = lying(at), open = at.pile.at(-1)!.cards;
  for (const { by, cards } of at.pile) {
    for (const card of cards) {
      const all = open.includes(card);
      own.glimpses = own.glimpses.filter((one) => one.card !== card || !(all || one.by === by || one.by === loser));
      if (all || by !== loser) own.glimpses.push({ card, who: loser, by: all ? -1 : by, odds: 100 });
    }
  }
  at.pile = [];
  at.closed = true;
  own.shown = null;
  get(at, loser, cards);
  ctx.note('take', { seat: loser, n: cards.length });
}

// ---------- the computer player ----------

const count = (cards: readonly (Card | null)[], as: number): number => cards.filter((card) => card !== null && rank(card) === as).length;
/** What a seat last saw of each card it does not see now, and did not lay down since. */
function memory(view: View, seat: number): Glimpse[] {
  const here = new Set([...view.hand, ...view.pile.flatMap((play) => play.cards)]);
  const last = new Map(view.own.glimpses.map((one) => [one.card, one]));
  return [...last.values()].filter((one) => !here.has(one.card) && one.who !== seat);
}

/** How likely it is, in a hundred, that the last play is a lie. */
function doubtful(view: View, seat: number, level: number, rng: Rng): number {
  const { by, cards, as } = view.pile.at(-1)!;
  const n = cards.length;
  const all = view.hands.reduce((sum, hand) => sum + hand.length, view.stock.length) + view.pile.reduce((sum, play) => sum + play.cards.length, 0);
  const mine = [...view.hand, ...view.pile.flatMap((play) => (play.by === seat ? play.cards : []))];
  const known = level === 3 ? memory(view, seat) : [];
  /** Those of that rank that this seat does not have. */
  const others = div(all, 13) - count(mine, as);
  const sure = known.filter((one) => one.odds === 100 && one.who !== by && rank(one.card) === as).length;
  if (n > others - sure) return 100;
  // Deal that hand many times, and see how often there is enough in it. Those
  // who have the rank play all of it, and now and then a card too many; those
  // who have none lie, most often with a single card.
  let honest = 0, lies = 0;
  for (let k = 0; k < 150; k++) {
    let good = others, left = all - mine.length, draw = view.hands[by]!.length + n, has = 0;
    for (const one of known) {
      // Once it may have been laid down, it is as any other.
      if (rng.below(100) >= one.odds) continue;
      const fits = rank(one.card) === as;
      left--;
      if (fits) good--;
      if (one.who !== by) continue;
      draw--;
      if (fits) has++;
    }
    for (; draw > 0 && left > 0 && good > 0; draw--, left--) {
      if (rng.below(left) >= good) continue;
      good--;
      has++;
    }
    // Sets come together in hands that took a pile: three alike are far more often true than a fair deal makes them.
    if (has >= n) honest += (has === n ? 80 : 15) * [0, 1, 3, 6, 8][n]!;
    if (has === 0) lies += [0, 65, 28, 6, 1][n]!;
    else if (has === n - 1) lies += 14;
  }
  return div(100 * lies, Math.max(1, honest + lies));
}

function answer(view: View, { seat, level, rng }: BotAsk<typeof options, Move>): Move {
  const { by } = view.pile.at(-1)!;
  const left = view.hands[by]!.length;
  const pile = view.pile.reduce((sum, play) => sum + play.cards.length, 0);
  const doubt = { doubt: true } as const, trust = { trust: true } as const;
  // If this play stands, the game is lost.
  if (!left) return level === 1 && rng.chance(1, 3) ? trust : doubt;
  const lie = doubtful(view, seat, level, rng);
  if (level === 1) return lie >= 95 ? (rng.chance(2, 3) ? doubt : trust) : rng.chance(1, 14) ? doubt : trust;
  if (lie === 100) return doubt;
  if (level === 3) return ponder(view, seat, [trust, doubt], steps(view.o), lie, rng);
  // The more there are to catch a lie, the less each has to gain by it. A thin
  // pile is cheap to be wrong about, and someone with few cards must be stopped.
  let need = level === 2 ? 74 + Math.min(16, 4 * (view.seats - 2)) : 80 + Math.min(12, 4 * (view.seats - 2));
  if (pile <= 3) need -= 8;
  if (left <= 3) need -= 14;
  if (pile > 8 && view.hand.length < 6) need += 8;
  if (level === 2) need += rng.below(25) - 8;
  return lie >= need ? doubt : trust;
}

/**
 * The cards to keep for an honest last play, and how many others to lay down
 * now to come out right: the last play is always doubted. Only where the ranks
 * to come are certain, and near the end.
 */
function finish(view: View, as: number): { keep: Card[]; now: number } | null {
  const { hand, o } = view;
  if (o.ranks !== 'up' || hand.length > 9) return null;
  const pace = Math.min(o.most, 2);
  for (let turns = 1; turns <= 13; turns++) {
    const all = hand.filter((card) => rank(card) === (as + turns * view.seats) % 13).slice(0, o.most);
    // Fewer of them will do if the turns until then need more cards.
    for (let n = all.length; n > 0; n--) {
      const rest = hand.length - n;
      if (rest >= turns && rest <= turns * pace) return { keep: all.slice(0, n), now: Math.max(1, rest - (turns - 1) * pace) };
    }
  }
  return null;
}

function lead(view: View, { seat, level, rng }: BotAsk<typeof options, Move>): Move {
  const { hand, o } = view;
  const pile = view.pile.reduce((sum, play) => sum + play.cards.length, 0);
  // The rank it has most of, and of two alike either.
  const as = rng.shuffle(claims(view)).reduce((best, one) => (count(hand, one) > count(hand, best) ? one : best));
  const true_ = hand.filter((card) => rank(card) === as).slice(0, o.most);
  if (true_.length === hand.length) return { cards: true_, as };
  const plan = level > 1 ? finish(view, as) : null;
  const others = rng.shuffle(hand.filter((card) => rank(card) !== as && !plan?.keep.includes(card)));
  if (level > 1) {
    // What will be of use last goes first; of a set, that is a pity.
    const worth = (card: Card) => 4 * count(hand, rank(card)) - 3 * wait({ steps: steps(o), seats: view.seats }, rank(card), as);
    others.sort((a, b) => worth(a) - worth(b));
  }
  let cards = true_;
  if (!cards.length) {
    const two = o.most > 1 && others.length > 2 && rng.chance([0, 1, 2, 3][level]!, 12);
    cards = others.slice(0, two ? 2 : 1);
  } else if (cards.length < Math.min(o.most, 3) && others.length && pile < hand.length && rng.chance([0, 1, 2, 1][level]!, 14)) cards = [...cards, others[0]!];
  if (plan && cards.length < plan.now) cards = [...new Set([...true_, ...others])].slice(0, plan.now);
  // A lie with the last card is always found out: hold one back.
  if (cards.length === hand.length && cards.length > 1) cards = true_.length ? true_ : cards.slice(0, 1);
  if (level < 3) return { cards, as };
  const tries: Move[] = [{ cards, as }];
  for (const as of claims(view)) {
    const fit = hand.filter((card) => rank(card) === as).slice(0, o.most);
    const rest = others.filter((card) => rank(card) !== as);
    for (let n = Math.max(0, fit.length - 1); n <= fit.length; n++) {
      for (let lies = n < fit.length ? 0 : 0; lies <= 3; lies++) {
        const play = [...fit.slice(0, n), ...rest.slice(0, lies)];
        if (play.length && play.length <= o.most) tries.push({ cards: play, as });
      }
    }
  }
  return ponder(view, seat, tries, steps(o), 0, rng);
}
