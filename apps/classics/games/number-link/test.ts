import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { gridOf, rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { answers, type Marks } from './logic.ts';
import { joined } from './lines.ts';
import { game, type Action, type Board, type Sheet } from './rules.ts';
import { BUDGET, make, type Level } from './weave.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good lines, so that a random game ends, and now and then a line that wanders. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const { cols, rows, ends } = board;
  const pair = rng.below(ends.length);
  if (rng.chance(1, 12)) return rng.pick<Action>([{ do: 'clear', pair }, { do: 'wipe' }]);
  if (rng.chance(1, 4)) {
    const { near } = gridOf(cols, rows);
    const path = [ends[pair][rng.below(2)]];
    for (let n = rng.below(9); n >= 0; n--) path.push(rng.pick(near(path[path.length - 1])));
    return { do: 'draw', path };
  }
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 700, think: 250 });

// ---------- the puzzles ----------

/** The second solver: it knows nothing of logic.ts. It walks each line cell by cell, and counts the ways up to two. */
function ways({ cols, rows, ends, fill }: Marks): number {
  const { near, size } = gridOf(cols, rows);
  const beside = Array.from({ length: size }, (_, at) => near(at));
  const taken = new Array<boolean>(size).fill(false);
  for (const at of ends.flat()) taken[at] = true;
  let count = 0;
  /** Whether the pairs from `pair` on can still be joined at all, each by itself; and no cell is shut in. */
  const hopeless = (head: number, pair: number): boolean => {
    const goals = [[head, ends[pair][1]], ...ends.slice(pair + 1)];
    const seen = new Set<number>();
    for (const [from, to] of goals) {
      const reached = new Set([from]);
      for (const at of reached) if (at !== to) for (const next of beside[at]) if (next === to || !taken[next]) reached.add(next);
      if (!reached.has(to)) return true;
      for (const at of reached) seen.add(at);
    }
    return fill && taken.some((used, at) => !used && !seen.has(at));
  };
  const walk = (head: number, pair: number): void => {
    if (count > 1) return;
    if (head === ends[pair][1]) {
      if (pair + 1 < ends.length) walk(ends[pair + 1][0], pair + 1);
      else if (!fill || !taken.includes(false)) count++;
      return;
    }
    if (hopeless(head, pair)) return;
    for (const next of beside[head]) {
      if (next === ends[pair][1]) walk(next, pair);
      else if (!taken[next]) {
        taken[next] = true;
        walk(next, pair);
        taken[next] = false;
      }
    }
  };
  walk(ends[0][0], 0);
  return count;
}
/** Whether these lines are an answer, by the rules alone. */
function check({ cols, rows, ends, fill }: Marks, lines: number[][]): void {
  const { near, size } = gridOf(cols, rows);
  const cells = lines.flat();
  assert.equal(new Set(cells).size, cells.length, 'two lines share a cell');
  if (fill) assert.equal(cells.length, size, 'a cell is empty');
  lines.forEach((line, pair) => {
    assert.deepEqual([line[0], line[line.length - 1]], ends[pair]);
    line.slice(1).forEach((at, n) => assert.ok(near(line[n]).includes(at), 'a line jumps'));
  });
}

test('every puzzle has one answer: a second solver finds the same', () => {
  for (const [cols, rows] of [[5, 5], [6, 6], [7, 7]]) {
    for (const fill of [true, false]) {
      for (const level of ['easy', 'medium', 'hard'] as Level[]) {
        for (let seed = 0; seed < (FULL ? 30 : 3); seed++) {
          const { marks, answer } = make(cols, rows, fill, level, luck(seed, cols, rows));
          check(marks, answer);
          assert.equal(ways(marks), 1, JSON.stringify(marks));
          assert.deepEqual(answers(marks).found, [answer]);
        }
      }
    }
  }
});

test('the two solvers agree on boards that are no good puzzle, too', () => {
  const rng = luck(9);
  const counts = [0, 0, 0];
  for (let n = 0; n < (FULL ? 1500 : 200); n++) {
    const [cols, rows] = [3 + rng.below(3), 4];
    const cells = rng.shuffle(Array.from({ length: cols * rows }, (_, at) => at));
    const marks = { cols, rows, fill: n % 2 === 0, ends: Array.from({ length: 2 + rng.below(2) }, () => cells.splice(0, 2)) };
    const { found, spent } = answers(marks);
    assert.ok(!spent);
    assert.equal(found.length, ways(marks), JSON.stringify(marks));
    for (const lines of found) check(marks, lines);
    counts[found.length]++;
  }
  assert.ok(counts.every((many) => many > 0), `none, one and more: ${counts}`);
});

