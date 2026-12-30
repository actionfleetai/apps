import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { BANK } from './bank.ts';
import { breaks, crosses, CROSS, LINE, plotOf, show, solve, type Mark, type Plot, type Rank, type Rule } from './logic.ts';
import { make, shapeOf, type Size } from './make.ts';
import { game, type Action, type Board, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const edge = rng.below(board.marks.length);
  if (rng.chance(1, 6)) {
    return rng.pick<Action>([
      { do: 'draw', edges: [edge], mark: rng.below(3) as Mark }, { do: 'draw', edges: [edge, (edge + 1) % board.marks.length], mark: LINE },
      { do: 'fill' }, { do: 'check' }, { do: 'back' },
    ]);
  }
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 1500, think: 250 });

// ---------- the puzzles ----------

/**
 * The second solver: it knows nothing of logic.ts. It goes from post to post,
 * tries every way through each, and keeps for every column which loose end
 * belongs to which. Counts loops, up to two.
 */
function answers(clues: readonly number[], cols: number, rows: number): number {
  type State = { down: number[]; left: number; over: number[]; shut: boolean };
  let now = new Map<string, [State, number]>([['', [{ down: Array(cols + 1).fill(0), left: 0, over: Array(cols).fill(0), shut: false }, 1]]]);
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= cols; x++) {
      const next = new Map<string, [State, number]>();
      for (const [state, ways] of now.values()) {
        const up = state.down[x]!;
        const { left } = state;
        for (const [right, below] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
          const met = (up ? 1 : 0) + (left ? 1 : 0) + right + below;
          if ((met !== 0 && met !== 2) || (right && x === cols) || (below && y === rows) || (state.shut && met)) continue;
          if (y > 0 && x < cols) {
            const clue = clues[(y - 1) * cols + x]!;
            if (clue >= 0 && state.over[x]! + (up ? 1 : 0) + (state.down[x + 1] ? 1 : 0) + right !== clue) continue;
          }
          let down = [...state.down];
          let { shut } = state;
          let on = 0;
          down[x] = 0;
          if (up && left) {
            if (up === left) {
              if (down.some(Boolean)) continue;
              shut = true;
            } else down = down.map((one) => (one === up ? left : one));
          } else if (right && below) {
            on = 90;
            down[x] = 90;
          } else if (below) down[x] = up || left;
          else if (right) on = up || left;
          const over = [...state.over];
          if (x < cols) over[x] = right;
          // Loose ends are named in the order they come, so that what is the same looks the same.
          const names = new Map<number, number>([[0, 0]]);
          const named = [...down, on].map((one) => names.get(one) ?? (names.set(one, names.size), names.size - 1));
          const key = `${named}|${over}|${shut}`;
          const same = next.get(key);
          if (same) same[1] = Math.min(2, same[1] + ways);
          else next.set(key, [{ down: named.slice(0, -1), left: named.at(-1)!, over, shut }, ways]);
        }
      }
      now = next;
    }
  }
  let sum = 0;
  for (const [state, ways] of now.values()) if (state.shut) sum += ways;
  return Math.min(2, sum);
}
/** Whether these lines are one loop, by walking round it. */
function oneLoop(plot: Plot, lines: readonly number[]): boolean {
  const first = lines.indexOf(LINE);
  let edge = first;
  let post = plot.ends[first]![1];
  let length = 0;
  do {
    length++;
    const on = plot.ways[post]!.filter((one) => one >= 0 && one !== edge && lines[one] === LINE);
    if (on.length !== 1) return false;
    edge = on[0]!;
    post = plot.ends[edge]!.find((one) => one !== post)!;
  } while (edge !== first);
  return length === lines.filter((mark) => mark === LINE).length;
}

test('the second solver counts loops', () => {
  assert.equal(answers([-1], 1, 1), 1);
  assert.equal(answers([3], 1, 1), 0);
  // Two cells: round either, or round both.
  assert.equal(answers([-1, -1], 2, 1), 2);
  assert.equal(answers([4, -1], 2, 1), 1);
  assert.equal(answers([3, 3], 2, 1), 1);
});

