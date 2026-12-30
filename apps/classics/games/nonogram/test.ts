import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { COLOURS } from './colours.ts';
import { cluesOf, look, runsOf, solve, type Clues } from './logic.ts';
import { drawn, islands, isFilled } from './make.ts';
import { PICTURES } from './pictures.ts';
import { game, TIDIED, type Action, type Board, type Sheet } from './rules.ts';

const luck = (seed: number): Rng => rngOver(seeded(seed, 2, 3, 4));
const SIZES = [5, 10, 15] as const;

/** Mostly good strokes, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  if (rng.chance(1, 6)) {
    const at = rng.below(board.cells.length);
    return rng.pick<Action>([{ do: 'paint', cells: [at], mark: 1 }, { do: 'paint', cells: [at, (at + 1) % board.cells.length], mark: 2 }, { do: 'paint', cells: [at], mark: 0 }, { do: 'back' }]);
  }
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 900, think: 250 });

/** The second solver knows nothing of the first: it lists every way to lay out each line, strikes out those that do not agree, and tries the rest. Counts answers up to two. */
function answers({ rows, cols }: Clues): number {
  const size = rows.length;
  const ways = (runs: number[], room: number): string[] => {
    if (!runs.length) return ['.'.repeat(room)];
    const [run, ...rest] = runs as [number, ...number[]];
    const out: string[] = [];
    for (let gap = 0; gap + run + rest.reduce((sum, one) => sum + one + 1, 0) <= room; gap++) {
      const head = '.'.repeat(gap) + '#'.repeat(run) + (rest.length ? '.' : '');
      for (const tail of ways(rest, room - head.length)) out.push(head + tail);
    }
    return out;
  };
  const go = (across: string[][], down: string[][]): number => {
    for (let before = -1, now = 0; before !== now; ) {
      before = now;
      for (const [these, those] of [[across, down], [down, across]] as const) {
        for (let n = 0; n < size; n++) {
          const can = Array.from({ length: size }, (_, k) => new Set(those[k]!.map((way) => way[n])));
          these[n] = these[n]!.filter((way) => can.every((marks, k) => marks.has(way[k])));
        }
      }
      now = [...across, ...down].reduce((sum, list) => sum + list.length, 0);
    }
    if ([...across, ...down].some((list) => !list.length)) return 0;
    const n = across.findIndex((list) => list.length > 1);
    if (n < 0) return 1;
    let sum = 0;
    for (const way of across[n]!) if (sum < 2) sum += go(across.map((list, k) => (k === n ? [way] : [...list])), down.map((list) => [...list]));
    return Math.min(2, sum);
  };
  return go(rows.map((runs) => ways(runs, size)), cols.map((runs) => ways(runs, size)));
}

test('the second solver counts right', () => {
  assert.equal(answers({ rows: [[1], [1]], cols: [[1], [1]] }), 2);
  assert.equal(answers({ rows: [[2], []], cols: [[1], [1]] }), 1);
  assert.equal(answers({ rows: [[2], []], cols: [[2], []] }), 0);
});

test('a line: what surely is filled, what stays empty, which numbers stand', () => {
  const bits = (cells: string, mark: string) => [...cells].reduce((sum, one, k) => sum + (one === mark ? 1 << k : 0), 0);
  const read = (runs: number[], cells: string) => {
    const seen = look(runs, cells.length, bits(cells, '#'), bits(cells, 'x'));
    return seen && { line: [...cells].map((_, k) => ((seen.filled >> k) & 1 ? '#' : (seen.crossed >> k) & 1 ? 'x' : '.')).join(''), done: seen.done };
  };
  assert.deepEqual(read([8], '..........'), { line: '..######..', done: [false] });
  assert.deepEqual(read([3, 1], '.....'), { line: '###x#', done: [false, false] });
  assert.deepEqual(read([], '....'), { line: 'xxxx', done: [] });
  assert.deepEqual(read([2], '#....'), { line: '##xxx', done: [false] });
  assert.deepEqual(read([1, 1], '..#..'), { line: '.x#x.', done: [false, false] }, 'it may be the first or the second');
  assert.deepEqual(read([1, 3], '..###.....'), { line: '#x###xxxxx', done: [false, true] });
  assert.deepEqual(read([2, 2], '##...##...'), { line: '##xxx##xxx', done: [true, true] });
  assert.equal(read([3], '#.x..'), null, 'it no longer fits');
  assert.equal(read([1], '#.#..'), null);
  assert.deepEqual(read([20], '.'.repeat(20))!.line, '#'.repeat(20));
  assert.deepEqual(runsOf([true, true, false, true]), [2, 1]);
});

