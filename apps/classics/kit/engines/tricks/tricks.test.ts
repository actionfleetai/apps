// Small games, made only to try what the engine offers. Each stands for a kind
// of trick game; the smallest is the example in README.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, choice, CLUBS, copy, DIAMONDS, HEARTS, isJoker, rank, rngOver, seeded, SPADES, suit, type Card } from '../../rules/index.ts';
import { start, type Trial } from '../../test/harness.ts';
import { staysHidden } from '../../test/hidden.ts';
import { redeal } from './mind.ts';
import { bidding, Look, open, PASS, passing, plain, playedTo, settle, trickGame, unbroken, type Move, type State, type Tricks } from './rules.ts';

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number, deck = 0) => (number: number): Card => cardOf(suit, number - 1, deck);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
/** A pack without the cards between the ace and `low`. */
const from = (low: number, decks = 1) => Array.from({ length: decks }, (_, deck) => Array.from({ length: 52 }, (_, face) => deck * 64 + face)).flat().filter((card) => rank(card) === 0 || rank(card) >= low - 1);
const partners = () => [0, 1, 0, 1];
const longest = (hand: Card[]) => [0, 1, 2, 3].sort((a, b) => hand.filter((card) => suit(card) === b).length - hand.filter((card) => suit(card) === a).length)[0]!;

// ---------- the games ----------

/** Whist, one hand: the last card dealt is trump, and every trick over six counts. */
const whist: Tricks = {
  options: {},
  seats: [4, 4],
  sides: partners,
  pack: () => from(2),
  each: () => 13,
  dealt(at) {
    at.turned = at.hands[at.dealer]!.at(-1)!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: at.dealer, by: -1 });
  },
  score: (at) => at.sides.map((side) => Math.max(0, at.tricks.reduce((sum, n, seat) => sum + (at.sides[seat] === side ? n : 0), 0) - 6)),
  ends: (at) => playedTo(at, {}),
  likes: (look) => (card) => plain(look, card),
};

/** Fewer cards each hand; whoever takes no trick is out. */
const knockout: Tricks<any, { out: boolean[] }> = {
  options: {},
  seats: [2, 7],
  pack: () => from(2),
  each: (at, seat) => (at.own.out?.[seat] ? 0 : 7 - at.no),
  dealt(at) {
    at.own.out ??= at.scores.map(() => false);
    at.turned = at.rest.at(-1)!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: -1, by: -1 });
  },
  score(at) {
    at.own.out = at.own.out.map((out, seat) => out || !at.tricks[seat]);
    return at.own.out.map((out) => (out ? 0 : 1));
  },
  ends: (at) => (at.own.out.filter((out) => !out).length === 1 || at.no === 6 ? playedTo(at, { hands: 1 }) : null),
  likes: (look) => (card) => plain(look, card),
};

/** Say how many you take; the bids may not add up to the tricks there are. */
const exact: Tricks = {
  options: { hook: choice('Hook', [[1, 'On'], [0, 'Off']], 1) },
  seats: [3, 7],
  pack: () => from(2),
  each: (at) => at.no + 1,
  dealt(at) {
    at.turned = at.rest.at(-1)!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: -1, by: -1 });
  },
  steps: [bidding({
    rounds: 'once',
    bids(at, seat) {
      const all = at.hands[seat]!.length;
      const sum = at.bids.reduce<number>((total, bid) => total + (bid ?? 0), 0);
      const last = at.o.hook && at.bids.filter((bid) => bid === null).length === 1;
      return Array.from({ length: all + 1 }, (_, bid) => bid).filter((bid) => !last || sum + bid !== all);
    },
    quick: (at, seat) => (at.bids.reduce<number>((total, bid) => total + (bid ?? 0), 0) === at.hands[seat]!.length ? 1 : 0),
  })],
  score: (at) => at.tricks.map((took, seat) => (took === at.bids[seat] ? 10 + took : 0)),
  ends: (at) => playedTo(at, { hands: 4 }),
  likes: (look, at) => (card) => plain(look, card, at.tricks[look.seat]! < at.bids[look.seat]! ? 100 : -100),
};

