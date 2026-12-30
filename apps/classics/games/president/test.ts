import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { game, title, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000, beats: 7 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKER = 52;

/** A round as it is wanted: these hands, seat 0 to lead, and no three of clubs to begin with. */
function set(options: Record<string, number | string | boolean>, hands: Card[][]): Trial<State, Move> {
  const at = start(game, { rounds: 1, three: false, ...options }, { seats: hands.length });
  Object.assign(at.state, { hands, turn: 0 });
  return at;
}
const sets = (at: Trial<State, Move>) => at.moves().flatMap((move) => (move.cards ? [move.cards] : []));

test('all cards are dealt, and the three of clubs begins', () => {
  for (const seats of [3, 4, 5, 6, 7]) {
    const at = start(game, {}, { seats, seed: seats });
    assert.equal(at.state.hands.flat().length, 52);
    const sizes = at.state.hands.map((hand) => hand.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.ok(at.state.hands[at.turn[0]!]!.includes(c(3)));
    assert.ok(sets(at).every((cards) => cards.includes(c(3))));
    assert.match(at.refused({ cards: [at.state.hands[at.turn[0]!]!.find((card) => card !== c(3) && card % 13 !== 2)!] }), /three of clubs/);
  }
});

test('as many cards, and higher: three is low, then up to ace and two', () => {
  const at = set({}, [[c(7), d(7), s(9)], [c(6), d(6), c(9), d(9), h(9), c(13)], [c(2), d(2), c(1), d(1)]]);
  assert.deepEqual(sets(at), [[c(7)], [c(7), d(7)], [s(9)]], 'each number once, with the lowest suits');
  at.play({ cards: [c(7), d(7)] });
  assert.deepEqual(at.moves(), [{ cards: [c(9), d(9)] }, { pass: true }]);
  assert.match(at.refused({ cards: [c(6), d(6)] }), /does not beat/);
  assert.match(at.refused({ cards: [c(6), c(9)] }), /do not go together/);
  assert.match(at.refused({ cards: [c(2)] }), /not in your hand/);
  at.play({ cards: [c(9), d(9)] });
  assert.deepEqual(sets(at), [[c(1), d(1)], [c(2), d(2)]]);
});

test('whoever leads may not pass, and whoever played last leads when the others have passed', () => {
  const at = set({}, [[c(7), c(8)], [c(5), c(6)], [c(9), c(10)]]);
  assert.match(at.refused({ pass: true }), /You lead/);
  at.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] }).play({ pass: true });
  assert.deepEqual(at.turn, [2], 'seat 1 has passed already');
  assert.equal(at.state.closed, true);
  assert.deepEqual(at.moves(), [{ cards: [c(10)] }]);
});

test('with the other rule, a pass is for one turn', () => {
  const at = set({ pass: 'stay' }, [[c(7), c(12)], [c(8), c(13)], [c(9), c(10)]]);
  at.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] }).play({ pass: true });
  assert.deepEqual(at.turn, [1]);
  at.play({ cards: [c(13)] });
});

test('someone goes out: the others may still beat it, and else the next one leads', () => {
  const at = set({}, [[c(7)], [c(8), c(3)], [c(9), c(10)], [c(4), c(5)]]);
  at.play({ cards: [c(7)] }).play({ pass: true }).play({ pass: true }).play({ pass: true });
  assert.deepEqual(at.state.out, [0]);
  assert.deepEqual(at.turn, [1]);
  at.play({ cards: [c(8)] }).play({ cards: [c(9)] }).play({ pass: true }).play({ pass: true }).play({ cards: [c(10)] });
  assert.deepEqual(at.state.out, [0, 2]);
  assert.equal(at.over, null, 'it goes on until one is left');
  at.play({ pass: true }).play({ pass: true });
  assert.deepEqual(at.turn, [3]);
});

test('one round: the first out wins, and the last with cards is last', () => {
  const at = set({}, [[c(7)], [c(8), c(3)], [c(9)]]);
  at.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] });
  assert.deepEqual(at.state.out, [0, 2, 1]);
  assert.deepEqual(at.state.scores, [2, 0, 1]);
  assert.deepEqual(at.over, { winners: [0], reason: 'First to run out of cards' });
});

