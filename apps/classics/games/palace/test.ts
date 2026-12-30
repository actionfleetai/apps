import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, defaults, DIAMONDS, HEARTS, rngOver, seeded, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000, beats: 8 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);

interface Set { hands: Card[][]; up?: Card[][]; down?: Card[][]; pile?: Card[]; stock?: Card[] }
/** A table as it is wanted, seat 0 to play. Everyone has a king face down, unless it says otherwise. */
function set(options: Record<string, number | string | boolean>, { hands, up, down, pile = [], stock = [] }: Set): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, {
    phase: 'play', turn: 0, hands, stock, known: [], closed: !pile.length, pile: pile.map((card) => ({ by: 1, cards: [card] })),
    own: { up: up ?? hands.map(() => []), down: down ?? hands.map((_, seat) => [of(seat)(13)]), ready: hands.map(() => true) },
  });
  return at;
}
const sets = (at: Trial<State, Move>) => at.moves().flatMap((move) => (move.cards ? [move.cards] : []));
const pile = (at: Trial<State, Move>) => (at.state.closed ? [] : at.state.pile.flatMap((play) => play.cards));

test('the deal: rows of three or four, and a second pack when one does not leave enough', () => {
  for (const rows of [3, 4]) {
    for (let seats = 2; seats <= 6; seats++) {
      const { hands, stock, own } = start(game, { rows }, { seats }).state;
      for (const lists of [hands, own.up, own.down]) assert.ok(lists.every((list) => list.length === rows));
      const all = [...hands, ...own.up, ...own.down, stock].flat();
      assert.equal(new Set(all).size, all.length);
      assert.equal(all.length, seats * rows * 3 > 48 ? 104 : 52);
      assert.ok(stock.length >= 4);
    }
  }
});

test('first everyone chooses which cards lie face up, in any order', () => {
  const at = start(game, {}, { seats: 3 });
  assert.deepEqual(at.turn, [0, 1, 2]);
  assert.equal(at.moves(1).length, 20, 'three of six');
  const { hands, own } = at.state;
  const was = [...own.up[1]!], up = [own.up[1]![0]!, hands[1]![0]!, hands[1]![1]!].sort((a, b) => a - b);
  at.refused({ up: [up[0]!, up[0]!, up[1]!] }, 1);
  at.refused({ up: hands[2]! }, 1);
  at.play({ up }, 1);
  assert.deepEqual(at.state.own.up[1], up);
  assert.deepEqual(at.turn, [0, 2]);
  // Everyone saw what went from the table into the hand, and nothing else.
  assert.deepEqual(at.view(0).hands[1].filter((card: Card | null) => card !== null).sort(), was.slice(1).sort());
  at.play(at.moves(0)[0]!, 0).play(at.moves(2)[0]!, 2);
  assert.equal(at.state.phase, 'play');
  assert.equal(at.turn.length, 1);
});

test('nobody sees a card face down, not even whose it is', () => {
  const at = set({}, { hands: [[c(3)], [c(4)]], down: [[c(5), c(6)], [c(7)]] });
  for (const seat of [0, 1, null]) assert.deepEqual(at.view(seat).own.down, [[null, null], [null]]);
});

test('as high or higher, one or more of a rank, or take the pile', () => {
  const at = set({}, { hands: [[c(4), c(9), d(9), c(12)], [c(3), c(5), c(6)]], pile: [h(9)], stock: [s(3), s(4)] });
  assert.deepEqual(at.moves(), [{ cards: [c(9)] }, { cards: [c(9), d(9)] }, { cards: [c(12)] }, { take: true }]);
  assert.match(at.refused({ cards: [c(4)] }), /a nine or higher/);
  assert.match(at.refused({ cards: [c(9), c(12)] }), /one rank/);
  at.play({ cards: [c(9), d(9)] });
  assert.deepEqual(at.state.hands[0], [c(4), c(12), s(4)], 'it draws up to three');
  assert.deepEqual(at.moves(), [{ take: true }]);
  at.play({ take: true });
  assert.deepEqual(at.state.hands[1], [c(3), c(5), c(6), h(9), c(9), d(9)]);
  assert.deepEqual(at.turn, [0]);
  assert.ok(at.moves().every((move) => !move.take), 'nothing to take');
  assert.deepEqual(at.view(0).hands[1], [c(9), d(9), h(9), null, null, null], 'everyone knows what was taken');
});

