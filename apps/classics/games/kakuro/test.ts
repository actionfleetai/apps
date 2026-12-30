import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { digitsOf, notesIn, openIn, solve, WALL, type Hard } from '../../kit/engines/grids/rules.ts';
import { BANK } from './bank.ts';
import { fieldFor, make, runsOf, setsFor, SIZES, type Made, type Size } from './make.ts';
import { game, type Action, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const at = rng.below(board.cells.length);
  const digit = 1 + rng.below(9);
  if (rng.chance(1, 5)) return rng.pick<Action>([{ do: 'set', at, digit }, { do: 'note', at, digit }, { do: 'clear', at }, { do: 'notes' }, { do: 'check' }, { do: 'back' }]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 900, think: 250 });

/** The second solver: it knows nothing of the engine and only counts answers, up to two, by trying digits run by run. */
function answers({ puzzle: { cols, right, down }, givens }: Pick<Made, 'puzzle' | 'givens'>): number {
  const cells = [...givens];
  const runs: { cells: number[]; sum: number }[] = [];
  for (let at = 0; at < cells.length; at++) {
    for (const [sum, by] of [[right[at]!, 1], [down[at]!, cols]] as const) {
      if (!sum) continue;
      const run: number[] = [];
      for (let k = at + by; k < cells.length && cells[k] === 0 && (by > 1 || k % cols); k += by) run.push(k);
      runs.push({ cells: run, sum });
    }
  }
  const of = cells.map((_, at) => runs.filter((run) => run.cells.includes(at)));
  /** The digits that a cell can take: not in its runs, and the rest of each can still make up the sum. */
  const can = (at: number) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => of[at]!.every((run) => {
    const stand = [digit, ...run.cells.map((k) => cells[k]!).filter(Boolean)];
    if (new Set(stand).size < stand.length) return false;
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((one) => !stand.includes(one));
    const n = run.cells.length - stand.length;
    const rest = run.sum - stand.reduce((a, b) => a + b);
    return free.slice(0, n).reduce((a, b) => a + b, 0) <= rest && rest <= (n ? free.slice(-n).reduce((a, b) => a + b, 0) : 0);
  }));
  const go = (limit: number): number => {
    let best = -1, few: number[] = [];
    for (let at = 0; at < cells.length; at++) {
      if (cells[at]) continue;
      const free = can(at);
      if (!free.length) return 0;
      if (best < 0 || free.length < few.length) [best, few] = [at, free];
    }
    if (best < 0) return 1;
    let sum = 0;
    for (const digit of few) {
      cells[best] = digit;
      sum += go(limit - sum);
      if (sum >= limit) break;
    }
    cells[best] = 0;
    return sum;
  };
  return go(2);
}

test('the second solver counts right', () => {
  // Two by two, sums 3 and 3 both ways: 1 2 / 2 1 or the other way round. With 4 and 3 there is one.
  const square = (a: number, b: number, c: number, d: number) => ({ givens: [-1, -1, -1, -1, 0, 0, -1, 0, 0], puzzle: { cols: 3, rows: 3, right: [0, 0, 0, a, 0, 0, b, 0, 0], down: [0, c, d, 0, 0, 0, 0, 0, 0] } });
  assert.equal(answers(square(3, 3, 3, 3)), 2);
  assert.equal(answers(square(4, 3, 4, 3)), 1);
  assert.equal(answers(square(4, 4, 4, 5)), 0);
});

test('the sets of a sum', () => {
  assert.deepEqual(setsFor(3, 2), [0b11]);
  assert.deepEqual(setsFor(17, 2), [0b110000000]);
  assert.equal(setsFor(20, 4).length, 12);
  assert.equal(setsFor(45, 9).length, 1);
  assert.equal(setsFor(2, 2).length, 0);
});