/** The jack of trumps is best, the other jack of its colour next; and the maker may play without a partner. */
const other = (suit: number) => 3 - suit;
const isLeft = (trump: number, card: Card) => trump >= 0 && rank(card) === 10 && suit(card) === other(trump);
const bowers: Tricks<any, { alone: boolean | null }, Move & { trump?: number; alone?: boolean }> = {
  options: {},
  seats: [4, 4],
  sides: partners,
  pack: () => from(9),
  each: () => 5,
  dealt: (at) => void (at.own = { alone: null }),
  steps: [{
    name: 'trump',
    begin: (at) => void (at.maker = at.turn),
    turn: (at) => (at.trump < 0 ? [at.maker] : []),
    moves: () => [0, 1, 2, 3].flatMap((trump) => [{ trump, alone: false }, { trump, alone: true }]),
    play(at, seat, { trump, alone }) {
      at.trump = trump!;
      at.own.alone = alone!;
      if (alone) at.rest.push(...at.hands[(seat + 2) % 4]!.splice(0));
    },
    say: (_at, _seat, { trump, alone }) => `Trump ${trump}${alone ? ', alone' : ''}`,
    quick: (at, seat) => ({ trump: longest(at.hands[seat]!), alone: false }),
  }],
  suit: (at, card) => (isLeft(at.trump, card) ? at.trump : suit(card)),
  power: (at, card) => (isLeft(at.trump, card) ? 20 : rank(card) === 10 && suit(card) === at.trump ? 21 : rank(card) === 0 ? 14 : rank(card) + 1),
  score: (at) => at.sides.map((side) => (at.tricks.reduce((sum, n, seat) => sum + (at.sides[seat] === side ? n : 0), 0) > 2 ? 1 : 0)),
  ends: (at) => playedTo(at, { to: 3 }),
  likes: (look) => (card) => plain(look, card),
};

/** The first card led makes trump, and trump may be played though you could follow. */
const firstLead: Tricks = {
  options: {},
  seats: [2, 7],
  pack: () => [...from(2), 52, 53],
  each: () => 6,
  dealt() {},
  steps: [bidding({ rounds: 'once', bids: (at) => [...(at.bids.filter((bid) => bid === null).length === 1 && at.maker < 0 ? [] : [PASS]), ...[2, 3, 4].filter((bid) => at.maker < 0 || bid > at.bids[at.maker]!)], quick: (at) => (at.maker < 0 ? 2 : PASS) })],
  leads: (at) => at.maker,
  suit: (at, card) => (isJoker(card) ? at.trump : suit(card)),
  power: (_at, card) => (isJoker(card) ? 1 : rank(card) === 0 ? 14 : rank(card) + 1),
  duty: { trump: 'may' },
  // A joker has no suit of its own to lead before there is trump.
  limit: (at, _seat, cards) => (at.trump < 0 ? cards.filter((card) => !isJoker(card)) : cards),
  reason: () => 'No joker makes trump.',
  played: (at) => void (at.trump < 0 && (at.trump = suit(at.trick!.cards[0]!))),
  score: (at) => at.tricks,
  ends: (at) => playedTo(at, { hands: 2 }),
  likes: (look) => (card) => plain(look, card),
};