test('the line reasoning is exact: it agrees with trying every way', () => {
  const rng = luck(5);
  for (let k = 0; k < 300; k++) {
    const length = 4 + rng.below(6);
    const answer = Array.from({ length }, () => rng.chance(3, 5));
    const runs = runsOf(answer);
    const known = answer.map(() => rng.chance(1, 3));
    const pack = (test: (at: number) => boolean) => answer.reduce((sum, _, at) => sum + (test(at) ? 1 << at : 0), 0);
    const [filled, crossed] = [pack((at) => known[at]! && answer[at]!), pack((at) => known[at]! && !answer[at])];
    const ways = Array.from({ length: 1 << length }, (_, way) => way).filter((way) => (way & filled) === filled && !(way & crossed) && String(runsOf(answer.map((_, at) => !!((way >> at) & 1)))) === String(runs));
    const seen = look(runs, length, filled, crossed)!;
    assert.equal(seen.filled, ways.reduce((all, way) => all & way));
    assert.equal(seen.crossed, ways.reduce((all, way) => all & ~way, (1 << length) - 1));
  }
});

test('every picture has one answer, found line by line, and colours that exist', () => {
  let count = 0;
  for (const size of SIZES) {
    assert.equal(new Set(PICTURES[size].map(([, , rows]) => rows)).size, PICTURES[size].length, 'no picture twice');
    assert.equal(new Set(PICTURES[size].map(([name]) => name)).size, PICTURES[size].length, 'no name twice in one size');
    for (const [name, ground, rows] of PICTURES[size]) {
      count++;
      const lines = rows.split(' ');
      assert.ok(lines.length === size && lines.every((row) => row.length === size), `${name}: ${size} rows of ${size}`);
      for (const letter of ground + rows.replace(/[. ]/g, '')) assert.ok(COLOURS[letter.toLowerCase()], `${name}: no colour "${letter}"`);
      const filled = [...lines.join('')].map((letter) => letter !== '.' && isFilled(letter));
      const clues = cluesOf(size, filled);
      assert.deepEqual(solve(clues)!.map((mark) => mark === 1), filled, `${name}: a line solver gets there`);
      assert.ok(!solve(clues)!.includes(0), name);
      assert.equal(answers(clues), 1, `${name}: one answer`);
    }
  }
  assert.ok(count >= 90, `${count} pictures`);
});

test('islands have one answer, need no guess, and fit beside the board', () => {
  for (const [size, runs] of [[5, 3], [10, 4], [15, 5], [20, 5]] as const) {
    for (let seed = 1; seed <= (FULL ? 200 : 20); seed++) {
      const { clues, art } = islands(size, luck(seed));
      const marks = solve(clues)!;
      assert.deepEqual(marks.map((mark) => mark === 1), [...art].map(isFilled));
      assert.ok(!marks.includes(0), `${size}, seed ${seed}: a guess is needed`);
      assert.ok([...clues.rows, ...clues.cols].every((line) => line.length > 0 && line.length <= runs), `${size}, seed ${seed}: too many numbers`);
      if (size < 20 || seed < 4) assert.equal(answers(clues), 1);
    }
  }
});

test('pictures come both ways round', () => {
  const seen = new Set(Array.from({ length: 400 }, (_, seed) => drawn(5, luck(seed)).art));
  assert.ok(seen.size > PICTURES[5].length);
});

test('20 × 20 is for islands only', () => {
  assert.match(game.check!({ size: 20, kind: 'picture', mistakes: 'free', tidy: true, way: 'race' })!, /15 × 15/);
});

// ---------- by hand ----------

/** A heart: .#.#. ##### ##### .###. ..#.. */
const HEART = '.r.r.rrrrrrrrrr.rrr...r..'.replaceAll('.', 'C');
function heart(options: Record<string, string | boolean> = {}, seats = 1) {
  const at = start(game, { size: 5, ...options }, { seats });
  for (const board of at.state.boards as Board[]) Object.assign(board, { name: 'Heart', art: HEART, clues: cluesOf(5, [...HEART].map(isFilled)) });
  const own = (seat = 0): Sheet => at.view(seat).board;
  return Object.assign(at, { own, fill: (...cells: number[]) => at.play({ do: 'paint', cells, mark: 1 }), cross: (...cells: number[]) => at.play({ do: 'paint', cells, mark: 2 }) });
}
const FILLS = [[1], [3], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [16, 17, 18], [22]];