test('every size and level is made in time, with one answer, by lines of three cells or more', () => {
  for (const [cols, rows] of [[8, 8], [9, 9], [10, 10], [7, 10]]) {
    for (const fill of [true, false]) {
      for (const level of ['easy', 'medium', 'hard'] as Level[]) {
        for (let seed = 0; seed < (FULL ? 12 : 1); seed++) {
          const from = process.cpuUsage();
          const { marks, answer } = make(cols, rows, fill, level, luck(seed, 77));
          const { user, system } = process.cpuUsage(from);
          assert.ok(user + system < 600_000, `${cols} × ${rows}, ${level}: ${Math.round((user + system) / 1000)} ms`);
          check(marks, answer);
          const { found, spent } = answers(marks, 2, BUDGET);
          assert.ok(!spent && found.length === 1);
          assert.ok(answer.every((line) => line.length >= 3) && answer.length <= 16);
        }
      }
    }
  }
});

test('harder levels take more reasoning, and only a hard one may need a guess', () => {
  for (const [cols, rows] of [[8, 8], [10, 10], [7, 10]]) {
    for (const fill of [true, false]) {
      const [easy, medium, hard] = (['easy', 'medium', 'hard'] as Level[]).map((level) => {
        const all = Array.from({ length: 12 }, (_, seed) => make(cols, rows, fill, level, luck(seed, 5)).marks);
        const found = all.map((marks) => answers(marks));
        const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
        return { pairs: sum(all.map(({ ends }) => ends.length)), work: sum(found.map(({ tried, guessed }) => tried + 5 * guessed)), guessed: sum(found.map(({ guessed }) => guessed)) };
      });
      const where = `${cols} × ${rows}, ${fill}: ${easy.work} ${medium.work} ${hard.work}`;
      assert.equal(easy.guessed + medium.guessed, 0, where);
      assert.ok(easy.work <= 6 && easy.work < medium.work && medium.work < hard.work, where);
      assert.ok(easy.pairs > medium.pairs && medium.pairs > hard.pairs, `${where}, pairs ${easy.pairs} ${medium.pairs} ${hard.pairs}`);
    }
  }
});

test('where cells may stay empty, some always do', () => {
  for (const [cols, rows] of [[5, 5], [8, 8], [10, 10]]) {
    for (const level of ['easy', 'medium'] as Level[]) {
      for (let seed = 0; seed < 10; seed++) assert.ok(make(cols, rows, false, level, luck(seed, 6)).answer.flat().length < cols * rows, `${cols} × ${rows}, ${level}, seed ${seed}`);
    }
  }
});

// ---------- the moves ----------

// 1 . . 2
// . 3 . .
// . . 3 .
// 1 . . 2      by hand, with 4 columns
const table = (more: Partial<Board> = {}, seats = 1, options = {}) => {
  const one = start(game, { board: '5', level: 'easy', fill: true, way: 'race', ...options }, { seats, seed: 1 });
  const ends = [[0, 12], [3, 15], [5, 10]];
  for (const board of one.state.boards) Object.assign(board, { cols: 4, rows: 4, ends, lines: [[], [], []], answer: [[0, 4, 8, 12], [3, 7, 11, 15], [5, 6, 10]], ...more });
  const lines = (seat = 0) => one.state.boards[seat].lines;
  const act = (action: Action, seat = 0) => game.play(one.state, seat, action, one.ctx());
  const draw = (...path: number[]) => act({ do: 'draw', path });
  return { one, act, draw, lines };
};
const refused = (said: unknown, code: string) => assert.equal((said as { refuse?: string } | undefined)?.refuse, code);

test('a line begins at a mark, goes from cell to cell, and stops at the twin', () => {
  const { draw, lines, act } = table();
  refused(draw(), 'line');
  refused(draw(0), 'empty');
  refused(draw(0, 99), 'line');
  refused(act({ do: 'draw', path: 'x' as never }), 'line');
  refused(draw(1, 2), 'start');
  refused(draw(0, 1, 0), 'twice');
  refused(draw(0, 5), 'step');
  refused(draw(3, 4), 'step');
  refused(draw(0, 1, 2, 3), 'mark');
  refused(draw(5, 6, 10, 9), 'mark');
  assert.deepEqual(lines(), [[], [], []]);
  draw(0, 4, 8);
  assert.deepEqual(lines()[0], [[0, 4, 8]]);
  draw(0, 4, 8, 12);
  assert.ok(joined(lines()[0], [0, 12]));
});