test('every stored board, turned and mirrored, has exactly one answer, by a second solver, takes just the reasoning its level says, and is there at once', () => {
  let slowest = 0;
  for (const size of ['small', 'medium', 'large'] as Size[]) {
    for (const hard of [1, 2, 3] as Hard[]) {
      const boards = BANK[size][hard];
      assert.equal(new Set(boards).size, 100);
      for (let seed = 0; seed < (FULL ? 200 : 12); seed++) {
        const where = `${size} ${hard} ${seed}`;
        const from = process.cpuUsage().user;
        const made = make(size, hard, { ...luck(seed, hard), pick: () => boards[seed % 100] as never });
        slowest = Math.max(slowest, (process.cpuUsage().user - from) / 1000);
        const { puzzle, givens, answer } = made;
        const field = fieldFor(puzzle, givens);
        assert.equal(answers(made), 1, where);
        assert.deepEqual(solve(field, givens)!.cells, answer, where);
        assert.equal(solve(field, givens, hard)!.hard, hard, where);
        if (hard > 1) assert.ok(solve(field, givens, (hard - 1) as Hard)!.left.length, `${where} gives way to less`);
        // The walls: the first row and column, the same turned half round, and no run of one cell.
        const [cols, rows] = SIZES[size];
        for (let at = 0; at < cols * rows; at++) {
          const [x, y] = [at % cols, Math.floor(at / cols)];
          assert.equal(givens[at] === WALL, !x || !y || givens[(rows - y) * cols + cols - x] === WALL, where);
        }
        for (const { cells, wall, kind } of runsOf(cols, rows, givens.map((one) => one === WALL))) {
          assert.ok(cells.length > 1 && cells.length <= [5, 6, 8][hard - 1]!, where);
          assert.equal(new Set(cells.map((at) => answer[at])).size, cells.length);
          assert.equal((kind === 'across' ? puzzle.right : puzzle.down)[wall], cells.reduce((all, at) => all + answer[at]!, 0));
        }
      }
    }
  }
  assert.ok(slowest < 100, `one took ${Math.round(slowest)} ms`);
});

test('the same seed makes the same puzzle', () => assert.deepEqual(make('medium', 2, luck(5)), make('medium', 2, luck(5))));

test('a run that is full and right is told; its sum does not break if a digit is wrong', () => {
  const at = start<any, Action>(game, { size: 'small', level: 'easy', mistakes: 'ask' }, { seats: 1 });
  const { givens, answer } = at.state.boards[0];
  const [run] = runsOf(6, 6, givens.map((one: number) => one === WALL));
  const [first, ...rest] = run!.cells as [number, ...number[]];
  for (const cell of rest) at.play({ do: 'set', at: cell, digit: answer[cell] });
  const bad = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((digit) => !run!.cells.some((cell) => answer[cell] === digit))!;
  at.play({ do: 'set', at: first, digit: bad });
  assert.ok(!at.notes.some((note) => note.kind === 'score' && (note.data as { cells: number[] }).cells.join() === run!.cells.join()));
  at.play({ do: 'set', at: first, digit: answer[first] });
  assert.ok(at.notes.some((note) => note.kind === 'score' && (note.data as { cells: number[] }).cells.join() === run!.cells.join()));
});

test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => new TestTable(game).must(who, 'open', { day: '2026-12-25', options: game.daily!.options }).view(who).game.board);
  assert.deepEqual(boards[0], boards[1]);
  assert.equal(boards[0].mistakes, 'three');
});

test('what a sum says: by the digits that stand, by what every cell can hold, by every way to fill it', () => {
  const givens = [WALL, WALL, WALL, WALL, WALL, 0, 0, 0];
  const say = (sum: number, open: number[]) => fieldFor({ cols: 4, rows: 2, right: [0, 0, 0, 0, sum, 0, 0, 0], down: Array(8).fill(0) }, givens).laws.filter((law) => law.cells.length === 3).map((law) => [...law.narrow(open)]);
  const all = 0b111111111;
  // 6 in three is 1 2 3. With the 3 standing, 1 and 2 are left.
  assert.deepEqual(say(6, [all, all, all])[0], [0b111, 0b111, 0b111]);
  assert.deepEqual(say(6, [0b100, all, all])[0], [0b100, 0b11, 0b11]);
  // 8 in three is 1 2 5 or 1 3 4. A cell that holds only 2 or 5 rules the second out.
  assert.deepEqual(say(8, [0b10010, all, all])[1], [0b10010, 0b10011, 0b10011]);
  // The same, by every way: the 1 and one of the two are in the other cells.
  assert.deepEqual(say(8, [0b10000, 0b11, 0b11])[2], [0b10000, 0b11, 0b11]);
  assert.deepEqual(say(8, [0b10000, 0b1, 0b1]).at(-1), [0, 0, 0]);
});

/** A digit that is wrong in each of three cells. */
const slips = (board: { givens: number[]; answer: number[] }): Action[] =>
  board.givens.flatMap((one, at): Action[] => (one === 0 ? [{ do: 'set', at, digit: (board.answer[at]! % 9) + 1 }] : [])).slice(0, 3);

test('three mistakes end it, and in a race only for the one who made them', () => {
  const alone = start<any, Action>(game, { size: 'small', mistakes: 'three' }, { seats: 1 });
  for (const slip of slips(alone.state.boards[0])) alone.play(slip);
  assert.deepEqual(alone.over, { winners: [], reason: 'Three mistakes' });
  assert.deepEqual(alone.view(0).board.answer, alone.state.boards[0].answer);

  const race = start<any, Action>(game, { size: 'small', mistakes: 'three', way: 'race' }, { seats: 2 });
  for (const slip of slips(race.state.boards[0])) race.play(slip, 0);
  assert.equal(race.over, null);
  assert.deepEqual(race.turn, [1]);
  assert.equal(race.view(0).board.answer, null);
  const { givens, answer } = race.state.boards[1];
  givens.forEach((one: number, at: number) => one === 0 && race.play({ do: 'set', at, digit: answer[at] }, 1));
  assert.deepEqual(race.over, { winners: [1], reason: 'Solved' });
});

