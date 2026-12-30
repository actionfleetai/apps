import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, rank, SPADES, suit, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { book, game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
type At = Trial<State, Move>;
type Set = { options?: Record<string, number | string | boolean>; turn?: number; trump?: number; tricks?: number[]; scores?: number[]; honours?: number[]; no?: number; out?: boolean[] };
const cards = (at: At) => at.moves().map((move) => move.card!);

/** A table in the middle of a hand: these cards, this trump, these tricks taken before. All other cards have been played. */
function set(hands: Card[][], { options = {}, turn = 0, trump = SPADES, tricks = hands.map(() => 0), scores, honours, no = 0, out }: Set = {}): At {
  const at = start(game, options, { seats: hands.length });
  const played = Array.from({ length: 52 }, (_, card) => card).filter((card) => !hands.flat().includes(card));
  Object.assign(at.state, copy({ phase: 'play', no, hands, turn, trump, tricks, trick: null, sure: [], rest: [], piles: hands.map((_, n) => (n ? [] : played)) }));
  if (scores) at.state.scores = scores;
  if (honours) at.state.own.honours = honours;
  if (out) at.state.own.out = out;
  return at;
}
const lay = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));
/** A hand whose last trick seat 0 takes with a card that is no honour. */
function last(tricks: number[], more: Set = {}): At {
  const hands = [[c(9)], [c(4)], [c(5)], [c(6)], [c(2)], [c(3)], [c(7)]].slice(0, tricks.length);
  const at = set(hands, { tricks, ...more });
  lay(at, ...hands.flat());
  assert.equal(at.state.sheet.length, 1);
  return at;
}

test('thirteen cards each, and the last one dealt makes trump: everyone sees it', () => {
  const at = start(game, {}, { seats: 4, seed: 8 });
  const { dealer, turned, trump, hands, rest } = at.state;
  assert.deepEqual(hands.map((hand) => hand.length), [13, 13, 13, 13]);
  assert.equal(rest.length, 0);
  assert.ok(hands[dealer]!.includes(turned));
  assert.equal(trump, suit(turned));
  assert.deepEqual(at.turn, [(dealer + 1) % 4], 'left of the dealer leads');
  assert.deepEqual(at.view(0).sure, [{ card: turned, seat: dealer, by: -1 }]);
  assert.ok(!new TestTable(game).send(1, 'open', { seats: 3 }).ok, 'partners are four');
});

test('alone, any number from two to seven; what is left over gives the trump', () => {
  for (const [seats, each, rest] of [[2, 13, 26], [3, 17, 1], [4, 13, 0], [5, 10, 2], [6, 8, 4], [7, 7, 3]] as const) {
    const at = start(game, { play: 'alone' }, { seats });
    assert.ok(at.state.hands.every((hand) => hand.length === each));
    assert.equal(at.state.rest.length, rest);
    assert.equal(at.state.turned, rest ? at.state.rest.at(-1) : at.state.hands[at.state.dealer]!.at(-1));
    assert.equal(at.state.trump, suit(at.state.turned));
    assert.deepEqual(at.state.sides, Array.from({ length: seats }, (_, n) => n));
  }
});

test('follow suit; a trump beats the rest; without trump only the suit that was led wins', () => {
  const hands = [[c(5), d(2)], [c(9), h(2)], [s(2), d(3)], [c(1), h(3)]];
  const at = set(hands);
  lay(at, c(5));
  assert.deepEqual(cards(at), [c(9)]);
  at.refused({ card: h(2) });
  lay(at, c(9));
  assert.deepEqual(cards(at), [s(2), d(3)], 'nothing to follow with: any card');
  lay(at, s(2), c(1));
  assert.deepEqual([at.state.trick!.won, at.turn], [2, [2]]);
  const none = set(hands, { options: { trump: 'none' }, trump: -1 });
  lay(none, c(5), c(9), s(2), c(1));
  assert.equal(none.state.trick!.won, 3);
  assert.equal(start(game, { trump: 'none' }, { seats: 4 }).state.trump, -1);
});