/** Four seats finish a round in the order 2, 0, 3, 1. */
function second(options = {}): Trial<State, Move> {
  const at = set({ rounds: 3, ...options }, [[c(4), c(5)], [c(3), c(6), c(7)], [c(8)], [c(9), c(10)]]);
  at.play({ cards: [c(4)] }).play({ cards: [c(6)] }).play({ cards: [c(8)] }).play({ pass: true }).play({ pass: true }).play({ pass: true });
  at.play({ cards: [c(9)] }).play({ pass: true }).play({ pass: true });
  assert.deepEqual(at.turn, [3]);
  at.play({ cards: [c(10)] }).play({ pass: true }).play({ pass: true }).play({ cards: [c(5)] });
  return at;
}
test('between rounds the last gives two of the best cards, the second last one', () => {
  const at = second();
  assert.deepEqual(at.state.out, [2, 3, 0, 1]);
  assert.deepEqual(at.state.won, [1, 0, 3, 2]);
  at.play({ go: true }, 1);
  assert.equal(at.state.phase, 'give');
  assert.deepEqual([...at.turn].sort(), [2, 3]);
  const [best] = at.state.own.swaps;
  assert.deepEqual([best!.from, best!.to, best!.cards!.length], [1, 2, 2]);
  assert.equal(at.state.hands[2]!.length, 15);
  // No card left with the last is better than those it gave.
  const power = (card: Card) => game.view!(at.state, 1).hand.indexOf(card);
  assert.ok(at.state.hands[1]!.every((card) => power(card) >= 0));
  assert.ok(best!.cards!.every((card) => at.state.hands[2]!.includes(card)));
  const back = at.moves(2)[0]!.give!;
  assert.equal(back.length, 2);
  at.play({ give: back }, 2);
  assert.ok(back.every((card) => at.state.hands[1]!.includes(card)));
  assert.equal(at.state.phase, 'give');
  at.play(at.moves(3)[0]!, 3);
  assert.equal(at.state.phase, 'play');
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [13, 13, 13, 13]);
  assert.deepEqual(at.turn, [2], 'the president leads when the three of clubs does not');
});
test('only the two of them know which cards were handed over', () => {
  const at = second().play({ go: true }, 0);
  const cards = at.state.own.swaps[0]!.cards!;
  assert.deepEqual(at.view(1).own.swaps[0].cards, cards);
  assert.deepEqual(at.view(1).hands[2].filter((card: Card | null) => card !== null).sort(), [...cards].sort(), 'and whoever gave them knows where they are');
  for (const seat of [0, 3, null]) {
    assert.deepEqual(at.view(seat).own.swaps[0].cards, []);
    assert.ok(at.view(seat).hands[2].every((card: Card | null) => card === null));
  }
});

test('once someone gives up, every hand is shown, and what was handed over', () => {
  const at = second().play({ go: true }, 0), { hands, own } = at.state;
  for (const seat of [0, null]) {
    const seen = game.view!(at.state, seat, true);
    assert.ok(seen.hands.every((hand: Card[], of: number) => hand.length === hands[of]!.length && hand.every((card) => hands[of]!.includes(card))));
    assert.deepEqual(seen.own.swaps, own.swaps);
  }
});

test('after the last round the most points win, and else the better place in it', () => {
  const at = set({ rounds: 3 }, [[c(7)], [c(8), c(3)], [c(9)]]);
  Object.assign(at.state, { no: 2, scores: [0, 1, 1] });
  at.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] });
  assert.deepEqual(at.over, { winners: [0], reason: 'As many points, and out sooner in the last round', scores: [2, 1, 2] });
  const clear = set({ rounds: 3 }, [[c(7)], [c(8), c(3)], [c(9)]]);
  Object.assign(clear.state, { no: 2, scores: [0, 4, 2] });
  clear.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] });
  assert.deepEqual(clear.over, { winners: [1], reason: 'Most points after 3 rounds', scores: [2, 4, 3] }, 'even the last of the last round');
});

test('a two that clears goes on anything, alone, and its player leads', () => {
  const at = set({ two: 'clear' }, [[c(7), d(7), c(8)], [c(2), d(2), c(4)], [c(9), d(9), c(10)]]);
  at.play({ cards: [c(7), d(7)] });
  assert.deepEqual(at.moves(), [{ cards: [c(2)] }, { pass: true }]);
  at.play({ cards: [c(2)] });
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.closed, true);
  assert.deepEqual(sets(at), [[c(4)], [d(2)]]);
});

test('jokers are above twos, and stay on top', () => {
  const at = set({ jokers: true }, [[c(2), c(5)], [JOKER, c(1), c(6)], [c(8), c(9)]]);
  assert.equal(start(game, { jokers: true }, { seats: 3 }).state.hands.flat().length, 54);
  at.play({ cards: [c(2)] });
  assert.deepEqual(sets(at), [[JOKER]]);
  Object.assign(at.state.own, { turned: true });
  at.state.pile[0]!.power = 3;
  assert.deepEqual(sets(at), [[c(1)], [c(6)], [JOKER]], 'turned round, a two is the lowest');
});

