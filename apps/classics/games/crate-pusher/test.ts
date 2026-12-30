import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { LEVELS } from './levels.ts';
import { hopeless, invent, read, shapeOf, solve, ways } from './logic.ts';
import { game, pushesOf, type Action, type YardView } from './rules.ts';

/** A game for one. */
const alone = (options = {}) => start(game, options, { seats: 1 });
const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: YardView }, rng: Rng, seat: number): Action {
  if (rng.chance(1, 9)) {
    const cell = rng.below(board.map.length);
    return rng.pick<Action>([{ to: cell }, { to: cell }, { to: board.walker + 1 }, { crate: rng.pick(board.crates), to: cell }, { do: 'back' }, { do: 'next' }, ...(rng.chance(1, 8) ? [{ do: 'again' } as const, { do: 'level', n: rng.pick(board.levels) } as const] : [])]);
  }
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng }) ?? { to: board.walker };
}
testGame(game, import.meta.url, { anyMove, games: FULL ? 12 : 2 });

// ---------- the levels ----------

for (const [name, levels] of Object.entries(LEVELS)) {
  test(`${name}: sixteen different levels, each solved by its own solution`, () => {
    assert.equal(levels.length, 16);
    assert.equal(new Set(levels.map(([map]) => map)).size, 16);
    for (const [k, [map, way]] of levels.entries()) {
      const rows = map.split('/');
      assert.ok(rows.every((row) => row.length === rows[0]!.length), `${name} ${k + 1} is not square`);
      assert.ok(rows[0]!.length <= 9 && rows.length <= 11, `${name} ${k + 1} is too big for a phone`);
      const room = read(map);
      assert.equal(room.crates.length, room.marks.length);
      const at = alone({ set: name, level: k + 1, run: 1 });
      const pushes = pushesOf(way, room);
      for (const [cell, step] of pushes) at.play({ crate: cell, to: cell + room.steps[step]! });
      assert.deepEqual(at.over, { winners: [0], reason: `Solved with ${pushes.length} ${pushes.length === 1 ? 'push' : 'pushes'}`, scores: [pushes.length] });
    }
  });
}

test('no solution is longer than it must be', () => {
  // levels.mjs proves this of every level. The hard ones take it a minute.
  for (const name of ['first', 'easy'] as const) {
    for (const [map, way] of LEVELS[name]) {
      const room = read(map);
      assert.equal((solve(room, room.crates, room.walker, 1e6) as unknown[]).length, pushesOf(way, room).length, map);
    }
  }
});

test('levels made on the spot can be solved, and a hint finds the way', () => {
  for (let level = 1; level <= 16; level++) {
    for (let seed = 0; seed < (FULL ? 60 : 5); seed++) {
      const made = invent(level, luck(level, seed));
      const room = read(made.map);
      assert.ok(!room.crates.every((cell) => room.marks.includes(cell)));
      const fewest = solve(room, room.crates, room.walker, 1e6);
      assert.equal((fewest as unknown[]).length, made.pushes.length, made.map);
      assert.ok(Array.isArray(solve(room, room.crates, room.walker, 7000, 2)), made.map);
    }
  }
});

test('no level is another one turned or seen in a mirror', () => {
  assert.equal(shapeOf('#####/#@xo#/#...#/#####'), shapeOf('####/#o.#/#x.#/#.@#/####'));
  const shapes = Object.values(LEVELS).flatMap((levels) => levels.map(([map]) => shapeOf(map)));
  assert.equal(new Set(shapes).size, 64);
});

// ---------- the rules ----------

/** A game on a floor drawn here. */
function on(map: string, options = {}) {
  const at = alone({ run: 1, ...options });
  const { crates, walker } = read(map);
  Object.assign((at.state as any).boards[0], { map, crates, walker });
  return { at, yard: () => (at.state as any).boards[0] };
}

test('a step beside a crate pushes it, and only if there is room', () => {
  const { at, yard } = on('#######/#@x..o#/#######');
  at.play({ to: 9 });
  assert.deepEqual([yard().crates, yard().walker, yard().pushes, yard().moves], [[10], 9, 1, 1]);
  assert.match(at.refused({ to: 11 }), /no way through/, 'the crate is in the way');
  assert.match(at.refused({ to: 7 }), /wall/);
  at.play({ to: 10 }).play({ to: 11 });
  assert.deepEqual(at.over?.winners, [0]);
});

test('two crates in a row are too heavy', () => {
  const { at } = on('########/#@xx.oo#/########');
  assert.match(at.refused({ to: 10 }), /cannot be pushed that way/);
  assert.match(at.refused({ crate: 10, to: 11 }), /cannot be pushed there/);
});