/** An auction on four cards; trump is chosen face down and shown when someone asks; four more cards. */
const secret: Tricks<any, { chosen: number }, Move & { trump?: number; ask?: true }> = {
  options: {},
  seats: [4, 4],
  sides: partners,
  pack: () => from(7),
  each: () => 4,
  dealt: (at) => void (at.own = { chosen: -1 }),
  steps: [
    bidding({
      rounds: 'auction',
      bids: (at) => [PASS, ...[16, 17, 18, 19, 20].filter((bid) => at.maker < 0 || bid > at.bids[at.maker]!)],
      done: (at) => void (at.maker < 0 && (at.phase = 'deal')),
      quick: (at) => (at.maker < 0 ? 16 : PASS),
    }),
    {
      name: 'trump',
      turn: (at) => (at.own.chosen < 0 ? [at.maker] : []),
      moves: () => [0, 1, 2, 3].map((trump) => ({ trump })),
      play(at, _seat, { trump }) {
        at.own.chosen = trump!;
        for (const hand of at.hands) hand.push(...at.rest.splice(0, 4));
      },
      say: () => 'Chooses the trump',
      quick: (at, seat) => ({ trump: longest(at.hands[seat]!) }),
    },
  ],
  power: (_at, card) => [6, 0, 0, 0, 0, 0, 1, 2, 7, 5, 8, 3, 4][rank(card)]!,
  points: (_at, card) => ({ 10: 3, 8: 2, 0: 1, 9: 1 })[rank(card)] ?? 0,
  aside: {
    moves: (at, seat) => (at.trump < 0 && at.trick && at.trick.won < 0 && !at.hands[seat]!.some((card) => suit(card) === at.trick!.led) ? [{ ask: true }] : []),
    play: (at) => void (at.trump = at.own.chosen),
    say: () => 'Asks for the trump',
    quick(at, seat) {
      return this.moves(at, seat)[0] ?? null;
    },
  },
  hide: (view, at, seat) => void (at.trump < 0 && at.own.chosen >= 0 && seat !== at.maker && (view.own.chosen = -2)),
  suppose: (at, _seat, rng) => void (at.own.chosen === -2 && (at.own.chosen = rng.below(4))),
  score: (at) => at.sides.map((side) => at.taken.reduce((sum, n, seat) => sum + (at.sides[seat] === side ? n : 0), 0)),
  ends: (at) => playedTo(at, {}),
  likes: (look) => (card) => plain(look, card),
};

/** Two packs in one, tens above kings; you must follow, trump, and beat the trick if you can. */
const doubled: Tricks = {
  options: {},
  seats: [3, 4],
  pack: () => from(9, 2),
  each: (at) => 48 / at.seats,
  dealt: (at) => void (at.trump = at.no % 4),
  power: (_at, card) => [6, 0, 0, 0, 0, 0, 0, 0, 1, 5, 2, 3, 4][rank(card)]!,
  points: (_at, card) => [0, 9, 12].includes(rank(card)) ? 1 : 0,
  duty: { trump: 'must', beat: true },
  score: (at) => at.taken,
  ends: (at) => playedTo(at, { hands: 2 }),
  likes: (look) => (card) => plain(look, card),
};

/** Any card may be played while there is a stock; whoever takes a trick draws first. Then the duties begin. */
const stock: Tricks<any, { draws: number }, Move & { draw?: true; quit?: true }> = {
  options: {},
  seats: [2, 2],
  pack: () => from(9, 2),
  each: () => 12,
  dealt(at) {
    at.own = { draws: -1 };
    at.turned = at.rest[0]!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: -1, by: -1 });
  },
  duty: (at) => (at.piles.flat().length < 24 ? { free: true } : { trump: 'must', beat: open(at)?.led === at.trump }),
  steps: [{
    name: 'draw',
    turn: (at) => (at.own.draws < 0 ? [] : [at.own.draws]),
    moves: () => [{ draw: true }, { quit: true }],
    play(at, seat, { quit }, ctx) {
      at.own.draws = -1;
      if (quit) return settle(stock, at, ctx);
      for (const n of [seat, 1 - seat]) at.hands[n]!.push(at.rest.pop()!);
      if (!at.rest.length) at.sure = at.sure.map((one) => (one.card === at.turned ? { ...one, seat: 1 - seat } : one));
    },
    say: () => 'Draws',
    quick: () => ({ draw: true }),
  }],
  leads: (at) => at.trick?.won ?? 1 - at.dealer,
  played(at) {
    if (at.trick!.won < 0 || !at.rest.length) return;
    at.own.draws = at.trick!.won;
    at.phase = 'draw';
  },
  score: (at) => at.tricks,
  ends: (at) => playedTo(at, { hands: 2 }),
  likes: (look) => (card) => plain(look, card),
};

