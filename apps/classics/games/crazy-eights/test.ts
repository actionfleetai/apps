import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACE, cardOf, CLUBS, DIAMONDS, HEARTS, JACK, QUEEN, SPADES, rank, suit, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 9000, beats: 6 });

const TWO = 1, SEVEN = 6, EIGHT = 7;
/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);

/** A table as it is wanted: these hands, this card on top, and this stock, its last card on top. */
function set(options: Record<string, number | string | boolean>, hands: Card[][], top: Card, stock: Card[] = [c(9), c(10)]): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, { hands, pile: [top], suit: suit(top), stock });
  return at;
}
const cards = (at: Trial<State, Move>) => [...new Set(at.moves().flatMap((move) => (move.card === undefined ? [] : [move.card])))];

test('the deal: seven each for two, five for more, two packs from six, no eight turned up', () => {
  for (let seed = 1; seed < 60; seed++) {
    for (const seats of [2, 3, 6, 7]) {
      const { state } = start(game, {}, { seats, seed }) as Trial<State, Move>;
      assert.ok(state.hands.every((hand) => hand.length === (seats === 2 ? 7 : 5)));
      const all = [...state.hands.flat(), ...state.stock, ...state.pile];
      assert.equal(all.length, seats >= 6 ? 104 : 52);
      assert.equal(new Set(all).size, all.length);
      assert.notEqual(rank(state.pile[0]!), EIGHT);
      assert.equal(state.suit, suit(state.pile[0]!));
    }
  }
  const short = start(game, { pack: 'short', cards: 5 }, { seats: 3 }).state as State;
  const all = [...short.hands.flat(), ...short.stock, ...short.pile];
  assert.equal(all.length, 32);
  assert.ok(all.every((card) => rank(card) === ACE || rank(card) >= SEVEN));
});

test('packs enough that a quarter is left to draw, however many play', () => {
  for (const pack of ['full', 'short']) {
    for (const cards of [5, 6, 7, 8]) {
      for (let seats = 2; seats <= 7; seats++) {
        const { hands, stock, pile } = start(game, { pack, cards }, { seats }).state as State;
        const all = [...hands.flat(), ...stock, ...pile];
        assert.equal(new Set(all).size, all.length);
        assert.ok(4 * (stock.length + pile.length) >= all.length, `${pack}, ${seats} seats, ${cards} cards: ${stock.length} to draw`);
      }
    }
  }
});

test('a move is one act, with nothing besides', () => {
  const at = set({}, [[h(3), d(8)], [c(4)]], h(5));
  at.refused({ card: h(3), draw: true });
  at.refused({ draw: true, pass: true });
  at.refused({ draw: true, more: 'x' } as Move);
});

test('a card goes on its suit or its rank, and an eight on anything', () => {
  const at = set({ must: true }, [[h(3), c(5), s(5), d(8), d(10)], [c(4)]], h(5));
  assert.deepEqual(cards(at), [h(3), c(5), s(5), d(8)]);
  assert.equal(at.refused({ card: d(10) }), 'Play a heart, a 5 or an 8.');
  at.refused({ card: h(6) });
  at.refused({ draw: true });
  at.refused({ pass: true });
  at.play({ card: c(5) });
  assert.equal(at.state.suit, CLUBS);
  assert.deepEqual(at.turn, [1]);
});

test('an eight names a suit, and the next card follows it', () => {
  const at = set({}, [[d(8), d(10), d(13)], [c(4), h(8), d(3), s(6)]], h(5));
  at.refused({ card: d(8) });
  at.refused({ card: d(8), suit: 4 });
  at.refused({ card: d(10), suit: 1 });
  at.play({ card: d(8), suit: CLUBS });
  assert.deepEqual(cards(at), [c(4), h(8)], 'not the suit of the eight itself');
  assert.equal(at.refused({ card: d(3) }), 'Play a club or an 8.');
});

test('an eight as the last card names nothing and wins', () => {
  const at = set({}, [[d(8)], [c(4)]], h(5));
  assert.deepEqual(at.moves(), [{ card: d(8) }, { draw: true }]);
  at.play({ card: d(8) });
  assert.deepEqual(at.over, { winners: [0], reason: 'All cards played' });
});

test('until it fits: draw and draw, then play', () => {
  const at = set({}, [[c(4), c(6)], [c(7)]], h(5), [s(10), h(10), s(3), s(4)]);
  assert.deepEqual(at.moves(), [{ draw: true }]);
  at.play({ draw: true }).play({ draw: true });
  assert.deepEqual(at.moves(), [{ draw: true }]);
  at.play({ draw: true });
  assert.deepEqual(at.moves(), [{ card: h(10) }], 'no more drawing, and no keeping it');
  at.play({ card: h(10) });
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.hands[0]!.length, 4);
});

