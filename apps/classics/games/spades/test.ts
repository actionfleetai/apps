import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, suit, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { BLIND, game, NIL, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (kind: number) => (number: number): Card => cardOf(kind, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
type At = Trial<State, Move>;
type Set = { options?: Record<string, number | string | boolean>; turn?: number; bids?: number[]; tricks?: number[]; bags?: number[]; scores?: number[]; seen?: Card[] };
const cards = (at: At) => at.moves().map((move) => move.card!);

/** A table in the middle of a hand: these cards, these bids, these tricks taken before. */
function set(hands: Card[][], { options = {}, turn = 0, bids = hands.map(() => 1), tricks = hands.map(() => 0), bags, scores, seen = [] }: Set = {}): At {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, { phase: 'play', hands: copy(hands), turn, bids: copy(bids), tricks: copy(tricks), trick: null, piles: hands.map((_, n) => (n ? [] : seen)) });
  at.state.own.broken = seen.some((card) => suit(card) === SPADES);
  if (bags) at.state.own.bags = bags;
  if (scores) at.state.scores = scores;
  return at;
}
/** The points of a hand whose last trick seat 0 takes. */
function points(bids: number[], tricks: number[], more: Set = {}): number[] {
  const hands = [[c(13)], [c(4)], [c(5)], [c(6)]].slice(0, bids.length);
  const at = set(hands, { bids, tricks, ...more });
  for (const [card] of hands) at.play({ card: card! });
  assert.equal(at.state.sheet.length, 1);
  return at.state.sheet[0]!;
}

/** Two players take turns until each has thirteen cards. */
function pick(at: At, keep = true): At {
  while (at.state.phase === 'pick') at.play({ keep });
  return at;
}

test('everyone has as many cards, and bids once, in turn', () => {
  for (const [seats, partners, each] of [[4, true, 13], [4, false, 13], [3, false, 17], [2, false, 13]] as const) {
    const at = pick(start(game, { partners }, { seats }));
    assert.ok(at.state.hands.every((hand) => hand.length === each));
    assert.deepEqual(at.moves().map((move) => move.bid), Array.from({ length: each + 1 }, (_, n) => n));
    for (let seat = 0; seat < seats; seat++) {
      assert.deepEqual(at.turn, [seat]);
      at.play({ bid: seat + 1 });
    }
    assert.equal(at.state.phase, 'play');
    assert.deepEqual(at.turn, [0], 'left of the dealer leads');
  }
  assert.ok(!new TestTable(game).send(1, 'open', { seats: 3 }).ok, 'partners are four');
  assert.ok(!start(game, { nil: 'off' }, { seats: 4 }).moves().some((move) => move.bid === NIL));
});

test('two players choose their cards from the pack, one of each two', () => {
  const at = start(game, { partners: false }, { seats: 2 });
  assert.equal(at.state.phase, 'pick');
  assert.deepEqual(at.state.hands, [[], []]);
  assert.deepEqual(at.turn, [0], 'whoever did not deal is first');
  assert.deepEqual(at.moves(), [{ keep: true }, { keep: false }]);
  const [second, first] = at.state.rest.slice(-2);
  assert.equal(at.view(0).own.offer, first);
  assert.equal(at.view(1).own.offer, -1, 'the other does not see it');
  const kept = copy(at.state);
  at.play({ keep: true });
  assert.deepEqual(at.state.hands[0], [first]);
  assert.deepEqual(at.view(0).sure, [{ card: second, seat: -1, by: 0 }], 'they see what they put away');
  assert.deepEqual(at.view(1).sure.map((one: { card: Card }) => one.card), [at.state.own.offer], 'and nobody else does');
  assert.deepEqual(at.turn, [1]);
  at.state = kept;
  at.play({ keep: false });
  assert.deepEqual(at.state.hands[0], [second]);
  assert.deepEqual(at.view(0).sure, [{ card: first, seat: -1, by: 0 }]);
  pick(at, false);
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [13, 13]);
  assert.equal(at.state.rest.length, 26);
  assert.equal(at.state.own.offer, -1);
  assert.equal(at.state.phase, 'bid');
});