const all: Record<string, [Tricks<any, any, any>, number[]]> = { whist: [whist, [4]], knockout: [knockout, [2, 7]], exact: [exact, [3, 6]], bowers: [bowers, [4]], firstLead: [firstLead, [2, 5]], secret: [secret, [4]], doubled: [doubled, [3, 4]], stock: [stock, [2]] };

// ---------- all of them ----------

type At = Trial<State<any, any>, any>;
for (const [name, [spec, seats]] of Object.entries(all)) {
  const game = trickGame(spec);

  test(`${name}: plays to its end, and no seat is told what it should not know`, () => {
    for (const n of seats) assert.ok(staysHidden(game, {}, { seats: n, seed: n }), 'nothing was dealt again');
  });

  test(`${name}: computer players finish it with legal moves, in time`, () => {
    for (const n of seats) {
      const at = start(game, {}, { seats: n, seed: 40 + n }) as At;
      const rng = rngOver(seeded(1, 2, 3, 4));
      const from = process.cpuUsage().user;
      let k = 0;
      for (; !at.over && k < 1500; k++) {
        const seat = at.turn[0]!;
        // Hard now and then: it is the same way in, only longer.
        at.play(game.bot(copy(at.view(seat)), { seat, level: k % 9 === 0 ? 3 : k % 2 ? 2 : 1, options: {}, moves: null, rng }), seat);
      }
      assert.ok(at.over, `not over after ${k} moves`);
      assert.ok((process.cpuUsage().user - from) / 1000 / (k / 9) < 300);
    }
  });
}

test('what is dealt again fits all that a seat knows', () => {
  const game = trickGame(whist);
  const rng = rngOver(seeded(9, 8, 7, 6));
  for (let seed = 1; seed <= 12; seed++) {
    const at = start(game, {}, { seats: 4, seed }) as At;
    while (at.state.phase === 'play') {
      const real = at.state, seat = rng.below(4);
      const dealt = redeal(whist, copy(real), seat, rng);
      assert.deepEqual([...dealt.hands[seat]!].sort(), [...real.hands[seat]!].sort());
      assert.deepEqual([...dealt.hands.flat()].sort(), [...real.hands.flat()].sort());
      for (const n of [0, 1, 2, 3]) {
        assert.equal(dealt.hands[n]!.length, real.hands[n]!.length);
        assert.ok(dealt.hands[n]!.every((card) => !((real.lacks[n]! >> suit(card)) & 1)), 'a suit it is known to lack');
      }
      for (const { card, seat: n } of real.sure) assert.ok(dealt.hands[n]!.includes(card), 'the card that was turned up stays where it is');
      at.play(rng.pick(at.moves()));
    }
  }
});

// ---------- one hook at a time ----------

/** A game in the middle of a hand: these cards, and seat 0 to lead. */
function set(spec: Tricks<any, any, any>, hands: Card[][], more: Partial<State<any, any>> = {}): At {
  const at = start(trickGame(spec), {}, { seats: hands.length }) as At;
  Object.assign(at.state, copy({ phase: 'play', turn: 0, hands, trick: null, sure: [], ...more }));
  return at;
}
const cards = (at: At): Card[] => at.moves().flatMap((move) => (move.card === undefined ? [] : [move.card]));
const lay = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));

test('follow suit; trump beats the suit that was led; the winner leads', () => {
  const at = set(whist, [[c(5), d(2)], [c(9), h(2)], [s(2), d(3)], [c(1), h(3)]], { trump: SPADES });
  lay(at, c(5));
  assert.deepEqual(cards(at), [c(9)]);
  at.refused({ card: h(2) });
  at.refused({ card: c(10) });
  at.refused({ bid: 1 });
  lay(at, c(9), s(2), c(1));
  assert.deepEqual([at.state.trick!.won, at.turn, at.state.tricks], [2, [2], [0, 0, 1, 0]]);
  assert.equal(at.state.lacks[2], 1 << CLUBS);
  assert.equal(at.state.last, null);
  lay(at, d(3));
  assert.deepEqual(at.state.last!.cards, [c(5), c(9), s(2), c(1)], 'the trick before can be looked at');
});