test('draw one: play it, or keep it', () => {
  const fits = set({ draw: 'one' }, [[c(4), c(6)], [c(7)]], h(5), [s(10), h(10)]);
  fits.play({ draw: true });
  assert.deepEqual(fits.moves(), [{ card: h(10) }, { pass: true }]);
  fits.play({ pass: true });
  assert.deepEqual(fits.turn, [1]);
  const not = set({ draw: 'one' }, [[c(4), c(6)], [c(7)]], h(5), [h(10), s(10)]);
  not.play({ draw: true });
  assert.deepEqual(not.moves(), [{ pass: true }]);
  const must = set({ draw: 'one', must: true }, [[c(4), c(6)], [c(7)]], h(5), [s(10), h(10)]);
  must.play({ draw: true });
  assert.deepEqual(must.moves(), [{ card: h(10) }]);
});

test('up to three: no more than three, and fewer once one fits', () => {
  const at = set({ draw: 'three' }, [[c(4), c(6)], [c(7)]], h(5), [s(10), s(3), s(4), s(6)]);
  at.play({ draw: true }).play({ draw: true }).play({ draw: true });
  assert.deepEqual(at.moves(), [{ pass: true }]);
});

test('you may draw one when you could play, unless you must play', () => {
  const may = set({}, [[h(4), c(6)], [c(7)]], h(5), [s(10), s(3)]);
  may.play({ draw: true });
  assert.deepEqual(may.moves(), [{ card: h(4) }], 'one by choice, then play');
  set({ must: true }, [[h(4), c(6)], [c(7)]], h(5)).refused({ draw: true });
});

test('an empty draw pile is filled with the played cards, all but the top one', () => {
  const at = set({}, [[c(4), c(6)], [h(7), h(8)]], s(3), []);
  at.state.pile = [d(4), d(5), d(6), s(3)];
  at.play({ draw: true });
  assert.deepEqual(at.state.pile, [s(3)]);
  assert.equal(at.state.stock.length, 2);
  assert.ok(at.notes.some((note) => note.kind === 'deal'));
});

test('never shuffled again: a stuck hand goes to the fewest points', () => {
  const at = set({ refill: false }, [[c(4), c(13)], [h(7), h(1)], [h(3), h(4)]], s(5), []);
  at.play({ pass: true }).play({ pass: true });
  assert.equal(at.over, null);
  at.play({ pass: true });
  assert.deepEqual(at.over, { winners: [2], reason: 'Nobody could play, and the fewest points left win' });
  assert.deepEqual(at.state.end, { how: 'stuck', winners: [2], left: [14, 8, 7], won: [0, 0, 8] });
});

test('a stuck hand with two lowest: they share it', () => {
  const at = set({ refill: false, points: 100 }, [[c(4)], [h(4)], [h(11)]], s(6), []);
  at.play({ pass: true }).play({ pass: true }).play({ pass: true });
  assert.deepEqual(at.state.end!.winners, [0, 1]);
  assert.deepEqual(at.state.scores, [3, 3, 0]);
  assert.equal(at.over, null);
});

test('twos: draw two and miss a turn, or pass it on', () => {
  const plain = set({ two: TWO, stack: false }, [[h(2), c(6)], [s(2), c(7)], [c(8)]], h(5), [s(10), s(4), h(10)]);
  plain.play({ card: h(2) });
  assert.deepEqual(plain.moves(), [{ draw: true }]);
  assert.equal(plain.refused({ card: s(2) }), 'Draw 2 cards first.', 'no word of an answer that is not allowed');
  plain.play({ draw: true });
  assert.equal(plain.state.hands[1]!.length, 4);
  assert.deepEqual(plain.moves(), [{ pass: true }]);
  plain.play({ pass: true });
  assert.deepEqual(plain.turn, [2]);
  assert.equal(plain.state.due, 0);

  const stack = set({ two: TWO }, [[h(2), c(6)], [s(2), c(7)], [h(9), h(8), c(8)]], h(5), [s(10), s(4), h(10), h(6), h(7)]);
  stack.play({ card: h(2) });
  assert.deepEqual(stack.moves(), [{ card: s(2) }, { draw: true }]);
  assert.equal(stack.refused({ card: c(7) }), 'Only a 2 goes on that now.');
  stack.play({ card: s(2) });
  assert.deepEqual(stack.moves(), [{ draw: true }], 'not even an eight');
  stack.play({ draw: true });
  assert.equal(stack.state.hands[2]!.length, 7);
  const must = set({ two: TWO, must: true }, [[h(2), c(6)], [s(2), c(7)]], h(5)).play({ card: h(2) });
  assert.deepEqual(must.moves(), [{ card: s(2) }], 'who must play must answer');
});

test('a two with nothing left to draw only costs the turn', () => {
  const at = set({ two: TWO, refill: false }, [[h(2), c(6)], [h(7), c(7)]], h(5), []);
  at.play({ card: h(2) });
  assert.deepEqual(at.moves(), [{ pass: true }]);
  at.play({ pass: true });
  assert.deepEqual([at.turn, at.state.due, at.state.passes], [[0], 0, 0]);
  const one = set({ two: TWO, refill: false }, [[h(2), c(6)], [h(7), c(7)]], h(5), [s(9)]).play({ card: h(2) });
  assert.equal(game.say(one.state, 1, { draw: true }), 'Draws 1', 'what is drawn, not what is owed');
  one.play({ draw: true });
  assert.deepEqual([one.state.hands[1]!.length, one.moves()], [3, [{ pass: true }]]);
});