test('the pack: a two goes out for three players, and two for the jokers', () => {
  const all = (options: Set['options'], seats: number) => start(game, options, { seats }).state.hands.flat().sort((a, b) => a - b);
  assert.deepEqual(all({}, 4), Array.from({ length: 52 }, (_, card) => card));
  assert.deepEqual([all({ partners: false }, 3).length, all({ partners: false }, 3).includes(c(2))], [51, false]);
  const four = all({ jokers: true }, 4);
  assert.deepEqual([four.length, four.includes(52), four.includes(53), four.includes(c(2)), four.includes(h(2))], [52, true, true, false, false]);
  const three = all({ jokers: true, partners: false }, 3);
  assert.deepEqual([three.length, three.includes(d(2)), three.includes(s(2))], [51, false, true]);
});

test('jokers are the two highest spades, the red one above the black', () => {
  const RED = 52, BLACK = 53;
  const at = set([[s(1), c(3)], [BLACK, c(4)], [RED, c(5)], [s(13), c(6)]], { options: { jokers: true }, seen: [s(9)] });
  at.play({ card: s(1) });
  assert.deepEqual(cards(at), [BLACK], 'a joker follows a spade');
  for (const card of [BLACK, RED, s(13)]) at.play({ card });
  assert.deepEqual(at.state.tricks, [0, 0, 1, 0]);
  const led = set([[RED, c(3)], [c(4), d(3)], [c(5), d(4)], [c(6), d(5)]], { options: { jokers: true } });
  assert.deepEqual(cards(led), [c(3)], 'nor is one led before a spade was played');
});

test('spades beat everything, and are not led before one was played', () => {
  const at = set([[s(2), c(13)], [c(4), d(3)], [s(3), d(4)], [c(1), d(5)]]);
  assert.deepEqual(cards(at), [c(13)]);
  at.play({ card: c(13) });
  assert.deepEqual(cards(at), [c(4)], 'follow suit');
  at.play({ card: c(4) });
  assert.deepEqual(cards(at), [s(3), d(4)], 'nothing to follow with: any card');
  at.play({ card: s(3) });
  at.play({ card: c(1) });
  assert.deepEqual(at.turn, [2]);
  assert.deepEqual(at.state.tricks, [0, 0, 1, 0]);
  at.play({ card: d(4) });
  at.play({ card: d(5) });
  assert.deepEqual(cards(at), [s(2)]);
  assert.deepEqual(cards(set([[s(2), s(5)], [c(4), d(3)], [c(3), d(4)], [c(1), d(5)]])), [s(2), s(5)], 'only spades');
  assert.deepEqual(cards(set([[s(2), c(13)], [c(4), d(3)], [c(3), d(4)], [c(1), d(5)]], { seen: [s(9)] })), [s(2), c(13)]);
});

test('made: ten for each trick bid and one for each more. Not made: ten off for each', () => {
  assert.deepEqual(points([3, 4, 2, 3], [2, 4, 3, 3]), [51, 70, 51, 70]);
  assert.deepEqual(points([3, 4, 4, 3], [2, 4, 3, 3]), [-70, 70, -70, 70]);
  assert.deepEqual(points([3, 4, 4], [3, 6, 7], { options: { partners: false } }), [31, 42, 43]);
});

test('nil: a hundred points either way, and the partner still has a bid to make', () => {
  assert.deepEqual(points([5, NIL, 1, 4], [5, 0, 1, 6]), [61, 142, 61, 142]);
  assert.deepEqual(points([5, NIL, 1, 4], [5, 2, 1, 4]), [61, -58, 61, -58]);
  assert.deepEqual(points([5, NIL, 1, 5], [5, 2, 1, 4]), [61, -148, 61, -148], 'tricks taken by mistake are bags, and do not help the partner’s bid');
  assert.deepEqual(points([5, NIL, 3, NIL], [5, 2, 3, 2]), [81, -196, 81, -196], 'both lost');
  assert.deepEqual(points([5, NIL, 1, NIL], [5, 1, 1, 0]), [61, 1, 61, 1]);
  assert.deepEqual(points([5, BLIND, 1, 4], [5, 0, 1, 6]), [61, 242, 61, 242]);
  assert.deepEqual(points([5, BLIND, 1, 4], [5, 1, 1, 5]), [61, -158, 61, -158]);
});