test('on an ace only another ace is high enough, and it says so', () => {
  const at = set({}, { hands: [[c(1), c(13), c(2)], [c(3)]], pile: [h(1)] });
  assert.deepEqual(sets(at), [[c(2)], [c(1)]]);
  assert.equal(at.refused({ cards: [c(13)] }), 'Play an ace.');
});

test('a two goes on anything, and anything goes on it', () => {
  const on = (options: object) => set({ ...options }, { hands: [[c(2)], [c(3), c(4)]], pile: [h(13)] });
  assert.deepEqual(sets(on({})), [[c(2)]]);
  assert.deepEqual(sets(on({}).play({ cards: [c(2)] })), [[c(3)], [c(4)]]);
  assert.deepEqual(sets(on({ two: false })), []);
});

test('a ten burns the pile, and whoever played it plays again', () => {
  const at = set({}, { hands: [[c(10), c(4)], [c(3)]], pile: [h(5), h(13)] });
  at.play({ cards: [c(10)] });
  assert.deepEqual(pile(at), []);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves(), [{ cards: [c(4)] }]);
  at.play({ cards: [c(4)] });
  assert.deepEqual(at.state.gone, [h(5), h(13), c(10)]);
  const plain = set({ ten: false }, { hands: [[c(10), c(4)], [c(3)]], pile: [h(5)] });
  plain.play({ cards: [c(10)] });
  assert.deepEqual(plain.turn, [1]);
});

test('four of a rank on top burn the pile, whoever played them', () => {
  const four = (on: boolean) => set({ four: on }, { hands: [[c(6), d(6), c(4)], [c(3)]], pile: [h(5), h(6), s(6)] }).play({ cards: [c(6), d(6)] });
  assert.deepEqual(pile(four(true)), []);
  assert.deepEqual(four(true).turn, [0]);
  assert.equal(pile(four(false)).length, 5);
});

test('after a seven, a seven or lower, when the option is on', () => {
  const at = set({ seven: true }, { hands: [[c(7), c(3)], [d(7), c(5), c(8), c(10), c(2)]], pile: [h(5)] });
  at.play({ cards: [c(7)] });
  assert.deepEqual(sets(at), [[c(2)], [c(5)], [d(7)], [c(10)]]);
  assert.match(at.refused({ cards: [c(8)] }), /seven or lower/);
});

test('an eight is glass: what lies under it has to be beaten', () => {
  const at = set({ eight: true }, { hands: [[c(8), c(3)], [d(8), c(9), c(13), c(12)]], pile: [h(12)] });
  at.play({ cards: [c(8)] });
  assert.deepEqual(sets(at), [[d(8)], [c(12)], [c(13)]]);
  const first = set({ eight: true }, { hands: [[c(8), c(3)], [c(4)]] }).play({ cards: [c(8)] });
  assert.deepEqual(sets(first), [[c(4)]], 'nothing under it: anything goes');
});

test('only a three passes a three on, when the option is on', () => {
  const at = set({ three: true, seven: true, eight: true }, { hands: [[c(3), c(4)], [d(3), c(2), c(8), c(10), c(13)], [c(5), c(12)]], pile: [h(13)] });
  assert.deepEqual(sets(at), [[c(3)]], 'a three goes on anything');
  at.play({ cards: [c(3)] });
  assert.deepEqual(at.moves(), [{ cards: [d(3)] }, { take: true }]);
  assert.match(at.refused({ cards: [c(10)] }), /Only a three/);
  at.play({ cards: [d(3)] });
  assert.deepEqual(at.moves(), [{ take: true }]);
  at.play({ take: true });
  assert.equal(at.state.hands[2]!.length, 5);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(sets(set({}, { hands: [[c(3)], [c(4)]], pile: [h(13)] })), [], 'off: a three is only low');
});

test('the lowest card that does nothing special begins, and clubs are lower than spades', () => {
  const begins = (options: Record<string, boolean>, hands: Card[][]) => {
    const at = start(game, options, { seats: 2 });
    const { own } = at.state;
    Object.assign(at.state, { hands: hands.map((hand) => [...hand]), stock: [], known: [] });
    own.up = [[h(11), h(12), h(13)], [d(11), d(12), d(13)]];
    for (const seat of [0, 1]) at.play({ up: [...own.up[seat]!].sort((a, b) => a - b) }, seat);
    return at.turn[0];
  };
  assert.equal(begins({}, [[c(2), c(5), c(6)], [c(4), c(10), c(9)]]), 1, 'a two is not low');
  assert.equal(begins({ two: false }, [[c(2), c(5), c(6)], [c(4), c(10), c(9)]]), 0);
  assert.equal(begins({}, [[s(4), c(5), c(6)], [c(4), c(7), c(9)]]), 1);
  assert.equal(begins({}, [[c(2), d(2), c(10)], [d(10), h(10), s(2)]]), 0, 'nobody has one: the first seat');
  assert.equal(begins({}, [[s(4), c(5), c(6)], [cardOf(CLUBS, 3, 1), c(7), c(9)]]), 1, 'the clubs of a second pack are as low as those of the first');
});