test('solved, and only then the picture shows', () => {
  const at = heart();
  assert.deepEqual(at.own().clues, { rows: [[1, 1], [5], [5], [3], [1]], cols: [[2], [4], [4], [4], [2]] });
  for (const cells of FILLS) {
    assert.equal(at.over, null);
    assert.ok(!/Heart|picture":\{/.test(JSON.stringify(at.view(0))));
    at.fill(...cells);
  }
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  assert.deepEqual(at.own().picture, { name: 'Heart', colours: HEART.toLowerCase() });
});

test('a stroke: one row or column, real cells, and something has to change', () => {
  const at = heart({ tidy: false });
  at.refused({ do: 'paint', cells: [0, 6], mark: 1 });
  at.refused({ do: 'paint', cells: [0, 0], mark: 1 });
  at.refused({ do: 'paint', cells: [25], mark: 1 });
  at.refused({ do: 'paint', cells: [], mark: 1 });
  at.refused({ do: 'paint', cells: [0], mark: 3 as never });
  at.refused({ do: 'paint', cells: [0], mark: 0 });
  at.refused({ do: 'jump' } as never);
  at.refused({ do: 'back' });
  at.fill(0, 5, 10);
  assert.deepEqual(at.own().cells.slice(0, 11), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  at.cross(0, 5);
  assert.deepEqual(at.own().cells.slice(0, 11), [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1]);
  at.play({ do: 'back' }).play({ do: 'back' });
  assert.ok(at.own().cells.every((mark) => mark === 0) && !at.own().back);
});

test('nothing is told of a wrong cell, but numbers that no longer fit are marked', () => {
  const at = heart();
  at.fill(0);
  assert.ok(!at.notes.some(({ kind }) => kind === 'wrong'));
  assert.deepEqual(at.own().bad, []);
  at.fill(1);
  assert.deepEqual(at.own().bad, [0], 'two side by side are not 1 1');
});

test('numbers are done once they have one place left, and the line gets its crosses', () => {
  const at = heart();
  at.fill(2);
  assert.deepEqual(at.own().done[0], [false, false], 'it could be the first or the second');
  at.play({ do: 'back' }).play({ do: 'paint', cells: [1, 3], mark: 1 });
  const { done, cells } = at.own();
  assert.deepEqual(done[0], [true, true]);
  assert.deepEqual(cells.slice(0, 5), [TIDIED, 1, TIDIED, 1, TIDIED]);
  assert.ok(at.notes.some(({ kind }) => kind === 'score'));
  at.refused({ do: 'paint', cells: [0], mark: 1 });
  at.play({ do: 'paint', cells: [3], mark: 0 });
  assert.deepEqual(at.own().cells.slice(0, 5), [0, 1, 0, 0, 0], 'they go when the line is open again');
  const bare = heart({ tidy: false }).play({ do: 'paint', cells: [1, 3], mark: 1 });
  assert.deepEqual(bare.view(0).board.cells.slice(0, 5), [0, 1, 0, 1, 0]);
});

test('three hearts: a slip shows what is right, ends the stroke, and the third ends the game', () => {
  const at = heart({ mistakes: 'hearts', tidy: false });
  at.refused({ do: 'back' });
  at.fill(15, 16, 17);
  assert.deepEqual(at.own().slips, [15]);
  assert.deepEqual(at.own().cells.slice(15, 18), [2, 0, 0], 'it stops at the slip');
  assert.ok(at.notes.some(({ kind }) => kind === 'wrong'));
  at.cross(16);
  assert.deepEqual([at.own().cells[16], at.own().slips.length], [1, 2], 'a wrong cross costs one too');
  at.refused({ do: 'paint', cells: [16], mark: 0 });
  at.refused({ do: 'paint', cells: [16], mark: 1 });
  assert.equal(at.over, null);
  at.fill(24);
  assert.deepEqual(at.over, { winners: [], reason: 'Out of hearts' });
  assert.equal(at.own().picture?.name, 'Heart');
});

test('three hearts: the last cell found by a mistake still solves it', () => {
  const at = heart({ mistakes: 'hearts' });
  for (const cells of FILLS.slice(0, -1)) at.fill(...cells);
  at.cross(22);
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});

test('three hearts: the third mistake loses, even where it shows the last cell', () => {
  const at = heart({ mistakes: 'hearts', tidy: false });
  at.fill(0).play({ do: 'paint', cells: [2], mark: 1 });
  for (const cells of FILLS.slice(0, -1)) at.fill(...cells);
  at.cross(22);
  assert.deepEqual(at.over, { winners: [], reason: 'Out of hearts' });
});

test('the list of moves counts what was marked, not what was asked', () => {
  const at = heart({ mistakes: 'hearts', tidy: false });
  const say = (cells: number[], mark: 0 | 1 | 2) => game.say(at.state, 0, { do: 'paint', cells, mark });
  assert.equal(say([1, 6, 11], 1), 'column 2: 3 filled');
  assert.equal(say([16, 17, 18, 19], 1), 'row 4: 3 filled, then a mistake');
  assert.equal(say([15, 16], 1), 'row 4: a mistake');
  at.fill(5, 6);
  assert.equal(say([5, 6, 7, 8, 9], 1), 'row 2: 3 filled');
  assert.ok(at.own().slips.length === 0 && at.own().cells[7] === 0, 'saying it changes nothing');
  const free = heart();
  free.fill(0);
  assert.equal(game.say(free.state, 0, { do: 'paint', cells: [0], mark: 0 }), 'row 1: 1 cleared');
  assert.equal(game.say(free.state, 0, { do: 'back' }), 'took one back');
});

test('a race with hearts: the last one left has won', () => {
  const at = heart({ mistakes: 'hearts' }, 2);
  for (const cell of [0, 2, 4]) at.play({ do: 'paint', cells: [cell], mark: 1 }, 1);
  assert.deepEqual(at.over, { winners: [0], reason: 'Nobody else is left' });
  assert.deepEqual(at.turn, []);
});

test('two computer players on the same board do not keep step', () => {
  const at = heart({}, 2);
  assert.notEqual(game.pace!(at.state, 0, 2), game.pace!(at.state, 1, 2));
});

test('a race: the first to finish wins, and who is out of hearts waits', () => {
  const at = heart({ mistakes: 'hearts' }, 3);
  for (const cell of [0, 2, 4]) at.play({ do: 'paint', cells: [cell], mark: 1 }, 0);
  assert.deepEqual(at.turn, [1, 2]);
  for (const who of [0, 1, null]) assert.equal(at.view(who).board.picture, null, 'nobody sees the picture while others still look for it');
  assert.ok(at.own(1).cells.every((mark) => mark === 0));
  for (const cells of FILLS) at.play({ do: 'paint', cells, mark: 1 }, 2);
  assert.deepEqual(at.over, { winners: [2], reason: 'Solved' });
  assert.equal(at.own(0).picture?.name, 'Heart');
});

test('together: one board, and all of them win', () => {
  const at = heart({ way: 'together' }, 2);
  FILLS.forEach((cells, n) => at.play({ do: 'paint', cells, mark: 1 }, n % 2));
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
});

test('hints lead from a wrong start to the end, and each is right and says why', () => {
  for (const [seed, options] of [{ size: 10 }, { size: 15, tidy: false }, { size: 20, kind: 'random' }].entries()) {
    const at = start(game, options as never, { seed: seed + 3, seats: 1 });
    const board = () => at.state.boards[0] as Board;
    const wrong = [...board().art].findIndex((letter) => !isFilled(letter));
    at.play({ do: 'paint', cells: [wrong], mark: 1 });
    let n = 0;
    for (; !at.over && n < 700; n++) {
      const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: luck(n) }) as Extract<Action, { do: 'paint' }>;
      assert.ok(hint.why);
      if (n === 0) assert.deepEqual([hint.why.kind, hint.cells], ['wrong', [wrong]]);
      else for (const cell of hint.cells) assert.equal(hint.mark === 1, isFilled(board().art[cell]!));
      at.play(hint);
    }
    assert.equal(at.over?.reason, 'Solved');
  }
});

test('the puzzle of the day is the same for everyone', () => {
  const [one, two] = [1, 2].map((who) => {
    const table = new TestTable(game);
    table.must(who, 'open', { day: '2027-01-05', seats: 1 });
    return table.view(who).game.board.clues;
  });
  assert.deepEqual(one, two);
});

test('every skin has every colour', () => {
  for (const skin of ['mosaic', 'stitch', 'paper']) {
    const { parts } = JSON.parse(readFileSync(new URL(`./art/${skin}/skin.json`, import.meta.url), 'utf8'));
    for (const name of Object.values(COLOURS)) assert.ok(parts[`colour-${name}`], `${skin} has no colour-${name}`);
  }
});
