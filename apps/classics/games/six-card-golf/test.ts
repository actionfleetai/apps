import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { cancelled, game, points, worth, type Move, type O, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const RED = 52, BLACK = 53;

type Options = Record<string, number | string | boolean>;
const at0 = (options: Options = {}, seats = 2, seed = 1) => start(game, options, { seats, seed }) as Trial<State, Move>;
const o = (options: Options = {}) => at0(options).state.o as O;

/** A table in the middle of a hole: these grids, with the places of `up` face up. */
function set(options: Options, grids: Card[][], up: number[][], { pile = [h(9)], stock = [c(9), c(10)] }: { pile?: Card[]; stock?: Card[] } = {}): Trial<State, Move> {
  const at = at0(options, grids.length);
  Object.assign(at.state, { grids, up: grids.map((grid, seat) => grid.map((_, k) => up[seat]!.includes(k))), pile, from: pile.map(() => -1), stock, phase: 'draw', ready: [] });
  return at;
}
const HIGH = [c(12), d(9), h(8), s(7), d(6), c(5)];
const LOW = [c(13), d(1), h(2), s(3), d(4), s(13)];
const ALL = [0, 1, 2, 3, 4, 5];

test('the deal: whole packs, half of them left, one discard, nobody sees a face-down card', () => {
  for (const [grid, size] of [['2x3', 6], ['2x2', 4], ['3x3', 9]] as const) {
    for (const jokers of [0, -2]) {
      for (let seats = 2; seats <= 6; seats++) {
        const { state, view } = at0({ grid, jokers }, seats);
        const all = [...state.grids.flat(), ...state.stock, ...state.pile];
        assert.ok(state.grids.every((cards) => cards.length === size));
        assert.equal(new Set(all).size, all.length);
        assert.equal(all.length % (jokers ? 54 : 52), 0);
        assert.ok(2 * (state.stock.length + state.pile.length) >= all.length);
        assert.ok(view);
      }
    }
  }
  assert.equal(at0({}, 4).state.stock.length, 52 - 25);
  assert.equal(at0({}, 5).state.stock.length, 104 - 31);
  const mine = at0().view(0);
  assert.ok([...mine.grids.flat(), ...mine.known.flat()].every((card) => card === null));
});

test('what cards count', () => {
  const plain = o();
  assert.deepEqual([1, 2, 3, 10, 11, 12, 13].map((n) => worth(plain, h(n))), [1, -2, 3, 10, 10, 10, 0]);
  const other = o({ twos: 2, kings: 10, jokers: -2 });
  assert.deepEqual([h(2), s(13), RED, BLACK].map((card) => worth(other, card)), [2, 10, -2, -2]);
});

test('a pair in a column cancels, twos and jokers too; a pair in a row does not', () => {
  const plain = o({ jokers: -2 });
  assert.equal(points(plain, [c(12), d(5), h(1), s(12), d(9), h(3)]), 18);
  assert.equal(points(plain, [c(12), d(12), h(1), s(4), d(9), h(3)]), 37);
  assert.equal(points(plain, [c(2), d(2), h(1), s(2), d(9), h(1)]), 7, 'a pair of twos is a waste');
  assert.equal(points(plain, [RED, d(3), h(3), BLACK, d(4), h(4)]), 14);
  assert.equal(points(plain, [c(12), null, null, null, null, null]), 10, 'a card nobody sees is no part of a pair');
  assert.equal(points(o({ equal: 'none' }), [c(12), d(5), h(1), s(12), d(9), h(3)]), 38);
});

test('nine cards: a whole line cancels, across or down; or any pair in a column, if so chosen', () => {
  const grid = [c(9), d(9), h(9), s(9), d(5), h(1), c(3), d(4), h(6)];
  assert.equal(points(o({ grid: '3x3', equal: 'line' }), grid), 9 + 5 + 1 + 3 + 4 + 6);
  assert.deepEqual(cancelled(o({ grid: '3x3', equal: 'line' }), grid).filter(Boolean).length, 3);
  assert.equal(points(o({ grid: '3x3' }), grid), 9 + 9 + 5 + 1 + 3 + 4 + 6);
  const both = [c(9), d(9), h(9), s(9), d(5), h(1), c(9), d(4), h(6)];
  assert.equal(points(o({ grid: '3x3', equal: 'line' }), both), 16, 'one card may stand in two lines');
});

test('first everyone turns two up, all at once', () => {
  const at = at0({}, 3);
  assert.deepEqual(at.turn, [0, 1, 2]);
  at.play({ up: 4 }, 2);
  at.refused({ up: 4 }, 2);
  at.refused({ up: 6 }, 2);
  at.refused({ draw: true }, 0);
  at.play({ up: 0 }, 2);
  assert.deepEqual(at.turn, [0, 1]);
  assert.deepEqual(at.view(0).grids[2]!.map((card: Card | null) => card !== null), [true, false, false, false, true, false]);
  at.play({ up: 0 }, 0).play({ up: 1 }, 0).play({ up: 0 }, 1).play({ up: 3 }, 1);
  assert.deepEqual([at.state.phase, at.turn], ['draw', [0]]);
});

test('draw, then swap: the new card lies face up, the old one is the top discard', () => {
  const at = set({}, [[...HIGH], [...HIGH]], [[0, 1], [0, 1]], { stock: [c(9), h(1)] });
  at.refused({ swap: 0 });
  at.refused({ knock: true });
  at.play({ draw: true });
  assert.equal(at.view(0).held, h(1));
  assert.equal(at.view(1).held, null, 'the others see only that there is a card');
  at.refused({ draw: true });
  at.refused({ throw: c(9) });
  at.refused({ swap: 0, throw: h(1) });
  at.play({ swap: 5 });
  assert.equal(at.state.grids[0]![5], h(1));
  assert.equal(at.view(1).grids[0]![5], h(1));
  assert.deepEqual([at.state.pile.at(-1), at.state.from.at(-1)], [c(5), 0]);
  assert.deepEqual(at.turn, [1]);
});

test('a drawn card may be thrown, and the grid stays as it is; one taken must be used', () => {
  const at = set({}, [[...HIGH], [...HIGH]], [[0, 1], [0, 1]]);
  at.play({ draw: true }).play({ throw: c(10) });
  assert.deepEqual(at.state.grids[0], HIGH);
  assert.equal(at.state.up[0]!.filter(Boolean).length, 2);
  at.play({ take: 1 });
  assert.equal(at.view(0).held, c(10), 'everyone saw it');
  assert.equal(at.refused({ throw: c(10) }), 'A card from the discards has to be used: choose a place for it.');
  assert.ok(at.moves().every((move) => move.swap !== undefined));
});

test('all open: the others have one more turn each, then all is turned up and counted', () => {
  const grid = [c(13), d(13), h(2), s(3), d(4), s(1)];
  const at = set({ holes: 1 }, [[...LOW], [...HIGH], [...grid]], [[0, 1, 2, 3, 4], [0, 1], [0]], { stock: [c(9), c(10), h(13)] });
  at.play({ draw: true }).play({ swap: 5 });
  assert.deepEqual([at.state.out, at.state.left, at.turn], [0, 2, [1]]);
  at.play({ draw: true }).play({ throw: c(10) });
  assert.equal(at.over, null);
  at.play({ draw: true }).play({ swap: 0 });
  assert.equal(at.state.phase, 'count');
  assert.ok(at.state.up.flat().every(Boolean));
  assert.deepEqual(at.over, { winners: [0], reason: 'All cards face up, and the fewest points win', scores: [6, 45, 15] });
});

test('to go out is no win by itself, and equal lowest scores share it', () => {
  const at = set({ holes: 1 }, [[...HIGH], [...LOW], [...LOW]], [[0, 1, 2, 3, 4], [0, 1], [0]], { stock: [c(9), c(10), h(9), h(12)] });
  at.play({ draw: true }).play({ swap: 5 });
  for (let k = 0; k < 2; k++) at.play({ draw: true }).play({ throw: at.state.held });
  assert.deepEqual(at.over!.winners, [1, 2]);
});

test('holes add up, and the next seat begins each', () => {
  const at = set({ holes: 3 }, [[...LOW], [...HIGH]], [ALL.slice(1), [0, 1]]);
  at.play({ draw: true }).play({ swap: 0 }).play({ draw: true }).play({ throw: c(9) });
  assert.equal(at.over, null);
  assert.deepEqual(at.state.scores, [16, 45]);
  assert.deepEqual(at.turn, [0, 1]);
  at.play({ go: true }, 1);
  assert.deepEqual(at.turn, [0]);
  at.play({ go: true }, 0);
  assert.deepEqual([at.state.no, at.state.phase, at.turn], [1, 'open', [0, 1]]);
  for (const seat of [0, 1]) at.play({ up: 0 }, seat).play({ up: 1 }, seat);
  assert.deepEqual(at.turn, [1]);
  Object.assign(at.state, { no: 2, phase: 'count', sheet: [[16, 45], [0, 0], [30, 1]], scores: [46, 46], ready: [], end: 'open' });
  assert.deepEqual(at.over, { winners: [], reason: '3 holes played, and the fewest points win', scores: [46, 46] }, 'all equal: a draw');
});

test('look once: your nearest row, then no more, not even what you put there yourself', () => {
  const at = at0({ grid: '2x2', start: 'look' });
  const { grids } = at.state;
  assert.deepEqual(at.view(0).grids[0], [null, null, grids[0]![2], grids[0]![3]]);
  assert.deepEqual(at.view(1).known[0], [null, null, null, null]);
  at.play({ seen: true }, 0);
  assert.deepEqual(at.view(0).grids[0], [null, null, null, null]);
  assert.deepEqual(at.view(0).known[0], [null, null, grids[0]![2], grids[0]![3]]);
  at.play({ seen: true }, 1);
  Object.assign(at.state, { grids: [[c(9), d(9), h(8), s(7)], [c(5), d(5), h(4), s(4)]], stock: [c(10), h(1)], pile: [h(3)], from: [-1] });
  at.play({ draw: true }).play({ swap: 0 });
  assert.equal(at.view(0).grids[0]![0], null);
  assert.equal(at.view(0).known[0]![0], h(1));
  assert.equal(at.view(1).known[0]![0], null);
  assert.equal(at.state.pile.at(-1), c(9));
  at.play({ take: 1 }).play({ swap: 1 });
  assert.equal(at.view(0).known[1]![1], c(9), 'everyone saw what was taken from the discards');
  assert.equal(at.view(0).grids[1]![1], null);
});

test('a knock: no draw for who knocks, one more turn for the others, and no second knock', () => {
  const at = at0({ grid: '2x2', start: 'look', holes: 1 }, 3);
  for (const seat of [0, 1, 2]) at.play({ seen: true }, seat);
  at.state.grids = [[c(13), d(1), h(2), s(3)], [c(5), d(6), h(4), s(4)], [c(7), d(6), h(3), s(2)]];
  at.play({ knock: true });
  assert.deepEqual([at.state.out, at.turn], [0, [1]]);
  assert.equal(at.refused({ knock: true }), 'Someone has knocked before you.');
  for (let k = 0; k < 2; k++) at.play({ draw: true }).play({ throw: at.state.held });
  assert.deepEqual(at.over, { winners: [0], reason: 'A knock ended the hole, and the fewest points win', scores: [2, 19, 14] });
});

test('a game given up shows every card, and until then nobody sees one', () => {
  for (const start of ['open', 'look']) {
    const table = new TestTable(game);
    assert.ok(table.send(1, 'open', { seats: 2, options: { grid: '2x2', start } }).ok);
    assert.ok(table.send(2, 'sit').ok);
    assert.ok(table.view(1).game.grids[1].every((card: Card | null) => card === null));
    assert.ok(table.send(1, 'resign').ok);
    assert.equal(table.view(1).phase, 'over');
    for (const member of [1, 2, 3]) assert.ok(table.view(member).game.grids.flat().every((card: Card | null) => card !== null));
  }
});

test('the discards are shuffled into a new stock when it is spent', () => {
  const at = set({}, [[...HIGH], [...LOW]], [[0], [0]], { stock: [], pile: [h(3), h(4), h(5)] });
  at.play({ draw: true });
  assert.deepEqual(at.state.pile, [h(5)]);
  assert.equal(at.state.stock.length, 1);
  assert.ok([h(3), h(4)].includes(at.state.held));
});

test('a hole that goes round and round is stopped, and a last turn is still given', () => {
  const at = set({ holes: 1 }, [[...HIGH], [...LOW]], [[0], [0]]);
  at.state.turns = 79;
  at.play({ draw: true }).play({ throw: c(10) });
  assert.deepEqual(at.over, { winners: [1], reason: 'The hole went on too long, and the fewest points win', scores: [45, 6] });
  const late = set({ holes: 1 }, [[...LOW], [...HIGH]], [ALL.slice(1), [0]]);
  late.state.turns = 79;
  late.play({ draw: true }).play({ swap: 0 });
  assert.deepEqual([late.over, late.turn], [null, [1]]);
});

test('what does not go together', () => {
  assert.ok(game.check!({ ...o(), recall: true }));
  assert.equal(game.check!({ ...o(), recall: true, start: 'look' }), null);
});

test('the computer player pairs, keeps low cards, and does not end a hole it would lose', () => {
  const ask = (at: Trial<State, Move>, level: 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
  for (const level of [2, 3] as const) {
    const pair = set({}, [[c(12), d(4), h(3), s(9), d(8), c(5)], [...HIGH]], [[0, 1], [0, 1]], { pile: [h(12)] });
    assert.deepEqual(ask(pair, level), { take: 1 });
    pair.play({ take: 1 });
    assert.deepEqual(ask(pair, level), { swap: 3 });
    const twos = set({}, [[c(2), d(10), h(3), s(9), d(8), c(5)], [...HIGH]], [[0, 1], [0, 1]], { stock: [h(2)] }).play({ draw: true });
    assert.notDeepEqual(ask(twos, level), { swap: 3 }, 'a pair of twos is a waste');
    const bad = set({ holes: 1 }, [[c(12), d(10), h(9), s(8), d(7), c(5)], [...LOW]], [[0, 1, 2, 3, 4], ALL.slice(1)], { stock: [h(6)] }).play({ draw: true });
    assert.notDeepEqual(ask(bad, level), { swap: 5 });
    const knock = at0({ grid: '2x2', start: 'look' });
    knock.play({ seen: true }, 0).play({ seen: true }, 1);
    Object.assign(knock.state, { grids: [[c(13), d(13), h(2), s(2)], [c(9), d(9), h(8), s(7)]], pile: [h(9)], from: [-1] });
    knock.state.seen[0] = [1, 1, 1, 1];
    assert.deepEqual(ask(knock, level), { knock: true });
  }
});

test('a table: nothing is taken back, and nobody hears what lies face down', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, options: { holes: 1 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  for (const member of [1, 2]) for (const up of [0, 1]) assert.ok(table.send(member, 'move', { move: { up } }).ok);
  assert.ok(table.send(1, 'move', { move: { draw: true } }).ok);
  assert.equal(table.view(1).may.undo, false);
  assert.equal(table.view(2).game.held, null);
  assert.ok(table.view(2).last!.notes.every((note) => !JSON.stringify(note).includes('card')));
  const watching = table.view(3).game;
  assert.equal(watching.held, null);
  assert.equal(watching.grids.flat().filter((card: Card | null) => card !== null).length, 4);
});