test('queens skip, aces turn round, jacks go again', () => {
  const o = { skip: QUEEN, turn: ACE, again: JACK };
  const hand = () => [h(12), h(1), h(11), h(4)];
  const at = set(o, [hand(), [c(3), c(4)], [c(5), c(6)], [c(7), c(8)]], h(5));
  at.play({ card: h(11) });
  assert.deepEqual(at.turn, [0]);
  at.play({ card: h(12) });
  assert.deepEqual(at.turn, [2]);
  assert.deepEqual(at.state.did[1], { act: 'skip', n: 0 });
  const back = set(o, [hand(), [c(3), c(4)], [c(5), c(6)], [c(7), c(8)]], h(5));
  back.play({ card: h(1) });
  assert.deepEqual([back.turn, back.state.dir], [[3], -1]);
  const two = set(o, [hand(), [c(3), c(4)]], h(5));
  two.play({ card: h(1) });
  assert.deepEqual([two.turn, two.state.dir], [[0], 1], 'with two players it is a skip');
});

test('to 100: the one who goes out scores the rest, and anyone deals the next hand', () => {
  const at = set({ points: 100 }, [[h(4)], [d(8), c(13)], [c(1), c(6)]], h(5));
  at.play({ card: h(4) });
  assert.deepEqual(at.state.end!.won, [67, 0, 0]);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 1, 2]);
  assert.ok(at.view(1).hands, 'the hands are shown');
  at.play({ deal: true }, 2);
  assert.deepEqual(at.turn, [1], 'the next seat begins');
  assert.equal(at.view(1).hands, null);
  Object.assign(at.state, { hands: [[c(4), c(5)], [h(4)], [d(8), s(8)]], pile: [h(5)], suit: HEARTS });
  at.play({ card: h(4) });
  assert.deepEqual(at.over, { winners: [1], reason: 'Played to 100 points', scores: [67, 109, 0] });
});

test('a hand that goes round and round is stopped', () => {
  const at = set({ refill: false }, [[c(4), c(7)], [c(6)]], h(5), []);
  at.state.turns = 199;
  at.play({ pass: true });
  assert.deepEqual(at.over, { winners: [1], reason: 'The hand went on too long, and the fewest points left win' });
});

test('options that do not go together', () => {
  const o = start(game).options as never as State['o'];
  assert.ok(game.check!({ ...o, wild: ACE, turn: ACE }));
  assert.ok(game.check!({ ...o, pack: 'short', two: TWO }));
  assert.equal(game.check!({ ...o, pack: 'short', two: SEVEN }), null);
});

test('a view has your own cards, how many the others have, and no more', () => {
  const at = start(game, {}, { seats: 3 }) as Trial<State, Move>;
  const mine = at.view(1);
  assert.deepEqual([...mine.hand].sort(), [...at.state.hands[1]!].sort());
  assert.deepEqual(mine.counts, [5, 5, 5]);
  assert.equal(mine.stock, at.state.stock.length);
  assert.equal(mine.hands, null);
  at.play({ draw: true });
  assert.equal(at.view(0).fresh.length, 1);
  assert.deepEqual([at.view(1).fresh, at.view(null).fresh, at.view(1).drawn], [[], [], 1]);
  assert.deepEqual(at.view(null).hand, []);
});

test('the computer player keeps its eights, and names a suit it holds', () => {
  const ask = (at: Trial<State, Move>, level: 2 | 3) => game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
  for (const level of [2, 3] as const) {
    const keep = set({}, [[h(4), d(8), s(6), s(7)], [c(4), c(5), c(6), c(7), c(8)]], h(5), [c(9), c(10), s(10), s(11)]);
    assert.equal(ask(keep, level).card, h(4));
    const name = set({ must: true }, [[d(8), s(6), s(7), s(13)], [c(4), c(5), c(6), c(7), c(8)]], h(5), [c(9), c(10), s(10), s(11)]);
    assert.deepEqual(ask(name, level), { card: d(8), suit: SPADES });
  }
});

test('a table: hidden cards stay hidden, and playing alone you may take back', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, bots: 1 }).ok);
  const first = table.view(1);
  assert.ok(first.yourTurn);
  assert.ok(table.send(1, 'move', { move: { draw: true } }).ok);
  assert.equal(table.view(1).game.hand.length, 8);
  assert.ok(table.send(1, 'undo').ok);
  assert.deepEqual(table.view(1).game.hand, first.game.hand);
  assert.equal(table.view(2).game.hand.length, 0);
  const others = new TestTable(game);
  assert.ok(others.send(1, 'open', { seats: 2 }).ok);
  assert.ok(others.send(2, 'sit').ok);
  assert.ok(others.send(1, 'move', { move: { draw: true } }).ok);
  assert.equal(others.view(1).may.undo, false);
  assert.ok(others.view(2).last!.notes.every((note) => !JSON.stringify(note).includes('card')));
});