test('a score sheet waits for everyone, or for one who says that all have seen it', () => {
  const end = () => {
    const at = set(bowers, [[c(9)], [c(10)], [c(12)], [c(13)]], { trump: CLUBS, tricks: [2, 0, 0, 2] });
    lay(at, c(9), c(10), c(12), c(13));
    return at;
  };
  const at = end();
  assert.deepEqual([at.state.phase, at.state.scores, at.turn], ['count', [0, 1, 0, 1], [0, 1, 2, 3]]);
  at.play({ go: true }, 2);
  assert.deepEqual(at.turn, [0, 1, 3]);
  at.play({ go: true }, 0);
  at.play({ go: true }, 1);
  at.play({ go: true }, 3);
  assert.deepEqual([at.state.phase, at.state.no, at.state.scores], ['trump', 1, [0, 1, 0, 1]]);
  const quick = end();
  quick.play({ go: 'all' }, 1);
  assert.equal(quick.state.no, 1);
});

test('a card can change its suit and its rank: the left bower', () => {
  const left = c(11), right = s(11);
  const at = set(bowers, [[c(9), c(1)], [left, c(10)], [s(1), d(9)], [right, d(10)]], { trump: SPADES });
  lay(at, c(9));
  assert.deepEqual(cards(at), [c(10)], 'it does not follow clubs');
  const lead = set(bowers, [[s(9), c(1)], [left, c(10)], [s(1), d(9)], [right, d(10)]], { trump: SPADES });
  lay(lead, s(9));
  assert.deepEqual(cards(lead), [left], 'it follows trump');
  lay(lead, left, s(1));
  assert.deepEqual(lead.view(3).hand, [d(10), right], 'trumps are held together, the best last');
  assert.equal(lead.view(1).hand.length, 1);
  lay(lead, right);
  assert.equal(lead.state.trick!.won, 3);
});

test('a seat without cards sits the hand out', () => {
  const at = start(trickGame(bowers), {}, { seats: 4 }) as At;
  at.play({ trump: HEARTS, alone: true }, 0);
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [5, 5, 0, 5]);
  at.play(at.moves()[0]);
  assert.deepEqual([at.turn, at.state.trick!.of], [[1], 3]);
  at.play(at.moves()[0]);
  assert.deepEqual(at.turn, [3]);
  const out = start(trickGame(knockout), {}, { seats: 4 }) as At;
  out.state.own.out = [false, true, false, true];
  Object.assign(out.state, { phase: 'count', dealer: 0 });
  out.play({ go: 'all' }, 0);
  assert.deepEqual(out.state.hands.map((hand) => hand.length), [6, 0, 6, 0]);
  assert.equal(out.state.dealer, 2, 'nobody deals who is out');
});

test('the lead makes trump, and trump may be played though you could follow', () => {
  const at = set(firstLead, [[h(4), c(9), 52], [h(9), s(3), h(2)], [c(4), h(3), 53]], { maker: 0 });
  assert.deepEqual(cards(at), [h(4), c(9)]);
  assert.equal(at.refused({ card: 52 }), 'No joker makes trump.');
  lay(at, h(4));
  assert.equal(at.state.trump, HEARTS);
  lay(at, h(9), 53);
  assert.equal(at.state.trick!.won, 1, 'a joker is the lowest trump');
  lay(at, s(3), c(4), c(9));
  assert.equal(at.state.lacks[0], 1 << SPADES);
  const both = set(firstLead, [[c(5)], [c(9), h(2), s(3)], [c(4), h(3), 53]], { trump: HEARTS });
  lay(both, c(5));
  assert.deepEqual(cards(both), [c(9), h(2)]);
  assert.match(both.refused({ card: s(3) }), /, or a trump\.$/);
  lay(both, h(2));
  assert.equal(both.state.lacks[1], 0, 'it says nothing about clubs');
});

