import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACE, cardOf, HEARTS, KING, QUEEN, SPADES } from '../../rules/index.ts';
import { clearing, CLEARING, free, pair, spread, type Board, type Clearing } from './clearing.ts';
import { CELL, DRAWN, HOME, STOCK, WASTE } from './kind.ts';
import { numbered } from './patience.ts';
import { bestRun } from './run.ts';
import { CLEARS } from './samples.ts';

const h = (rank: number) => cardOf(HEARTS, rank - 1), s = (rank: number) => cardOf(SPADES, rank - 1);
const JOKER = 52;
const lay = (how: Clearing, cards: (number | null)[], more: Partial<Board> = {}): Board => ({ ...CLEARING.lay(how, numbered(how, 1)), cards, stock: [], waste: [], ...more });
const has = (on: Board, from: number, to: number, n: number) => CLEARING.steps(on).some((step) => step.from === from && step.to === to && step.n === n);
/** Two cards, and one that lies under both. */
const three = spread([[1], [0, 2]]);

test('a layout from its rows: who covers whom', () => {
  assert.deepEqual(three.map((place) => place.by), [[1, 2], [], []]);
  const { pyramid, tripeaks, golf } = CLEARS as Record<string, Clearing>;
  assert.equal(pyramid!.places.length, 28);
  assert.equal(tripeaks!.places.length, 28);
  assert.equal(golf!.places.length, 35);
  assert.ok(pyramid!.places.every((place, n) => place.by.length === (n < 21 ? 2 : 0)));
  assert.equal(tripeaks!.places.filter((place) => place.closed).length, 18);
  assert.ok(golf!.places.every((place, n) => place.by.length === (n < 28 ? 1 : 0)));
});

test('pairs that make thirteen, and kings alone', () => {
  const how = clearing({ places: three, take: 'pairs', match: 'thirteen', start: 0 });
  const on = lay(how, [h(KING + 1), h(5), s(8)]);
  assert.deepEqual([free(on, 0), free(on, 1)], [false, true]);
  assert.ok(has(on, 1, 2, 2));
  const after = CLEARING.after(on, { from: 1, to: 2, n: 2 });
  assert.ok(free(after, 0) && has(after, 0, HOME, 1));
  assert.ok(CLEARING.won(CLEARING.after(after, { from: 0, to: HOME, n: 1 })));
  assert.ok(has(lay(how, [null, h(5), null], { waste: [s(8)] }), 1, WASTE, 2), 'with the top of the waste too');
  assert.ok(!has(lay(how, [null, h(5), s(7)]), 1, 2, 2));
});

test('onto the waste: next in rank, round the corner, kings, jokers', () => {
  const how = CLEARS.golf!;
  const goes = (more: Partial<Clearing>, card: number, on: number) => pair({ ...how, ...more }, card, on);
  assert.ok(goes({}, h(5), s(6)) && goes({}, h(7), s(6)) && !goes({}, h(8), s(6)));
  assert.ok(!goes({}, h(KING + 1), s(ACE + 1)) && goes({ wrap: true }, h(KING + 1), s(ACE + 1)) && goes({ wrap: true }, h(ACE + 1), s(KING + 1)));
  assert.ok(goes({}, h(QUEEN + 1), s(KING + 1)) && !goes({ kings: true }, h(QUEEN + 1), s(KING + 1)));
  assert.ok(goes({}, JOKER, s(6)) && goes({ kings: true }, h(3), JOKER));
});

test('streaks: each card in a row is worth one more, until a draw', () => {
  const how = clearing({ places: spread([[0, 2, 4, 6]]), streaks: true });
  let on = lay(how, [h(5), h(6), h(7), h(9)], { waste: [s(4)], stock: [s(8)] });
  for (const step of [{ from: 0, to: WASTE, n: 1 }, { from: 1, to: WASTE, n: 1 }, { from: 2, to: WASTE, n: 1 }]) on = CLEARING.after(on, step);
  assert.deepEqual([on.streak, on.points], [3, 6]);
  on = CLEARING.after(on, { from: STOCK, to: WASTE, n: 1 });
  on = CLEARING.after(on, { from: 3, to: WASTE, n: 1 });
  assert.deepEqual([on.streak, on.points, CLEARING.won(on)], [1, 7, true]);
});

test('put aside, and played from there', () => {
  const how = clearing({ places: three, cells: 1 });
  let on = lay(how, [h(9), h(5), s(2)], { waste: [s(10)], cells: [null] });
  assert.ok(!has(on, 1, WASTE, 1));
  for (const from of [1]) on = CLEARING.after(on, { from, to: CELL, n: 1 });
  assert.equal(on.cells[0], h(5));
  assert.ok(!has(on, 2, CELL, 1), 'one place, one card');
  on = { ...on, waste: [s(4)] };
  on = CLEARING.after(on, { from: CELL, to: WASTE, n: 1 });
  assert.deepEqual([on.cells[0], on.waste.at(-1)], [null, h(5)]);
});

