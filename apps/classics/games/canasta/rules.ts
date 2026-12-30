// Canasta: sets of one rank and seven of them a canasta, with a pile that is
// taken whole. The engine has the course of a hand; here are the first melds,
// the frozen pile, the threes, the second hand of Hand and Foot, going out with
// a partner, and the count.
import { laid, letGo, meldGame, playedTo, type State as EngineState, type View as EngineView } from '../../kit/engines/melds/rules.ts';
import { cardName, choice, flag, type Card, type PlayCtx } from '../../kit/rules/index.ts';
import { finish, firstMeld, frozen, FULL, isCanasta, isNatural, isRedThree, isWild, LAW, lays, meldOf, meldsOf, MIXED, NATURAL, noPile, opened, sum, wrong, type At, type Lay, type Own, type Settings, type Tally } from './law.ts';
import { think } from './mind.ts';

const options = {
  to: choice('Played to', [[0, 'One hand'], [1500, '1500'], [5000, '5000']], 5000),
  out: choice('To go out', [[1, 'One canasta'], [2, 'Two canastas']], 1, 'How many canastas your side needs before anyone on it may play their last card.'),
  draw: choice('Draw', [[1, 'One card'], [2, 'Two cards']], 1),
  pile: choice('Taking the pile', [['free', 'Easier once you have melds'], ['pair', 'Always with a pair']], 'free', 'Always with a pair: every time, the top card needs two natural cards of its rank from your hand.'),
  foot: flag('Hand and Foot', false, 'Everyone has a second hand of eleven, taken up when the first is played. One pack more than there are players.'),
};
export type Move = Partial<Lay> & {
  draw?: true;
  take?: number;
  stop?: true;
  throw?: Card;
  /** Play every card you hold. */
  out?: true;
  /** Ask your partner whether to go out; and the answer. */
  ask?: true;
  yes?: boolean;
  go?: true | 'all';
};
export type State = EngineState<Settings, Own>;
/** `at.end.how`: 'out', or 'dry' when the stock is gone. */
export type View = EngineView<Settings, Own>;

const SECOND = 11;
const packs = (o: Settings, seats: number): number => (o.foot ? seats + 1 : 2);
/** Cards that lie at the bottom of the stock, to be second hands. Nobody has seen them, so they are any eleven. */
const kept = (at: State): number => at.own.foot.filter(Boolean).length * SECOND;

/** Red threes never stay in a hand: they lie on the table, each with another card in its place. False when the stock has none. */
function layReds(at: State, seat: number, ctx: PlayCtx, replaced = true): boolean {
  for (;;) {
    const reds = at.hands[seat]!.filter(isRedThree);
    if (!reds.length) return true;
    for (const card of reds) letGo(at, seat, card);
    at.own.reds[at.sides[seat]!]!.push(...reds);
    ctx.note('flip', { seat, cards: reds });
    if (!replaced) return true;
    const more = at.stock.splice(-Math.min(reds.length, at.stock.length - kept(at)) || at.stock.length);
    at.hands[seat]!.push(...more);
    at.got.push(...more);
    if (more.length < reds.length) return false;
  }
}

/** Lays cards of one rank on the table: on the meld of that side, or as a new one. */
function put(at: State, seat: number, of: number, cards: Card[], ctx: PlayCtx): void {
  const side = at.sides[seat]!;
  let meld = meldOf(at, side, of);
  if (!meld) at.table.push((meld = { kind: 'set', low: of, cards: [], seat, by: [] }));
  const before = meld.cards.length;
  meld.cards.push(...cards);
  meld.by.push(...cards.map(() => seat));
  for (const card of cards) letGo(at, seat, card);
  // The top card of the pile is on the table, so what froze it is over.
  if (at.owes >= 0) at.own.iced = false;
  else at.own.busy = true;
  at.own.down[side]! += sum(cards);
  laid(at, seat);
  ctx.note('stack', { seat, cards });
  if (before < FULL && isCanasta(meld)) ctx.note('promote', { seat, cards: [] });
}

