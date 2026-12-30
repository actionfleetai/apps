import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { cellsOf, fits, holds, LEVELS, make, overlap, same, solve, type Level, type Puzzle, type Rect } from './logic.ts';
import { between, fitting, game, type Action, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const cell = () => rng.below(board.cols * board.rows);
  if (rng.chance(1, 5)) return rng.pick<Action>([{ do: 'lay', from: cell(), to: cell() }, { do: 'lift', at: cell() }, { do: 'check' }]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 700, think: 250 });

// ---------- the puzzles ----------

/** The second solver: it knows nothing of reasoning and only counts answers, up to two, by filling the first bare cell in every way. */
function answers({ cols, rows, clues }: Puzzle): number {
  const number = new Map(clues.map(({ at, area }) => [at, area]));
  const taken = Array<boolean>(cols * rows).fill(false);
  const count = (from: number, limit: number): number => {
    let at = from;
    while (taken[at]) at++;
    if (at >= taken.length) return 1;
    const [x, y] = [at % cols, Math.floor(at / cols)];
    let sum = 0;
    for (let w = 1; x + w <= cols; w++) {
      for (let h = 1; y + h <= rows; h++) {
        const cells = Array.from({ length: w * h }, (_, k) => at + (k % w) + Math.floor(k / w) * cols);
        if (cells.some((cell) => taken[cell])) break;
        const on = cells.filter((cell) => number.has(cell));
        if (on.length > 1) break;
        if (on.length !== 1 || number.get(on[0]!) !== w * h) continue;
        for (const cell of cells) taken[cell] = true;
        sum += count(at + 1, limit - sum);
        for (const cell of cells) taken[cell] = false;
        if (sum >= limit) return sum;
      }
    }
    return sum;
  };
  return count(0, 2);
}
const KINDS: [number, number, Level[]][] = [[5, 5, ['easy', 'medium']], [7, 7, ['easy', 'medium', 'hard']], [7, 10, ['easy', 'medium', 'hard']], [10, 10, ['easy', 'medium', 'hard']]];

test('every puzzle has exactly one answer, by a second solver, and takes just the reasoning its level says', () => {
  let made = 0;
  let easier = 0;
  for (const [cols, rows, levels] of KINDS) {
    for (const level of levels) {
      for (let seed = 0; seed < (FULL ? 80 : 12); seed++) {
        const where = `${cols} × ${rows} ${level} ${seed}`;
        const puzzle = make(cols, rows, level, luck(seed, cols, rows));
        const most = LEVELS.indexOf(level) + 1;
        const { steps, done } = solve(puzzle, { most });
        assert.ok(done, where);
        assert.equal(answers(puzzle), 1, where);
        made++;
        if (most > 1 && solve(puzzle, { most: most - 1 }).done) easier++;
        assert.equal(steps.length, puzzle.answer.length, where);
        for (const { rect } of steps) assert.ok(puzzle.answer.some((one) => same(one, rect)), where);
        // The answer covers every cell once, and each of its rectangles has one number: its size.
        assert.deepEqual(puzzle.answer.flatMap((rect) => cellsOf(rect, cols)).sort((a, b) => a - b), Array.from({ length: cols * rows }, (_, k) => k), where);
        for (const rect of puzzle.answer) assert.ok(fitting(puzzle, rect) && rect.w * rect.h > 1, where);
      }
    }
  }
  assert.ok(easier * 50 <= made, `${easier} of ${made} are easier than they say`);
});

test('the second solver counts right', () => {
  // Two dominoes on a 2 × 2 board: side by side, or one above the other.
  assert.equal(answers({ cols: 2, rows: 2, clues: [{ at: 0, area: 2 }, { at: 3, area: 2 }] }), 2);
  assert.equal(answers({ cols: 2, rows: 2, clues: [{ at: 0, area: 2 }, { at: 1, area: 2 }] }), 1);
  assert.equal(answers({ cols: 2, rows: 2, clues: [{ at: 0, area: 3 }, { at: 1, area: 1 }] }), 0);
  assert.equal(solve({ cols: 2, rows: 2, clues: [{ at: 0, area: 2 }, { at: 3, area: 2 }] }).done, false);
});