test('each trick over six is a point for both partners', () => {
  assert.deepEqual(last([4, 2, 3, 3]).state.sheet, [[2, 0, 2, 0]]);
  assert.deepEqual(last([1, 7, 1, 3]).state.sheet, [[0, 4, 0, 4]]);
  assert.deepEqual(last([12, 0, 0, 0]).state.sheet, [[7, 0, 7, 0]], 'every trick');
});

test('alone, each trick over an even share is a point', () => {
  const alone = { options: { play: 'alone' } };
  assert.deepEqual(last([4, 3, 2, 3], alone).state.sheet, [[2, 0, 0, 0]], 'over three with four players');
  assert.deepEqual(last([6, 7, 3], alone).state.sheet, [[2, 2, 0]], 'over five with three');
  assert.deepEqual(last([4, 8], alone).state.sheet, [[0, 2]], 'over six with two');
  assert.deepEqual([2, 3, 4, 5, 6, 7].map((seats) => book(start(game, { play: 'alone' }, { seats }).state)), [6, 5, 3, 2, 1, 1]);
});

test('each suit in turn: hearts, clubs, diamonds, spades, and round again', () => {
  const at = start(game, { trump: 'turns' }, { seats: 4 });
  const seen = [at.state.trump];
  for (let k = 0; k < 4; k++) {
    Object.assign(at.state, { phase: 'count', ready: [] });
    at.play({ go: 'all' }, 0);
    seen.push(at.state.trump);
  }
  assert.deepEqual(seen, [HEARTS, CLUBS, DIAMONDS, SPADES, HEARTS]);
  assert.equal(at.state.turned, -1);
});

test('honours: two points for three of them and four for all, however the partners held them', () => {
  const honours = { options: { honours: true, target: 10 } };
  assert.deepEqual(last([4, 2, 3, 3], { ...honours, honours: [1, 1, 2, 0] }).state.sheet, [[4, 0, 4, 0]]);
  assert.deepEqual(last([4, 2, 3, 3], { ...honours, honours: [0, 1, 0, 3] }).state.sheet, [[2, 4, 2, 4]]);
  assert.deepEqual(last([4, 2, 3, 3], { ...honours, honours: [1, 1, 1, 1] }).state.sheet, [[2, 0, 2, 0]], 'two each count nothing');
  assert.deepEqual(last([4, 2, 3, 3], { honours: [4, 0, 0, 0] }).state.sheet, [[2, 0, 2, 0]], 'nor without the option');
  const alone = last([4, 3, 2, 3], { options: { play: 'alone', honours: true, target: 7 }, honours: [0, 3, 1, 0] });
  assert.deepEqual([alone.state.sheet[0], alone.state.own.extra], [[2, 2, 0, 0], [0, 2, 0, 0]]);
});

test('honours are counted as they are played: high trumps, and no others', () => {
  const at = set([[s(1), s(10)], [s(13), h(1)], [s(11), s(2)], [s(12), h(13)]], { options: { honours: true, target: 10 }, tricks: [6, 5, 0, 0] });
  lay(at, s(1), s(13), s(2), s(12));
  assert.deepEqual(at.state.own.honours, [1, 1, 0, 1]);
  lay(at, s(10), h(1), s(11), h(13));
  assert.deepEqual(at.state.own.honours, [1, 1, 1, 1]);
  assert.deepEqual(at.state.sheet, [[2, 0, 2, 0]]);
});

test('honours do not count one point from the end, nor once tricks have ended the game', () => {
  const near = last([4, 2, 3, 3], { options: { honours: true, target: 5 }, scores: [0, 4, 0, 4], honours: [0, 2, 0, 2] });
  assert.deepEqual([near.state.scores, near.over], [[2, 4, 2, 4], null]);
  const first = last([4, 2, 3, 3], { options: { honours: true, target: 5 }, scores: [3, 3, 3, 3], honours: [0, 2, 0, 2] });
  assert.deepEqual(first.over, { winners: [0, 2], reason: 'Played to 5 points', scores: [5, 3, 5, 3] });
  const home = last([4, 2, 3, 3], { options: { honours: true, target: 5 }, scores: [1, 2, 1, 2], honours: [0, 2, 0, 2] });
  assert.deepEqual(home.over, { winners: [1, 3], reason: 'Played to 5 points', scores: [3, 6, 3, 6] });
});