test('pieces from both marks stay, and meet', () => {
  const { draw, lines } = table();
  draw(0, 1, 2);
  draw(12, 8, 9);
  assert.deepEqual(lines()[0], [[12, 8, 9], [0, 1, 2]]);
  // Beside each other is not joined yet.
  draw(12, 8, 4);
  assert.equal(joined(lines()[0], [0, 12]), false);
  // On the other piece, short of its end: what is beyond falls away.
  draw(12, 8, 9);
  draw(0, 4, 8);
  assert.deepEqual(lines()[0], [[0, 4, 8, 12]]);
});
test('a line drawn along the piece from the other mark is still joined', () => {
  const { draw, lines } = table();
  draw(12, 8, 9, 13);
  assert.deepEqual(lines()[0], [[12, 8, 9, 13]]);
  draw(0, 1, 2, 6);
  draw(12, 8, 4);
  draw(0, 4, 8);
  assert.deepEqual(lines()[0], [[0, 4, 8, 12]]);
});
test('pulled back to its mark, a piece is gone and the other stays', () => {
  const { draw, lines } = table();
  draw(12, 8);
  draw(0, 1);
  draw(0);
  assert.deepEqual(lines()[0], [[12, 8]]);
});
test('a line that crosses its own other piece cuts it', () => {
  const { draw, lines } = table();
  draw(12, 8, 4);
  draw(0, 4, 8, 9);
  assert.deepEqual(lines()[0], [[0, 4, 8, 9]]);
  draw(12, 13);
  draw(0, 4, 8, 12);
  assert.deepEqual(lines()[0], [[0, 4, 8, 12]], 'the twin itself takes the whole line');
});
test('a finished line drawn anew is replaced', () => {
  const { draw, lines } = table();
  draw(0, 4, 8, 12);
  draw(0, 1);
  assert.deepEqual(lines()[0], [[0, 1]]);
});

test('crossing cuts: a finished line leaves a piece at each mark, a loose one its beginning', () => {
  const { one, draw, lines } = table();
  draw(3, 7, 11, 15);
  draw(5, 6, 7);
  assert.deepEqual(lines()[1], [[15, 11]], 'a mark alone is no piece');
  assert.ok(one.notes.some(({ kind, data }: any) => kind === 'capture' && data.pairs[0] === 1));
  draw(0, 1, 2, 6);
  assert.deepEqual(lines()[2], [], 'cut beside its mark, nothing is left of it');
  draw(0, 1, 2);
  draw(3, 2);
  assert.deepEqual(lines()[0], [[0, 1]]);
});

test('clear takes one line, wipe takes them all, and nothing is refused', () => {
  const { act, draw, lines } = table();
  refused(act({ do: 'clear', pair: 0 }), 'empty');
  refused(act({ do: 'clear', pair: 7 }), 'pair');
  refused(act({ do: 'wipe' }), 'empty');
  refused(act({ do: 'fly' } as never), 'action');
  draw(0, 1);
  draw(3, 2);
  act({ do: 'clear', pair: 0 });
  assert.deepEqual(lines(), [[], [[3, 2]], []]);
  act({ do: 'wipe' });
  assert.deepEqual(lines(), [[], [], []]);
});

// ---------- the ends ----------

test('every pair joined is not enough while a cell is empty', () => {
  const { one, draw } = table();
  draw(0, 4, 8, 12);
  draw(3, 7, 11, 15);
  draw(5, 6, 10);
  assert.equal(one.over, null);
  const view = one.view(0) as { board: Sheet };
  assert.equal(view.board.empty, 5);
  assert.ok(!('answer' in view.board), 'the answer stays out of sight');
  draw(5, 9, 10);
  assert.equal(one.over, null);
});
test('where cells may stay empty it is', () => {
  const { one, draw } = table({ fill: false });
  draw(0, 4, 8, 12);
  draw(3, 7, 11, 15);
  assert.equal(one.over, null);
  draw(5, 6, 10);
  assert.deepEqual(one.over, { winners: [0], reason: 'Solved' });
});