test('duties: trump when you cannot follow, and beat the trick if you can; of two the same, the first wins', () => {
  const c2 = of(CLUBS, 1);
  const hands = [[c(13), d(9)], [c(9), c(10), c(1)], [d(1), s(9), s(12)], [d(10), d(13), d(12)]];
  const at = set(doubled, hands, { trump: SPADES });
  lay(at, c(13));
  assert.deepEqual(cards(at), [c(10), c(1)], 'tens beat kings');
  lay(at, c(10));
  assert.deepEqual(cards(at), [s(9), s(12)]);
  lay(at, s(12));
  assert.deepEqual(cards(at), [d(10), d(13), d(12)], 'no clubs and no trump');
  lay(at, d(10));
  assert.equal(at.state.lacks[3], (1 << CLUBS) | (1 << SPADES));
  assert.equal(at.state.taken[2], 3, 'the king and both tens');
  const twins = set(doubled, [[c(1)], [c2(1)], [c(9)], [c2(9)]], { trump: SPADES });
  lay(twins, c(1), c2(1), c(9), c2(9));
  assert.equal(twins.state.trick!.won, 0);
});

test('with a stock: any card, a draw after each trick, and duties once it is gone', () => {
  const at = start(trickGame(stock), {}, { seats: 2 }) as At;
  assert.equal(at.moves().length, 12);
  at.play(at.moves()[0]);
  assert.equal(at.moves().length, 12, 'nobody has to follow');
  at.play(at.moves()[0]);
  assert.deepEqual([at.state.phase, at.state.lacks], ['draw', [0, 0]]);
  const { won } = at.state.trick!;
  at.play({ draw: true });
  assert.deepEqual([at.state.phase, at.turn, at.state.hands.map((hand) => hand.length), at.state.rest.length], ['play', [won], [12, 12], 22]);
  const late = set(stock, [[c(9), s(9)], [c(10), c(1), s(1)]], { trump: SPADES, rest: [], piles: [from(9), []], own: { draws: -1 } });
  lay(late, c(9));
  assert.deepEqual(cards(late), [c(10), c(1)]);
  lay(late, c(1), s(1));
  assert.deepEqual(cards(late), [s(9)]);
  const quit = start(trickGame(stock), {}, { seats: 2, seed: 2 }) as At;
  lay(quit, quit.moves()[0].card);
  lay(quit, quit.moves()[0].card);
  quit.play({ quit: true });
  assert.deepEqual([quit.state.phase, quit.state.sheet.length], ['count', 1], 'a hand may be given up');
});

test('cards that are handed back are not remembered where they were', () => {
  const pass = (name: string, from: number) => passing<State>({ name, count: () => 2, to: (_at, seat) => (seat === from ? 1 - from : -1), quick: (at, seat) => at.hands[seat]!.slice(0, 2) });
  const back = trickGame({ ...firstLead, steps: [pass('there', 0), pass('back', 1)], leads: () => 0 });
  const at = start(back, {}, { seats: 2 }) as At;
  const [one, two] = at.state.hands[0]!;
  at.play({ give: [one, two] }, 0);
  const own = at.state.hands[1]!.find((card: Card) => card !== one && card !== two)!;
  at.play({ give: [one, own] }, 1);
  assert.deepEqual(at.view(0).sure, [{ card: two, seat: 1, by: 0 }]);
  assert.deepEqual(at.view(1).sure.map(({ card }: { card: Card }) => card), [one, own]);
});