test('the end: five, seven or ten points, or one hand', () => {
  const five = last([4, 2, 4, 2], { scores: [2, 4, 2, 4] });
  assert.deepEqual(five.over, { winners: [0, 2], reason: 'Played to 5 points', scores: [5, 4, 5, 4] });
  assert.equal(last([4, 2, 4, 2], { options: { target: 7 }, scores: [2, 4, 2, 4] }).over, null);
  assert.equal(last([4, 2, 4, 2], { options: { target: 10 }, scores: [7, 4, 7, 4] }).over!.reason, 'Played to 10 points');
  assert.deepEqual(last([1, 7, 1, 3], { options: { target: 0 } }).over, { winners: [1, 3], reason: 'One hand played', scores: [0, 4, 0, 4] });
});

test('one hand with as many points each: tricks decide, a tie is shared, and all the same is a draw', () => {
  const honours = last([4, 2, 4, 2], { options: { target: 0, honours: true }, honours: [0, 3, 0, 1] });
  assert.deepEqual([honours.over!.scores, honours.over!.winners], [[3, 4, 3, 4], [1, 3]]);
  const even = last([4, 2, 3, 3], { options: { target: 0, honours: true }, honours: [0, 2, 1, 1] });
  assert.deepEqual([even.over!.scores, even.over!.winners], [[2, 2, 2, 2], [0, 2]]);
  assert.deepEqual(last([4, 5, 2, 1], { options: { target: 0, play: 'alone' } }).over!.winners, [0, 1]);
  assert.deepEqual(last([1, 2, 2, 2, 2], { options: { target: 0, play: 'alone' } }).over!.winners, []);
});

test('knockout: a card fewer each hand, and whoever takes no trick is out', () => {
  const knockout = { play: 'knockout', trump: 'winner' };
  const at = start(game, knockout, { seats: 5 });
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [7, 7, 7, 7, 7]);
  assert.equal(at.state.turned, at.state.rest.at(-1));
  assert.deepEqual(at.turn, [0]);
  const end = last([2, 0, 3, 1, 0], { options: knockout });
  assert.deepEqual(end.state.own.out, [false, true, false, false, true]);
  assert.deepEqual(end.state.own.most, [0, 2]);
  assert.equal(end.over, null);
  end.play({ go: 'all' }, 3);
  assert.deepEqual(end.state.hands.map((hand) => hand.length), [6, 0, 6, 6, 0]);
  assert.ok([0, 2].includes(end.turn[0]!), 'one of those who took the most tricks chooses');
  assert.equal(end.state.phase, 'trump');
  assert.equal(end.view(3).trump, -1);
  assert.deepEqual(end.moves(), [0, 1, 2, 3].map((trump) => ({ trump })));
  end.refused({ card: end.state.hands[end.turn[0]!]![0]! });
  end.play({ trump: DIAMONDS });
  assert.deepEqual([end.state.trump, end.state.phase], [DIAMONDS, 'play']);
  assert.deepEqual(end.turn, [2], 'the first lead goes round those who are in');
});

test('knockout ends when one is left, at the last card if not before', () => {
  const knockout = { options: { play: 'knockout', trump: 'winner' } };
  const early = last([2, 0, 0], { ...knockout, no: 4 });
  assert.deepEqual(early.over, { winners: [0], reason: 'Everyone else is out' });
  const at = set([[c(9)], [c(4)], [s(2)], []], { ...knockout, no: 6, out: [false, false, false, true] });
  lay(at, c(9), c(4), s(2));
  assert.deepEqual(at.over!.winners, [2]);
  assert.equal(at.state.sheet[0]!.length, 4);
});