test('nothing is ever pulled', () => {
  const { at, yard } = on('#######/#o.@x.#/#######');
  assert.match(at.refused({ crate: 11, to: 10 }), /cannot be pushed there/);
  at.play({ to: 9 });
  assert.deepEqual([yard().crates, yard().pushes], [[11], 0]);
});

test('a crate goes to a cell the way with the fewest pushes, and the worker walks round it', () => {
  const { at, yard } = on('#######/#@....#/#..x..#/#.....#/#....o#/#######');
  const goes = ways(read(yard().map), yard().crates, 17, yard().walker);
  assert.equal(goes.get(33)!.length, 4);
  assert.ok(!goes.has(17));
  at.play({ crate: 17, to: 33 });
  assert.equal(yard().pushes, 4);
  assert.equal(at.over?.reason, 'Solved with 4 pushes');
  assert.ok(at.notes.some(({ kind }) => kind === 'slide') && at.notes.some(({ kind }) => kind === 'score'));
});

test('a crate far away says where it wants to go', () => {
  const { at } = on('#######/#@..x.#/#....o#/#######');
  assert.match(at.refused({ to: 11 }), /Choose where/);
  assert.match(at.refused({ crate: 9, to: 10 }), /no crate/);
});

test('taking back goes to before the last push, with what was counted', () => {
  const { at, yard } = on('#######/#@x..o#/#.....#/#######');
  at.play({ to: 15 }).play({ to: 8 }).play({ to: 9 });
  assert.deepEqual([yard().pushes, yard().moves], [1, 3]);
  at.play({ to: 17 });
  at.play({ do: 'back' });
  assert.deepEqual([yard().crates, yard().walker, yard().pushes, yard().moves], [[9], 8, 0, 2]);
  at.play({ do: 'back' });
  assert.deepEqual([yard().walker, yard().moves], [8, 0]);
  at.refused({ do: 'back' });
  at.play({ to: 9 }).play({ to: 10 }).play({ do: 'again' });
  assert.deepEqual([yard().crates, yard().pushes], [[9], 0]);
  // Starting again can be taken back as well, at once or after a walk.
  assert.equal(at.view(0).board.back, true);
  at.play({ do: 'back' });
  assert.deepEqual([yard().crates, yard().pushes], [[11], 2]);
  at.play({ do: 'again' });
  at.refused({ do: 'again' });
  at.play({ to: 15 }).play({ do: 'back' });
  assert.deepEqual([yard().crates, yard().pushes], [[11], 2]);
});

test('crates that can never come home are seen', () => {
  const look = (map: string) => hopeless(read(map), read(map).crates);
  assert.deepEqual(look('######/#x...#/#..o.#/#@...#/######'), [7], 'in a corner');
  assert.deepEqual(look('######/#.x..#/#..o.#/#@...#/######'), [8], 'along a wall without a mark');
  assert.deepEqual(look('######/#.x.o#/#@...#/######'), [], 'along a wall with a mark');
  assert.deepEqual(look('#######/#.....#/#.xx..#/#.xx..#/#@.oo.#/#..oo.#/#######').length, 4, 'four in a block');
  assert.deepEqual(look('######/#X...#/#.xo.#/#@...#/######'), [], 'one that is home is not lost');
});

test('without taking back, a crate stuck for good ends the game', () => {
  const { at } = on('#######/#.x..o#/#@....#/#######', { undo: false });
  at.refused({ do: 'back' });
  at.refused({ do: 'again' });
  at.play({ crate: 9, to: 10 }).play({ crate: 10, to: 11 });
  assert.equal(at.over, null);
  const lost = on('#######/#..x..#/#@...o#/#.....#/#######', { undo: false }).at;
  lost.play({ to: 9 }).play({ to: 10 });
  assert.deepEqual(lost.over, { winners: [], reason: 'The crates can no longer all come home' });
  const kind = on('#######/#..x..#/#@...o#/#.....#/#######').at;
  kind.play({ to: 9 }).play({ to: 10 });
  assert.equal(kind.over, null, 'it can be taken back');
  assert.deepEqual(kind.view(0).board.stuck, [11]);
});

test('without taking back, it is over once no way home is left, though no single crate is stuck', () => {
  // Two crates along the top wall, and only one mark up there.
  const { at } = on('#######/#.x..o#/#@..x.#/#..o..#/#######', { undo: false });
  at.play({ crate: 18, to: 11 });
  assert.deepEqual(at.view(0).board.stuck, []);
  assert.equal(at.over?.reason, 'The crates can no longer all come home');
});

