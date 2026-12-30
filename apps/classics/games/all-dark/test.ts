import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copy, rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { answer, fewest, groups, reachOf, solve, tapsIn, type Pattern, type Shape } from './lamps.ts';
import { game, type Board } from './rules.ts';

testGame(game, import.meta.url, { longest: 2100 });

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));
const shapes = [3, 4, 5, 6, 7].flatMap((size) => (['plus', 'cross', 'knight', 'row'] as Pattern[]).flatMap((pattern) => [false, true].flatMap((wrap) => [2, 3].map((states): Shape => ({ size, pattern, wrap, states })))));
const plain: Shape = { size: 5, pattern: 'plus', wrap: false, states: 2 };
const boardOf = (at: { state: unknown }, seat = 0): Board => (at.state as { boards: Board[] }).boards[seat]!;
const tap = (reach: number[][], states: number, lamps: number[], taps: number[]): number[] => {
  const now = [...lamps];
  taps.forEach((times, at) => reach[at]!.forEach((lamp) => (now[lamp] = (now[lamp]! + times) % states)));
  return now;
};

/** A puzzle for one. */
const alone = (options: object = {}, seed = 1) => start(game, options as never, { seats: 1, seed });

// ---------- what a tap switches ----------

test('each pattern reaches what it says, in the middle, at a corner and round the edges', () => {
  const lamps = (shape: Partial<Shape>, at: number) => reachOf({ ...plain, ...shape })[at]!.sort((a, b) => a - b);
  assert.deepEqual(lamps({}, 12), [7, 11, 12, 13, 17]);
  assert.deepEqual(lamps({}, 0), [0, 1, 5]);
  assert.deepEqual(lamps({ wrap: true }, 0), [0, 1, 4, 5, 20]);
  assert.deepEqual(lamps({ pattern: 'cross' }, 12), [6, 8, 12, 16, 18]);
  assert.deepEqual(lamps({ pattern: 'cross', wrap: true }, 0), [0, 6, 9, 21, 24]);
  assert.deepEqual(lamps({ pattern: 'knight' }, 12), [1, 3, 5, 9, 12, 15, 19, 21, 23]);
  assert.deepEqual(lamps({ pattern: 'knight' }, 0), [0, 7, 11]);
  assert.deepEqual(lamps({ pattern: 'row' }, 5), [5, 6]);
  assert.deepEqual(lamps({ pattern: 'row', wrap: true }, 5), [5, 6, 9]);
});

test('two ways round a small board that meet at one lamp switch it once', () => {
  assert.equal(reachOf({ ...plain, size: 4, pattern: 'knight', wrap: true })[0]!.length, 5);
  assert.equal(reachOf({ ...plain, size: 3, pattern: 'knight', wrap: true })[4]!.length, 5);
});

// ---------- the sums ----------

/** The least taps to every state there is, by trying them all: it knows nothing of the sums. */
function everyLeast(reach: number[][], states: number): Map<string, number> {
  let ring = [Array<number>(reach.length).fill(0)];
  const far = new Map([[ring[0]!.join(''), 0]]);
  for (let taps = 1; ring.length; taps++) {
    const next: number[][] = [];
    for (const lamps of ring) {
      for (const lit of reach) {
        const now = [...lamps];
        for (const lamp of lit) now[lamp] = (now[lamp]! + 1) % states;
        const name = now.join('');
        if (!far.has(name)) {
          far.set(name, taps);
          next.push(now);
        }
      }
    }
    ring = next;
  }
  return far;
}

test('the least is the least, against a search of every board there is', () => {
  for (const shape of shapes.filter(({ size, states }) => (size === 3) || (size === 4 && states === 2))) {
    const reach = reachOf(shape);
    const far = everyLeast(reach, shape.states);
    const rng = luck(shape.size, shape.states);
    for (let n = 0; n < 60; n++) {
      const lamps = reach.map(() => rng.below(shape.states));
      // Tapping back from here is as far as tapping there from all dark, only the other way round.
      const back = lamps.map((lamp) => (shape.states - lamp) % shape.states).join('');
      const found = answer(reach, shape.states, lamps, 0);
      assert.equal(found && tapsIn(found), far.get(back) ?? null, `${JSON.stringify(shape)} ${lamps}`);
      if (found) assert.ok(tap(reach, shape.states, lamps, found).every((lamp) => lamp === 0));
    }
  }
});

test('the classic 5 × 5: two ways to change nothing, a quarter of all boards solvable, 15 taps for the worst', () => {
  const reach = reachOf(plain);
  const { idle } = solve(reach, 2, Array(25).fill(0));
  assert.equal(idle.length, 2);
  for (const one of idle) assert.ok(tap(reach, 2, Array(25).fill(0), one).every((lamp) => lamp === 0));
  assert.equal(answer(reach, 2, [1, ...Array(24).fill(0)], 0), null, 'one lamp alone cannot be put out');
  assert.equal(tapsIn(answer(reach, 2, Array(25).fill(1), 0)!), 15);
  assert.deepEqual([3, 4, 5, 6, 7].map((size) => solve(reachOf({ ...plain, size }), 2, Array(size ** 2).fill(0)).idle.length), [0, 4, 2, 0, 0]);
});