const SIZES: Size[] = ['5x5', '7x7', '7x10', '10x10'];
for (const size of SIZES) {
  test(`${size}: every puzzle has one answer, one loop, and numbers that lie evenly`, () => {
    const [cols, rows] = shapeOf(size);
    const plot = plotOf(cols, rows);
    for (const [n, level] of (['easy', 'medium', 'hard'] as const).entries()) {
      for (let seed = 0; seed < (FULL ? 40 : 4); seed++) {
        const { clues, lines } = make(size, level, luck(seed, n));
        assert.equal(answers(clues, cols, rows), 1, `${level} ${seed}: ${clues}`);
        assert.ok(oneLoop(plot, lines));
        clues.forEach((clue, cell) => clue >= 0 && assert.equal(plot.sides[cell]!.filter((edge) => lines[edge] === LINE).length, clue));
        clues.forEach((clue, cell) => assert.equal(clue < 0, clues[plot.cells - 1 - cell]! < 0));
        const found = solve(plot, clues, [1, 2, 4][n] as Rank);
        assert.ok(found.solved, `${level} ${seed} needs more than its level`);
        assert.deepEqual(found.marks.map((mark) => (mark === LINE ? LINE : 0)), lines);
        if (n > 0) assert.ok(!solve(plot, clues, [1, 2][n - 1] as Rank).solved, `${level} ${seed} is too easy`);
      }
    }
  });
}
test('every stored board has one answer, and none is there twice', () => {
  for (const [size, all] of Object.entries(BANK) as [Size, string[]][]) {
    const [cols, rows] = shapeOf(size);
    assert.equal(new Set(all).size, all.length);
    for (const one of FULL ? all : all.slice(0, 3)) {
      const clues = [...one].map((sign) => (sign === '.' ? -1 : Number(sign)));
      assert.equal(clues.length, cols * rows);
      assert.equal(answers(clues, cols, rows), 1);
      assert.ok(solve(plotOf(cols, rows), clues, 4).solved);
    }
  }
});
test('a puzzle is made in time', () => {
  for (const size of SIZES) {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const from = process.cpuUsage();
      for (let seed = 0; seed < 5; seed++) make(size, level, luck(seed, 77));
      const { user, system } = process.cpuUsage(from);
      assert.ok((user + system) / 5000 < 250, `${size} ${level}: ${Math.round((user + system) / 5000)} ms`);
    }
  }
});

// ---------- the reasoning ----------