test('options that do not go together', () => {
  const said = (options: object) => new TestTable(game).send(1, 'open', { seats: 4, options }).ok;
  assert.ok(!said({ honours: true, trump: 'none' }));
  assert.ok(!said({ honours: true, play: 'knockout' }));
  assert.ok(said({ honours: true, trump: 'winner' }));
});

// ---------- the computer player ----------

/** What it does in the seat in turn. */
const does = (at: At, level: 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: game.moves(at.state, at.turn[0]!), rng: at.ctx().rng });

test('the computer player: second hand low, third hand high, and a partner’s trick is left alone', () => {
  for (const level of [2, 3] as const) {
    const second = set([[d(4), c(2), c(5), h(2)], [d(12), d(3), c(6), h(9)], [d(5), d(13), c(7), h(4)], [d(1), d(6), c(8), h(5)]], { tricks: [4, 5, 0, 0] });
    lay(second, d(4));
    assert.deepEqual(does(second, level), { card: d(3) });
    const third = set([[d(4), c(2), c(5), h(2)], [d(9), d(3), c(6), h(9)], [d(5), d(13), c(7), h(4)], [d(12), d(6), c(8), h(5)]], { tricks: [4, 5, 0, 0] });
    lay(third, d(4), d(9));
    assert.deepEqual(does(third, level), { card: d(13) });
    const partner = set([[d(1), c(2)], [d(3), c(6)], [s(2), c(7)], [d(12), c(8)]], { tricks: [5, 6, 0, 0] });
    lay(partner, d(1), d(3));
    assert.deepEqual(does(partner, level), { card: c(7) }, 'no trump on a partner’s ace');
  }
});

test('the computer player leads its partner’s suit back, and draws trumps when it has many', () => {
  const at = set([[h(5), d(6), c(7)], [h(9), d(9), c(9)], [h(12), d(3), c(4)], [h(3), d(4), c(5)]], { tricks: [0, 5, 5, 0] });
  Object.assign(at.state.own, { suits: [-1, -1, HEARTS, -1] });
  assert.deepEqual(does(at, 2), { card: h(5) });
  const many = set([[s(1), s(13), s(12), s(11), s(9), h(3), d(3)], [s(2), s(3), h(5), h(6), h(7), d(5), d(6)], [c(2), c(3), c(4), c(5), c(6), h(4), d(4)], [s(4), s(5), d(7), d(8), d(9), h(8), h(9)]], { tricks: [3, 3, 0, 0] });
  assert.equal(suit(does(many, 2)!.card!), SPADES);
});

test('the computer player chooses the suit that it is strong in', () => {
  const at = start(game, { play: 'knockout', trump: 'winner' }, { seats: 3 });
  Object.assign(at.state, copy({ no: 1, phase: 'trump', trump: -1, maker: 0, turn: 0, turned: -1, sure: [], hands: [[h(1), h(12), h(9), h(4), c(2), d(3)], [c(5), c(6), c(7), d(9), s(4), s(6)], [h(2), h(3), c(9), d(10), s(8), s(9)]] }));
  for (const level of [2, 3] as const) assert.deepEqual(does(at, level), { trump: HEARTS });
});

test('a table: partners see the tricks and the trump, and nobody sees another hand', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 4, options: { target: 0 } }).must(2, 'sit').must(3, 'sit').must(4, 'sit');
  const who = [1, 2, 3, 4].find((one) => table.view(one).yourTurn)!;
  const { moves } = table.view(who);
  table.must(who, 'move', { move: moves![0] });
  for (const other of [1, 2, 3, 4]) {
    const seen = table.view(other).game;
    assert.equal(seen.trick.cards.length, 1);
    assert.equal(seen.hand.length, other === who ? 12 : 13);
    assert.equal(seen.hands, null);
    assert.ok(seen.trump >= 0 && rank(seen.turned) >= 0);
  }
});