const told = (cards: Card[]): string => `lay ${cards.map(cardName).join(' ')}`;

/** Plays a whole hand. */
function goOut(at: State, seat: number, ctx: PlayCtx): void {
  const way = finish(at, at.hands[seat]!, seat)!;
  for (const { of, cards } of way.lays) put(at, seat, of, cards, ctx);
  if (way.threes.length) put(at, seat, 2, way.threes, ctx);
  if (way.throws >= 0) {
    letGo(at, seat, way.throws);
    at.pile.push(way.throws);
    at.from.push(seat);
    ctx.note('discard', { seat, card: way.throws });
  }
  at.end = { by: seat, how: 'out' };
}

/** All of it in one turn, with a canasta and nothing on a partner's melds. */
function concealed(at: State, seat: number): boolean {
  const mine = at.table.filter((meld) => meld.by.includes(seat));
  return !at.o.foot && at.first[seat] === at.turns && mine.every((meld) => meld.by.every((one) => one === seat)) && mine.some(isCanasta);
}

function tally(at: State, side: number): Tally {
  const melds = meldsOf(at, side), full = melds.filter(isCanasta);
  const natural = full.filter(isNatural).length, mixed = full.length - natural;
  const by = at.end!.by;
  const reds = at.own.reds[side]!.length, all = reds * 100 + (reds === 4 && !at.o.foot ? 400 : 0);
  const left = at.sides.reduce((points, one, seat) => points + (one === side ? sum(at.hands[seat]!) + sum(at.own.feet[seat]!) : 0), 0);
  const count = {
    natural, mixed, melds: melds.reduce((points, meld) => points + sum(meld.cards), 0),
    // Red threes count against a side that has laid nothing else down.
    reds: melds.length || !all ? all : -all,
    out: by >= 0 && at.sides[by] === side ? (concealed(at, by) ? 200 : 100) : 0, left,
  };
  return { ...count, total: natural * NATURAL + mixed * MIXED + count.melds + count.reds + count.out - left };
}