test('what a hint says of the board is true', () => {
  for (const [cols, rows, levels] of KINDS) {
    for (const level of levels) {
      for (let seed = 0; seed < (FULL ? 60 : 10); seed++) {
        const puzzle = make(cols, rows, level, luck(seed, cols, 8));
        const laid: Rect[] = [];
        while (laid.length < puzzle.answer.length) {
          const { clue, rect, why: { kind, cells } } = solve(puzzle, { laid, first: true }).steps[0]!;
          const where = `${cols} × ${rows} ${level} ${seed}, ${kind} at ${cells.join()}`;
          const free = puzzle.clues.flatMap(({ at }, n) => (laid.some((one) => holds(one, cols, at)) ? [] : fits(puzzle, n).filter((one) => !laid.some((other) => overlap(one, other))).map((one) => ({ n, rect: one }))));
          const others = free.filter((one) => one.n === clue && !same(one.rect, rect));
          const over = (cell: number) => free.filter((one) => holds(one.rect, cols, cell));
          if (kind === 'only') assert.equal(others.length, 0, where);
          if (kind === 'cell') assert.deepEqual(over(cells[0]!), [{ n: clue, rect }], where);
          if (kind === 'reach') {
            for (const cell of cells) assert.ok(holds(rect, cols, cell) && over(cell).every(({ n }) => n === clue), where);
            assert.ok(others.every((one) => cells.some((cell) => !holds(one.rect, cols, cell))), where);
          }
          if (kind === 'taken') {
            assert.ok(cells.every((cell) => !holds(rect, cols, cell)), where);
            assert.ok(others.every((one) => cells.some((cell) => holds(one.rect, cols, cell))), where);
          }
          // Each other way leaves one of the marked cells to nobody, or a number there with no room.
          if (kind === 'room') {
            const lost = (cell: number, way: Rect) => {
              const number = puzzle.clues.findIndex(({ at }) => at === cell);
              return !holds(way, cols, cell) && over(cell).every((one) => one.n === clue || (number >= 0 && one.n !== number) || overlap(one.rect, way));
            };
            assert.ok(others.every((one) => cells.some((cell) => lost(cell, one.rect))), where);
          }
          if (kind === 'steps') assert.ok(cells.length > 0, where);
          laid.push(rect);
        }
      }
    }
  }
});

test('where a number fits: inside the board, and over no other number', () => {
  const alone = { cols: 4, rows: 3, clues: [{ at: 0, area: 4 }] };
  assert.deepEqual(fits(alone, 0), [{ x: 0, y: 0, w: 2, h: 2 }, { x: 0, y: 0, w: 4, h: 1 }]);
  assert.deepEqual(fits({ ...alone, clues: [...alone.clues, { at: 5, area: 2 }] }, 0), [{ x: 0, y: 0, w: 4, h: 1 }]);
});

test('a puzzle is made in time', () => {
  for (const [cols, rows, levels] of KINDS) {
    for (const level of levels) {
      // The processor's time: other work on this machine does not count.
      const times = Array.from({ length: FULL ? 60 : 12 }, (_, seed) => {
        const from = process.cpuUsage().user;
        make(cols, rows, level, luck(seed, 31));
        return (process.cpuUsage().user - from) / 1000;
      });
      assert.ok(Math.max(...times) < 250, `${cols} × ${rows} ${level} takes ${Math.round(Math.max(...times))} ms`);
    }
  }
});

test('the same seed makes the same puzzle', () => {
  for (const level of LEVELS) assert.deepEqual(make(7, 7, level, luck(5)), make(7, 7, level, luck(5)));
});

test('the smallest board is never hard', () => {
  const said = (options: object) => game.check!({ size: '7x7', level: 'easy', mistakes: 'ask', way: 'race', ...options } as never);
  assert.equal(said({ level: 'hard' }), null);
  assert.ok(said({ size: '5x5', level: 'hard' }));
  assert.equal(said({ size: '5x5', level: 'medium' }), null);
});

// ---------- playing ----------