test('the stock is turned over only so often', () => {
  const how = clearing({ places: three, take: 'pairs', match: 'thirteen', start: 0, passes: 2 });
  const on = lay(how, [h(2), h(3), h(4)], { waste: [s(3), s(5)] });
  assert.ok(has(on, WASTE, STOCK, 2));
  const over = CLEARING.after(on, { from: WASTE, to: STOCK, n: 2 });
  assert.deepEqual([over.stock, over.waste, over.turned], [[s(5), s(3)], [], 1]);
  assert.ok(!has({ ...on, turned: 1 }, WASTE, STOCK, 2));
});

test('hold: the card just drawn lies beside the waste, and goes with the one there', () => {
  const how = clearing({ places: three, take: 'pairs', match: 'thirteen', start: 0, passes: 2, cells: 1, hold: true, all: true });
  const draw = { from: STOCK, to: WASTE, n: 1 };
  let on = lay(how, [h(2), h(3), h(4)], { stock: [s(10), s(8), h(5)] });
  assert.equal(on.drawn, null);
  on = CLEARING.after(on, draw);
  assert.deepEqual([on.drawn, on.waste], [h(5), []]);
  assert.ok(has(on, DRAWN, CELL, 1));
  on = CLEARING.after(on, draw);
  assert.deepEqual([on.drawn, on.waste], [s(8), [h(5)]]);
  assert.ok(has(on, DRAWN, WASTE, 2));
  const gone = CLEARING.after(on, { from: DRAWN, to: WASTE, n: 2 });
  assert.deepEqual([gone.drawn, gone.waste, gone.home], [null, [], [s(8), h(5)]]);
  on = CLEARING.after(on, draw);
  assert.deepEqual([on.drawn, on.waste], [s(10), [h(5), s(8)]]);
  assert.ok(has(on, 1, DRAWN, 2), 'the 3 with the 10 just drawn');
  assert.ok(has(on, WASTE, STOCK, 3), 'it is turned over with the rest');
  on = CLEARING.after(on, { from: WASTE, to: STOCK, n: 3 });
  assert.deepEqual([on.stock, on.waste, on.drawn], [[s(10), s(8), h(5)], [], null], 'the same order again');
  assert.ok(has(lay(how, [null, null, h(4)], { drawn: s(13) }), DRAWN, HOME, 1), 'a king just drawn goes alone');
});

test('a short stock, points for the tops, and what a draw costs', () => {
  const how = clearing({ places: spread([[1, 5], [0, 2, 4, 6, 8]]), streaks: true, stock: 6, top: 10, cost: 3 });
  const dealt = CLEARING.lay(how, numbered(how, 1));
  assert.deepEqual([dealt.stock.length, dealt.pack.length], [6, 7 + 1 + 6]);
  const notes: unknown[] = [];
  let on = lay(how, [h(5), h(6), null, null, null, null, h(7)], { waste: [s(4)], stock: [s(8), s(8)] });
  on = CLEARING.after(on, { from: STOCK, to: WASTE, n: 1 });
  assert.equal(on.points, -3);
  // The last card of the lower row covers nothing, but it was never covered: no top.
  for (const from of [6, 1, 0]) on = CLEARING.after(on, { from, to: WASTE, n: 1 }, (kind, data) => kind === 'score' && notes.push(data));
  assert.equal(on.points, -3 + 1 + (2 + 10) + (3 + 20));
  assert.deepEqual(notes, [{ at: 1, points: 10 }, { at: 0, points: 20 }]);
});

test('jokers stay in the box like any card, unless they must not', () => {
  const how = clearing({ places: three, jokers: 2, stock: 10 });
  const jokers = (more: Partial<Clearing>, n: number) => {
    const on = CLEARING.lay({ ...how, ...more }, numbered(how, n));
    assert.deepEqual([on.stock.length, on.pack.length], [10, 3 + 1 + 10]);
    assert.deepEqual([...on.pack].sort(), [...on.stock, ...on.cards, ...on.waste].sort());
    return on.pack.filter((card) => card >= JOKER).length;
  };
  const deals = Array.from({ length: 30 }, (_, n) => n);
  assert.ok(deals.some((n) => jokers({}, n) < 2));
  assert.ok(deals.every((n) => jokers({ wild: true }, n) === 2));
});

test('the best run: the longest that can be seen', () => {
  const how = clearing({ places: spread([[0, 2, 4, 6, 8]]), streaks: true });
  assert.deepEqual(bestRun(CLEARING, lay(how, [h(6), h(4), h(3), s(2), null], { waste: [s(5)] }), 500), { from: 1, to: WASTE, n: 1 });
  assert.equal(bestRun(CLEARING, lay(how, [h(9), h(9), null, null, null], { waste: [s(5)], stock: [s(8)] }), 500), null);
});
