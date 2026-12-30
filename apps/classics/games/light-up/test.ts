import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { BLANK, CROSS, FLOOR, LAMP, LEVELS, make, planOf, readPlan, solve, SPARE, step } from './logic.ts';
import { game, type Action, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));
const hint = (board: Sheet): Action | null => game.bot({ board } as never, { seat: 0, level: 2, options: {} as never, moves: null, rng: luck() });

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng): Action {
  if (!rng.chance(1, 5)) return hint(board)!;
  const cells = [rng.below(board.walls.length)];
  if (rng.chance(1, 4)) cells.push(rng.below(board.walls.length));
  return { put: rng.pick(['lamp', 'cross', 'none'] as const), cells };
}
testGame(game, import.meta.url, { anyMove, longest: 1500, think: 250 });

// ---------- the puzzles ----------

const SIZES = [[5, 5], [7, 7], [7, 10], [10, 10], [14, 14]] as const;

/**
 * The second solver: it knows nothing of logic.ts. It takes the cell or the
 * number with the fewest ways to come right, and tries them all, up to two answers.
 */
function answers(cols: number, rows: number, walls: readonly number[]): number {
  const wallAt = (x: number, y: number) => x < 0 || y < 0 || x >= cols || y >= rows || walls[y * cols + x] !== FLOOR;
  const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const lights = walls.map((wall, at) => {
    if (wall !== FLOOR) return [];
    const cells = [at];
    for (const [dx, dy] of ways) for (let x = (at % cols) + dx, y = Math.floor(at / cols) + dy; !wallAt(x, y); x += dx, y += dy) cells.push(y * cols + x);
    return cells;
  });
  const beside = walls.map((_, at) => ways.map(([dx, dy]) => [(at % cols) + dx, Math.floor(at / cols) + dy] as const).filter(([x, y]) => !wallAt(x, y)).map(([x, y]) => y * cols + x));
  /** 0 may have a lamp, 1 has one, 2 has none. */
  const go = (marks: number[], limit: number): number => {
    const free = (cells: number[]) => cells.filter((at) => marks[at] === 0);
    let few: number[] | null = null;
    for (let at = 0; at < walls.length; at++) {
      const wall = walls[at]!;
      if (wall === BLANK) continue;
      const cells = wall === FLOOR ? lights[at]! : beside[at]!;
      const lamps = cells.filter((one) => marks[one] === 1).length;
      const open = free(cells);
      if (wall === FLOOR ? lamps > 0 : lamps === wall) {
        if (wall !== FLOOR) for (const one of open) marks[one] = 2;
        continue;
      }
      if (wall !== FLOOR && (lamps > wall || lamps + open.length < wall)) return 0;
      if (!open.length) return 0;
      if (!few || open.length < few.length) few = open;
    }
    if (!few) return walls.every((wall, at) => wall === FLOOR || wall === BLANK || beside[at]!.filter((one) => marks[one] === 1).length === wall) ? 1 : 0;
    let sum = 0;
    // Each way has its first lamp in another of these cells, so no answer is counted twice.
    const next = [...marks];
    for (const at of few) {
      if (next[at] !== 0) continue;
      const trial = [...next];
      for (const one of lights[at]!) trial[one] = 2;
      trial[at] = 1;
      sum += go(trial, limit - sum);
      if (sum >= limit) return sum;
      next[at] = 2;
    }
    return sum;
  };
  return go(walls.map(() => 0), 2);
}

test('the second solver counts right', () => {
  assert.equal(answers(3, 1, [-1, -1, -1]), 2);
  assert.equal(answers(2, 2, [-1, 4, -1, -1]), 0);
  assert.equal(answers(3, 3, [0, -1, -1, -1, -1, -1, -1, -1, 5]), 2);
  assert.equal(answers(3, 3, [-1, -1, -1, -1, 4, -1, -1, -1, -1]), 1);
});

test('every puzzle has exactly one answer, by a second solver, and takes just the reasoning its level says', () => {
  for (const [cols, rows] of SIZES) {
    for (const [n, level] of LEVELS.entries()) {
      for (let seed = 0; seed < (FULL ? 60 : 8); seed++) {
        const where = `${cols} × ${rows} ${level} ${seed}`;
        const walls = make(cols, rows, level, luck(seed, cols, rows));
        const plan = planOf(cols, rows, walls);
        assert.equal(answers(cols, rows, walls), 1, where);
        assert.ok(solve(plan, n + 1).lamps, where);
        if (n) assert.equal(solve(plan, n).lamps, null, `${where} gives way to less`);
        assert.ok(plan.reach.every((cells) => cells.length !== 1), `${where}: a cell shut in by itself`);
      }
    }
  }
});

