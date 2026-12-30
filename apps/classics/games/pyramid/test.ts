import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, defaults, HEARTS, KING, rank, rngOver, seeded, type Card, type Values } from '../../kit/rules/index.ts';
import { free, type Board } from '../../kit/engines/patience/clearing.ts';
import { CELL, DRAWN, HOME, STOCK, WASTE, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const board = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));
const steps = (on: Board) => rules.kind.steps(on);
const has = (on: Board, from: number, to: number) => steps(on).some((step) => (step.from === from && step.to === to) || (step.n === 2 && step.from === to && step.to === from));
/** A card by what it counts: ace 1, king 13. */
const h = (count: number): Card => cardOf(HEARTS, count - 1), c = (count: number): Card => cardOf(CLUBS, count - 1);
/** A table with only these cards on it: the rest were taken. */
function only(places: Record<number, Card>, more: Partial<Board> = {}, options: Partial<Options> = {}): Board {
  const on = board(options);
  const cards = on.cards.map((_, place) => places[place] ?? null);
  const kept = [...Object.values(places), ...(more.stock ?? []), ...(more.waste ?? []), ...(more.cells ?? []), more.drawn];
  return { ...on, cards, stock: [], waste: [], home: on.pack.filter((card) => !kept.includes(card)), ...more };
}
/** A game that goes on from there. */
function from(on: Board, options: Partial<Options> = {}) {
  const at = start(game, options, { seats: 1 });
  at.state.boards[0] = on;
  return at;
}

testGame(game, import.meta.url, { games: FULL ? 16 : 4 });

test('the deal: seven rows, all face up, 24 in the stock that nobody sees', () => {
  const on = board();
  assert.equal(on.cards.length, 28);
  assert.equal(on.stock.length, 24);
  assert.equal(new Set(on.pack).size, 52);
  assert.deepEqual(on.cards.flatMap((_, place) => (free(on, place) ? [place] : [])), [21, 22, 23, 24, 25, 26, 27]);
  const { board: seen } = game.view!(start(game, {}, { seats: 1 }).state, 0);
  assert.ok(seen.cards.every((card) => card! >= 0) && seen.stock.every((card) => card < 0));
});

test('what makes thirteen: six pairs, and a king alone', () => {
  for (let one = 1; one <= 12; one++) for (let other = 1; other <= 13; other++) {
    assert.equal(has(only({ 21: h(one), 22: c(other) }), 21, 22), one + other === 13, `${one} and ${other}`);
  }
  const on = only({ 21: h(13), 22: c(13) });
  assert.ok(has(on, 21, HOME) && has(on, 22, HOME) && !has(on, 21, 22));
});

test('a card is free only once both that lie on it are gone', () => {
  // 15 lies under 21 and 22.
  const both = only({ 15: h(6), 21: c(7), 22: c(9) });
  assert.ok(!has(both, 15, 21), 'not even with one of the two that cover it');
  assert.ok(!free(only({ 15: h(6), 21: c(9) }), 15));
  assert.ok(has(only({ 15: h(6), 23: c(7) }), 15, 23));
  from(both).refused({ from: 21, to: 15, n: 2 });
});

test('the card just drawn, and the top of the waste: with the pyramid, and with each other', () => {
  const on = only({ 21: h(4), 22: h(3) }, { stock: [c(5)], waste: [c(2), c(9)], drawn: c(10) });
  assert.ok(has(on, 21, WASTE) && has(on, 22, DRAWN) && !has(on, WASTE, DRAWN));
  const at = from(on);
  at.play({ from: 21, to: WASTE, n: 2 });
  assert.deepEqual([at.state.boards[0]!.waste, at.state.boards[0]!.drawn], [[c(2)], c(10)]);
  at.play({ from: STOCK, to: WASTE, n: 1 });
  assert.deepEqual([at.state.boards[0]!.waste, at.state.boards[0]!.drawn], [[c(2), c(10)], c(5)]);
  assert.ok(has(only({ 21: h(1) }, { waste: [c(8)], drawn: c(5) }), DRAWN, WASTE));
  assert.ok(has(only({ 21: h(1) }, { waste: [c(13)] }), WASTE, HOME));
});

test('through the stock once, three times, or as often as you like, in the same order', () => {
  for (const passes of [1, 3, 0] as const) {
    const at = start(game, { passes }, { seats: 1 });
    const order = [...at.state.boards[0]!.stock];
    let turned = 0;
    for (let n = 0; n < 125; n++) {
      const draw = (at.moves() as Step[]).find((step) => step.from === STOCK || step.to === STOCK);
      if (!draw) break;
      at.play(draw);
      if (draw.to !== STOCK) continue;
      turned++;
      assert.deepEqual(at.state.boards[0]!.stock, order);
    }
    assert.equal(turned, passes ? passes - 1 : 5);
  }
});

test('spare cells: one card each, played from there, and a king is not in the way', () => {
  const one = only({ 21: h(4), 22: h(8) }, { cells: [null] }, { cells: 1 });
  const at = from(one, { cells: 1 });
  at.play({ from: 21, to: CELL, n: 1 });
  at.refused({ from: 22, to: CELL, n: 1 });
  const two = only({ 22: h(8) }, { cells: [h(4), null], waste: [c(9)], drawn: c(5) }, { cells: 2 });
  assert.ok(has(two, CELL, WASTE) && has(two, WASTE, CELL + 1) && has(two, DRAWN, CELL + 1));
  assert.ok(!steps(two).some((step) => step.from >= CELL && step.from < HOME && step.to >= CELL && step.to < HOME), 'from cell to cell does nothing');
  assert.equal(board({ cells: 2 }).cells.length, 2);
});

