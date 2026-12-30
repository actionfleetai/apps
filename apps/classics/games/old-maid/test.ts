import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, rngOver, seeded, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { game, loser, partners, source, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { beats: null });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKER = 52;

/** A table with these hands, once the first pairs are down. Seat 0 draws, and an empty hand is out. */
function set(options: Record<string, string>, hands: Card[][], pile: Card[][] = []): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, {
    phase: 'play', turn: 0, hands, pile: pile.map((cards) => ({ by: 0, cards })), closed: !pile.length,
    out: hands.flatMap((hand, seat) => (hand.length ? [] : [seat])), own: { ready: hands.map(() => true), held: [], aside: [], drew: null },
  });
  return at;
}
const pairs = (at: Trial<State, Move>) => at.state.pile.map((play) => [...play.cards].sort((a, b) => a - b));
const kinds = (at: Trial<State, Move>, kind: string) => at.notes.filter((note) => note.kind === kind);

test('every card is dealt, as evenly as they go, and one of them is odd', () => {
  for (const [odd, many] of [['queen', 51], ['joker', 53], ['mystery', 51]] as const) {
    for (let seats = 2; seats <= 8; seats++) {
      const { hands, own, stock } = start(game, { odd }, { seats }).state;
      const all = hands.flat();
      assert.equal(new Set(all).size, many);
      assert.equal(stock.length, 0);
      assert.ok(Math.max(...hands.map((hand) => hand.length)) - Math.min(...hands.map((hand) => hand.length)) <= 1);
      assert.equal(all.includes(c(12)), odd !== 'queen' && own.aside[0] !== c(12));
      assert.equal(all.includes(JOKER), odd === 'joker');
      assert.equal(own.aside.length, odd === 'mystery' ? 1 : 0);
    }
  }
});

test('first everyone lays down pairs, one by one or all at once, in any order', () => {
  const at = start(game, {}, { seats: 3 });
  at.state.turn = 0;
  at.state.hands = [[c(7), h(7), s(7), c(2), d(2)], [c(5), h(9)], [d(4), s(4)]];
  assert.deepEqual(at.turn, [0, 1, 2]);
  assert.deepEqual(at.moves(0), [{ cards: [c(7), h(7)] }, { cards: [c(7), s(7)] }, { cards: [h(7), s(7)] }, { cards: [c(2), d(2)] }, { all: true }].sort((a, b) => (a.cards?.[0] ?? 99) - (b.cards?.[0] ?? 99)));
  at.refused({ cards: [c(7), c(2)] }, 0);
  at.refused({ draw: 0 }, 0);
  at.play({ cards: [c(7), s(7)] }, 0);
  assert.deepEqual(at.turn, [0, 1, 2], 'it has another pair');
  at.play({ cards: [c(2), d(2)] }, 0);
  assert.deepEqual(at.turn, [1, 2], 'no more pairs: ready');
  assert.deepEqual(at.state.hands[0], [h(7)], 'of three alike one stays');
  assert.deepEqual(at.moves(1), [{ all: true }], 'without a pair there is only this');
  at.play({ all: true }, 2).play({ all: true }, 1);
  assert.equal(at.state.phase, 'play');
  assert.deepEqual(at.state.out, [2], 'nothing left: safe before the first draw');
  assert.deepEqual(at.turn, [0]);
});

test('whoever has no cards after the first pairs is passed over', () => {
  const at = start(game, {}, { seats: 3 });
  at.state.turn = 0;
  at.state.hands = [[c(7), h(7)], [c(5)], [h(5), s(12)]];
  at.play({ all: true }, 0).play({ all: true }, 1).play({ all: true }, 2);
  assert.deepEqual(at.state.out, [0]);
  assert.deepEqual(at.turn, [2]);
  assert.equal(source(at.state, 2), 1);
});

test('chance decides who begins', () => {
  const first = new Set(Array.from({ length: 40 }, (_, seed) => start(game, {}, { seats: 4, seed }).state.turn));
  assert.equal(first.size, 4);
});

test('a card that makes a pair is laid down with its partner', () => {
  const at = set({}, [[c(7), c(9)], [h(3), h(7), s(12)], [d(3), d(9)]]);
  assert.deepEqual(at.moves(), [{ draw: 0 }, { draw: 1 }, { draw: 2 }]);
  at.play({ draw: 1 });
  assert.deepEqual(pairs(at), [[c(7), h(7)]]);
  assert.deepEqual(at.state.hands, [[c(9)], [h(3), s(12)], [d(3), d(9)]]);
  assert.deepEqual(at.turn, [2]);
});

test('a card that makes no pair goes where its new owner wants it, and nobody sees where', () => {
  const at = set({}, [[c(7), c(9)], [h(3), s(12)], [d(3), d(9), d(7)]]);
  at.play({ draw: 1 });
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves(), [{ put: 0 }, { put: 1 }, { put: 2 }]);
  assert.match(at.refused({ draw: 0 }), /into your hand/);
  assert.deepEqual([0, 1, 2, null].map((seat) => at.view(seat).own.held), [[s(12)], [null], [null], [null]]);
  assert.deepEqual([0, 1, 2, null].map((seat) => at.view(seat).own.drew.card), [s(12), s(12), null, null], 'who lost it knows what it was');
  const ends = copy(at.state);
  at.play({ put: 1 });
  assert.deepEqual(at.state.hands[0], [c(7), s(12), c(9)]);
  const other = set({}, [[], [], []]);
  other.state = ends;
  other.play({ put: 2 });
  for (const seat of [1, 2, null]) assert.deepEqual(other.view(seat), at.view(seat));
});