test('the spare plans are hard, and right', () => {
  for (const text of SPARE) {
    const walls = readPlan(text);
    assert.equal(walls.length, 196);
    assert.equal(answers(14, 14, walls), 1, text);
    assert.equal(solve(planOf(14, 14, walls), 2).lamps, null);
    assert.ok(solve(planOf(14, 14, walls), 3).lamps);
  }
});

test('a puzzle is made in time, and the same seed makes the same', () => {
  for (const [cols, rows] of SIZES) {
    for (const level of LEVELS) {
      assert.deepEqual(make(cols, rows, level, luck(5)), make(cols, rows, level, luck(5)));
      // The processor's time: other work on this machine does not count.
      for (let seed = 0; seed < (FULL ? 200 : 20); seed++) {
        const from = process.cpuUsage().user;
        make(cols, rows, level, luck(seed, 31));
        const took = (process.cpuUsage().user - from) / 1000;
        assert.ok(took < 250, `${cols} × ${rows} ${level} ${seed} takes ${Math.round(took)} ms`);
      }
    }
  }
});

test('each step of a hint is true, and the steps lead all the way', () => {
  for (const [cols, rows] of SIZES) {
    for (const level of LEVELS) {
      const plan = planOf(cols, rows, make(cols, rows, level, luck(cols, 9, rows)));
      const answer = solve(plan, 3).lamps!;
      const marks = plan.walls.map(() => 0);
      const seen = new Set<string>();
      for (let one = step(plan, marks); one; one = step(plan, marks)) {
        seen.add(one.rule);
        for (const at of one.cells) {
          assert.equal(marks[at], 0);
          assert.equal(answer.includes(at), one.put === LAMP, `${level}: ${one.rule}`);
          marks[at] = one.put;
        }
      }
      assert.deepEqual(marks.flatMap((mark, at) => (mark === LAMP ? [at] : [])), answer);
      assert.equal(seen.has('chain') || seen.has('must'), level === 'hard', [...seen].join(' '));
    }
  }
});

// ---------- playing ----------

/**
 * A floor made by hand:
 *   . . .
 *   . 1 .
 *   . . #
 */
const SMALL = [-1, -1, -1, -1, 1, -1, -1, -1, 5];
function small(walls = SMALL, cols = 3, seats = 1, options = {}) {
  const at = start<any, Action>(game, options, { seats });
  for (const board of at.state.boards) Object.assign(board, { cols, rows: walls.length / cols, walls: [...walls], marks: walls.map(() => 0) });
  return at;
}
const lamp = (at: number): Action => ({ put: 'lamp', cells: [at] });
const cross = (...cells: number[]): Action => ({ put: 'cross', cells });
const clear = (...cells: number[]): Action => ({ put: 'none', cells });

test('a lamp lights its row and its column as far as a wall', () => {
  const at = small();
  at.play(lamp(0));
  assert.deepEqual(at.view(0).board.light, [1, 2, 3, 2, 0, 0, 3, 0, 0]);
  at.play(lamp(5));
  assert.deepEqual(at.view(0).board.light, [1, 2, 2, 2, 0, 1, 3, 0, 0], 'the nearest lamp counts, and light stops at the 1');
  assert.deepEqual(at.view(0).progress[0], { done: 6, of: 7, score: null });
  at.play(clear(0));
  assert.deepEqual(at.view(0).board.light, [0, 0, 2, 0, 0, 1, 0, 0, 0]);
});

test('lamps that see each other are told, and a wall between them parts them', () => {
  const at = small();
  at.play(lamp(0)).play(lamp(2));
  assert.deepEqual(at.view(0).board.clashes, [[0, 2]]);
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  at.play(cross(2)).play(lamp(5));
  assert.deepEqual(at.view(0).board.clashes, []);
  assert.equal(at.notes.at(-1)!.kind, 'stone');
  at.play(lamp(3));
  assert.deepEqual(at.view(0).board.clashes, [[0, 3]], 'not 3 and 5: the 1 is between them');
});

test('a number is met by lamps beside it, not at its corners, and may have too many', () => {
  const at = small();
  at.play(lamp(0));
  assert.deepEqual(at.view(0).board.met, []);
  at.play(lamp(5));
  assert.deepEqual([at.view(0).board.met, at.view(0).board.crowded], [[4], []]);
  at.play(lamp(7));
  assert.deepEqual([at.view(0).board.met, at.view(0).board.crowded], [[], [4]]);
});