test('a burn with the last card: the next player goes on', () => {
  const at = set({}, { hands: [[c(10)], [c(3), c(5)], [c(4)]], down: [[], [c(7)], [c(8)]], pile: [h(13)] });
  at.play({ cards: [c(10)] });
  assert.deepEqual(at.state.out, [0]);
  assert.deepEqual(at.turn, [1]);
});

test('the computer keeps its good cards for the end, and does not waste a ten', () => {
  const at = start(game, {}, { seats: 2 });
  at.state.own.up[0] = [c(4), c(5), c(10)];
  at.state.hands[0] = [c(2), c(6), c(1)];
  const ask = (level: 1 | 2 | 3) => game.bot(at.view(0), { seat: 0, level, options: defaults(game.options), moves: at.moves(0), rng: rngOver(seeded(1, 2, 3, 4)) })!;
  assert.deepEqual(ask(2).up, [c(1), c(2), c(10)]);
  const low = set({}, { hands: [[c(6), c(10), c(2)], [c(4), c(5), c(9)]], pile: [h(5)], stock: [s(3), s(4), s(5), s(6), s(8)] });
  for (const level of [2, 3] as const) assert.deepEqual(game.bot(low.view(0), { seat: 0, level, options: defaults(game.options), moves: low.moves(0), rng: rngOver(seeded(1, 2, 3, 4)) }), { cards: [c(6)] });
});

test('then the cards face up, and last those face down, unseen', () => {
  const at = set({}, { hands: [[c(9)], [c(3), c(4)]], up: [[c(11), d(11)], []], down: [[c(6), c(12)], [c(5)]] });
  at.play({ cards: [c(9)] }).play({ take: true });
  assert.deepEqual(sets(at), [[c(11)], [c(11), d(11)]]);
  at.play({ cards: [c(11), d(11)] });
  assert.deepEqual(at.state.own.up[0], []);
  at.play({ take: true });
  assert.deepEqual(at.moves(), [{ down: 0 }, { down: 1 }]);
  at.play({ down: 1 });
  assert.deepEqual(pile(at), [c(12)]);
  // The other one does not go: it comes into the hand, with the pile.
  at.state.turn = 0;
  at.play({ down: 0 });
  assert.deepEqual([...at.state.hands[0]!].sort((a, b) => a - b), [c(6), c(12)]);
  assert.equal(game.say({ ...at.state, own: { ...at.state.own, down: [[c(6)], []] } }, 0, { down: 0 }), 'Turns 6♣');
});

test('whoever cannot beat with a card face up takes the pile, and keeps that card', () => {
  const at = set({}, { hands: [[], [c(4)]], up: [[c(5)], []], pile: [h(9)] });
  at.play({ take: true });
  assert.deepEqual(at.state.hands[0], [h(9)]);
  assert.deepEqual(at.state.own.up[0], [c(5)]);
});

test('the last with cards loses, and everyone else has won', () => {
  const at = set({}, { hands: [[c(9)], [c(10)], [c(3)]], down: [[], [], [c(4)]] });
  at.play({ cards: [c(9)] });
  assert.deepEqual(at.state.out, [0]);
  assert.equal(at.over, null);
  at.play({ cards: [c(10)] });
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Only one is left with cards' });
});

test('a game that goes round for ever is stopped, and the most cards lose', () => {
  const at = set({}, { hands: [[c(3)], [c(4), c(5)]] });
  at.state.turns = 400;
  assert.deepEqual(at.over, { winners: [0], reason: 'It went on too long, and the most cards lose' });
});

test('a card turned over blind cannot be taken back', () => {
  assert.equal(game.undo, 'never');
});

test('computer players at Easy come to an end by themselves', () => {
  let stopped = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const at = start(game, {}, { seats: 3, seed }), rng = rngOver(seeded(seed, 1, 2, 3));
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: 1, options: defaults(game.options), moves: at.moves(seat), rng })!, seat);
    }
    if (at.over.reason !== 'Only one is left with cards') stopped++;
  }
  assert.ok(stopped <= 1, `${stopped} of 30 games were stopped`);
});