test('hints put wrong lines right, one at a time, to the end', () => {
  for (const seed of [1, 2, 3]) {
    const one = start(game, { board: '8', level: 'hard', fill: true, way: 'race' }, { seats: 1, seed });
    const board = one.state.boards[0] as Board;
    const { near } = gridOf(8);
    // A line that goes the wrong way first.
    const [a] = board.ends[0];
    const astray = near(a).find((at) => at !== board.answer[0][1] && !board.ends.flat().includes(at));
    if (astray !== undefined) game.play(one.state, 0, { do: 'draw', path: [a, astray] }, one.ctx());
    let hints = 0;
    while (!one.over) {
      const hint = game.bot(one.view(0) as never, { seat: 0, level: 3, options: {} as never, moves: null, rng: luck(1) }) as Action;
      assert.equal(game.play(one.state, 0, { ...hint, hint: true } as Action, one.ctx()), undefined);
      assert.ok(++hints <= board.ends.length);
    }
    assert.equal((one.state.boards[0] as Board).hints, hints);
  }
});

test('in a race the first to finish wins, and nobody sees the lines of another', () => {
  const { one, act } = table({ fill: false }, 2);
  act({ do: 'draw', path: [0, 4, 8, 12] }, 0);
  for (const path of [[0, 4, 8, 12], [3, 7, 11, 15]]) act({ do: 'draw', path }, 1);
  const seen = one.view(0) as any;
  assert.deepEqual(seen.board.lines[1], []);
  assert.deepEqual(seen.progress.map((each: any) => each.done), [1, 2]);
  assert.equal(game.say(one.state, 1, { do: 'draw', path: [3, 7] }), '', 'nobody reads which line another draws');
  act({ do: 'draw', path: [5, 6, 10] }, 1);
  assert.deepEqual(one.over, { winners: [1], reason: 'Solved' });
});
test('computer players race at the pace of their level, and two of one level not in step', () => {
  /** A race of computer players, by the clock: when each seat plays its lines, and who wins. */
  const race = (levels: number[], seed: number) => {
    const one = start(game, { board: '8', level: 'medium', fill: true, way: 'race' }, { seats: levels.length, seed });
    const next = levels.map((level, seat) => game.pace!(one.state, seat, level));
    while (!one.over) {
      const seat = next.indexOf(Math.min(...next));
      const move = game.bot(one.view(seat) as never, { seat, level: levels[seat] as 1, options: {} as never, moves: null, rng: luck(1) }) as Action;
      assert.equal(game.play(one.state, seat, move, one.ctx()), undefined);
      next[seat] += game.pace!(one.state, seat, levels[seat]);
    }
    return { winners: one.over.winners, next, time: Math.max(...one.over.winners.map((seat) => next[seat])) };
  };
  for (let seed = 1; seed <= 10; seed++) {
    assert.deepEqual(race([2, 3], seed).winners, [1]);
    assert.deepEqual(race([2, 1], seed).winners, [0]);
    const { next } = race([2, 2, 2], seed);
    assert.equal(new Set(next).size, 3, String(next));
  }
  const alone = race([1, 1], 1).time;
  assert.ok(alone > 120_000, `an easy one leaves a beginner two minutes for 8 × 8, not ${alone} ms`);
});
test('together, all draw on one board and all win', () => {
  const { one, act } = table({ fill: false }, 3, { way: 'together' });
  act({ do: 'draw', path: [0, 4, 8, 12] }, 0);
  act({ do: 'draw', path: [3, 7, 11, 15] }, 1);
  assert.equal(game.say(one.state, 1, { do: 'draw', path: [3, 7] }), 'line 2');
  act({ do: 'draw', path: [5, 6, 10] }, 2);
  assert.deepEqual(one.over, { winners: [0, 1, 2], reason: 'Solved' });
});

test('the puzzle of the day is the same for everyone, and a move can be taken back alone', () => {
  const days = [1, 2].map((who) => {
    const one = new TestTable(game);
    const said = one.send(who, 'open', { name: 'Puzzle of the day', options: { board: '9' }, clock: null, seats: 1, bots: 0, day: '2027-03-01' });
    assert.ok(said.ok, JSON.stringify(said));
    return one;
  });
  const [mine, yours] = days.map((one, n) => (one.view(n + 1).game as { board: Sheet }).board);
  assert.deepEqual(mine.ends, yours.ends);
  const { board } = days[0].view(1).game as { board: Sheet };
  const hint = game.bot({ board } as never, { seat: 0, level: 3, options: {} as never, moves: null, rng: luck(1) });
  assert.ok(days[0].send(1, 'move', { move: hint }).ok);
  assert.ok(days[0].send(1, 'undo', {}).ok);
  assert.ok((days[0].view(1).game as { board: Sheet }).board.lines.every((pieces) => !pieces.length));
});