type At = ReturnType<typeof start<any, Action>>;
/** Laying a rectangle. */
const lay = ({ x, y, w, h }: Rect, cols: number): Action => ({ do: 'lay', from: y * cols + x, to: (y + h - 1) * cols + x + w - 1 });
const boardOf = (at: At, seat = 0) => at.state.boards[at.state.shared ? 0 : seat];
const answerOf = (at: At, n: number): Rect => boardOf(at).answer[n];
/** One that fits its number and is still not the answer. */
function trap(at: At): Rect {
  const { answer, ...puzzle } = boardOf(at);
  for (let n = 0; n < puzzle.clues.length; n++) {
    const other = fits(puzzle, n).find((rect) => !answer.some((one: Rect) => same(one, rect)));
    if (other) return other;
  }
  throw new Error('every number fits in one way only');
}
const finish = (at: At, seat = 0) => {
  while (!at.over && at.turn.includes(seat)) at.play(game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!, seat);
};

test('it is solved when every cell is in the right rectangle, laid in any order, from any corner', () => {
  const at = start(game, { size: '7x10', level: 'hard' }, { seats: 1 });
  const { cols, answer } = boardOf(at);
  for (const [n, { x, y, w, h }] of answer.entries()) {
    assert.equal(at.over, null);
    const [left, right, top, bottom] = [x, x + w - 1, y * cols, (y + h - 1) * cols];
    at.play({ do: 'lay', ...[{ from: top + left, to: bottom + right }, { from: bottom + right, to: top + left }, { from: top + right, to: bottom + left }, { from: bottom + left, to: top + right }][n % 4]! });
  }
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  assert.deepEqual(at.view(0).progress, [{ done: 70, of: 70, score: null }]);
});

test('the answer stays hidden while it is on', () => {
  const at = start(game, {}, { seats: 2 });
  for (const seat of [0, 1, null]) assert.equal('answer' in at.view(seat).board, false);
});

test('cells must exist, one cell is too few, and the same one twice is refused', () => {
  const at = start(game, {}, { seats: 1 });
  for (const one of [-1, 49, 0.5, '0', null, undefined]) {
    at.refused({ do: 'lay', from: one, to: 1 } as never);
    at.refused({ do: 'lay', from: 1, to: one } as never);
    at.refused({ do: 'lift', at: one } as never);
  }
  at.refused({ do: 'jump', at: 1 } as never);
  at.refused({ do: 'lay', from: 3, to: 3 });
  at.refused({ do: 'lift', at: 3 });
  at.refused({ do: 'check' });
  at.play({ do: 'lay', from: 0, to: 8 });
  at.refused({ do: 'lay', from: 8, to: 0 });
  at.refused({ do: 'lay', from: 1, to: 7 });
});

test('any rectangle may lie there; one without its number, or with two, does not count', () => {
  const at = start(game, {}, { seats: 1 });
  const { cols, clues } = boardOf(at);
  at.play({ do: 'lay', from: 0, to: 48 });
  assert.equal(at.view(0).progress[0].done, 0);
  assert.equal(at.notes.at(-1)!.kind, 'mark');
  assert.equal(fitting({ cols, clues }, at.view(0).board.patches[0]), false);
  assert.equal(at.view(0).board.patches[0].bad, false);
  at.play({ do: 'lift', at: 24 });
  assert.deepEqual(at.view(0).board.patches, []);
});

test('a new one takes the place of all it lies over, and of no other', () => {
  const at = start(game, {}, { seats: 1 });
  at.play({ do: 'lay', from: 0, to: 1 }).play({ do: 'lay', from: 2, to: 3 }).play({ do: 'lay', from: 42, to: 43 });
  at.play({ do: 'lay', from: 1, to: 9 });
  assert.deepEqual(at.view(0).board.patches.map(({ x, y, w, h }: Rect) => [x, y, w, h]), [[0, 6, 2, 1], [1, 0, 2, 2]]);
});