test('ten bags cost a hundred points, and the rest are kept', () => {
  const hands = [[c(13)], [c(4)], [c(5)], [c(6)]];
  const play = (options = {}) => {
    const at = set(hands, { options, bids: [2, 3, 1, 3], tricks: [3, 3, 3, 3], bags: [8, 2, 8, 2] });
    for (const [card] of hands) at.play({ card: card! });
    return at.state;
  };
  const at = play();
  assert.deepEqual(at.sheet, [[-66, 60, -66, 60]]);
  assert.deepEqual(at.own, { ...at.own, bags: [2, 2, 2, 2], paid: [1, 0, 1, 0] });
  const none = play({ bags: false });
  assert.deepEqual(none.sheet, [[34, 60, 34, 60]]);
  assert.deepEqual(none.own.paid, [0, 0, 0, 0]);
});

test('tricks of a lost nil are bags, whether the partner makes their bid or not', () => {
  const at = set([[c(13)], [c(4)], [c(5)], [c(6)]], { bids: [NIL, 6, 4, 2], tricks: [2, 6, 3, 1], bags: [8, 0, 8, 0] });
  for (const card of [c(13), c(4), c(5), c(6)]) at.play({ card });
  assert.deepEqual([at.state.sheet[0]![0], at.state.own.bags[0], at.state.own.paid[0]], [-100 - 40 + 3 - 100, 1, 1]);
});

test('whoever leads a spade too early is told why', () => {
  const at = set([[s(2), c(13)], [c(4), d(3)], [s(3), d(4)], [c(1), d(5)]]);
  assert.match((game.play(at.state, 0, { card: s(2) }, at.ctx()) as { message: string }).message, /spade/);
});

test('blind nil is for a side a hundred points behind, before it looks', () => {
  const at = start(game, { nil: 'blind' }, { seats: 4 });
  assert.ok(at.moves().every((move) => !move.look), 'nobody is behind yet');
  Object.assign(at.state, { phase: 'count', ready: [], scores: [150, 50, 150, 50], bids: [1, 1, 1, 1] });
  at.play({ go: 'all' }, 0);
  assert.equal(at.state.phase, 'bid');
  assert.deepEqual(at.turn, [1], 'the deal goes round');
  assert.deepEqual(at.moves(), [{ look: true }, { bid: BLIND }]);
  assert.deepEqual(at.view(1).hand, [], 'they do not see their cards yet');
  assert.equal(at.view(2).hand.length, 13);
  at.play({ look: true });
  assert.equal(at.view(1).hand.length, 13);
  assert.ok(at.moves().length === 14 && at.moves().every((move) => move.bid !== BLIND));
  at.play({ bid: 3 });
  at.play({ bid: 3 });
  at.play({ bid: BLIND });
  assert.equal(at.view(3).hand.length, 13);
});

test('the most points win once a side has enough; partners win together', () => {
  const at = set([[c(13)], [c(4)], [c(5)], [c(6)]], { options: { target: 250 }, bids: [3, 3, 3, 3], tricks: [3, 3, 3, 3], scores: [200, 180, 200, 180] });
  for (const card of [c(13), c(4), c(5), c(6)]) at.play({ card });
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'Played to 250 points', scores: [261, 240, 261, 240] });
  at.state.scores = [260, 260, 260, 260];
  assert.equal(at.over, null, 'a tie is played on');
  const one = set([[c(13)], [c(4)], [c(5)], [c(6)]], { options: { target: 0 }, bids: [3, 3, 3, 3], tricks: [3, 3, 3, 3] });
  for (const card of [c(13), c(4), c(5), c(6)]) one.play({ card });
  assert.deepEqual(one.over!.winners, [0, 2]);
});

/** What the computer player does in the seat in turn. */
const does = (at: At, level: 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: game.moves(at.state, at.turn[0]!), rng: at.ctx().rng });