test('neighbours: next in rank, ace and king too, and a king does not go alone', () => {
  const goes = (one: number, other: number) => has(only({ 21: h(one), 22: c(other) }, {}, { match: 'next' }), 21, 22);
  assert.ok(goes(5, 6) && goes(6, 5) && goes(12, 13) && goes(1, 13) && goes(1, 2));
  assert.ok(!goes(5, 7) && !goes(5, 5) && !goes(2, 13) && !goes(6, 7 + 1));
  const { cards } = board({ match: 'next' });
  assert.ok(cards.some((card) => rank(card!) === KING));
  assert.ok(!has(only({ 21: h(13) }, {}, { match: 'next' }), 21, HOME));
});

test('it is won when every card has gone; relaxed, when the pyramid has', () => {
  const left = { waste: [c(9), c(2)] };
  const strict = from(only({ 0: h(13) }, left)).play({ from: 0, to: HOME, n: 1 });
  assert.equal(strict.over, null);
  const relaxed = from(only({ 0: h(13) }, left, { relaxed: true }), { relaxed: true }).play({ from: 0, to: HOME, n: 1 });
  assert.deepEqual(relaxed.over, { winners: [0], reason: 'Solved', scores: [28] });
  const last = from(only({ 0: h(6) }, { waste: [c(7)] })).play({ from: 0, to: WASTE, n: 2 });
  assert.deepEqual(last.over, { winners: [0], reason: 'Solved', scores: [52] });
});

test('when nothing is left to do it can be given up, and not before', () => {
  start(game, {}, { seats: 1 }).refused({ give: true });
  const at = from(only({ 0: h(6), 1: c(8) }, { stock: [] }, { passes: 1 }), { passes: 1 });
  assert.deepEqual(at.moves(), [{ give: true }]);
  at.play({ give: true });
  assert.deepEqual(at.over, { winners: [], reason: 'No moves left', scores: [50] });
  // The stock goes round and round, and nothing in it fits.
  const round = from(only({ 0: h(6) }, { stock: [c(1), c(2), c(3)] }));
  for (let n = 0; n < 3; n++) round.play({ from: STOCK, to: WASTE, n: 1 });
  assert.ok(round.moves().some((move) => 'give' in move) && round.moves().length === 2);
});

test('a race: the same deal for all, the first to clear it wins, and else whoever took most', () => {
  const at = start(game, {}, { seats: 3 });
  const [one, two, three] = at.state.boards;
  assert.deepEqual(one, two);
  assert.deepEqual(two, three);
  const almost = only({ 0: h(6) }, { waste: [c(7)] });
  at.state.boards = [only({ 0: h(6), 1: c(8) }), almost, only({ 0: h(6), 1: c(8), 21: c(1) })];
  at.play({ from: 0, to: WASTE, n: 2 }, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'All is cleared', scores: [50, 52, 49] });
  const none = start(game, { passes: 1 }, { seats: 2 });
  none.state.boards = [only({ 0: h(6), 1: c(8), 21: c(1) }, {}, { passes: 1 }), only({ 0: h(6), 1: c(8) }, {}, { passes: 1 })];
  none.play({ give: true }, 0).play({ give: true }, 1);
  assert.deepEqual(none.over?.scores, [49, 50]);
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  const ways: Partial<Options>[] = [{ passes: 3 }, {}, { passes: 1 }, { passes: 1, cells: 2 }, { passes: 1, relaxed: true }, { match: 'next' }, { match: 'next', passes: 1, relaxed: true }];
  for (const some of ways) {
    for (let seed = 1; seed <= (FULL ? 10 : 2); seed++) {
      const at = start(game, { ...some, winnable: true }, { seats: 1, seed });
      const { won, path } = solve(rules.kind, at.state.boards[0]!, 60_000);
      assert.ok(won, `${JSON.stringify(some)}, seed ${seed}`);
      for (const step of path) at.play(step);
      assert.deepEqual(at.over?.winners, [0]);
    }
  }
});

test('the best computer player looks through the stock where that is free, and wins most deals with a spare cell', () => {
  const play = (options: Partial<Options>, seed: number, each?: (move: Step, n: number) => void) => {
    const at = start(game, options, { seats: 1, seed });
    const rng = rngOver(seeded(seed, 2, 3, 4));
    for (let n = 0; !at.over; n++) {
      const move = game.bot(at.view(0), { seat: 0, level: 3, options: { ...usual, ...options } as never, moves: at.moves(), rng })!;
      each?.(move as Step, n);
      at.play(move);
    }
    return at.over.winners.length;
  };
  play({}, 1, (move, n) => n < 24 && assert.equal(move.from, STOCK));
  let won = 0;
  for (let seed = 1; seed <= 6; seed++) won += play({ cells: 1, passes: 3 }, seed);
  assert.ok(won >= 4, `${won} of 6`);
});

test('a table for one: every move can be taken back, to the first', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1 }).ok);
  const first = JSON.stringify(table.view(1).game);
  const luck = rngOver(seeded(5, 6, 7, 8));
  for (let n = 0; n < 30; n++) assert.ok(table.send(1, 'move', { move: luck.pick(table.view(1).moves!) }).ok);
  for (let n = 0; n < 30; n++) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), first);
});
