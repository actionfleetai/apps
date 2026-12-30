import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { BOARDS } from './boards.ts';
import { answers, grade, LEVELS, make, OPEN, OUT, rest, shapeOf, STAR, step, turned, type Level } from './logic.ts';
import { game, type Action, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));
const mark = (as: number, ...cells: number[]): Action => ({ do: 'mark', cells, as });

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  if (rng.chance(1, 5)) return rng.pick<Action>([mark(rng.below(3), rng.below(board.cells.length)), mark(1, 0, 1, 2), { do: 'back' }, ...(rng.chance(1, 9) ? [{ do: 'clear' } as const] : [])]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 900, think: 250 });

// ---------- the boards ----------

/** The second solver: it knows nothing of logic.ts. It goes cell by cell, with a star or without, and counts answers up to two. */
function count(size: number, stars: number, regions: readonly number[]): number {
  const put: number[] = [];
  const tally = (of: (at: number) => number) => (at: number) => put.filter((one) => of(one) === of(at)).length;
  const inRow = tally((at) => Math.floor(at / size)), inColumn = tally((at) => at % size), inRegion = tally((at) => regions[at]!);
  const lasts = regions.map((region, at) => regions.lastIndexOf(region) === at);
  let found = 0;
  const go = (at: number): void => {
    if (found > 1) return;
    if (at === size * size) return void found++;
    const next = () => {
      if (at % size === size - 1 && inRow(at) !== stars) return;
      if (at >= size * (size - 1) && inColumn(at) !== stars) return;
      if (lasts[at] && inRegion(at) !== stars) return;
      go(at + 1);
    };
    const [row, col] = [Math.floor(at / size), at % size];
    if (inRow(at) < stars && inColumn(at) < stars && inRegion(at) < stars && !put.some((one) => Math.abs(Math.floor(one / size) - row) < 2 && Math.abs((one % size) - col) < 2)) {
      put.push(at);
      next();
      put.pop();
    }
    next();
  };
  go(0);
  return found;
}
const KINDS = [[5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [9, 2], [10, 2]] as const;

/** Everything that must be true of a board, whoever made it. */
function sound(size: number, stars: number, regions: number[], level: Level, where: string): void {
  assert.equal(new Set(regions).size, size, where);
  assert.equal(count(size, stars, regions), 1, `${where}: one answer`);
  for (const region of new Set(regions)) {
    const seen = new Set([regions.indexOf(region)]);
    for (const at of seen) {
      for (const [one, beside] of [[at - size, true], [at + size, true], [at - 1, at % size > 0], [at + 1, at % size < size - 1]] as const) if (beside && regions[one] === region) seen.add(one);
    }
    assert.equal(seen.size, regions.filter((one) => one === region).length, `${where}: region ${region} is in one piece`);
  }
  const shape = shapeOf(size, stars, regions);
  const hard = { easy: 2, medium: 3, hard: 4 }[level];
  assert.ok(grade(shape, hard).hard > 0, `${where} gives way to its level`);
  if (hard > 2) assert.equal(grade(shape, hard - 1).hard, 0, `${where} gives way to less`);
}

test('the second solver counts right', () => {
  const rows = Array.from({ length: 25 }, (_, at) => Math.floor(at / 5));
  assert.equal(count(5, 1, rows), 2);
  assert.equal(answers(5, 1, null, 1000).length, 14);
  assert.equal(count(3, 1, [0, 0, 0, 1, 1, 1, 2, 2, 2]), 0);
});

test('every board that is made has exactly one answer, by a second solver, and takes just the reasoning its level says', () => {
  for (const [size, stars] of KINDS) {
    for (const level of LEVELS) {
      for (let seed = 0; seed < (FULL ? 20 : 3); seed++) {
        const made = make(size, stars, level, luck(seed, size, stars * 9 + level.length));
        const where = `${size} ${stars} ${level} ${seed}`;
        sound(size, stars, made.regions, level, where);
        assert.deepEqual(answers(size, stars, made.regions, 2), [made.answer], where);
      }
    }
  }
});

test('every board that is kept has one answer and its level, and no two are the same', () => {
  for (const [name, boards] of Object.entries(BOARDS)) {
    const [size, stars, level] = name.split(' ');
    assert.equal(new Set(boards).size, boards.length);
    for (const [n, text] of boards.entries()) {
      if (!FULL && n % 5) continue;
      sound(Number(size), Number(stars), [...text].map((one) => one.charCodeAt(0) - 97), level as Level, `${name} ${n}`);
    }
  }
});

test('a board can be turned to eight sides', () => {
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const all = Array.from({ length: 8 }, (_, way) => turned(3, cells, way));
  assert.equal(new Set(all.map(String)).size, 8);
  for (const one of all) assert.deepEqual([...one].sort(), cells);
});

test('a board is made in time', () => {
  for (const [size, stars] of KINDS) {
    for (const level of LEVELS) {
      const times = Array.from({ length: FULL ? 40 : 6 }, (_, seed) => {
        // The processor's time: other work on this machine does not count.
        const from = process.cpuUsage().user;
        make(size, stars, level, luck(seed, 31));
        return (process.cpuUsage().user - from) / 1000;
      });
      const each = times.reduce((sum, one) => sum + one, 0) / times.length;
      assert.ok(each < 60, `${size} ${stars} ${level} takes ${Math.round(each)} ms`);
    }
  }
});

// ---------- the reasoning ----------

/** Letters are regions, row by row. */
const shape = (stars: number, ...rows: string[]) => shapeOf(rows.length, stars, [...rows.join('')].map((one) => one.charCodeAt(0) - 97));

test('a star rules out what it touches, and the rest of its row, column and region', () => {
  const board = shape(1, 'aaaaa', 'bbbba', 'cbbdd', 'ccddd', 'ceeee');
  const cells = Array<number>(25).fill(OPEN);
  cells[12] = STAR;
  const known = rest(board, cells);
  const out = known.flatMap((one, at) => (one === OUT ? [at] : []));
  assert.deepEqual(out, [2, 5, 6, 7, 8, 10, 11, 13, 14, 16, 17, 18, 22]);
});

test('a region with one cell left gets its star', () => {
  const board = shape(1, 'abbbb', 'bbbbb', 'ccccc', 'ddddd', 'eeeee');
  assert.deepEqual(step(board, Array<number>(25).fill(OPEN)), { as: STAR, cells: [0], rule: 'last', areas: [10], hard: 1 });
});

test('a star that leaves a region no room is ruled out', () => {
  const board = shape(1, 'aabbb', 'bbbbb', 'ccccc', 'ddddd', 'eeeee');
  const found = step(board, Array<number>(25).fill(OPEN))!;
  assert.deepEqual([found.as, found.rule, found.areas], [OUT, 'room', [10]]);
  assert.deepEqual(found.cells, [5, 6]);
});

test('every step of the reasoning is true, on every kind of board', () => {
  const seen = new Set<string>();
  for (const [size, stars] of KINDS) {
    for (const level of LEVELS) {
      const { regions, answer } = make(size, stars, level, luck(7, size, stars));
      const board = shapeOf(size, stars, regions);
      const cells = regions.map(() => OPEN as number);
      for (;;) {
        rest(board, cells);
        const next = step(board, cells);
        if (!next) break;
        seen.add(next.rule);
        for (const at of next.cells) {
          assert.equal(cells[at], OPEN);
          assert.equal(answer.includes(at), next.as === STAR, `${size} ${stars} ${level}: ${next.rule} at ${at}`);
          cells[at] = next.as;
        }
      }
      assert.deepEqual(cells.flatMap((one, at) => (one === STAR ? [at] : [])), answer);
    }
  }
  assert.deepEqual([...seen].sort(), ['band', 'chain', 'last', 'room']);
});

// ---------- playing ----------

type Table = ReturnType<typeof start<any, Action>>;
const board = (at: Table) => at.state.boards[0];
const sheet = (at: Table, seat = 0): Sheet => at.view(seat).board;
const wrongCell = (at: Table, but: number[] = []): number => board(at).regions.findIndex((_: number, cell: number) => !board(at).answer.includes(cell) && !but.includes(cell) && !sheet(at).ruled.includes(cell) && board(at).cells[cell] === OPEN);
const finish = (at: Table, seat = 0) => {
  while (!at.over && at.turn.includes(seat)) at.play(game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!, seat);
};

test('two stars fit only on the two largest boards', () => {
  const said = (size: number, stars: number) => game.check!({ size, stars, level: 'easy', crosses: 'auto', mistakes: 'rules', way: 'race' });
  assert.equal(answers(8, 2, null, 10).length, 2);
  for (const size of [5, 6, 7, 8]) assert.ok(said(size, 2));
  for (const size of [9, 10]) assert.equal(said(size, 2), null);
  assert.equal(said(5, 1), null);
});

test('it is solved with the last star, whatever is crossed out', () => {
  for (const options of [{}, { size: 10, stars: 2 }, { crosses: 'hand' }] as Record<string, string | number>[]) {
    const at = start(game, options, { seats: 1 });
    const { answer } = board(at);
    for (const [n, one] of answer.entries()) {
      assert.equal(at.over, null);
      assert.deepEqual(at.view(0).progress, [{ done: n, of: answer.length, score: null }]);
      at.play(mark(STAR, one));
    }
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
    assert.deepEqual(sheet(at).answer, answer);
  }
});

test('hints alone lead to the end, from any muddle', () => {
  for (const crosses of ['auto', 'hand']) {
    const at = start(game, { crosses }, { seats: 1 });
    at.play(mark(STAR, wrongCell(at)));
    at.play(mark(OUT, board(at).answer[3], board(at).answer[5]));
    finish(at);
    assert.equal(at.over!.reason, 'Solved');
  }
});

test('the answer stays hidden while it is on', () => {
  const at = start(game, {}, { seats: 2 });
  for (const seat of [0, 1, null]) assert.equal(at.view(seat).board.answer, null);
  assert.equal(JSON.stringify(at.view(0)).includes(JSON.stringify(board(at).answer)), false);
});

test('a cell must exist, and a mark must be one', () => {
  const at = start(game, {}, { seats: 1 });
  for (const cells of [[], [-1], [64], [0.5], ['0'], [1, 1], 3, null]) at.refused({ do: 'mark', cells, as: 1 } as never);
  for (const as of [-1, 3, '1', null]) at.refused({ do: 'mark', cells: [0], as } as never);
  at.refused({ do: 'jump' } as never);
  at.refused(mark(OPEN, 0));
  at.refused(mark(STAR, 0, 9));
  at.refused({ do: 'back' });
  at.refused({ do: 'clear' });
});

test('a sweep is one move, and is taken back as one', () => {
  const at = start(game, {}, { seats: 1 });
  at.play(mark(OUT, 0)).play(mark(OUT, 0, 1, 2));
  assert.deepEqual(sheet(at).cells.slice(0, 4), [1, 1, 1, 0]);
  at.play({ do: 'back' });
  assert.deepEqual(sheet(at).cells.slice(0, 4), [1, 0, 0, 0]);
  at.play(mark(OPEN, 0)).play({ do: 'back' }).play({ do: 'back' });
  assert.equal(sheet(at).back, false);
});

test('clearing the board can be taken back too', () => {
  const at = start(game, {}, { seats: 1 });
  at.play(mark(STAR, 12)).play(mark(OUT, 40, 41)).play({ do: 'clear' });
  assert.ok(sheet(at).cells.every((one) => one === OPEN));
  at.play({ do: 'back' });
  assert.equal(sheet(at).cells[12], STAR);
  assert.equal(sheet(at).cells[41], OUT);
});

test('crosses fill in by themselves, and go with their star', () => {
  const at = start(game, {}, { seats: 1 });
  at.play(mark(STAR, 9));
  for (const cell of [0, 1, 2, 8, 10, 16, 17, 18, 15, 57]) assert.ok(sheet(at).ruled.includes(cell));
  assert.equal(at.game.play(at.state, 0, mark(STAR, 0), at.ctx())?.refuse, 'ruled');
  at.play(mark(OPEN, 9));
  assert.deepEqual(sheet(at).ruled, []);
});

test('with two stars, a row is full with the second', () => {
  const at = start(game, { size: 10, stars: 2 }, { seats: 1 });
  at.play(mark(STAR, 0));
  assert.deepEqual(sheet(at).ruled.filter((cell) => sheet(at).regions[cell] !== sheet(at).regions[0]), [1, 10, 11].filter((cell) => sheet(at).regions[cell] !== sheet(at).regions[0]));
  at.play(mark(STAR, 4));
  for (const cell of [2, 6, 7, 8, 9]) assert.ok(sheet(at).ruled.includes(cell));
  assert.ok(!sheet(at).ruled.includes(30));
});

test('by hand: no cross by itself, and broken rules show', () => {
  const at = start(game, { crosses: 'hand' }, { seats: 1 });
  at.play(mark(STAR, 0));
  assert.deepEqual(sheet(at).ruled, []);
  at.play(mark(STAR, 9));
  assert.deepEqual(sheet(at).wrong, [0, 9]);
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  at.play(mark(OPEN, 9)).play(mark(STAR, 7));
  assert.deepEqual(sheet(at).wrong, [0, 7]);
  assert.ok(sheet(at).over.includes(0));
});

test('an area without room for its stars is named', () => {
  const at = start(game, {}, { seats: 1 });
  at.play(mark(OUT, 0, 1, 2, 3, 4, 5, 6));
  assert.equal(sheet(at).short.includes(0), false);
  at.play(mark(OUT, 7));
  assert.ok(sheet(at).short.includes(0));
});

test('broken rules only: nothing is said of a wrong star', () => {
  const at = start(game, {}, { seats: 1 });
  at.play(mark(STAR, wrongCell(at)));
  assert.deepEqual([sheet(at).wrong, sheet(at).slips], [[], 0]);
});

test('shown at once: a wrong star is marked, a right one stays', () => {
  const at = start(game, { mistakes: 'show' }, { seats: 1 });
  const right = board(at).answer[0];
  at.play(mark(STAR, right));
  at.refused(mark(OPEN, right));
  const bad = wrongCell(at);
  const ruled = sheet(at).ruled;
  at.play(mark(STAR, bad));
  assert.deepEqual(sheet(at).wrong, [bad]);
  assert.deepEqual(sheet(at).ruled, ruled, 'it rules out nothing');
  at.play({ do: 'clear' });
  assert.deepEqual(sheet(at).cells.flatMap((one, cell) => (one === STAR ? [cell] : [])), [right]);
  finish(at);
  assert.equal(at.over!.reason, 'Solved');
});

test('shown at once: a right star beside a wrong one is right', () => {
  for (const crosses of ['auto', 'hand']) {
    const at = start(game, { mistakes: 'show', crosses }, { seats: 1 });
    const right: number = board(at).answer[3];
    const bad = board(at).regions.findIndex((_: number, cell: number) => cell !== right && Math.floor(cell / 8) === Math.floor(right / 8));
    at.play(mark(STAR, bad)).play(mark(STAR, right));
    assert.equal(at.notes.at(-1)!.kind, 'full');
    assert.deepEqual([sheet(at).wrong, sheet(at).over, sheet(at).slips], [[bad], [], 1]);
    assert.equal(at.view(0).progress[0].done, 1);
  }
});

test('once it is over, wrong stars are shown on every board', () => {
  const at = start(game, {}, { seats: 2 });
  const bad = wrongCell(at);
  at.play(mark(STAR, bad), 0);
  assert.deepEqual(at.view(0).board.wrong, []);
  finish(at, 1);
  assert.deepEqual(at.view(0).board.wrong, [bad]);
});

test('three and out: the third wrong star ends it, taken back or not', () => {
  const at = start(game, { mistakes: 'three' }, { seats: 1 });
  const met: number[] = [];
  for (let k = 0; k < 3; k++) {
    assert.equal(at.over, null);
    met.push(wrongCell(at, met));
    at.play(mark(STAR, met[k]!));
    if (k < 2) at.play({ do: 'back' });
  }
  assert.deepEqual(at.over, { winners: [], reason: 'Three wrong stars' });
  assert.equal(sheet(at).answer!.length, 8);
});

test('a race: each on their own board, and the first to finish wins', () => {
  const at = start(game, { mistakes: 'three' }, { seats: 3 });
  assert.deepEqual(at.state.boards[0].regions, at.state.boards[2].regions);
  at.play(mark(STAR, board(at).answer[0]), 1);
  assert.equal(game.say(at.state, 1, mark(STAR, 5)), '');
  assert.deepEqual(at.notes.at(-1)!.only, [1]);
  assert.deepEqual(at.view(0).progress.map((one: { done: number }) => one.done), [0, 1, 0]);
  const met: number[] = [];
  for (let k = 0; k < 3; k++) {
    met.push(wrongCell(at, met));
    at.play(mark(STAR, met[k]!), 0);
  }
  assert.deepEqual(at.turn, [1, 2]);
  for (const seat of [0, 1, null]) assert.equal(at.view(seat).board.answer, null, 'who is out may still talk to the others');
  finish(at, 2);
  assert.deepEqual(at.over, { winners: [2], reason: 'Solved' });
  for (const seat of [0, 1, null]) assert.equal(at.view(seat).board.answer.length, 8);
});

test('a race that all but one are out of is over', () => {
  const at = start(game, { mistakes: 'three' }, { seats: 3 });
  for (const seat of [2, 0]) {
    assert.equal(at.over, null);
    const bad = board(at).regions.flatMap((_: number, cell: number) => (board(at).answer.includes(cell) ? [] : [cell]));
    for (let k = 0; k < 3; k++) {
      at.play(mark(STAR, bad[0]), seat);
      if (k < 2) at.play(mark(OPEN, bad[0]), seat);
    }
  }
  assert.deepEqual(at.over, { winners: [1], reason: 'Nobody else is left' });
  assert.deepEqual(at.turn, []);
});

test('together: one board, and everyone has solved it', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  const { answer } = board(at);
  answer.forEach((one: number, n: number) => at.play(mark(STAR, one), n % 2));
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
  assert.equal(game.say(at.state, 1, mark(STAR, 9)), 'star at row 2, column 2');
});

test('two computer players of one level do not keep step', () => {
  const at = start(game, {}, { seats: 3 });
  assert.equal(new Set([0, 1, 2].map((seat) => game.pace!(at.state, seat, 2))).size, 3);
});

test('a computer player takes its time, less when it is good, more when it is hard to see', () => {
  const at = start(game, {}, { seats: 2 });
  const [easy, medium, hard] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level)) as [number, number, number];
  assert.ok(easy > medium && medium > hard && hard >= 1500, `${easy} ${medium} ${hard}`);
});

test('the puzzle of the day is the same for everyone', () => {
  const regions = (who: number) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { name: 'Day', options: {}, clock: null, seats: 1, day: '2027-01-05' }).ok);
    return (table.view(who).game as { board: Sheet }).board.regions;
  };
  assert.deepEqual(regions(1), regions(2));
});
