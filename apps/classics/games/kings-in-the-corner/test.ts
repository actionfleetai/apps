import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, KING, rank, seatsOf, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 12000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
type At = Trial<State, Move>;
type Options = Record<string, number | string | boolean>;

/** A table as it is wanted: the first seat has drawn. Places that are not named are empty. */
function set(options: Options, hands: Card[][], piles: Record<number, Card[]>, stock: Card[] = [c(2), c(3), c(4)]): At {
  const at = start(game, options, { seats: hands.length }) as At;
  Object.assign(at.state, { hands, stock, got: [] });
  at.state.own.piles = Array.from({ length: 8 }, (_, n) => piles[n] ?? []);
  return at;
}
/** Sides that take nothing used in these tests. */
const DULL = { 0: [c(1)], 1: [d(1)], 2: [h(1)], 3: [s(1)] };

test('the deal: four cards turned up, no king among them, and the first player has drawn', () => {
  let kings = 0;
  for (let seed = 1; seed < 80; seed++) {
    for (const seats of [2, 6]) {
      const { state } = start(game, {}, { seats, seed }) as At;
      const { piles } = state.own;
      assert.deepEqual(state.hands.map((hand) => hand.length), Array.from({ length: seats }, (_, n) => (n ? 7 : 8)));
      assert.ok(piles.slice(0, 4).every((pile) => pile.length === 1 && rank(pile[0]!) !== KING));
      assert.ok(piles.slice(4).flat().every((card) => rank(card) === KING), 'a king turned up is in a corner already');
      kings += piles.slice(4).flat().length;
      const all = [...state.hands.flat(), ...state.stock, ...piles.flat()];
      assert.deepEqual([all.length, new Set(all).size], [52, 52]);
    }
  }
  assert.ok(kings > 0);
  const last = start(game, { cards: 5, draw: 'end' }, { seats: 3 }).state as State;
  assert.deepEqual(last.hands.map((hand) => hand.length), [5, 5, 5]);
});

test('down by one, in the other colour, and nothing on an ace', () => {
  const at = set({}, [[c(7), s(7), h(7), c(9), c(13), h(10)], [c(4)]], { ...DULL, 0: [h(8)], 1: [d(10)] });
  assert.deepEqual(at.moves().filter((move) => move.card !== undefined && move.to! < 4), [{ card: c(7), to: 0 }, { card: s(7), to: 0 }, { card: c(9), to: 1 }]);
  assert.match(at.refused({ card: h(7), to: 0 }), /other colour/);
  assert.match(at.refused({ card: c(4), to: 0 }), /not in your hand/);
  at.refused({ card: c(13), to: 2 });
  at.refused({ card: c(7), to: 8 });
  at.play({ card: c(7), to: 0 });
  assert.deepEqual(at.state.own.piles[0], [h(8), c(7)]);
  assert.deepEqual(at.turn, [0], 'the turn goes on');
  at.refused({ card: s(7), to: 0 });
});

test('only a king opens a corner, and it goes nowhere else', () => {
  const at = set({}, [[h(13), s(12), c(5), d(4)], [c(4)]], { ...DULL, 2: [] });
  assert.equal(at.refused({ card: s(12), to: 4 }), 'Only a king opens a corner.');
  assert.equal(at.refused({ card: h(13), to: 2 }), 'A king goes to a corner.');
  at.play({ card: h(13), to: 6 }).play({ card: s(12), to: 6 });
  assert.deepEqual(at.state.own.piles[6], [h(13), s(12)]);
});

test('open corners: any card, and a king beside the stock once they are full', () => {
  const at = set({ corners: 'any' }, [[h(13), s(3), c(5), d(9)], [c(4)]], { ...DULL, 2: [], 4: [c(2)], 5: [s(2)], 6: [d(2)] });
  assert.equal(at.refused({ card: h(13), to: 2 }), 'A king goes to a corner.');
  at.play({ card: s(3), to: 7 }).play({ card: h(13), to: 2 });
  assert.deepEqual(at.state.own.piles[2], [h(13)]);
  // The pile of the 2 of diamonds leaves its corner, and the king may have it.
  at.play({ from: 6, to: 7 }).play({ from: 2, to: 6 });
  assert.deepEqual(at.state.own.piles.slice(6), [[h(13)], [s(3), d(2)]]);
  at.refused({ from: 6, to: 2 });
});

test('a whole pile moves onto another, and the empty place takes any card but a king', () => {
  const at = set({}, [[c(5), h(13)], [c(4)]], { ...DULL, 0: [c(10), h(9)], 1: [s(8), d(7)] });
  assert.match(at.refused({ from: 0, to: 1 }), /first card/);
  assert.equal(at.refused({ from: 4, to: 0 }), 'There is no pile to move.');
  at.play({ from: 1, to: 0 });
  assert.deepEqual(at.state.own.piles.slice(0, 2), [[c(10), h(9), s(8), d(7)], []]);
  assert.equal(at.refused({ from: 0, to: 1 }), 'An empty place is filled from your hand.');
  at.play({ card: c(5), to: 1 });
  assert.deepEqual(at.state.own.piles[1], [c(5)]);
});

test('done: the turn passes, and the next player draws', () => {
  const first = set({}, [[c(5)], [c(4)]], DULL).play({ done: true });
  assert.deepEqual([first.turn, first.state.hands, first.state.got], [[1], [[c(5)], [c(4), c(4)]], [c(4)]]);
  const last = set({ draw: 'end' }, [[c(5)], [c(4)]], DULL).play({ done: true });
  assert.deepEqual([last.turn, last.state.hands, last.state.got], [[1], [[c(5), c(4)], [c(4)]], []]);
});

