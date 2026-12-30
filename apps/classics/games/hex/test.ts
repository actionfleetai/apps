import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { chainOf, shapeOf } from './board.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 200 });

type At = Trial<State, Move>;
/** Stones by the names of their cells, dark and light in turn. */
const set = (at: At, names: string) => {
  const shape = shapeOf(at.state.o);
  for (const name of names.split(' ')) at.play({ at: shape.at(name.charCodeAt(0) - 97, Number(name.slice(1)) - 1) });
  return at;
};
const plain = { size: 7, swap: false };

test('dark joins the first row to the last', () => {
  const at = set(start(game, plain), 'd1 a1 d2 a2 d3 a3 d4 a4 d5 a5 d6 a6');
  assert.equal(at.over, null);
  set(at, 'd7');
  assert.deepEqual(at.over, { winners: [0], reason: 'Dark joined its two sides' });
  assert.deepEqual(at.turn, []);
});

test('light joins the first column to the last, and a chain of dark on the wrong sides is nothing', () => {
  const at = set(start(game, plain), 'a1 a4 b1 b4 c1 c4 d1 d4 e1 e4 f1 f4 g1');
  assert.equal(at.over, null);
  set(at, 'g4');
  assert.deepEqual(at.over, { winners: [1], reason: 'Light joined its two sides' });
});

test('six cells are beside a cell, not eight: a bridge is not yet a chain', () => {
  const shape = shapeOf({ size: 7, board: 'rhombus' });
  const names = shape.near[shape.at(3, 3)]!.map((cell) => shape.cells[cell]!.join()).sort();
  assert.deepEqual(names, ['2,3', '2,4', '3,2', '3,4', '4,2', '4,3']);
  assert.deepEqual([shape.at(0, 0), shape.at(6, 0)].map((cell) => shape.near[cell]!.length), [2, 3], 'sharp and blunt corners');
  const at = set(start(game, plain), 'd1 a1 c3 a2 c4 a3 c5 a4 c6 a5 c7');
  assert.equal(at.over, null, 'd1 and c3 make a bridge');
  set(at, 'a6 d2');
  assert.deepEqual(game.over(at.state)?.winners, [0]);
});

test('a full board has exactly one chain, on both boards', () => {
  for (const board of ['rhombus', 'triangle']) {
    const shape = shapeOf({ size: 9, board });
    const { rng } = start(game).ctx();
    for (let k = 0; k < 60; k++) {
      const cells = rng.shuffle(shape.cells.map((_, n) => 1 + (n % 2)));
      const chains = [1, 2].map((colour) => chainOf(shape, cells, colour));
      assert.equal(chains.filter(Boolean).length, 1);
      const colour = chains[0] ? 1 : 2;
      for (const way of chains[colour - 1]!) {
        assert.ok(way.every((cell, n) => cells[cell] === colour && (n === 0 || shape.near[cell]!.includes(way[n - 1]!))), 'each is beside the next');
      }
    }
  }
});

test('the swap: the first stone and its colour change hands, once, and only in answer to it', () => {
  const at = start(game, { size: 7 });
  at.refused({ swap: true });
  set(at, 'c4');
  assert.equal(at.moves().length, 49, 'the swap, and 48 free cells');
  at.play({ swap: true });
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.dark, 1);
  at.refused({ swap: true });
  set(at, 'a1');
  assert.equal(at.state.cells[0], 2, 'the first player plays light now');
  set(at, 'c1 a2 c2 a3 c3 a4 c5 a5 c6 a6 c7');
  assert.deepEqual(at.over, { winners: [1], reason: 'Dark joined its two sides' });
});

test('no swap after a second stone, nor when it is off', () => {
  const at = set(start(game, { size: 7 }), 'c4 d4');
  at.refused({ swap: true });
  set(at, 'e4');
  at.refused({ swap: true });
  set(start(game, plain), 'c4').refused({ swap: true });
});

test('taken cells and cells off the board are refused', () => {
  const at = set(start(game, plain), 'a1');
  for (const cell of [0, -1, 49, 1.5, '2', null]) at.refused({ at: cell } as never);
  at.refused({ swap: false } as never);
});

test('whoever joins loses, if that is the game', () => {
  const at = set(start(game, { ...plain, lose: true }), 'd1 a1 d2 a2 d3 a3 d4 a4 d5 a5 d6 a6 d7');
  assert.deepEqual(at.over, { winners: [1], reason: 'Dark joined its two sides, and that loses' });
});

test('Y: one chain has to touch all three sides, and a corner is on two', () => {
  const at = set(start(game, { board: 'triangle', size: 7, swap: false }), 'a1 a2 b1 b2 c1 c2 d1 d2 e1 e2 f1 a3');
  assert.equal(at.over, null, 'the first row and the first column are joined, the long side is not');
  set(at, 'g1');
  assert.deepEqual(at.over, { winners: [0], reason: 'Dark joined all three sides' });
});

test('the computer finishes a chain, and stops one', () => {
  const ask = (at: At) => game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  assert.deepEqual(ask(set(start(game, plain), 'd1 e1 d2 e2 d3 e3 d4 e4 d5 e5 d6 d7')), { at: 6 * 7 + 2 }, 'd7 is stopped: c7 still wins');
  const stop = ask(set(start(game, plain), 'c1 a1 c2 a2 c3 a3 c4 a4 c5 b7 c6')) as { at: number };
  assert.equal(stop.at, 6 * 7 + 2, 'only c7 is left to stop dark');
});

test('two bridges that need the same cell are one bridge too many', () => {
  // Light's chain hangs on such a pair. Dark breaks it at d1 or at c3, and nowhere else.
  const cells = [...'1100202002111100120020202120'].map(Number) as State['cells'];
  for (let seed = 0; seed < 8; seed++) {
    const at = start(game, { board: 'triangle', size: 7, swap: false }, { seed });
    at.state.cells = cells;
    const { at: cell } = game.bot(at.state, { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng }) as { at: number };
    assert.ok([3, 15].includes(cell), `${cell}`);
  }
});

test('the computer takes over a stone in the middle, and leaves one in a corner', () => {
  for (const [name, swaps] of [['f6', true], ['a1', false]] as const) {
    const at = set(start(game), name);
    const move = game.bot(at.state, { seat: 1, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
    assert.equal('swap' in move, swaps, name);
  }
});

test('each level beats the one below it', () => {
  let points = 0;
  for (let k = 0; k < 8; k++) {
    const at = start(game, plain, { seed: 40 + k });
    const strong = k % 2;
    const pair = k < 4 ? [2, 1] : [3, 2];
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.state, { seat, level: pair[seat === strong ? 0 : 1] as 1, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    }
    if (at.over.winners[0] === strong) points++;
  }
  assert.ok(points >= 6, `${points} of 8`);
});

test('a table: swap, take it back, and the time runs out', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 }, options: { size: 7 } }).must(2, 'sit');
  table.must(1, 'move', { move: { at: 24 } }).must(2, 'move', { move: { swap: true } });
  assert.equal(table.view(1).yourTurn, true);
  table.must(2, 'undo').must(1, 'undo');
  assert.equal((table.view(1).game as State).dark, 0);
  assert.equal(table.view(2).yourTurn, true);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [0]);
});