test('a trump that stays hidden until someone asks for it', () => {
  const at = start(trickGame(secret), {}, { seats: 4, seed: 3 }) as At;
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [4, 4, 4, 4]);
  at.play({ bid: 16 });
  at.play({ bid: PASS });
  at.play({ bid: 17 });
  at.play({ bid: PASS });
  assert.deepEqual(at.turn, [0], 'the auction goes round');
  at.refused({ bid: 17 });
  at.play({ bid: PASS });
  assert.deepEqual([at.state.phase, at.state.maker, at.turn], ['trump', 2, [2]]);
  at.play({ trump: DIAMONDS });
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [8, 8, 8, 8]);
  assert.deepEqual([0, 1, 2, 3, null].map((seat) => at.view(seat).own.chosen), [-2, -2, DIAMONDS, -2, -2]);
  assert.equal(at.view(0).trump, -1);
  Object.assign(at.state, { turn: 0, hands: [[c(7), h(7)], [d(7), h(8)], [c(9), h(9)], [c(11), h(11)]] });
  at.play({ card: c(7) });
  assert.deepEqual(at.moves(), [{ card: d(7) }, { card: h(8) }, { ask: true }]);
  at.play({ ask: true });
  assert.deepEqual([at.view(null).trump, at.turn], [DIAMONDS, [1]]);
  lay(at, d(7), c(9), c(11));
  assert.deepEqual([at.state.trick!.won, at.state.taken[1]], [1, 5]);
});

test('when everyone passes, the hand can be thrown in: the next dealer deals', () => {
  const at = start(trickGame(secret), {}, { seats: 4 }) as At;
  const hand = [...at.state.hands[0]!];
  for (let k = 0; k < 4; k++) at.play({ bid: PASS });
  assert.deepEqual([at.state.no, at.state.dealer, at.state.phase, at.turn], [1, 0, 'bid', [1]]);
  assert.deepEqual(at.state.bids, [null, null, null, null]);
  assert.notDeepEqual(at.state.hands[0], hand);
});

test('what one bids can leave out what the last one may say', () => {
  const at = start(trickGame(exact), {}, { seats: 3 }) as At;
  at.play({ bid: 1 });
  at.play({ bid: 0 });
  assert.deepEqual(at.moves(), [{ bid: 1 }], 'one trick: the bids may not add up to it');
  const free = start(trickGame(exact), { hook: 0 }, { seats: 3 }) as At;
  free.play({ bid: 1 });
  free.play({ bid: 0 });
  assert.deepEqual(free.moves(), [{ bid: 0 }, { bid: 1 }]);
});

test('a card turned up beside the pack is not feared', () => {
  const at = start(trickGame(exact), {}, { seats: 3 }) as At;
  Object.assign(at.state, { phase: 'play', trump: SPADES, turned: s(1), hands: [[s(13)], [h(2)], [h(3)]], rest: [c(2), s(1)], sure: [{ card: s(1), seat: -1, by: -1 }] });
  assert.equal(new Look(exact, at.state, 0).takes(s(13)), 100);
  // One that only another seat knows of may still be anywhere.
  at.state.sure[0]!.by = 1;
  assert.ok(new Look(exact, at.state, 0).takes(s(13)) < 100);
});

test('a suit that must be broken first', () => {
  const at = set(whist, [[s(2), c(5)], [c(9), h(2)], [s(3), d(3)], [c(1), h(3)]]);
  assert.deepEqual(unbroken(at.state, [s(2), c(5)], SPADES), [c(5)]);
  at.state.piles[1] = [s(9)];
  assert.deepEqual(unbroken(at.state, [s(2), c(5)], SPADES), [s(2), c(5)]);
});

test('the end: a target, a number of hands, the fewest points, and ties', () => {
  const at = set(whist, [[], [], [], []]).state;
  const end = (scores: number[], hands: number, how: Parameters<typeof playedTo>[1]) => playedTo({ ...at, scores, sheet: Array.from({ length: hands }, () => []) }, how);
  assert.equal(end([4, 3, 4, 3], 2, { to: 5 }), null);
  assert.deepEqual(end([5, 3, 5, 3], 2, { to: 5 }), { winners: [0, 2], reason: 'Played to 5 points', scores: [5, 3, 5, 3] });
  assert.equal(end([5, 5, 5, 5], 2, { to: 5 }), null, 'a tie at the target is played on');
  assert.deepEqual(end([1, 1, 1, 1], 1, {})!.winners, [0, 1, 2, 3]);
  assert.deepEqual(end([50, 20, 50, 20], 7, { to: 50, low: true })!.winners, [1, 3]);
  assert.equal(end([1, 0, 1, 0], 30, { to: 50 })!.reason, '30 hands played');
});