/** A small garden drawn with signs: `3 . 2` for the numbers; edges by cell and side. */
const garden = (...lines: string[]) => {
  const grid = lines.map((line) => line.split(' '));
  const plot = plotOf(grid[0]!.length, grid.length);
  const clues = grid.flat().map((sign) => (sign === '.' ? -1 : Number(sign)));
  const side = (col: number, row: number, which: 'top' | 'right' | 'bottom' | 'left') => plot.sides[row * plot.cols + col]![['top', 'right', 'bottom', 'left'].indexOf(which)]!;
  const marks = (...some: [number, Mark][]) => {
    const all = Array<number>(plot.edges).fill(0);
    for (const [edge, mark] of some) all[edge] = mark;
    return all;
  };
  return { plot, clues, side, marks };
};
test('hints: a number that needs every side left, and a line with one way on', () => {
  const three = garden('. . .', '. 3 .', '. . .');
  const need = show(three.plot, three.clues, three.marks([three.side(1, 1, 'top'), CROSS]))!;
  assert.deepEqual([need.rule, need.mark, need.cells], ['need', LINE, [4]]);
  const empty = garden('. .', '. .');
  // A line that comes to a corner of the board turns there.
  const on = show(empty.plot, empty.clues, empty.marks([empty.side(0, 0, 'top'), LINE]))!;
  assert.deepEqual([on.rule, on.edge, on.mark, on.posts], ['on', empty.side(0, 0, 'left'), LINE, [0]]);
});
test('hints: a line that would shut the loop too early gets a cross', () => {
  const at = garden('. . . .', '. . . 2', '. . . .', '. 2 . .');
  // Three sides of the cell in the middle.
  const marks = at.marks([at.side(1, 1, 'left'), LINE], [at.side(1, 1, 'top'), LINE], [at.side(1, 1, 'right'), LINE]);
  const found = show(at.plot, at.clues, marks)!;
  assert.deepEqual([found.rule, found.edge, found.mark], ['loop', at.side(1, 1, 'bottom'), CROSS]);
});
test('hints: a 3 in a corner, and two 3s side by side', () => {
  const corner = garden('3 . .', '. . .', '. . .');
  const first = show(corner.plot, corner.clues, corner.marks())!;
  assert.equal(first.rule, 'corner');
  assert.ok([corner.side(0, 0, 'top'), corner.side(0, 0, 'left')].includes(first.edge) && first.mark === LINE);
  const pair = garden('. . . .', '. 3 3 .', '. . . .', '. . . 1');
  const next = show(pair.plot, pair.clues, pair.marks())!;
  assert.equal(next.rule, 'threes');
  assert.ok([pair.side(1, 1, 'left'), pair.side(1, 1, 'right'), pair.side(2, 1, 'right')].includes(next.edge) && next.mark === LINE);
});
test('hints lead to the end, are never wrong, and name what they mean', () => {
  const used = new Set<Rule>();
  for (const [size, level] of [['5x5', 'easy'], ['7x7', 'medium'], ['7x7', 'hard'], ['7x10', 'hard']] as const) {
    for (let seed = 0; seed < (FULL ? 20 : 3); seed++) {
      const { clues, lines } = make(size, level, luck(seed, 5));
      const plot = plotOf(...shapeOf(size));
      const marks = lines.map(() => 0);
      for (let n = 0; marks.some((mark, edge) => (mark === LINE) !== (lines[edge] === LINE)); n++) {
        const found = show(plot, clues, marks);
        assert.ok(found, `${size} ${level} ${seed}: nothing is found after ${n}`);
        assert.equal(marks[found.edge], 0);
        assert.equal(found.mark === LINE, lines[found.edge] === LINE, `${found.rule} is wrong`);
        if (['need', 'threes', 'corner'].includes(found.rule)) assert.ok(found.cells.length, found.rule);
        if (found.rule === 'chain') assert.ok(found.cells.length || found.posts.length);
        if (['on', 'loop'].includes(found.rule)) assert.ok(found.posts.length, found.rule);
        used.add(found.rule);
        marks[found.edge] = found.mark;
      }
    }
  }
  for (const rule of ['need', 'on', 'loop', 'threes', 'corner', 'chain', 'ahead'] as Rule[]) assert.ok(used.has(rule), `${rule} was never needed`);
});
test('plain crosses: round a finished number, at a post with two lines, in a dead end', () => {
  const at = garden('0 . .', '. . .', '. . 1');
  // The 0 gives four, and at its top left nothing is left; its other corners at the rim are dead ends then.
  const first = crosses(at.plot, at.clues, at.marks());
  assert.deepEqual([...first].sort((a, b) => a - b), [at.side(0, 0, 'top'), at.side(0, 0, 'right'), at.side(0, 0, 'bottom'), at.side(0, 0, 'left'), at.side(1, 0, 'top'), at.side(0, 1, 'left')].sort((a, b) => a - b));
  const two = at.marks([at.side(1, 1, 'top'), LINE], [at.side(1, 1, 'right'), LINE]);
  const then = crosses(at.plot, at.clues, two);
  assert.ok(then.includes(at.side(2, 0, 'left')) && then.includes(at.side(2, 1, 'top')));
});
test('what breaks a rule shows: too many lines, a split, a loop shut too early', () => {
  const at = garden('1 . .', '. . .', '. . 2');
  const round = (col: number, row: number) => (['top', 'right', 'bottom', 'left'] as const).map((which): [number, Mark] => [at.side(col, row, which), LINE]);
  const many = breaks(at.plot, at.clues, at.marks([at.side(0, 0, 'top'), LINE], [at.side(0, 0, 'left'), LINE]));
  assert.deepEqual(many, { cells: [0], posts: [], loops: [] });
  const shut = breaks(at.plot, at.clues, at.marks(...round(1, 1)));
  assert.deepEqual([shut.cells, shut.posts, shut.loops.length], [[], [], 4]);
  const split = breaks(at.plot, at.clues, at.marks(...round(1, 1), [at.side(1, 0, 'right'), LINE]));
  assert.deepEqual([split.posts.length, split.loops], [1, []]);
});

