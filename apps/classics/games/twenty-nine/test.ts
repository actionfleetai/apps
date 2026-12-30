import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { HIDDEN, NONE, points, power } from './cards.ts';
import { game, took, type Move, type Own, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000, beats: 7 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const PASS = -1;
type At = Trial<State, Move>;
type Values = Record<string, number | string | boolean>;

const cards = (at: At): Card[] => at.moves().flatMap((move) => (move.card === undefined ? [] : [move.card]));
const can = (at: At, move: Move): boolean => at.moves().some((one) => JSON.stringify(one) === JSON.stringify(move));
const bid = (at: At, ...bids: number[]) => bids.forEach((one) => at.play({ bid: one }));
const play = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));
/** The first deal: seat 3 deals, and seat 0 bids and leads first. */
const deal = (options: Values = {}, seed = 1): At => start(game, options, { seats: 4, seed });
/** The middle of a hand: seat 0 leads and has bid 18 with hearts as its hidden trump, and its side has 10 points. */
function set(hands: Card[][], { options = {}, own = {}, trump = NONE, taken = [10, 0, 0, 0] }: { options?: Values; own?: Partial<Own>; trump?: number; taken?: number[] } = {}): At {
  const at = deal(options);
  bid(at, 18, PASS, PASS, PASS);
  at.play({ trump: HEARTS });
  const played = [...at.state.hands.flat(), ...at.state.rest].filter((card) => !hands.flat().includes(card));
  Object.assign(at.state, { hands: copy(hands), rest: [], piles: [played, [], [], []], phase: 'play', turn: 0, trump, taken });
  Object.assign(at.state.own, own);
  return at;
}

test('the order is J 9 A 10 K Q 8 7, and all cards together count 28', () => {
  const suit = [11, 9, 1, 10, 13, 12, 8, 7].map(h);
  assert.deepEqual(suit.map(power), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(suit.map(points), [3, 2, 1, 1, 0, 0, 0, 0]);
  const at = deal();
  const all = [...at.state.hands.flat(), ...at.state.rest];
  assert.equal(new Set(all).size, 32);
  assert.equal(all.reduce((sum, card) => sum + points(card), 0), 28);
  const trick = set([[c(10)], [c(9)], [c(11)], [c(1)]]);
  play(trick, c(10), c(9), c(11), c(1));
  assert.equal(trick.state.trick!.won, 2, 'the jack takes it');
  assert.equal(took(trick.state, 0), 10 + 7 + 1);
});

test('bids: four cards each, from 16 up, round and round until all others have passed', () => {
  const at = deal();
  assert.ok(at.state.hands.every((hand) => hand.length === 4));
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves()[1], { bid: 16 });
  assert.equal(at.moves().at(-1)!.bid, 29);
  at.refused({ bid: 15 });
  bid(at, 16);
  at.refused({ bid: 16 });
  bid(at, 17, PASS, PASS, 18, 20);
  assert.deepEqual(at.turn, [0], 'who has passed is not asked again');
  bid(at, PASS);
  assert.equal(at.state.maker, 1);
  assert.equal(at.state.own.need, 20);
  assert.equal(at.state.phase, 'trump');
  assert.deepEqual(at.turn, [1]);
  at.play({ trump: SPADES });
  assert.ok(at.state.hands.every((hand) => hand.length === 8));
  assert.equal(at.state.phase, 'play');
  assert.deepEqual(at.turn, [0], 'left of the dealer leads, whoever bid');
});

test('when three have passed, the dealer bids 16', () => {
  const at = deal();
  bid(at, PASS, PASS, PASS);
  assert.deepEqual(at.turn, [3]);
  assert.deepEqual(at.moves(), [{ bid: 16 }]);
  bid(at, 16);
  assert.equal(at.state.maker, 3);
});

test('the highest bid ends the bidding for whoever is left', () => {
  const at = deal({ last: false });
  assert.equal(at.moves().at(-1)!.bid, 28);
  bid(at, 28);
  assert.deepEqual(at.moves(), [{ bid: PASS }]);
});

test('only the bidder knows the trump, until it is shown', () => {
  const at = deal();
  bid(at, 18, PASS, PASS, PASS);
  assert.equal(game.say(at.state, 0, { trump: HEARTS }), 'Hides the trump');
  at.play({ trump: HEARTS });
  assert.equal(at.view(0).own.chosen, HEARTS);
  for (const seat of [1, 2, 3, null]) {
    assert.equal(at.view(seat).own.chosen, HIDDEN);
    assert.equal(at.view(seat).trump, NONE);
  }
  assert.ok(!at.notes.some((note) => JSON.stringify(note.data ?? {}).includes('trump')));
  const shown = set([[c(7), c(8)], [d(7), h(7)], [c(10), c(1)], [c(9), c(11)]]);
  play(shown, c(7));
  shown.play({ ask: true });
  assert.ok([0, 1, 2, 3, null].every((seat) => shown.view(seat).own.chosen === HEARTS && shown.view(seat).trump === HEARTS));
});