test('no board has more ways to change nothing than can be tried', () => {
  for (const shape of shapes) {
    const { idle } = solve(reachOf(shape), shape.states, Array(shape.size ** 2).fill(0));
    for (const group of groups(idle)) assert.ok(shape.states ** group.length <= 6561, JSON.stringify(shape));
  }
});

test('fewest keeps what the taps do', () => {
  const reach = reachOf({ ...plain, wrap: true, states: 3 });
  const rng = luck(5);
  const { idle } = solve(reach, 3, Array(25).fill(0));
  const taps = reach.map(() => rng.below(3));
  const less = fewest(taps, idle, 3);
  assert.ok(tapsIn(less) < tapsIn(taps));
  assert.deepEqual(tap(reach, 3, Array(25).fill(0), less), tap(reach, 3, Array(25).fill(0), taps));
});

// ---------- the puzzles ----------

test('every puzzle of every kind can be solved in the least taps it tells, and is not solved yet', () => {
  let slowest = 0;
  for (const { size, pattern, wrap, states } of shapes) {
    for (const goal of ['dark', 'lit']) {
      for (const length of ['short', 'medium', 'full']) {
        for (let seed = 1; seed <= (FULL ? 6 : 1); seed++) {
          const from = process.cpuUsage().user;
          const at = alone({ size, pattern, wrap, states, goal, length }, seed);
          slowest = Math.max(slowest, (process.cpuUsage().user - from) / 1000);
          const board = boardOf(at);
          const where = JSON.stringify({ size, pattern, wrap, states, goal, length, seed });
          assert.equal(at.over, null, where);
          assert.equal(board.goal, goal === 'dark' ? 0 : 1);
          const best = answer(reachOf(board), states, board.lamps, board.goal);
          assert.equal(tapsIn(best!), board.least, where);
          assert.ok(board.least > 0);
          if (length === 'short') assert.ok(board.least <= 4, where);
          if (length === 'medium') assert.ok(board.least <= size + 2, where);
        }
      }
    }
  }
  assert.ok(slowest < 250, `a puzzle took ${Math.round(slowest)} ms`);
});

test('the presets need as many taps as they say', () => {
  const least = (options: object, seed: number) => boardOf(alone(options, seed)).least;
  for (let seed = 1; seed <= 12; seed++) {
    assert.equal(least({}, seed), 7);
    assert.equal(least({ size: 3, length: 'short' }, seed), 3);
    assert.equal(least({ size: 7 }, seed), 9);
    assert.ok(least({ length: 'full' }, seed) <= 15);
  }
});

// ---------- playing ----------

const hint = (at: ReturnType<typeof start<any, any>>, seat = 0, level: 1 | 2 | 3 = 3) =>
  game.bot(copy(at.view(seat)), { seat, level, options: at.options as never, moves: at.moves(seat), rng: at.ctx().rng })!;

test('a tap switches the lamp and its neighbours; a second one switches them back', () => {
  const at = alone();
  const before = [...boardOf(at).lamps];
  at.play({ at: 12 });
  assert.deepEqual(boardOf(at).lamps.flatMap((lamp, n) => (lamp !== before[n] ? [n] : [])), [7, 11, 12, 13, 17]);
  assert.deepEqual(at.notes, [{ kind: 'tick', data: { at: 12 } }]);
  at.play({ at: 12 });
  assert.deepEqual(boardOf(at).lamps, before);
  assert.equal(boardOf(at).taps, 2);
  at.refused({ at: 25 });
  at.refused({ at: -1 });
});

test('three states go round: dark, amber, blue, dark', () => {
  const at = alone({ states: 3 });
  const before = [...boardOf(at).lamps];
  at.play({ at: 0 });
  assert.equal(boardOf(at).lamps[0], (before[0]! + 1) % 3);
  at.play({ at: 0 }).play({ at: 0 });
  assert.deepEqual(boardOf(at).lamps, before);
});

test('following the hint solves every preset kind in the least taps', () => {
  for (const options of [{}, { size: 7 }, { wrap: true }, { states: 3 }, { states: 3, goal: 'lit' }, { pattern: 'knight' }, { goal: 'lit' }, { spare: 'none' }, { length: 'full' }]) {
    const at = alone(options);
    const { least } = boardOf(at);
    for (let n = 0; n < least; n++) at.play(hint(at));
    assert.deepEqual(at.over, { winners: [0], reason: `Not one tap too many. Solved with ${least} taps`, scores: [least] });
    assert.ok(boardOf(at).lamps.every((lamp) => lamp === boardOf(at).goal));
  }
});

test('taps that lead nowhere count, and the end tells the least', () => {
  const at = alone();
  at.play({ at: 3 }).play({ at: 3 });
  while (!at.over) at.play(hint(at));
  assert.deepEqual(at.over, { winners: [0], reason: 'The least is 7. Solved with 9 taps', scores: [9] });
});