test('four of a kind turns the order round, and four more turn it back', () => {
  const four = (n: number) => [c(n), d(n), h(n), s(n)];
  const at = set({ turn: true }, [[...four(9), c(10)], [...four(8), c(5), ...four(11)], [...four(7), ...four(12), c(3)]]);
  at.play({ cards: four(9) });
  assert.equal(at.state.own.turned, true);
  assert.deepEqual(sets(at), [four(8)], 'lower is now higher');
  at.play({ cards: four(8) });
  assert.equal(at.state.own.turned, false);
  assert.deepEqual(sets(at), [four(12)], 'and an eight counts as low again');
  const plain = set({}, [four(9).concat(c(3)), [c(4)], [c(5)]]).play({ cards: four(9) });
  assert.equal(plain.state.own.turned, false, 'only with the option');
});

test('the same rank skips the next player, when the option is on', () => {
  const hands = () => [[c(7), c(3)], [d(7), c(4)], [c(9), c(5)], [c(10), c(6)]];
  set({}, hands()).play({ cards: [c(7)] }).refused({ cards: [d(7)] });
  const at = set({ skip: true }, hands()).play({ cards: [c(7)] }).play({ cards: [d(7)] });
  assert.deepEqual(at.turn, [3]);
  assert.deepEqual(at.state.did, ['', '', 'skip', '']);
  // With only one other left on the pile, the skip ends it.
  const two = set({ skip: true }, [[c(7), c(3)], [d(7), c(4)], [c(9), c(5)]]);
  two.play({ cards: [c(7)] }).play({ cards: [d(7)] });
  assert.deepEqual(two.turn, [0]);
  two.play({ pass: true });
  assert.deepEqual(two.turn, [1], 'whoever was skipped has missed this pile');
});

test('with three players one card is handed over, and with the three of clubs off the president leads', () => {
  const at = set({ rounds: 3 }, [[c(7)], [c(8), c(3)], [c(9)]]);
  at.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] }).play({ go: true }, 2);
  assert.deepEqual(at.state.own.swaps.map(({ from, to, n }) => [from, to, n]), [[1, 0, 1], [0, 1, 1]]);
  assert.deepEqual(at.turn, [0]);
  assert.match(at.refused({ give: at.state.hands[0]!.slice(0, 2) }), /./, 'one card, not two');
  at.play(at.moves()[0]!);
  assert.equal(at.state.phase, 'play');
  assert.deepEqual(at.turn, [0]);
});

test('going out on a two that clears: the next one leads', () => {
  const at = set({ two: 'clear' }, [[c(7), c(8)], [c(2)], [c(9), c(10)], [c(4), c(5)]]);
  at.play({ cards: [c(7)] }).play({ cards: [c(2)] });
  assert.deepEqual([at.state.out, at.turn, at.state.closed], [[1], [2], true]);
});

test('a clearing two goes on a joker, and is the best card to hand over', () => {
  const at = set({ two: 'clear', jokers: true, rounds: 3 }, [[JOKER, c(5)], [c(2), c(4)], [c(9), c(10)]]).play({ cards: [JOKER] });
  assert.deepEqual(sets(at), [[c(2)]]);
  const last = set({ two: 'clear', jokers: true, rounds: 3 }, [[c(7)], [c(8), c(3)], [c(9)]]);
  last.play({ cards: [c(7)] }).play({ pass: true }).play({ cards: [c(9)] }).play({ go: true }, 0);
  const { swaps } = last.state.own, had = [...last.state.hands[1]!, ...swaps[0]!.cards!];
  assert.equal(had.some((card) => card % 13 === 1 && card < 52), swaps[0]!.cards![0]! % 13 === 1 && swaps[0]!.cards![0]! < 52);
});

test('whoever was skipped may still play when the one who skipped them is out', () => {
  const at = set({ skip: true }, [[c(7), c(3)], [d(7)], [c(9), c(5)], [c(6), c(4)]]);
  at.play({ cards: [c(7)] }).play({ cards: [d(7)] });
  assert.deepEqual([at.state.out, at.turn], [[1], [3]]);
  at.play({ pass: true }).play({ pass: true });
  assert.deepEqual([at.turn, at.state.closed], [[2], false]);
});

test('titles, from the first to the last', () => {
  const all = (seats: number) => Array.from({ length: seats }, (_, place) => title(place, seats));
  assert.deepEqual(all(3), ['President', 'Citizen', 'Last']);
  assert.deepEqual(all(5), ['President', 'Vice', 'Citizen', 'Second last', 'Last']);
});
