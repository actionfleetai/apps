// Pinochle: bid on what you will meld and take, name the trump, show your
// melds and play for the counters. The tricks themselves are the engine's; the
// auction, the melds, the widow of three players, the stock of two and the
// score are here.
import { choice, flag, refuse, suit, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import { bidding, open, PASS, passing, playedTo, settle, trickGame, type Move as Any, type Open, type State as At, type Step, type Tricks, type View as Seen } from '../../kit/engines/tricks/rules.ts';
import { bestTrump, bidFor, chooseMeld, give, givesUp, likes, putAway } from './bot.ts';
import { inTricks, melds, nextMelds, points, power, scale, sum, type Meld } from './cards.ts';

const options = {
  players: choice('Players', [[4, 'Four, partners'], [3, 'Three'], [2, 'Two']], 4, 'Three bid for a widow of three cards. Two do not bid: they draw from a stock and lay down one meld at a time.'),
  passing: choice('Passing cards', [[0, 'None'], [3, 'Three'], [4, 'Four']], 0, 'Four players: the bidder’s partner hands over cards once trump is named, and gets as many back.'),
  counting: choice('Counting', [['ones', 'In ones'], ['tens', 'In tens']], 'ones', 'In ones: ace, ten and king count 1. In tens: ace 11, ten 10, king 4, queen 3, jack 2, and everything else ten times as much.'),
  doubles: choice('Two of the same meld', [['large', 'Far more'], ['plain', 'Twice']], 'large', 'Far more: two pinochles 30, two runs 150, aces around twice 100. Twice: just double.'),
  least: choice('First bid', [[15, '15'], [20, '20'], [25, '25']], 20, 'What a bid has to be at least. In tens, ten times as much.'),
  widow: flag('Widow shown', true, 'Three players: everyone sees the three cards that the highest bidder takes.'),
  target: choice('Play to', [[0, 'One hand'], [50, '50'], [100, '100'], [150, '150']], 150, 'In tens it is 500, 1000 or 1500.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** What each seat has laid down. */
  melds: Meld[][];
  /** Who has not looked at the melds yet. */
  unread: number[];
  /** The three cards the bidder took, if they were shown. */
  widow: Card[];
  /** The bidder gave the hand up. */
  quit: boolean;
  /** Two players: who may lay down a meld before both draw, or -1. */
  melder: number;
}
export interface Move extends Any {
  trump?: number;
  /** Give the hand up, and lose the bid. */
  quit?: true;
  /** Two players: lay these cards down, or none. */
  meld?: Card[];
}
export type State = At<O, Own>;
export type View = Seen<O, Own>;

/** The most that can be bid. */
const MOST = 100;
const partner = (at: Open): number => (at.seats === 4 && at.maker >= 0 ? (at.maker + 2) % 4 : -1);
const total = (at: Open, seat: number, of: (seat: number) => number): number => at.sides.reduce((all, side, n) => all + (side === at.sides[seat] ? of(n) : 0), 0);
export const meldOf = (at: Open<O, Own>, seat: number): number => total(at, seat, (n) => sum(at.own.melds[n]!));

// ---------- before play ----------

function mayBid(at: State): number[] {
  const by = scale(at.o);
  const next = at.maker < 0 ? at.o.least * by : at.bids[at.maker]! + by;
  // Everyone else has passed: the dealer has to bid.
  if (at.maker < 0 && at.bids.filter((bid) => bid === PASS).length === at.seats - 1) return [next];
  return [PASS, ...Array.from({ length: Math.max(0, MOST - next / by + 1) }, (_, n) => next + n * by)];
}
const bids = bidding<State>({ rounds: 'auction', bids: mayBid, quick: bidFor, tries: (at) => mayBid(at).slice(0, 2) });

const trump: Step<State, Move> = {
  name: 'trump',
  begin(at, ctx) {
    if (at.seats !== 3) return;
    const widow = at.rest.splice(0);
    at.hands[at.maker]!.push(...widow);
    at.got = at.hands.map((_, seat) => (seat === at.maker ? [...widow] : []));
    if (at.o.widow) {
      at.own.widow = widow;
      at.sure.push(...widow.map((card) => ({ card, seat: at.maker, by: -1 })));
    }
    ctx.note('draw', { seat: at.maker });
  },
  turn: (at) => (at.trump < 0 ? [at.maker] : []),
  moves: () => [0, 1, 2, 3].map((one) => ({ trump: one })),
  play(at, seat, move, ctx) {
    at.trump = move.trump!;
    ctx.note('reveal', { seat, suit: at.trump });
  },
  say: (_at, _seat, move) => `Makes ${'♣♦♥♠'[move.trump!]} trump`,
  quick: (at, seat) => ({ trump: bestTrump(at, seat) }),
};

const over = passing<State>({ name: 'give', count: (at) => at.o.passing, to: (at, seat) => (at.o.passing && seat === partner(at) ? at.maker : -1), quick: give });
const back = passing<State>({ name: 'back', count: (at) => at.o.passing, to: (at, seat) => (at.o.passing && seat === at.maker ? partner(at) : -1), quick: putAway });

/** Three players: the bidder puts three cards away again. They count for the bidder, and nobody sees them. */
const bury: Step<State, Move> = {
  name: 'bury',
  turn: (at) => (at.seats === 3 && !at.rest.length ? [at.maker] : []),
  // Far too many to list.
  moves: () => null,
  play(at, seat, move, ctx) {
    const cards = move.give;
    if (!Array.isArray(cards) || cards.length !== 3 || new Set(cards).size !== 3) return refuse('give', 'Choose three cards.');
    if (!cards.every((card) => at.hands[seat]!.includes(card))) return refuse('card', 'That card is not in your hand.');
    at.hands[seat] = at.hands[seat]!.filter((card) => !cards.includes(card));
    at.rest = [...cards];
    // Which of the widow are still in the hand is nobody else's business.
    at.sure = cards.map((card) => ({ card, seat: -1, by: seat }));
    ctx.note('discard', { seat });
  },
  say: () => 'Puts three cards away',
  quick: (at, seat) => ({ give: putAway(at, seat) }),
};

/** Everything laid down is known to be in that hand. */
function known(at: State, seat: number, cards: Card[]): void {
  at.sure = at.sure.filter((one) => one.seat < 0 || !cards.includes(one.card));
  at.sure.push(...cards.map((card) => ({ card, seat, by: -1 })));
}
/** The melds are laid down, all at once, and everyone looks at them. The bidder may still give up. */
const showing: Step<State, Move> = {
  name: 'meld',
  begin(at, ctx) {
    if (at.seats === 2) return;
    at.own.melds = at.hands.map((hand) => melds(hand, at.trump, at.o));
    at.own.unread = at.hands.map((_, seat) => seat);
    at.own.melds.forEach((list, seat) => known(at, seat, [...new Set(list.flatMap((one) => one.cards))]));
    ctx.note('meld');
  },
  turn: (at) => at.own.unread,
  moves: (at, seat) => [{ go: true }, { go: 'all' }, ...(seat === at.maker && meldOf(at, seat) < at.bids[seat]! ? [{ quit: true as const }] : [])],
  play(at, seat, move, ctx) {
    const { own } = at;
    own.unread = move.go === true ? own.unread.filter((one) => one !== seat) : [];
    if (!move.quit) return;
    own.quit = true;
    settle(spec, at, ctx);
  },
  say: (_at, _seat, move) => (move.quit ? 'Gives the hand up' : ''),
  quick: (at, seat) => (givesUp(at, seat) ? { quit: true } : { go: true }),
  tries: (at, seat) => [{ go: true }, ...(seat === at.maker && at.bids[seat]! - meldOf(at, seat) > inTricks(at.o) * 4 / 5 ? [{ quit: true as const }] : [])],
};

// ---------- two players, while there is a stock ----------

const HELD = 12;
/** Nines of trump count for whoever takes a trick, and the first is changed for the card turned up. */
function nines(at: State, seat: number, ctx: PlayCtx): void {
  const mine = at.own.melds[seat]!;
  for (const card of at.hands[seat]!.filter((one) => suit(one) === at.trump && power(one) === 0)) {
    if (mine.some((one) => one.kind === 'nine' && one.cards.includes(card))) continue;
    mine.push({ kind: 'nine', of: at.trump, twice: false, cards: [card], points: scale(at.o) });
    ctx.note('score', { seat, nine: true });
    if (power(at.turned) === 0) {
      known(at, seat, [card]);
      continue;
    }
    at.hands[seat] = [...at.hands[seat]!.filter((one) => one !== card), at.turned];
    at.sure = at.sure.filter((one) => one.card !== at.turned && one.card !== card);
    known(at, seat, [at.turned]);
    at.sure.push({ card, seat: -1, by: -1 });
    at.turned = at.rest[0] = card;
  }
}
/** The winner of the trick draws first. The card turned up is the last. */
function drawTwo(at: State, first: number, ctx: PlayCtx): void {
  at.got = [[], []];
  for (const seat of [first, 1 - first]) {
    const card = at.rest.pop()!;
    at.hands[seat]!.push(card);
    at.got[seat] = [card];
    if (card === at.turned) {
      known(at, seat, [card]);
      at.sure = at.sure.filter((one) => one.seat >= 0);
      at.turned = -1;
    }
  }
  ctx.note('draw', { seat: first });
}
const drawing: Step<State, Move> = {
  name: 'draw',
  turn: (at) => (at.own.melder < 0 ? [] : [at.own.melder]),
  moves: (at, seat) => [...nextMelds(at.hands[seat]!, at.own.melds[seat]!, at.trump, at.o).map((one) => ({ meld: one.cards })), { meld: [] }],
  play(at, seat, move, ctx) {
    const { own } = at;
    const one = nextMelds(at.hands[seat]!, own.melds[seat]!, at.trump, at.o).find(({ cards }) => cards.join() === move.meld!.join());
    if (one) {
      own.melds[seat]!.push(one);
      known(at, seat, one.cards);
      ctx.note('meld', { seat, points: one.points });
    }
    own.melder = -1;
    drawTwo(at, seat, ctx);
  },
  say(at, seat, move) {
    const one = nextMelds(at.hands[seat]!, at.own.melds[seat]!, at.trump, at.o).find(({ cards }) => cards.join() === move.meld!.join());
    return one ? `Melds ${one.points}` : '';
  },
  quick: (at, seat) => ({ meld: chooseMeld(at, seat) }),
};

// ---------- the game ----------

export const spec: Tricks<typeof options, Own, Move> = {
  options,
  check: (o) => (o.passing && o.players !== 4 ? 'Cards are handed to a partner: that takes four players.' : null),
  seats: ({ players }) => [players, players],
  sides: (_o, seats) => Array.from({ length: seats }, (_, n) => (seats === 4 ? n % 2 : n)),
  pack: () => [0, 1].flatMap((deck) => Array.from({ length: 52 }, (_, face) => deck * 64 + face)).filter((card) => power(card) >= 0),
  each: (at) => (at.seats === 3 ? 15 : HELD),
  dealt(at) {
    at.own = { melds: at.hands.map(() => []), unread: [], widow: [], quit: false, melder: -1 };
    if (at.seats !== 2) return;
    at.turned = at.rest[0]!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: -1, by: -1 });
    // A nine turned up counts for whoever dealt it.
    if (power(at.turned) === 0) at.own.melds[at.dealer]!.push({ kind: 'nine', of: at.trump, twice: false, cards: [at.turned], points: scale(at.o) });
  },
  steps: [{ ...bids, turn: (at) => (at.seats === 2 ? [] : bids.turn(at)) }, trump, over, back, bury, showing, drawing],
  leads: (at) => at.trick?.won ?? (at.seats === 2 ? 1 - at.dealer : at.maker),
  power: (_at, card) => power(card),
  points: (at, card) => points(at.o, card),
  // Two players owe nothing while there is a stock, and then need beat only a trump.
  duty: (at) => (at.seats > 2 ? { trump: 'must', beat: true } : at.piles[0]!.length + at.piles[1]!.length < 24 ? { free: true } : { trump: 'must', beat: open(at)?.led === at.trump }),
  played(at, _seat, ctx) {
    const { won } = at.trick!;
    if (won < 0) return;
    if (at.hands.every((hand) => !hand.length)) {
      at.taken[won]! += scale(at.o);
      // What the bidder put away.
      if (at.seats === 3) at.taken[at.maker]! += at.rest.reduce((all, card) => all + points(at.o, card), 0);
    }
    if (at.seats > 2 || !at.rest.length) return;
    nines(at, won, ctx);
    if (nextMelds(at.hands[won]!, at.own.melds[won]!, at.trump, at.o).length) {
      at.own.melder = won;
      at.phase = 'draw';
    } else drawTwo(at, won, ctx);
  },
  score(at) {
    return at.sides.map((side, seat) => {
      const meld = meldOf(at, seat), made = meld + total(at, seat, (n) => at.taken[n]!);
      if (at.seats === 2) return made;
      if (side === at.sides[at.maker]) return !at.own.quit && made >= at.bids[at.maker]! && total(at, seat, (n) => at.tricks[n]!) ? made : -at.bids[at.maker]!;
      // Melds count only with a trick to go with them.
      return at.own.quit ? meld : total(at, seat, (n) => at.tricks[n]!) ? made : 0;
    });
  },
  ends(at) {
    const goal = at.o.target * scale(at.o);
    // The bidder counts first, however much the others have.
    if (goal && at.maker >= 0 && at.scores[at.maker]! >= goal) return { winners: at.sides.flatMap((side, n) => (side === at.sides[at.maker] ? [n] : [])), reason: `Played to ${goal} points`, scores: at.scores };
    return playedTo(at, { to: goal });
  },
  likes,
};
export const game = trickGame(spec);