test('who cannot follow may throw a card or ask; who asks plays a trump', () => {
  const at = set([[c(11), c(8)], [d(7), h(7)], [c(10), c(1)], [c(9), c(7)]]);
  assert.ok(!can(at, { ask: true }), 'not when leading');
  play(at, c(11));
  assert.deepEqual(at.moves(), [{ card: d(7) }, { card: h(7) }, { ask: true }]);
  at.play({ ask: true });
  assert.deepEqual(at.turn, [1], 'the same player goes on');
  assert.deepEqual(at.moves(), [{ card: h(7) }]);
  at.refused({ card: d(7) });
  play(at, h(7));
  assert.ok(!can(at, { ask: true }), 'who can follow has nothing to ask');
  play(at, c(10), c(9));
  assert.equal(at.state.trick!.won, 1, 'the seven of trumps beats the jack');
  assert.equal(at.state.taken[1], 3 + 1 + 2);
  const none = set([[c(11), c(8)], [d(7), s(7)], [c(10), c(1)], [c(9), c(7)]]);
  play(none, c(11));
  none.play({ ask: true });
  assert.deepEqual(cards(none), [d(7), s(7)], 'without a trump, any card');
  play(none, d(7));
  assert.equal(none.state.lacks[1], (1 << CLUBS) | (1 << HEARTS), 'and everyone knows');
});

test('a hidden trump beats nothing, but counts for the whole trick in which it is shown', () => {
  const hands = [[c(11), c(8)], [h(7), d(7)], [h(8), s(7)], [c(9), c(7)]];
  const quiet = set(hands);
  play(quiet, c(11), h(7), s(7), c(9));
  assert.equal(quiet.state.trick!.won, 0);
  const shown = set(hands);
  play(shown, c(11), h(7));
  shown.play({ ask: true });
  play(shown, h(8), c(9));
  assert.equal(shown.state.trick!.won, 2);
});

test('the bidder may show the trump too', () => {
  const at = set([[h(7), d(7)], [c(8), c(9)], [c(10), c(1)], [c(11), c(7)]]);
  at.state.turn = 3;
  play(at, c(7));
  assert.deepEqual(at.turn, [0]);
  at.play({ ask: true });
  assert.deepEqual(cards(at), [h(7)]);
});

test('option: the first who cannot follow always shows the trump, and plays anything', () => {
  const at = set([[c(11), c(8)], [d(7), h(7)], [c(10), c(1)], [c(9), c(7)]], { options: { ask: 'must' } });
  play(at, c(11));
  assert.equal(at.state.trump, HEARTS);
  assert.deepEqual(at.moves(), [{ card: d(7) }, { card: h(7) }]);
});

const pairs = [[h(13), h(12), c(7)], [c(8), d(8), d(9)], [c(10), s(8), s(7)], [c(9), d(7), d(10)]];
test('the royal pair: shown after a trick with the trump in sight, it takes 4 off the bid', () => {
  const at = set(pairs, { trump: HEARTS, own: { need: 21 } });
  assert.ok(!can(at, { pair: true }), 'no trick yet');
  at.state.own.since = [true, false, true, false];
  at.play({ pair: true });
  assert.equal(at.state.own.need, 17);
  assert.deepEqual(at.turn, [0], 'and then a card');
  assert.ok(!can(at, { pair: true }), 'only once');
  assert.deepEqual(at.view(2).sure.map((one: { card: Card }) => one.card), [h(13), h(12)], 'everyone has seen them');
  const low = set(pairs, { trump: HEARTS, own: { need: 18, since: [true, false, true, false] } });
  low.play({ pair: true });
  assert.equal(low.state.own.need, 16, 'never under 16');
  const least = set(pairs, { trump: HEARTS, own: { need: 16, since: [true, false, true, false] } });
  assert.ok(!can(least, { pair: true }), 'nothing to gain');
});

test('the royal pair of the other side adds 4, and neither card may be gone', () => {
  const at = set(pairs, { trump: HEARTS, own: { need: 27, since: [true, true, true, true] } });
  at.state.maker = 1;
  at.play({ pair: true });
  assert.equal(at.state.own.need, 29, 'never over what there is');
  const gone = set([[h(12), c(7)], [c(8), d(8)], [c(10), s(8)], [c(9), d(7)]], { trump: HEARTS, own: { since: [true, true, true, true] } });
  assert.ok(!can(gone, { pair: true }));
  const off = set(pairs, { options: { pair: false }, trump: HEARTS, own: { need: 21, since: [true, true, true, true] } });
  assert.ok(!can(off, { pair: true }));
});