test('together it is one board, and everyone wins', () => {
  const at = start<any, Action>(game, { size: 'small', way: 'together' }, { seats: 3 });
  assert.equal(at.state.boards.length, 1);
  const { givens, answer } = at.state.boards[0];
  givens.forEach((one: number, cell: number) => one === 0 && at.play({ do: 'set', at: cell, digit: answer[cell] }, cell % 3));
  assert.deepEqual(at.over, { winners: [0, 1, 2], reason: 'Solved' });
});

test('a clue cell takes no digit, and what is wrong shows only when asked for', () => {
  const at = start<any, Action>(game, { size: 'small', mistakes: 'ask' }, { seats: 1 });
  at.refused({ do: 'set', at: 0, digit: 1 });
  const [slip] = slips(at.state.boards[0]) as [Action & { at: number }];
  at.play(slip);
  assert.deepEqual(at.view(0).board.wrong, []);
  at.play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [slip.at]);
});

test('hints say which sum there was to see, and lead to the end', () => {
  const at = start<any, Action>(game, { size: 'large', level: 'hard' }, { seats: 1 });
  const rules = new Set<string>();
  while (at.turn.length) {
    const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!;
    if ('why' in hint && hint.why?.rule) rules.add(hint.why.rule);
    at.play(hint);
  }
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  assert.ok(rules.has('sum') && rules.has('fit'), [...rules].join());
});

test('the words of every hint are true of the board as it stands', () => {
  const seen = { one: 0, two: 0, notes: 0, steps: 0 };
  for (const size of ['small', 'medium', 'large'] as Size[]) for (const level of ['easy', 'medium', 'hard']) for (let seed = 1; seed <= (FULL ? 60 : 6); seed++) {
    const at = start<any, Action>(game, { size, level }, { seats: 1, seed });
    const { puzzle, givens } = at.state.boards[0];
    const field = fieldFor(puzzle, givens);
    const [cols, rows] = SIZES[size];
    const runs = runsOf(cols, rows, givens.map((one: number) => one === WALL));
    while (at.turn.length) {
      const { cells } = at.view(0).board;
      const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { do: 'set' }>;
      const { kind, rule, by, also, after } = hint.why!;
      assert.equal(kind, 'cell', 'no run is so long that each digit has a place in it');
      /** What a marked sum leaves here, by trying every way to fill its run from these digits. */
      const leaves = (marked: number[], open: number[]): number[] => {
        const run = runs.find(({ cells }) => cells.join() === marked.join())!;
        const sum = (run.kind === 'across' ? puzzle.right : puzzle.down)[run.wall];
        const found = new Set<number>();
        const fill = (line: number[]): void => {
          if (line.length < marked.length) for (const digit of digitsOf(open[marked[line.length]!]!)) line.includes(digit) || fill([...line, digit]);
          else if (line.reduce((a, b) => a + b) === sum) found.add(line[marked.indexOf(hint.at)]!);
        };
        fill([]);
        return [...found];
      };
      const open = openIn(field, cells);
      const where = `${size} ${level} ${seed}: ${JSON.stringify(hint)}`;
      if (!rule) assert.deepEqual(digitsOf(open[hint.at]!), [hint.digit], where);
      else if (after === 'steps') {
        assert.ok(by.every((cell) => runs.some((run) => run.cells.includes(cell) && run.cells.includes(hint.at))), where);
        seen.steps++;
      } else if (after === 'notes') {
        const notes = notesIn(field, cells).map((bits, cell) => bits || open[cell]!);
        assert.deepEqual(leaves(by, notes), [hint.digit], where);
        assert.ok(leaves(by, open).length > 1, where);
        seen.notes++;
      } else if (also) {
        assert.notDeepEqual(by, also.by, where);
        const [one, other] = [leaves(by, open), leaves(also.by, open)];
        assert.deepEqual(one.filter((digit) => other.includes(digit)), [hint.digit], where);
        seen.two++;
      } else {
        assert.deepEqual(leaves(by, open), [hint.digit], where);
        seen.one++;
      }
      at.play({ do: 'set', at: hint.at, digit: hint.digit });
    }
  }
  assert.ok(Object.values(seen).every(Boolean), JSON.stringify(seen));
});