test('the computer player bids what a hand is worth, and nil on a hand of low cards', () => {
  const bid = (hand: Card[], level: 2 | 3) => {
    const at = start(game, {}, { seats: 4 });
    const rest = Array.from({ length: 52 }, (_, card) => card).filter((card) => !hand.includes(card));
    at.state.hands = [hand, rest.slice(0, 13), rest.slice(13, 26), rest.slice(26)];
    return does(at, level)!.bid!;
  };
  for (const level of [2, 3] as const) {
    const strong = bid([s(1), s(13), s(12), s(11), s(10), h(1), h(13), d(1), d(4), d(3), c(1), c(5), c(6)], level);
    assert.ok(strong >= 7 && strong <= 11, `bid ${strong}`);
    assert.equal(bid([s(2), s(3), h(2), h(3), h(5), h(7), d(2), d(4), d(5), d(6), c(2), c(3), c(4)], level), NIL);
  }
});

test('the computer player covers its partner’s nil, and ducks when its own is at stake', () => {
  for (const level of [2, 3] as const) {
    // Seat 2 bid nil and is winning with the nine; seat 0 plays last.
    const cover = set([[h(1), h(3)], [h(4), c(5)], [h(9), c(2)], [h(6), c(8)]], { turn: 1, bids: [4, 4, NIL, 4], tricks: [3, 4, 0, 4] });
    for (const card of [h(4), h(9), h(6)]) cover.play({ card });
    assert.deepEqual(does(cover, level), { card: h(1) });
    const duck = set([[h(1), h(3)], [h(4), c(5)], [h(9), c(2)], [h(6), c(8)]], { turn: 1, bids: [NIL, 4, 4, 4], tricks: [0, 4, 4, 3] });
    for (const card of [h(4), h(9), h(6)]) duck.play({ card });
    assert.deepEqual(does(duck, level), { card: h(3) });
  }
});

test('the computer player takes its own tricks once the partner’s nil is lost', () => {
  const at = set([[h(1), h(3)], [h(4), c(5)], [h(9), c(2)], [h(6), c(8)]], { turn: 1, bids: [4, 4, NIL, 4], tricks: [3, 4, 1, 3] });
  for (const card of [h(4), h(9), h(6)]) at.play({ card });
  assert.deepEqual(does(at, 2), { card: h(1) });
});

test('the computer player gives a nil on the other side a trick it did not want', () => {
  for (const level of [2, 3] as const) {
    // Seat 1 bid nil and is winning with the queen; seat 3 has made its bid, and seat 0 plays last.
    const at = set([[h(13), h(3)], [h(12), c(5)], [h(9), c(2)], [h(6), c(8)]], { turn: 1, bids: [4, NIL, 3, 4], tricks: [4, 0, 3, 4] });
    for (const card of [h(12), h(9), h(6)]) at.play({ card });
    assert.deepEqual(does(at, level), { card: h(3) });
  }
});

test('in one hand more tricks are points, and the computer player takes them', () => {
  const at = set([[h(1), h(3)], [h(9), c(5)], [h(4), c(2)], [h(6), c(8)]], { options: { target: 0 }, turn: 1, bids: [2, 3, 2, 3], tricks: [3, 3, 2, 3] });
  for (const card of [h(9), h(4), h(6)]) at.play({ card });
  assert.deepEqual(does(at, 2), { card: h(1) });
});

test('ten bags twice in one hand cost two hundred', () => {
  const at = set([[c(13)], [c(4)], [c(5)], [c(6)]], { bids: [1, 0, 1, 1], tricks: [12, 0, 0, 0], bags: [9, 0, 9, 0] });
  for (const card of [c(13), c(4), c(5), c(6)]) at.play({ card });
  assert.deepEqual([at.state.own.bags[0], at.state.own.paid[0]], [0, 2]);
  assert.equal(at.state.sheet[0]![0], 20 + 11 - 200);
});

test('a table: a hand is seen by its player only, and bids by everyone', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, options: { partners: false, target: 0 } }).must(2, 'sit');
  while (table.view(1).game.phase === 'pick') table.must(table.view(1).yourTurn ? 1 : 2, 'move', { move: { keep: true } });
  const first = table.view(1).yourTurn ? 1 : 2, other = 3 - first;
  table.must(first, 'move', { move: { bid: 4 } });
  const seen = table.view(other).game;
  assert.deepEqual(seen.bids.filter((bid: number | null) => bid !== null), [4]);
  assert.equal(seen.hand.length, 13);
  assert.equal(seen.hands, null);
  assert.equal(seen.rest, 26);
});