test('since: only a trick taken once the trump is shown opens the pair', () => {
  const at = set([[c(11), h(13), h(12)], [d(7), h(7), d(8)], [c(10), s(8), s(7)], [c(9), c(8), d(10)]], { own: { need: 21 } });
  play(at, c(11), d(7), c(10), c(9));
  assert.deepEqual(at.state.own.since, [false, false, false, false]);
  play(at, h(13), h(7), s(8), c(8));
  assert.equal(at.state.trick!.won, 0);
  const shown = set([[c(11), h(13), h(12)], [d(7), d(9), d(8)], [c(10), s(8), s(7)], [c(9), c(8), d(10)]], { own: { need: 21 } });
  play(shown, c(11));
  shown.play({ ask: true });
  play(shown, d(7), c(10), c(9));
  assert.deepEqual(shown.state.own.since, [true, false, true, false]);
  assert.ok(can(shown, { pair: true }));
});

/** The last trick, which seat 0 takes with 6 points in it. */
const last = [[c(11)], [c(9)], [c(10)], [c(7)]];
test('the bidding side wins or loses a game point; the last trick counts one', () => {
  const made = set(last, { trump: HEARTS, taken: [11, 0, 0, 0] });
  play(made, c(11), c(9), c(10), c(7));
  assert.equal(took(made.state, 0), 18);
  assert.deepEqual(made.state.scores, [1, 0, 1, 0]);
  const short = set(last, { options: { last: false }, trump: HEARTS, taken: [11, 0, 0, 0] });
  play(short, c(11), c(9), c(10), c(7));
  assert.equal(took(short.state, 0), 17);
  assert.deepEqual(short.state.scores, [-1, 0, -1, 0], 'and the other side keeps what it has');
  const pair = set(last, { trump: HEARTS, taken: [9, 0, 0, 0], own: { need: 16 } });
  play(pair, c(11), c(9), c(10), c(7));
  assert.deepEqual(pair.state.scores, [1, 0, 1, 0], 'what counts is the bid after a pair');
});

test('a hand in which nobody saw the trump does not count, and then everyone sees it', () => {
  const at = set(last, { taken: [20, 0, 0, 0] });
  play(at, c(11), c(9), c(10), c(7));
  assert.deepEqual(at.state.sheet, [[0, 0, 0, 0]]);
  assert.equal(at.view(1).own.chosen, HEARTS);
  at.play({ go: 'all' }, 0);
  assert.equal(at.state.phase, 'bid');
  assert.equal(at.state.dealer, 0);
  assert.equal(at.state.own.chosen, NONE);
});

test('doubling: the other side first, then the bidder’s, before the second four cards', () => {
  const begin = () => {
    const at = deal({ double: true });
    bid(at, 18, PASS, PASS, PASS);
    return at.play({ trump: HEARTS });
  };
  const at = begin();
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.hands[1]!.length, 4);
  at.play({ double: false }).play({ double: true });
  assert.equal(at.state.own.stake, 2);
  assert.deepEqual(at.turn, [0]);
  at.play({ double: false });
  assert.deepEqual(at.turn, [2], 'the partner may too');
  at.play({ double: true });
  assert.equal(at.state.own.stake, 4);
  assert.equal(at.state.phase, 'play');
  Object.assign(at.state, { hands: copy(last), turn: 0, trump: HEARTS });
  play(at, c(11), c(9), c(10), c(7));
  assert.deepEqual(at.state.scores, [-4, 0, -4, 0]);
  const calm = begin().play({ double: false }).play({ double: false });
  assert.equal(calm.state.phase, 'play');
  assert.equal(calm.state.own.stake, 1);
});

test('a single hand: no trump, no partner, all eight tricks or none', () => {
  const begin = () => {
    const at = deal({ alone: true });
    bid(at, 18, PASS, PASS, PASS);
    at.play({ trump: HEARTS });
    assert.equal(at.state.hands[0]!.length, 8, 'after all cards are dealt');
    at.play({ alone: false }).play({ alone: true });
    assert.equal(at.state.phase, 'play');
    assert.deepEqual(at.turn, [1], 'who plays alone leads');
    assert.equal(at.state.hands[3]!.length, 0);
    assert.equal(at.state.own.chosen, NONE);
    return at;
  };
  const lost = begin();
  Object.assign(lost.state, { hands: [[c(11), h(7)], [c(9), h(8)], [c(7), d(7)], []] });
  play(lost, c(9), c(7), c(11));
  assert.equal(lost.state.phase, 'count', 'one trick lost ends it');
  assert.deepEqual(lost.state.scores, [0, -3, 0, -3]);
  const won = begin();
  Object.assign(won.state, { hands: [[d(11)], [c(9)], [h(7)], []], tricks: [0, 7, 0, 0] });
  play(won, c(9));
  assert.ok(!can(won, { ask: true }), 'there is no trump to ask for');
  play(won, h(7), d(11));
  assert.deepEqual(won.state.scores, [0, 3, 0, 3]);
  const all = deal({ alone: true });
  bid(all, 18, PASS, PASS, PASS);
  all.play({ trump: HEARTS });
  for (let k = 0; k < 4; k++) all.play({ alone: false });
  assert.equal(all.state.phase, 'play');
  assert.equal(all.state.own.alone, -1);
});