test('without taking back, leaving a level is no way to begin it afresh', () => {
  const at = alone({ set: 'easy', run: 3, undo: false });
  at.play({ do: 'level', n: 2 }).play({ do: 'level', n: 1 });
  at.play(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: luck() })!);
  assert.match(at.refused({ do: 'level', n: 2 }), /no way back/);
  assert.match(at.refused({ do: 'level', n: 1 }), /no way back/);
  solveIt(at);
  at.play({ do: 'level', n: 3 });
});

test('a computer player takes longer over a long level, and a better one is always quicker', () => {
  const wait = (set: string, level: number) => game.pace!(alone({ set, level: 9 }).state, 0, level);
  for (const set of ['first', 'easy', 'medium', 'hard']) assert.ok(wait(set, 1) > wait(set, 2) && wait(set, 2) > wait(set, 3), set);
  assert.ok(wait('hard', 1) > 2 * wait('first', 1));
});

const solveIt = (at: ReturnType<typeof start<any, any>>, seat = 0) => {
  while (!at.over && !at.view(seat).board.solved) at.play(game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: null, rng: luck() })!, seat);
};

test('a run: levels in any order, the fewest pushes kept, over when all are solved', () => {
  const at = alone({ set: 'easy', level: 15, run: 3 });
  const board = () => at.view(0).board as YardView;
  assert.deepEqual([board().levels, board().n], [[14, 15, 16], 15]);
  at.refused({ do: 'next' });
  at.refused({ do: 'level', n: 13 });
  solveIt(at);
  assert.equal(board().solved, true);
  assert.ok(at.notes.some(({ kind }) => kind === 'chime'));
  const best = board().done[1]!;
  assert.equal(best, board().least);
  at.refused({ to: board().walker + 1 });
  at.play({ do: 'level', n: 15 });
  assert.deepEqual([board().pushes, board().done[1]], [0, best]);
  at.play({ do: 'level', n: 16 });
  solveIt(at);
  // After the last comes the first that is not done.
  at.play({ do: 'next' });
  assert.equal(board().n, 14);
  solveIt(at);
  assert.deepEqual(at.over?.scores, [board().done.reduce((sum, one) => sum + one)]);
});

test('a hint leads home from anywhere, and back when that is the only way', () => {
  const at = alone({ set: 'medium', level: 3, run: 1 });
  const rng = luck(5);
  for (let n = 0; n < 12; n++) {
    const { map, crates, walker } = at.view(0).board as YardView;
    const crate = rng.pick(crates);
    const goes = [...ways(read(map), crates, crate, walker).keys()];
    if (goes.length) at.play({ crate, to: rng.pick(goes) });
    if (at.over) return;
  }
  for (let n = 0; n < 200 && !at.over; n++) at.play(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng })!);
  assert.deepEqual(at.over?.winners, [0]);
});

test('a race: the same floors for all, first to finish wins, and pushes stay private', () => {
  const at = start(game, { set: 'random', level: 2, run: 3 }, { seats: 2 });
  const map = (seat: number) => at.view(seat).board.map;
  assert.equal(map(0), map(1));
  solveIt(at, 1);
  at.play({ do: 'next' }, 1);
  solveIt(at, 0);
  at.play({ do: 'next' }, 0);
  assert.equal(map(0), map(1), 'the second one is the same too');
  assert.ok(at.notes.filter(({ kind }) => kind === 'slide').every(({ only }) => only?.length === 1));
  assert.deepEqual(at.view(null).progress[1], { done: 1, of: 3, score: null });
  solveIt(at, 1);
  at.play({ do: 'next' }, 1);
  solveIt(at, 1);
  assert.deepEqual(at.over?.winners, [1]);
  assert.equal(at.over?.scores, undefined);
});

test('together: one worker, moved by either', () => {
  const at = start(game, { way: 'together', run: 1 }, { seats: 2 });
  assert.deepEqual(at.turn, [0, 1]);
  solveIt(at, 1);
  assert.deepEqual(at.over?.winners, [0, 1]);
});

test('a game that goes nowhere ends', () => {
  const { at, yard } = on('#######/#@x..o#/#.....#/#######');
  yard().acts = 19_999;
  at.play({ to: 15 });
  assert.deepEqual(at.over, { winners: [], reason: 'Too many moves' });
});

test('a table for one: the moves are written down, and the day has one floor for all', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 1, options: { run: 1 } });
  table.must(1, 'move', { move: { crate: 17, to: 19 } });
  assert.deepEqual(table.view(1).log.map(({ text }) => text), ['→→']);
  const today = () => {
    const one = new TestTable(game);
    one.must(1, 'open', { seats: 1, day: '2027-01-15', options: game.daily!.options });
    return (one.view(1).game as { board: YardView }).board.map;
  };
  assert.equal(today(), today());
});