test('it is solved when all is lit, no lamps meet and every number is right: not before', () => {
  // All lit, and the 1 has none.
  const none = small([-1, -1, -1, -1, 1, -1, -1, -1, -1]);
  none.play(lamp(0)).play(lamp(8));
  assert.ok(none.view(0).board.light.every((far: number, k: number) => k === 4 || far > 0));
  assert.equal(none.over, null);
  // All lit, and two lamps meet.
  const meet = small([-1, -1, -1, -1, 5, -1], 3);
  meet.play(lamp(0)).play(lamp(2));
  assert.equal(meet.over, null);
  meet.play(clear(0)).play(lamp(3));
  assert.deepEqual(meet.over, { winners: [0], reason: 'Solved' });
  // One cell is dark still.
  const dark = small();
  dark.play(lamp(0)).play(lamp(5));
  assert.equal(dark.over, null);
  // A wrong cross, or none at all, changes nothing.
  const right = small([-1, 1, -1, -1], 2);
  right.play(cross(3)).play(lamp(0));
  assert.equal(right.over, null);
  right.play(lamp(3));
  assert.equal(right.over, null, 'two lamps beside the 1');
});

test('a 0 takes no lamp, and a blank wall says nothing', () => {
  const at = small([0, -1, -1, 5], 4);
  at.play(lamp(1));
  assert.deepEqual(at.view(0).board.crowded, [0]);
  assert.equal(at.over, null);
  at.play(clear(1)).play(lamp(2));
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});

test('crosses go in and out many at a time, a lamp by itself, and nothing on a wall', () => {
  const at = small();
  at.play(cross(0, 1, 2));
  assert.deepEqual(at.view(0).board.marks.slice(0, 3), [CROSS, CROSS, CROSS]);
  at.refused(cross(2));
  at.refused(cross(3, 3));
  at.refused(cross(3, 4));
  at.refused(cross(3, 0));
  at.play(clear(0, 1));
  at.refused(clear(0));
  at.play(lamp(2));
  assert.equal(at.view(0).board.marks[2], LAMP, 'a lamp takes the place of a cross');
  at.refused(lamp(2));
  at.refused(lamp(4));
  at.refused({ put: 'lamp', cells: [0, 5] });
  for (const cells of [[], [-1], [9], [0.5], ['0'], null, 0]) at.refused({ put: 'cross', cells } as never);
  for (const put of ['candle', 'toString', null, ['lamp'], ['cross']]) at.refused({ put, cells: [0] } as never);
});

test('a hint takes away what is wrong first, a lamp before a cross', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  const { cols, rows, walls } = at.state.boards[0];
  const answer = solve(planOf(cols, rows, walls), 3).lamps!;
  const bad = walls.findIndex((wall: number, one: number) => wall === FLOOR && !answer.includes(one));
  at.play(cross(answer[0]!)).play(lamp(bad));
  assert.deepEqual(hint(at.view(0).board), { put: 'none', cells: [bad], why: { rule: 'wrong', by: bad } });
  at.play(clear(bad));
  assert.deepEqual(hint(at.view(0).board)!.cells, [answer[0]]);
  while (!at.over) at.play(hint(at.view(0).board)!);
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});

test('a race: the same floor for each, marks out of sight, and the first to finish wins', () => {
  const at = start<any, Action>(game, {}, { seats: 3 });
  assert.deepEqual(at.state.boards[0], at.state.boards[2]);
  const first = hint(at.view(1).board)!;
  at.play(first, 1);
  assert.deepEqual(at.notes.at(-1)!.only, [1]);
  assert.equal(game.say(at.state, 1, first), '');
  assert.ok(at.view(0).board.marks.every((mark: number) => mark === 0));
  while (!at.over) at.play(hint(at.view(1).board)!, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
});

test('together: one floor, and all have won', () => {
  const at = start<any, Action>(game, { way: 'together' }, { seats: 2 });
  assert.equal(game.say(at.state, 0, cross(0, 1)), '2 cells crossed');
  assert.equal(game.say(at.state, 0, lamp(8)), 'lamp on r2c2');
  for (let seat = 0; !at.over; seat = 1 - seat) at.play(hint(at.view(seat).board)!, seat);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
});

test('a harder computer player is quicker', () => {
  const at = start<any, Action>(game, {}, { seats: 2 });
  const [easy, medium, hard] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level));
  assert.ok(easy! > medium! && medium! > hard! && hard! >= 500, `${easy} ${medium} ${hard}`);
});

test('alone at a table, a lamp can be taken back', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { name: 'Small', options: { size: '5x5', level: 'easy' }, clock: null, seats: 1 });
  const { board } = table.view(1).game as { board: Sheet };
  table.must(1, 'move', { move: lamp(board.walls.indexOf(FLOOR)) }).must(1, 'undo');
  assert.ok((table.view(1).game as { board: Sheet }).board.marks.every((mark) => mark === 0));
});