test('back to the start: the lamps and the count, but only after a tap', () => {
  const at = alone();
  const before = [...boardOf(at).lamps];
  at.refused({ again: true });
  assert.ok(!at.moves().some((move) => 'again' in move));
  at.play({ at: 1 }).play({ at: 8 });
  assert.ok(at.moves().some((move) => 'again' in move));
  at.play({ again: true });
  assert.deepEqual(boardOf(at).lamps, before);
  assert.equal(boardOf(at).taps, 0);
  at.refused({ again: false } as never);
});

test('just enough: one tap wasted, and it is lost', () => {
  const at = alone({ spare: 'none' });
  const { least, most } = boardOf(at);
  assert.equal(most, least);
  // The same lamp again and again solves nothing.
  for (let n = 0; n < least; n++) at.play({ at: 12 });
  assert.deepEqual(at.over, { winners: [], reason: 'Out of taps' });
});

test('five to spare are five', () => {
  const at = alone({ spare: 'five' });
  assert.equal(boardOf(at).most, boardOf(at).least + 5);
  at.play({ at: 0 }).play({ at: 0 });
  while (!at.over) at.play(hint(at));
  assert.deepEqual(at.over.winners, [0]);
});

test('it always ends, also for someone who keeps going back to the start', () => {
  const at = alone();
  let n = 0;
  for (; !at.over; n++) at.play(n % 2 ? { again: true } : { at: 0 });
  assert.equal(n, 500);
  assert.deepEqual(at.over, { winners: [], reason: 'Not solved in 500 taps' });
});

test('the page can tell when the end is near: going back does not give those taps again', () => {
  const at = alone();
  const left = () => (at.view(0) as { board: { left: number } }).board.left;
  assert.equal(left(), 500);
  at.play({ at: 1 }).play({ again: true });
  assert.equal(left(), 498);
});

test('a race that nobody finishes tells why', () => {
  const at = start(game, {}, { seats: 2 });
  for (let n = 0; n < 1000; n++) at.play({ at: 0 }, n % 2);
  assert.deepEqual(at.over, { winners: [], reason: 'Not solved in 500 taps' });
});

test('a race: the same puzzle for each, the first to finish wins, and nobody sees the taps of another', () => {
  const at = start(game, {}, { seats: 3 });
  assert.deepEqual(boardOf(at, 0), boardOf(at, 2));
  at.play({ at: 4 }, 0);
  assert.notDeepEqual(boardOf(at, 0).lamps, boardOf(at, 1).lamps);
  assert.deepEqual(at.notes.at(-1)!.only, [0]);
  assert.equal(game.say(at.state, 0, { at: 4 }), '');
  while (!at.over) at.play(hint(at, 1), 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Not one tap too many. Solved with 7 taps' });
});

test('a race with just enough taps: out is out, and the others go on', () => {
  const at = start(game, { spare: 'none' }, { seats: 2 });
  for (let n = 0; n < 7; n++) at.play({ at: 12 }, 0);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [1]);
  for (let n = 0; n < 7; n++) at.play({ at: 12 }, 1);
  assert.deepEqual(at.over, { winners: [], reason: 'Out of taps' });
});

test('together: one board, and everyone wins', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  for (let n = 0; !at.over; n++) at.play(hint(at, n % 2), n % 2);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Not one tap too many. Solved with 7 taps', scores: [7, 7] });
  assert.equal(game.say(alone().state, 0, { at: 7 }), 'Row 2, light 3');
});

test('the levels differ: the hard one never wastes a tap, the easy one does', () => {
  const taps = (level: 1 | 2 | 3) => {
    let sum = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const at = alone({}, seed);
      while (!at.over) at.play(hint(at, 0, level));
      sum += boardOf(at).taps;
    }
    return sum;
  };
  const [easy, medium, hard] = [taps(1), taps(2), taps(3)];
  assert.equal(hard, 140);
  assert.ok(medium > hard && easy > medium, `${easy}, ${medium}, ${hard}`);
});

test('elsewhere, taking back gives the tap back', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 1 });
  const { board } = table.view(1).game as { board: Board };
  table.must(1, 'move', { move: { at: 6 } }).must(1, 'undo');
  assert.deepEqual((table.view(1).game as { board: Board }).board, board);
});

test('without starting over every tap counts, so none is taken back either', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 1, options: { restart: false } });
  table.must(1, 'move', { move: { at: 6 } });
  assert.equal(table.send(1, 'move', { move: { again: true } }).ok, false);
  assert.equal(table.send(1, 'undo').ok, false);
  assert.equal(table.view(1).may.undo, false);
});

test('the puzzle of the day is the same for all, and every tap in it counts', () => {
  const [one, other] = [1, 2].map((who) => {
    const table = new TestTable(game);
    table.must(who, 'open', { day: '2026-12-25', seats: 1, options: game.daily!.options });
    return table;
  });
  const lamps = (table: TestTable, who: number) => (table.view(who).game as { board: Board }).board;
  assert.deepEqual(lamps(one!, 1).lamps, lamps(other!, 2).lamps);
  one!.must(1, 'move', { move: { at: 6 } });
  assert.equal(one!.send(1, 'undo').ok, false);
  assert.equal(one!.send(1, 'move', { move: { again: true } }).ok, false);
  assert.equal(lamps(one!, 1).taps, 1);
});