// ---------- playing ----------

type Table = { boards: Board[] };
const alone = (options: Record<string, string> = {}) => start(game, options, { seats: 1 });
const linesOf = (board: Board) => board.answer.flatMap((mark, edge) => (mark === LINE ? [edge] : []));
const emptyOf = (board: Board) => board.answer.flatMap((mark, edge) => (mark === LINE ? [] : [edge]));

test('the loop solves it, with crosses or without, drawn in one go or bit by bit', () => {
  const at = alone({ size: '5x5' });
  const board = () => (at.state as Table).boards[0]!;
  const all = linesOf(board());
  at.play({ do: 'draw', edges: all.slice(1), mark: LINE });
  assert.equal(at.over, null);
  at.play({ do: 'draw', edges: [emptyOf(board())[0]!], mark: CROSS });
  at.play({ do: 'draw', edges: [all[0]!], mark: LINE });
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  assert.deepEqual(at.view(0).board.broken, { cells: [], posts: [], loops: [] });
  assert.deepEqual(at.view(0).board.answer, board().answer);
});
test('one line too many is not a solution', () => {
  const at = alone({ size: '5x5' });
  const board = (at.state as Table).boards[0]!;
  const extra = emptyOf(board)[0]!;
  at.play({ do: 'draw', edges: [...linesOf(board), extra], mark: LINE });
  assert.equal(at.over, null);
  at.play({ do: 'draw', edges: [extra], mark: 0 });
  assert.equal(at.over!.reason, 'Solved');
});
test('the answer is not in the view before it is over', () => {
  const at = alone({ mistakes: 'show' });
  assert.equal(at.view(0).board.answer, null);
  assert.equal(at.view(null).board.answer, null);
});
test('a number fades when it has its lines, and a 0 when it is crossed off', () => {
  const at = alone({ level: 'easy' });
  const board = (at.state as Table).boards[0]!;
  const plot = plotOf(7, 7);
  const cell = board.clues.findIndex((clue) => clue > 0);
  assert.ok(!at.view(0).board.met.includes(cell));
  at.play({ do: 'draw', edges: plot.sides[cell]!.filter((edge) => board.answer[edge]), mark: LINE });
  assert.ok(at.view(0).board.met.includes(cell));
  board.clues[plot.cells - 1] = 0;
  assert.ok(!at.view(0).board.met.includes(plot.cells - 1));
  at.play({ do: 'draw', edges: plot.sides[plot.cells - 1]!, mark: CROSS });
  assert.ok(at.view(0).board.met.includes(plot.cells - 1));
});
test('when asked: a mistake shows after a check, and until it is changed', () => {
  const at = alone({ mistakes: 'ask' });
  const board = (at.state as Table).boards[0]!;
  const [bad] = emptyOf(board);
  const [good] = linesOf(board);
  at.play({ do: 'draw', edges: [good!], mark: LINE }).play({ do: 'check' });
  assert.equal(at.notes.at(-1)!.kind, 'right');
  at.play({ do: 'draw', edges: [bad!], mark: LINE });
  assert.deepEqual(at.view(0).board.wrong, []);
  at.play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [bad]);
  assert.deepEqual(at.game.bot(at.view(0), { seat: 0, level: 3, options: {} as never, moves: null, rng: luck() }), { do: 'draw', edges: [bad], mark: 0, why: { rule: 'wrong', cells: [], posts: [] } });
  at.play({ do: 'draw', edges: [bad!], mark: CROSS });
  assert.deepEqual(at.view(0).board.wrong, []);
  // A cross on a line of the answer is a mistake too.
  at.play({ do: 'draw', edges: [good!], mark: CROSS }).play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [good]);
});
test('shown at once: what is right stays, and what is wrong is marked', () => {
  const at = alone({ mistakes: 'show' });
  const board = (at.state as Table).boards[0]!;
  const [bad] = emptyOf(board);
  const [good, other] = linesOf(board);
  at.play({ do: 'draw', edges: [good!], mark: LINE });
  assert.match(at.refused({ do: 'draw', edges: [good!], mark: 0 }), /line is right/);
  at.play({ do: 'draw', edges: [good!, other!, bad!], mark: CROSS });
  assert.equal(board.marks[good!], LINE, 'a stroke goes past what is right');
  assert.deepEqual(at.view(0).board.wrong, [other]);
  assert.match(at.refused({ do: 'draw', edges: [bad!], mark: 0 }), /cross is right/);
  assert.match(at.refused({ do: 'check' }), /by themselves/);
});
test('three and out: the third mistake ends it, and taking back does not undo one', () => {
  const at = alone({ mistakes: 'three' });
  const board = (at.state as Table).boards[0]!;
  const bad = emptyOf(board);
  at.play({ do: 'draw', edges: [bad[0]!, bad[1]!], mark: LINE });
  assert.equal(board.slips, 1, 'one stroke is one mistake');
  at.play({ do: 'back' });
  assert.ok(!board.marks.some(Boolean));
  at.play({ do: 'draw', edges: [bad[0]!], mark: LINE });
  assert.equal(at.over, null);
  at.play({ do: 'draw', edges: [linesOf(board)[0]!], mark: CROSS });
  assert.deepEqual(at.over, { winners: [], reason: 'Three mistakes' });
  assert.ok(at.view(0).board.answer);
});
test('fill in puts plain crosses, all at once, and takes them back at once', () => {
  const at = alone({ level: 'easy' });
  const board = (at.state as Table).boards[0]!;
  while (!at.view(0).board.fill) at.play({ do: 'draw', edges: [linesOf(board).find((edge) => !board.marks[edge])!], mark: LINE });
  at.play({ do: 'fill' });
  const put = board.marks.flatMap((mark, edge) => (mark === CROSS ? [edge] : []));
  assert.ok(put.length && put.every((edge) => !board.answer[edge]));
  assert.ok(!at.view(0).board.fill);
  at.play({ do: 'back' });
  assert.ok(!board.marks.includes(CROSS));
  at.play({ do: 'fill' }).refused({ do: 'fill' });
});
test('strange moves are refused', () => {
  const at = alone();
  const last = plotOf(7, 7).edges;
  for (const edges of [[], [last], [-1], [1.5], [3, 3], 'x', null]) at.refused({ do: 'draw', edges, mark: LINE } as never);
  at.refused({ do: 'draw', edges: [0], mark: 3 } as never);
  at.refused({ do: 'draw', edges: [0], mark: 0 });
  at.refused({ do: 'back' });
  at.play({ do: 'draw', edges: [0], mark: LINE });
  at.refused({ do: 'draw', edges: [0], mark: LINE });
});
test('a race: the same garden for each, and the first to close the loop wins', () => {
  const at = start(game, { size: '5x5' }, { seats: 3 });
  const { boards } = at.state as Table;
  assert.deepEqual(boards[1], boards[0]);
  at.play({ do: 'draw', edges: linesOf(boards[1]!).slice(1), mark: LINE }, 1);
  assert.ok(!boards[0]!.marks.some(Boolean));
  at.play({ do: 'draw', edges: linesOf(boards[1]!).slice(0, 1), mark: LINE }, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
});
test('together: one board, and all win', () => {
  const at = start(game, { size: '5x5', way: 'together' }, { seats: 2 });
  const [board] = (at.state as Table).boards;
  at.play({ do: 'draw', edges: linesOf(board!).slice(3), mark: LINE }, 0).play({ do: 'draw', edges: linesOf(board!).slice(0, 3), mark: LINE }, 1);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
});
test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => {
    const table = new TestTable(game);
    table.must(who, 'open', { day: '2027-01-05', options: {} });
    return (table.view(who).game as { board: Sheet }).board.clues;
  });
  assert.deepEqual(boards[0], boards[1]);
});
test('the list of moves says where', () => {
  const at = alone();
  const say = (move: Action) => game.say(at.state, 0, move);
  assert.equal(say({ do: 'draw', edges: [0], mark: LINE }), 'line above row 1, column 1');
  assert.equal(say({ do: 'draw', edges: [plotOf(7, 7).edges - 1], mark: 0 }), 'cleared right of column 7, row 7');
  assert.equal(say({ do: 'draw', edges: [0, 1, 2], mark: CROSS }), '3 crosses');
});