test('you draw from the next player, and then it is the turn of whoever draws from you', () => {
  const hands = () => [[c(7)], [h(3), s(12)], [d(3), d(7)]];
  const at = set({}, hands());
  assert.equal(source(at.state, 0), 1);
  at.play({ draw: 1 }).play({ put: 0 });
  assert.deepEqual(at.turn, [2]);
  assert.equal(source(at.state, 2), 0);
  assert.equal(at.moves().length, 2, 'the queen may go straight on');
  // The other way, whoever lost a card draws next.
  const on = set({ then: 'on' }, hands()).play({ draw: 1 }).play({ put: 0 });
  assert.deepEqual(on.turn, [1]);
  assert.equal(source(on.state, 1), 2);
});

test('by rank and colour, red goes only with red', () => {
  const at = set({ pairs: 'colour' }, [[c(7), c(9)], [h(7), s(9)]]);
  at.play({ draw: 0 });
  assert.deepEqual(at.state.own.held, [h(7)]);
  at.play({ put: 0 });
  at.play({ draw: 2 });
  assert.deepEqual(pairs(at), [[c(9), s(9)]]);
  assert.equal(partners(at.state, s(12)), 0, 'the queen of clubs is out');
  assert.equal(partners(at.state, h(12)), 1);
});

test('the joker goes with nothing, and only those who saw it are told', () => {
  const at = set({ odd: 'joker' }, [[c(7)], [JOKER, h(7)], [d(3), h(3)]]);
  at.play({ draw: 0 });
  assert.deepEqual(at.state.own.held, [JOKER]);
  assert.deepEqual(kinds(at, 'alert').map((note) => note.only), [[0, 1]]);
});

test('the last of three queens is known to be odd once the others are laid down', () => {
  const at = set({}, [[s(12)], [h(3)]], [[d(12), h(12)]]);
  assert.equal(partners(at.state, s(12)), 0);
  assert.equal(partners(set({}, [[s(12)], [h(3)]]).state, s(12)), 2);
});

test('nobody knows which card was taken out, until it is over', () => {
  const at = start(game, { odd: 'mystery' }, { seats: 3 });
  for (const seat of [0, 1, 2, null]) assert.deepEqual(at.view(seat).own.aside, [null]);
  Object.assign(at.state, { phase: 'play', turn: 0, hands: [[c(9)], [h(9), d(4)], []], out: [2] });
  at.state.own.aside = [s(4)];
  at.play({ draw: 0 });
  assert.deepEqual(at.over, { winners: [2, 0], reason: 'The four of diamonds is left without a partner' });
  assert.deepEqual(at.view(2).own.aside, [s(4)]);
});

test('whose last card is drawn is safe, also when it makes no pair', () => {
  const at = set({}, [[c(7), c(9)], [s(12)], [d(9), d(7)]]);
  at.play({ draw: 0 });
  assert.deepEqual(at.state.out, [1]);
  at.play({ put: 2 });
  assert.deepEqual(at.turn, [2]);
  assert.equal(at.over, null);
});

test('the last one left with the odd card loses, and everyone else has won', () => {
  const at = set({}, [[c(7)], [h(7), s(12)], []]);
  at.play({ draw: 0 });
  assert.deepEqual(at.over, { winners: [2, 0], reason: 'The queen of spades is left without a partner' });
  // A pair that takes the last card of both leaves the third.
  const both = set({}, [[c(7)], [h(7)], [s(12)]]).play({ draw: 0 });
  assert.deepEqual(both.over!.winners, [1, 0]);
});

test('only the last one with cards is named as left with the odd card, not somebody who gives up', () => {
  const at = set({}, [[c(7)], [h(7), s(12)], []]);
  assert.equal(loser(at.view(0)), null);
  at.play({ draw: 0 });
  assert.equal(loser(at.view(0)), 1);
});

test('a game that goes on for ever is stopped, and the most cards lose', () => {
  const at = set({}, [[c(7), d(3)], [h(7), s(12), h(3)]]);
  at.state.turns = 300;
  assert.deepEqual(at.over, { winners: [0], reason: 'It went on too long, and the most cards lose' });
});

test('hard hides the card it wants rid of in the middle, easy anywhere', () => {
  const at = set({ odd: 'joker' }, [[c(7), c(9), c(2), c(4), c(5)], [JOKER], [h(7)]]);
  at.play({ draw: 0 });
  const rng = rngOver(seeded(1, 2, 3, 4));
  const middle = (level: 1 | 3) => Array.from({ length: 300 }, () => game.bot(at.view(0), { seat: 0, level, options: at.state.o, moves: at.moves(), rng })!.put!).filter((put) => put === 2 || put === 3).length;
  assert.ok(middle(3) > 200);
  assert.ok(middle(1) < 150);
});