test('when asked: nothing is told before Check, and then only what is wrong is marked', () => {
  const at = start(game, { size: '7x10', level: 'medium' }, { seats: 1 });
  const { cols } = boardOf(at);
  const wrong = trap(at);
  at.play(lay(wrong, cols));
  assert.equal(at.notes.at(-1)!.kind, 'place');
  assert.equal(at.view(0).board.patches[0].bad, false);
  assert.equal(at.view(0).progress[0].done, wrong.w * wrong.h);
  at.play({ do: 'check' });
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  assert.equal(at.view(0).board.patches[0].bad, true);
  assert.equal(at.view(0).progress[0].done, 0);
  // Laying the right one over it is enough to put it right.
  const { x, y } = wrong;
  const right = boardOf(at).answer.find((rect: Rect) => holds(rect, cols, y * cols + x));
  at.play(lay(right, cols)).play({ do: 'check' });
  assert.equal(at.notes.at(-1)!.kind, 'right');
  assert.deepEqual(at.view(0).board.patches, [{ ...right, bad: false }]);
  // A right one may be taken away again: nobody has been told that it stays.
  at.play({ do: 'lift', at: y * cols + x });
});

test('shown at once: a wrong one is marked as it is laid, a right one stays', () => {
  const at = start(game, { size: '7x7', level: 'medium', mistakes: 'show' }, { seats: 1 });
  const { cols } = boardOf(at);
  at.refused({ do: 'check' });
  const wrong = trap(at);
  at.play(lay(wrong, cols));
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  assert.equal(at.view(0).board.patches[0].bad, true);
  at.play({ do: 'lift', at: wrong.y * cols + wrong.x });
  const one = answerOf(at, 0);
  at.play(lay(one, cols));
  assert.equal(at.view(0).board.patches[0].bad, false);
  at.refused({ do: 'lift', at: one.y * cols + one.x });
  at.refused({ do: 'lay', from: 0, to: 48 });
  finish(at);
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});

test('a race: own boards, own business, and the first to finish wins', () => {
  const at = start(game, { size: '5x5' }, { seats: 3 });
  const one = lay(answerOf(at, 0), 5);
  at.play(one, 1);
  assert.deepEqual(at.notes.at(-1)!.only, [1]);
  assert.deepEqual(at.view(0).board.patches, []);
  assert.deepEqual(at.view(0).progress.map(({ done }: { done: number }) => done > 0), [false, true, false]);
  assert.equal(game.say(at.state, 1, one), '');
  finish(at, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
});

test('together: one board, and everyone wins', () => {
  const at = start(game, { size: '5x5', way: 'together' }, { seats: 2 });
  at.play(lay(answerOf(at, 0), 5), 1);
  assert.equal(at.view(0).board.patches.length, 1);
  assert.equal(game.say(at.state, 1, { do: 'lay', from: 0, to: 7 }), '3 × 2 = 6');
  finish(at);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
});

test('corners in any order give the same rectangle', () => {
  const rect = { x: 1, y: 2, w: 3, h: 2 };
  for (const [from, to] of [[15, 24], [24, 15], [17, 22], [22, 17]] as const) assert.deepEqual(between(7, from, to), rect);
});

test('a hint can always be played, says why, and points at a mistake first', () => {
  for (const level of LEVELS) {
    const at = start(game, { size: '7x10', level }, { seats: 1, seed: 3 });
    const hint = () => game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { why?: unknown }>;
    at.play(lay(trap(at), 7));
    assert.deepEqual([hint().do, hint().why?.kind], ['lift', 'wrong']);
    const kinds = new Set<string>();
    while (at.turn.length) {
      const { why } = hint();
      kinds.add(why!.kind);
      assert.equal(why!.cells.length > 0, why!.kind !== 'only');
      at.play(hint());
    }
    if (level === 'easy') assert.ok([...kinds].every((kind) => ['only', 'cell', 'wrong'].includes(kind)), [...kinds].join());
    if (level === 'medium') assert.ok(!kinds.has('room'), [...kinds].join());
    if (level === 'hard') assert.ok(kinds.has('room') || kinds.has('steps'), [...kinds].join());
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  }
});

test('computer players take their time, by level', () => {
  const at = start(game, {}, { seats: 2 });
  const [slow, middling, quick] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level)) as [number, number, number];
  assert.ok(slow > middling && middling > quick && quick > 1500 && slow < 60_000, `${slow} ${middling} ${quick}`);
});

test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
    return table.view(who).game.board;
  });
  assert.deepEqual(boards[0], boards[1]);
  assert.deepEqual([boards[0].cols, boards[0].rows], [7, 10]);
});