test('out: the last card wins, whatever the others hold', () => {
  const at = set({}, [[c(5)], [c(13), h(4)], [c(4)]], { ...DULL, 0: [h(6)] }).play({ card: c(5), to: 0 });
  assert.deepEqual(at.over, { winners: [0], reason: 'All cards played' });
  assert.deepEqual(at.state.scores, [0, 11, 1], '10 for a king, 1 for any other');
});

test('without a stock play goes on, until all in turn play nothing', () => {
  const at = set({}, [[c(5), c(9)], [c(13), h(4)], [s(3), s(4)]], { ...DULL, 0: [h(6)] }, []);
  at.play({ done: true }).play({ done: true });
  at.play({ done: true });
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'Nobody could play, and the fewest points win' });
  const on = set({}, [[c(5), c(9)], [c(13), h(4)]], { ...DULL, 0: [h(6)] }, []);
  on.play({ done: true }).play({ card: c(13), to: 4 }).play({ done: true });
  assert.equal(on.state.own.idle, 0, 'somebody played');
  on.play({ done: true });
  assert.equal(on.over, null);
  on.play({ done: true });
  assert.deepEqual(on.over!.winners, [1]);
});

test('to 25: hand after hand, and then the fewest points win', () => {
  const at = set({ to: 25 }, [[c(5)], [c(13), h(4)], [c(4)]], { ...DULL, 0: [h(6)] }).play({ card: c(5), to: 0 });
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 1, 2], 'everyone reads the count');
  at.play({ go: true } as Move, 0).play({ go: true } as Move, 1).play({ go: true } as Move, 2);
  assert.deepEqual([at.turn, at.state.no], [[1], 1], 'the next seat begins');
  Object.assign(at.state, { hands: [[c(3), c(4), c(5)], [h(5)], [c(13), h(13), h(9), h(8), h(7), h(6)]] });
  at.state.own.piles[0] = [c(6)];
  at.play({ card: h(5), to: 0 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Played to 25 points', scores: [3, 11, 25] });
});

test('alone: the whole pack, and never too many cards in the hand', () => {
  assert.deepEqual(seatsOf(game, { ...(start(game, { solo: 10 }).options as State['o']) }), [1, 1]);
  const at = set({ solo: 8 }, [[c(5)]], { ...DULL, 0: [h(6)] }, [c(9), c(4)]).play({ card: c(5), to: 0 });
  assert.equal(at.over, null);
  assert.deepEqual([at.state.hands[0], at.state.got], [[c(4)], [c(4)]], 'an empty hand draws, and the turn goes on');
  at.state.own.piles[1] = [];
  at.play({ card: c(4), to: 1 });
  at.state.own.piles[2] = [];
  at.play({ card: c(9), to: 2 });
  assert.deepEqual(at.over, { winners: [0], reason: 'The whole pack is played' });

  const many = () => [c(2), c(3), c(4), c(5), c(6), c(7), c(8), c(9)];
  const eight = set({ solo: 8 }, [many()], DULL).play({ done: true });
  assert.equal(eight.over, null, 'eight are not too many');
  eight.play({ done: true });
  assert.deepEqual(eight.over, { winners: [], reason: 'Too many cards left in the hand' });
  assert.deepEqual(set({ solo: 8 }, [[c(5)]], DULL, []).play({ done: true }).over, { winners: [], reason: 'Nothing left to play' });
});

test('options that do not go together', () => {
  const o = start(game).options as State['o'];
  assert.ok(game.check!({ ...o, solo: 10, to: 25 }));
  assert.equal(game.check!({ ...o, to: 25 }), null);
});

test('the list of moves says what was played', () => {
  const at = set({}, [[c(5), h(13), c(9)], [c(4)]], { ...DULL, 0: [h(6)], 1: [d(4)], 2: [] });
  const said = (move: Move) => game.say(at.state, 0, move);
  assert.deepEqual([said({ card: c(5), to: 0 }), said({ card: h(13), to: 5 }), said({ card: c(9), to: 2 }), said({ done: true })], ['5♣ on 6♥', 'K♥ to a corner', '9♣ to an empty place', 'plays nothing']);
  at.play({ card: c(5), to: 0 });
  assert.deepEqual([said({ from: 1, to: 0 }), said({ done: true })], ['pile of 4♦ on 5♣', '']);
});

test('the computer player moves piles to make room, keeps a king, and plays it for a queen or to go out', () => {
  const ask = (at: At, level: 1 | 2 | 3) => game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
  const rest = [c(2), c(3), c(4), c(5), c(6)];
  const room = set({}, [[c(5), d(5)], rest], { ...DULL, 0: [c(10)], 1: [h(9)] });
  for (const level of [2, 3] as const) assert.deepEqual(ask(room, level), { from: 1, to: 0 });
  const alone = set({}, [[h(13), c(5), d(5)], rest], DULL);
  assert.deepEqual([ask(alone, 2).card, ask(alone, 3)], [h(13), { done: true }]);
  assert.equal(ask(set({}, [[h(13), c(12), h(11), d(5), c(5)], rest], DULL), 3).card, h(13));
  assert.equal(ask(set({}, [[h(13)], rest], DULL), 3).card, h(13));
  assert.equal(ask(set({ to: 25 }, [[h(13), c(5), d(5)], rest], DULL), 3).card, h(13), 'where a king left counts 10');
});

test('a table: another hand stays hidden, and playing alone you may take back', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, bots: 1 }).ok);
  const first = table.view(1);
  assert.deepEqual([first.game.hand.length, first.game.counts, first.game.hands], [8, [8, 7], null]);
  assert.ok(table.send(1, 'move', { move: { done: true } }).ok);
  assert.ok(table.view(1).game.got.length === 0);
  assert.ok(table.send(1, 'undo').ok);
  assert.deepEqual(table.view(1).game.hand, first.game.hand);
});