test('the end: enough game points, as many below nothing, one hand, or a hundred', () => {
  const end = (scores: number[], options: Values = {}, taken = [11, 0, 0, 0], hands = 0) => {
    const at = set(last, { trump: HEARTS, options, taken });
    at.state.scores = scores;
    at.state.sheet = Array(hands).fill([0, 0, 0, 0]);
    play(at, c(11), c(9), c(10), c(7));
    return at.over;
  };
  assert.deepEqual(end([5, 0, 5, 0]), { winners: [0, 2], reason: 'Played to 6 game points', scores: [6, 0, 6, 0] });
  assert.equal(end([4, 5, 4, 5]), null);
  assert.equal(end([1, 0, 1, 0], {}, undefined, 30), null, 'one game in three between equals takes more than thirty');
  assert.deepEqual(end([-5, -2, -5, -2], {}, [0, 0, 0, 0]), { winners: [1, 3], reason: 'A side fell to −6 game points', scores: [-6, -2, -6, -2] });
  assert.deepEqual(end([2, 0, 2, 0], { target: 3 })!.winners, [0, 2]);
  assert.deepEqual(end([0, 0, 0, 0], { target: 1 }, [0, 0, 0, 0]), { winners: [1, 3], reason: 'One hand played', scores: [-1, 0, -1, 0] });
  assert.deepEqual(end([1, 0, 1, 0], {}, undefined, 99), { winners: [0, 2], reason: '100 hands played', scores: [2, 0, 2, 0] });
  assert.deepEqual(end([-1, 0, -1, 0], {}, undefined, 99)!.winners, []);
});

/** What the computer player does. */
const does = (at: At, level: 2 | 3) => {
  const seat = at.turn[0]!;
  return game.bot(at.view(seat), { seat, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
};
test('the computer player bids on a strong hand, passes on a weak one, and helps its partner', () => {
  for (const level of [2, 3] as const) {
    const bids = (hand: Card[]) => {
      const at = deal();
      const others = [...at.state.hands.flat(), ...at.state.rest].filter((card) => !hand.includes(card));
      at.state.hands = [hand, others.splice(0, 4), others.splice(0, 4), others.splice(0, 4)];
      at.state.rest = others;
      return at;
    };
    const strong = bids([h(11), h(9), h(1), s(11)]);
    assert.deepEqual(does(strong, level), { bid: 16 });
    bid(strong, 18, PASS, PASS, PASS);
    assert.deepEqual(does(strong, level), { trump: HEARTS });
    assert.deepEqual(does(bids([c(7), d(8), s(12), h(7)]), level), { bid: PASS });
  }
  // Its partner's jack takes the trick, so it adds the ten and does not ask.
  const gives = set([[c(11), d(7), d(8)], [c(8), d(9), d(11)], [s(10), s(8), s(7)], [c(7), s(1), s(11)]]);
  play(gives, c(11), c(8));
  assert.deepEqual(does(gives, 2), { card: s(10) });
  const jacks = deal({ double: true });
  bid(jacks, 20, PASS, PASS, PASS);
  jacks.play({ trump: HEARTS });
  jacks.state.hands[1] = [c(11), d(11), s(11), h(7)];
  assert.deepEqual(does(jacks, 3), { double: true });
});

test('a table: the trump goes to one player alone', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 4 }).must(2, 'sit').must(3, 'sit').must(4, 'sit');
  const who = () => [1, 2, 3, 4].find((n) => table.view(n).yourTurn)!;
  table.must(who(), 'move', { move: { bid: 17 } });
  while (table.view(1).game.phase === 'bid') table.must(who(), 'move', { move: { bid: PASS } });
  const maker = who();
  table.must(maker, 'move', { move: { trump: SPADES } });
  for (const n of [1, 2, 3, 4]) {
    assert.equal(table.view(n).game.own.chosen, n === maker ? SPADES : HIDDEN);
    assert.equal(table.view(n).game.hand.length, 8);
  }
  assert.ok(!table.view(1).log.some(({ text }) => /♠|spade/i.test(text)));
});