export const game = meldGame<typeof options, Own, Move>({
  options,
  check: (o) => (o.foot && o.pile !== 'pair' ? 'In Hand and Foot the pile is always taken with a pair.' : null),
  seats: [2, 4],
  sides: (_, seats) => (seats === 4 ? [0, 1, 0, 1] : Array.from({ length: seats }, (_, seat) => seat)),
  law: () => LAW,
  pack: (o, seats) => Array.from({ length: packs(o, seats) }, (_, deck) => Array.from({ length: 54 }, (_, face) => deck * 64 + face)).flat(),
  each: ({ o, seats }) => (o.foot ? SECOND : seats === 2 ? 15 : seats === 3 ? 13 : 11),
  dealt(at, ctx) {
    const sides = Math.max(...at.sides) + 1;
    const none = () => Array.from({ length: at.seats }, (): Card[] => []);
    at.own = {
      reds: none().slice(0, sides), need: Array.from({ length: sides }, (_, side) => firstMeld(at.scores[at.sides.indexOf(side)]!)), down: Array(sides).fill(0),
      iced: false, took: false, busy: false, asks: -1, no: false, foot: Array(at.seats).fill(at.o.foot), count: null, feet: none(),
    };
    for (let seat = 0; seat < at.seats; seat++) layReds(at, seat, ctx);
    at.got = [];
    // A wild card or a red three turned up freezes the pile, and gets a card on top of it.
    while (isWild(at.pile.at(-1)!) || isRedThree(at.pile.at(-1)!)) {
      at.own.iced = true;
      at.pile.push(at.stock.pop()!);
      at.from.push(-1);
    }
  },
  draws: (o) => o.draw,
  turned(at) {
    Object.assign(at.own, { took: false, busy: false, no: false });
  },
  drawn(at, seat, ctx) {
    at.own.took = at.owes >= 0;
    // With the last card a red three, there is none in its place, and the hand is over.
    if (!layReds(at, seat, ctx, !at.own.took)) at.end = { by: -1, how: 'dry' };
  },
  reach: () => 'all',
  barred: (at, seat) => noPile(at, at.hands[seat]!, seat),
  owed: (_, cards) => cards.at(-1)!,
  lays: false,
  acts: {
    moves(at, seat) {
      const hand = at.hands[seat]!;
      const ends = !!finish(at, hand, seat);
      const partner = at.seats === 4 && !at.own.busy && hand.length > 1;
      return [...lays(at, hand, seat), ...(ends ? [{ out: true as const }, ...(partner ? [{ ask: true as const }] : [])] : [])];
    },
    judge(at, seat, move) {
      const { lay, on, ...more } = move;
      // The engine would act on whatever else came with the cards.
      return lay && !Object.keys(more).length ? wrong(at, at.hands[seat]!, seat, { lay, on }) : undefined;
    },
    play(at, seat, move, ctx) {
      if (move.out) goOut(at, seat, ctx);
      else if (move.ask) {
        at.own.asks = seat;
        // What was drawn is not for the partner to see.
        Object.assign(at, { phase: 'asked', turn: (seat + 2) % 4, got: [] });
        ctx.note('alert', { seat });
      } else {
        const real = move.lay!.find((card) => !isWild(card));
        put(at, seat, real === undefined ? move.on! : LAW.rank(real), move.lay!, ctx);
      }
    },
    say(at, seat, move) {
      if (move.ask) return 'may I go out?';
      if (move.lay) return told(move.lay);
      // One step that empties the hand looks the same to the others, however it was chosen.
      const { lays, threes, throws } = finish(at, at.hands[seat]!, seat)!;
      const melds = [...lays.map((one) => one.cards), ...(threes.length ? [threes] : [])];
      return melds.length + Number(throws >= 0) > 1 ? 'goes out' : melds.length ? told(melds[0]!) : `discard ${cardName(throws)}`;
    },
  },
  steps: {
    asked: {
      moves: () => [{ yes: true }, { yes: false }],
      play(at, _, { yes }, ctx) {
        const seat = at.own.asks;
        Object.assign(at, { phase: 'play', turn: seat });
        Object.assign(at.own, { asks: -1, no: !yes });
        ctx.note('pass', { yes });
        if (yes) goOut(at, seat, ctx);
      },
      say: (_, __, { yes }) => (yes ? 'yes, go out' : 'no, play on'),
    },
  },
  tied(at, seat) {
    const side = at.sides[seat]!, { need, down } = at.own;
    return down[side] && !opened(at, side) ? `Your first melds have to count ${need[side]}. So far it is ${down[side]}.` : null;
  },
  emptied(at, seat, ctx) {
    if (!at.own.foot[seat]) return;
    at.own.foot[seat] = false;
    at.hands[seat] = at.stock.splice(-SECOND);
    ctx.note('deal', { seat });
    layReds(at, seat, ctx);
  },
  spare: kept,
  goesOn: () => true,
  // With the stock gone, a card that fits a meld of your side has to be taken.
  must: (at, seat) => !frozen(at, at.sides[seat]!) && !!meldOf(at, at.sides[seat]!, LAW.rank(at.pile.at(-1)!)),
  longest: 90,
  score(at) {
    at.own.feet = at.own.foot.map((left) => (left ? at.stock.splice(-SECOND) : []));
    at.own.count = at.own.reds.map((_, side) => tally(at, side));
    return at.sides.map((side) => at.own.count![side]!.total);
  },
  ends(at) {
    const over = playedTo(at, at.o.to ? { to: at.o.to, hands: 20 } : {});
    return over && !at.o.to ? { ...over, reason: at.end!.how === 'out' ? 'All cards played' : 'No cards left to draw' } : over;
  },
  bot: (view, ask) => think(view, ask),
});
