// Whist: follow suit, trumps beat the rest, and every trick over an even share
// is a point: with partners, over six. The tricks themselves are the engine's;
// trump, honours, knockout and the count are here.
import { ACE, choice, div, flag, high, JACK, rank, suit, SUITS, type Card, type Values } from '../../kit/rules/index.ts';
import { nextIn, plain, playedTo, trickGame, type Look, type Move as Any, type Open, type State as At, type View as Seen } from '../../kit/engines/tricks/rules.ts';

const options = {
  play: choice('Who plays whom', [['partners', 'Partners'], ['alone', 'Everyone alone'], ['knockout', 'Knockout']], 'partners', 'Knockout: seven cards each, then one fewer every hand. Whoever takes no trick is out.'),
  trump: choice('Trump', [['last', 'A card turned up'], ['turns', 'Each suit in turn'], ['winner', 'The winner chooses'], ['none', 'None']], 'last', 'In turn: hearts, clubs, diamonds, spades. The winner is whoever took the most tricks in the hand before.'),
  honours: flag('Honours', false, 'The ace, king, queen and jack of trumps. A side dealt three of them scores 2, and 4 for all four.'),
  target: choice('Play to', [[0, 'One hand'], [5, '5 points'], [7, '7 points'], [10, '10 points']], 5, 'Knockout has no points: it goes on until one player is left.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Who led first in this hand. */
  first: number;
  /** The first suit each seat led of its own choice, or -1. Not trumps: it is what it has most of, as a rule. */
  suits: number[];
  /** Honours each seat has played: after the last card, all that it was dealt. */
  honours: number[];
  /** Points each seat's side was given for them. */
  extra: number[];
  /** Whoever took the most tricks in the hand before. */
  most: number[];
  /** Knockout: who is out of the game. */
  out: boolean[];
}
export interface Move extends Any {
  /** Make this suit trump. */
  trump?: number;
}
export type State = At<O, Own>;
export type View = Seen<O, Own>;

/** Which suit is trump in the first hand, the second, and so on. */
const TURNS = [2, 0, 1, 3];
const isHonour = (card: Card): boolean => rank(card) === ACE || rank(card) >= JACK;
/** Cards that everyone is dealt. Two players leave half the pack unseen. */
const each = ({ o, no, seats }: Open<O>): number => (o.play === 'knockout' ? 7 - no : seats === 2 ? 13 : div(52, seats));
/** An even share of the tricks: those count nothing. */
export const book = (at: Open<O>): number => div(each(at), at.o.play === 'partners' ? 2 : at.seats);
/** What a seat's side adds up to. */
export const together = (at: Open, seat: number, list: number[]): number => list.reduce((sum, n, other) => sum + (at.sides[other] === at.sides[seat] ? n : 0), 0);

// ---------- the computer player ----------

/** What a hand would be worth with this suit as trump. */
const strength = (hand: Card[], trump: number): number => hand.reduce((sum, card) => sum + (suit(card) === trump ? 10 + high(card) : 0), 0);

/** Leading: from the long suit, a partner's suit back, trumps to draw them, and nothing into a void. */
function leads(look: Look, at: State): (card: Card) => number {
  const { trump, sides, own } = at;
  const foes = look.after.filter((seat) => sides[seat] !== sides[look.seat]);
  const partner = look.after.find((seat) => sides[seat] === sides[look.seat]);
  const trumps = look.mine(trump).length;
  // Trumps that others hold, as far as anyone knows.
  const drawn = trump < 0 || !look.left(trump) || foes.every((seat) => look.out(seat, trump) === 100);
  const about = SUITS.map((_, s) => {
    const cards = look.mine(s).sort((a, b) => high(b) - high(a));
    if (s === trump) return { cards, worth: drawn ? -70 : trumps > 4 || trumps * 2 > look.left(trump) ? 34 : -12 };
    const ruffed = drawn ? 0 : Math.max(...foes.map((seat) => (look.out(seat, trump) < 100 ? look.out(seat, s) : 0)));
    let worth = Math.min(6, cards.length) * 4 - div(ruffed, 2);
    if (partner !== undefined) {
      if (own.suits[partner] === s) worth += 40;
      // A void partner has a trump for it.
      if (!drawn && look.out(partner, s) === 100 && look.out(partner, trump) < 100 && ruffed < 60) worth += 40;
    }
    if (!drawn && cards.length === 1 && trumps > 0 && trumps < 4) worth += 14;
    // A guarded king or queen takes its trick if somebody else leads the suit.
    if (cards.length > 1 && cards.length < 4 && [1, 2].includes(look.above(cards[0]!)) && look.above(cards[1]!) > 2) worth -= 16;
    return { cards, worth };
  });
  return (card) => {
    const { cards, worth } = about[suit(card)]!;
    const at = cards.indexOf(card), below = cards[at + 1];
    // The top of a sequence drives out the cards above it; the fourth best says that there are four.
    const top = at < 2 && below !== undefined && look.above(card) > 0 && look.above(card) < 3 && look.above(below) === look.above(card) ? 34 : 0;
    return plain(look, card) + worth + top + (at === 3 ? 5 : 0);
  };
}

function likes(look: Look, at: State): (card: Card) => number {
  if (look.led < 0) return leads(look, at);
  // Second hand low: a partner may still take it, and so may whoever plays third.
  const second = look.top >= 0 && at.trick!.cards.length === 1 && look.after.length > 1;
  return (card) => plain(look, card) - (second && look.takes(card) < 80 ? div(high(card) * 3, 2) : 0);
}

export const game = trickGame<typeof options, Own, Move>({
  options,
  check(o) {
    if (o.honours && o.play === 'knockout') return 'Knockout has no points, and so no honours.';
    if (o.honours && o.trump === 'none') return 'Honours are trumps: they need a trump suit.';
    return null;
  },
  seats: (o) => (o.play === 'partners' ? [4, 4] : [2, 7]),
  sides: (o, seats) => Array.from({ length: seats }, (_, seat) => (o.play === 'partners' ? seat % 2 : seat)),
  pack: () => Array.from({ length: 52 }, (_, card) => card),
  each: (at, seat) => (at.own.out?.[seat] ? 0 : each(at)),
  dealt(at, ctx) {
    const { o, own } = at;
    const none = at.scores.map(() => 0);
    at.own = { first: nextIn(at, own.first ?? at.dealer), suits: none.map(() => -1), honours: none, extra: [...none], most: own.most ?? [], out: own.out ?? none.map(() => false) };
    if (o.trump === 'turns') at.trump = TURNS[at.no % 4]!;
    // Those who took as many tricks cut the cards for it.
    else if (o.trump === 'winner' && at.no) at.maker = ctx.rng.pick(at.own.most);
    else if (o.trump !== 'none') {
      // The last card is the dealer's. When some are left, it is the next one.
      const holder = at.rest.length ? -1 : at.dealer;
      at.turned = (at.rest.length ? at.rest : at.hands[at.dealer]!).at(-1)!;
      at.trump = suit(at.turned);
      at.sure.push({ card: at.turned, seat: holder, by: -1 });
    }
  },
  steps: [{
    name: 'trump',
    begin: (at) => void (at.turn = at.maker),
    turn: (at) => (at.maker >= 0 && at.trump < 0 ? [at.maker] : []),
    moves: () => SUITS.map((_, trump) => ({ trump })),
    play(at, seat, { trump }, ctx) {
      at.trump = trump!;
      ctx.note('bid', { seat, trump });
    },
    say: (_at, _seat, { trump }) => `Trump: ${SUITS[trump!]}`,
    quick(at, seat) {
      const worth = SUITS.map((_, trump) => strength(at.hands[seat]!, trump));
      return { trump: worth.indexOf(Math.max(...worth)) };
    },
  }],
  // The first lead goes round those who are in, whoever dealt.
  leads: (at) => at.own.first,
  played(at, seat) {
    const { cards } = at.trick!, card = cards.at(-1)!;
    if (cards.length === 1 && at.own.suits[seat]! < 0 && suit(card) !== at.trump) at.own.suits[seat] = suit(card);
    if (suit(card) === at.trump && isHonour(card)) at.own.honours[seat]!++;
  },
  score(at) {
    const { o, own, scores, tricks } = at;
    const most = Math.max(...tricks);
    own.most = tricks.flatMap((n, seat) => (n === most ? [seat] : []));
    if (o.play === 'knockout') {
      own.out = own.out.map((out, seat) => out || !tricks[seat]);
      return [...tricks];
    }
    const points = tricks.map((_, seat) => Math.max(0, together(at, seat, tricks) - book(at)));
    // Tricks count first: when they end the game, honours come too late.
    if (o.honours && (!o.target || points.every((n, seat) => scores[seat]! + n < o.target))) {
      own.extra = scores.map((score, seat) => (o.target && score === o.target - 1 ? 0 : [0, 0, 0, 2, 4][together(at, seat, own.honours)]!));
    }
    return points.map((n, seat) => n + own.extra[seat]!);
  },
  ends(at) {
    const { o, own } = at;
    if (o.play === 'knockout') {
      const left = own.out.flatMap((out, seat) => (out ? [] : [seat]));
      return left.length > 1 ? null : { winners: left, reason: 'Everyone else is out' };
    }
    const end = playedTo(at, { to: o.target });
    if (!end || o.target) return end;
    // One hand with as many points: tricks decide, and nobody wins when those are the same all round.
    const took = (seat: number) => together(at, seat, at.tricks);
    const most = Math.max(...end.winners.map(took));
    const winners = end.winners.filter((seat) => took(seat) === most);
    return { ...end, winners: winners.length < at.seats ? winners : [] };
  },
  likes,
  // Knockout: to stay in is what counts, and to put the others out. Else one trick more is good even when it makes no point.
  worth: (at) => at.tricks.map((n, seat) => (at.o.play === 'knockout' ? (n ? 8 + n : 0) : at.sheet.at(-1)![seat]! * 4 + together(at, seat, at.tricks))),
});
