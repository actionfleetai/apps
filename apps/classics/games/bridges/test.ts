import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { HARD, type Level } from '../../kit/engines/grids/rules.ts';
import { apart, seaOf, solve, step } from './logic.ts';
import { make } from './make.ts';
import { game, type Action, type Board, type Chart } from './rules.ts';

const luck = (seed: number): Rng => rngOver(seeded(seed, 2, 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Chart }, rng: Rng, seat: number): Action {
  const link = rng.below(board.links.length);
  if (rng.chance(1, 5)) return rng.pick<Action>([{ do: 'bridge', link, count: rng.below(3) }, { do: 'bridge', link, count: 1 }, { do: 'check' }, { do: 'back' }, ...(rng.chance(1, 20) ? [{ do: 'clear' } as const] : [])]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 900, think: 250 });

/** A second solver that knows nothing of logic.ts: it tries every number on every link, and counts the answers up to two. */
function answers(cols: number, cells: number[], needs: number[]): number {
  const at = new Map(cells.map((cell, island) => [cell, island]));
  const links: { ends: [number, number]; water: number[] }[] = [];
  cells.forEach((cell, a) => {
    for (const way of [1, cols]) {
      const water: number[] = [];
      for (let next = cell + way; way === 1 ? next % cols !== 0 : next <= cells.at(-1)!; next += way) {
        if (at.has(next)) {
          links.push({ ends: [a, at.get(next)!], water });
          break;
        }
        water.push(next);
      }
    }
  });
  const left = [...needs];
  /** How many more bridges the links not tried yet could bring to each island. */
  const room = needs.map((_, island) => 2 * links.filter(({ ends }) => ends.includes(island)).length);
  const taken = new Set<number>();
  const group = cells.map((_, island) => island);
  const root = (island: number): number => (group[island] === island ? island : root(group[island]!));
  let found = 0;
  const go = (n: number, groups: number): void => {
    if (found > 1) return;
    if (n === links.length) {
      if (groups === 1) found++;
      return;
    }
    const { ends: [a, b], water } = links[n]!;
    room[a]! -= 2;
    room[b]! -= 2;
    for (let count = 0; count <= 2; count++) {
      if (count && water.some((cell) => taken.has(cell))) break;
      if (left[a]! < count || left[b]! < count) break;
      if (left[a]! - count > room[a]! || left[b]! - count > room[b]!) continue;
      left[a]! -= count;
      left[b]! -= count;
      const [one, other] = [root(a), root(b)];
      const joins = count > 0 && one !== other;
      if (joins) group[one] = other;
      if (count) for (const cell of water) taken.add(cell);
      go(n + 1, groups - Number(joins));
      if (count) for (const cell of water) taken.delete(cell);
      if (joins) group[one] = one;
      left[a]! += count;
      left[b]! += count;
    }
    room[a]! += 2;
    room[b]! += 2;
  };
  go(0, cells.length);
  return found;
}

test('the second solver counts right', () => {
  // 1 1 alone; four corners of a square with 2 each: two answers without the last rule, one ring with it.
  assert.equal(answers(3, [0, 2], [1, 1]), 1);
  assert.equal(answers(3, [0, 2, 6, 8], [2, 2, 2, 2]), 1);
  assert.equal(answers(3, [0, 2, 6, 8], [1, 1, 1, 1]), 0);
  assert.equal(answers(3, [0, 2, 6, 8], [3, 3, 3, 3]), 2);
  assert.equal(answers(3, [0, 2], [3, 3]), 0);
});

const SIZES = [{ cols: 7, rows: 7, islands: 14 }, { cols: 9, rows: 9, islands: 24 }, { cols: 7, rows: 10, islands: 21 }, { cols: 13, rows: 13, islands: 46 }];
for (const size of SIZES) {
  test(`${size.cols} × ${size.rows}: one answer, islands apart, as hard as asked, and made in time`, () => {
    for (const level of ['easy', 'medium', 'hard'] as const satisfies readonly Level[]) {
      for (let seed = 1; seed <= (FULL ? 60 : 8); seed++) {
        const from = process.cpuUsage().user;
        const { cells, needs, answer } = make(size, level, luck(seed));
        const ms = (process.cpuUsage().user - from) / 1000;
        assert.ok(ms < 400, `${level}, seed ${seed}: made in ${ms} ms`);
        assert.equal(cells.length, size.islands);
        for (const cell of cells) assert.ok(!(cell % size.cols < size.cols - 1 && cells.includes(cell + 1)) && !cells.includes(cell + size.cols), 'two islands touch');
        const sea = seaOf(size.cols, cells, needs);
        assert.ok(needs.every((need) => need >= 1 && need <= 8));
        const solved = solve(sea, HARD[level]);
        assert.deepEqual(solved.lo, answer);
        assert.deepEqual(solved.open, []);
        assert.equal(answers(size.cols, cells, needs), 1, `${level}, seed ${seed}`);
        // It is no easier than it says.
        if (level !== 'easy') assert.ok(solve(sea, (HARD[level] - 1) as 1).open.length > 0, `${level}, seed ${seed}: too easy`);
      }
    }
  });
}

test('every step of a hint is right, and says why', () => {
  const rules = new Set<string>();
  for (let seed = 1; seed <= (FULL ? 60 : 12); seed++) {
    const { cells, needs, answer } = make(SIZES[1]!, 'hard', luck(seed));
    const sea = seaOf(9, cells, needs);
    const counts = answer.map(() => 0);
    for (let found = step(sea, counts); found; found = step(sea, counts)) {
      assert.ok(found.count > counts[found.link]! && found.count <= answer[found.link]!);
      assert.ok(found.islands.length > 0);
      rules.add(found.rule);
      counts[found.link] = found.count;
    }
    assert.deepEqual(counts, answer);
  }
  assert.ok(rules.has('count') && rules.has('trial'));
});

test('the only way out, and a group that closes too soon', () => {
  // 1 . 2 . 1 in a row: the two ends would be cut off if they had only each other.
  const row = seaOf(5, [0, 2, 4], [1, 2, 1]);
  assert.deepEqual(solve(row, 1).lo, [1, 1]);
  // A square of twos, 3 × 3: counting leaves it open; two bridges side by side would cut a pair off.
  const ring = seaOf(3, [0, 2, 6, 8], [2, 2, 2, 2]);
  assert.equal(solve(ring, 1).open.length, 4);
  const solved = solve(ring, 2);
  assert.deepEqual(solved.lo, [1, 1, 1, 1]);
  assert.ok(solved.used.apart > 0);
});

// ---------- by hand ----------

/** A sea drawn as text, with nothing built. */
function draw(at: Trial<any, Action>, lines: string[], answer: number[]): Board {
  const board = at.state.boards[0] as Board;
  const cols = lines[0]!.length;
  const cells = [...lines.join('')].flatMap((sign, cell) => (sign === '.' ? [] : [cell]));
  const needs = cells.map((cell) => Number(lines.join('')[cell]));
  Object.assign(board, { cols, rows: lines.length, cells, needs, answer, counts: answer.map(() => 0), found: [], past: [] });
  return board;
}
const links = (at: Trial<any, Action>) => (at.view(0).board as Chart).links;
/** The link between two islands. */
const link = (at: Trial<any, Action>, a: number, b: number) => links(at).findIndex((one) => one.a === a && one.b === b);
const build = (at: Trial<any, Action>, a: number, b: number, count: number): Action => ({ do: 'bridge', link: link(at, a, b), count });

test('bridges do not cross, not go past an island, and are two at most', () => {
  const at = start(game, {}, { seats: 1 });
  //   0
  // 1 . 2
  //   3
  draw(at, ['.1.', '1.1', '.1.'], [1, 0]);
  assert.equal(links(at).length, 2);
  at.play(build(at, 0, 3, 1));
  assert.deepEqual(at.view(0).board.crossed, [link(at, 1, 2)]);
  assert.equal(at.refused(build(at, 1, 2, 1)), 'Bridges cannot cross.');
  at.play(build(at, 0, 3, 2));
  at.refused({ do: 'bridge', link: link(at, 0, 3), count: 3 });
  at.refused({ do: 'bridge', link: link(at, 0, 3), count: 2 });
  at.refused({ do: 'bridge', link: 7, count: 1 });
  at.refused({ do: 'bridge', link: 0.5, count: 1 });
  at.play(build(at, 0, 3, 0));
  at.play(build(at, 1, 2, 1));
  // 1 . 2 . 1: the ends do not see each other.
  draw(at, ['1.2.1'], [1, 1]);
  assert.deepEqual(links(at).map(({ a, b }) => [a, b]), [[0, 1], [1, 2]]);
});

test('full, too many, cut off, and solved only when all is joined', () => {
  const at = start(game, {}, { seats: 1 });
  draw(at, ['2.2', '...', '2.2'], [1, 1, 1, 1]);
  at.notes.length = 0;
  at.play(build(at, 0, 1, 2));
  assert.deepEqual(at.notes.map((note) => note.kind), ['place', 'full']);
  assert.deepEqual(at.view(0).board.apart, [[0, 1]]);
  at.play(build(at, 2, 3, 2));
  assert.equal(at.view(0).progress[0].done, 4);
  assert.equal(at.view(0).board.apart.length, 2);
  assert.equal(at.over, null, 'every number is right, and still it is not one sea');
  at.notes.length = 0;
  at.play(build(at, 0, 2, 1));
  assert.deepEqual(at.view(0).board.has, [3, 2, 3, 2]);
  assert.deepEqual(at.notes.map((note) => note.kind), ['place', 'wrong']);
  assert.deepEqual(at.view(0).board.apart, []);
  at.play(build(at, 0, 1, 1)).play(build(at, 2, 3, 1));
  assert.equal(at.view(0).board.answer, null);
  at.play(build(at, 1, 3, 1));
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  assert.deepEqual(at.view(0).board.answer, [1, 1, 1, 1]);
});

test('check marks what is not in the answer, and only where there is one', () => {
  const at = start(game, {}, { seats: 1 });
  draw(at, ['2.2', '...', '2.2'], [1, 1, 1, 1]);
  at.play(build(at, 0, 1, 1)).play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, []);
  assert.equal(at.notes.at(-1)!.kind, 'right');
  at.play(build(at, 0, 1, 2));
  assert.deepEqual(at.view(0).board.wrong, []);
  at.play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [link(at, 0, 1)]);
  const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Action & { do: 'bridge' };
  assert.deepEqual([hint.link, hint.count, hint.why!.rule], [link(at, 0, 1), 1, 'wrong']);
  at.play(hint);
  assert.deepEqual(at.view(0).board.wrong, []);
  start(game, { check: false }, { seats: 1 }).refused({ do: 'check' });
});

test('taking back, and starting over', () => {
  const at = start(game, {}, { seats: 1 });
  draw(at, ['2.2', '...', '2.2'], [1, 1, 1, 1]);
  at.refused({ do: 'back' });
  at.refused({ do: 'clear' });
  at.play(build(at, 0, 1, 1)).play(build(at, 0, 1, 2)).play(build(at, 0, 2, 1)).play({ do: 'clear' });
  assert.deepEqual(at.view(0).board.has, [0, 0, 0, 0]);
  at.play({ do: 'back' });
  assert.deepEqual(at.view(0).board.has, [3, 2, 1, 0]);
  at.play({ do: 'back' }).play({ do: 'back' });
  assert.deepEqual(at.view(0).board.has, [1, 1, 0, 0]);
  at.play({ do: 'back' });
  assert.deepEqual(at.view(0).board.back, []);
});

test('together: each takes back only their own, and never through a bridge of another', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  draw(at, ['.1.', '1.1', '.1.'], [1, 0]);
  at.play(build(at, 0, 3, 1), 0);
  at.refused({ do: 'back' }, 1);
  at.play(build(at, 0, 3, 0), 0).play(build(at, 1, 2, 1), 1);
  // Nothing of the first player's can come back while that bridge lies there, so the page offers it to one only.
  at.refused({ do: 'back' }, 0);
  assert.deepEqual(at.view(0).board.back, [1]);
  at.play({ do: 'back' }, 1);
  at.play({ do: 'back' }, 0);
  assert.deepEqual(at.view(1).board.has, [1, 0, 0, 1]);
  assert.deepEqual(at.view(0).board.back, [0]);
  // What someone else did to the same bridge stays.
  at.play(build(at, 0, 3, 2), 1).refused({ do: 'back' }, 0);
  assert.deepEqual(at.view(0).board.back, [1]);
  assert.deepEqual(at.view(1).board.has, [2, 0, 0, 2]);
});

test('together: solved for both', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  draw(at, ['1.2', '...', '..1'], [1, 1]);
  at.play(build(at, 0, 1, 1), 1).play(build(at, 1, 2, 1), 0);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
});

test('a race: the first to finish wins, and nobody sees the bridges of another', () => {
  const at = start(game, {}, { seats: 2 });
  assert.deepEqual(at.state.boards[0].cells, at.state.boards[1].cells);
  const play = (seat: number) => at.play(game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!, seat);
  play(0);
  assert.ok(at.view(1).board.counts.every((count: number) => count === 0));
  assert.ok(at.notes.every((note) => note.only?.join() === '0'));
  assert.equal(game.say(at.state, 0, { do: 'check' }), '');
  while (!at.over) play(1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
  assert.ok(at.view(0).board.answer);
});

test('a hint never leads astray, whatever was built before', () => {
  for (let seed = 1; seed <= (FULL ? 40 : 6); seed++) {
    const at = start(game, { level: 'hard' }, { seats: 1, seed });
    const rng = luck(seed);
    for (let n = 0; n < 25; n++) {
      const move: Action = { do: 'bridge', link: rng.below(links(at).length), count: 1 + rng.below(2) };
      if (!at.view(0).board.crossed.includes(move.link) && at.view(0).board.counts[move.link] !== move.count) at.play(move);
      if (at.over) break;
    }
    for (let n = 0; !at.over; n++) {
      assert.ok(n < 120);
      at.play(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng })!);
    }
  }
});

test('the list of moves names the islands', () => {
  const at = start(game, {}, { seats: 1 });
  draw(at, ['1.2', '...', '..1'], [1, 1]);
  assert.equal(game.say(at.state, 0, build(at, 0, 1, 2)), '1 to 2: two bridges');
  assert.equal(game.say(at.state, 0, build(at, 1, 2, 0)), '2 to 1: cleared');
});

test('every size comes at every level', () => {
  for (const size of game.options.size.choices) for (const level of game.options.level.choices) start(game, { size: size.value, level: level.value }, { seats: 1 });
});

test('the puzzle of the day has no check', () => {
  const table = new TestTable(game);
  assert.equal(table.send(1, 'open', { day: '2027-01-02' }).ok, false);
  table.must(1, 'open', { day: '2027-01-02', options: game.daily!.options });
  assert.equal(table.view(1).game.board.check, false);
});

test('a group that is full and alone is told from the whole sea', () => {
  const sea = seaOf(3, [0, 2, 6, 8], [2, 2, 2, 2]);
  assert.deepEqual(apart(sea, [0, 0, 0, 0]), []);
  assert.deepEqual(apart(sea, [1, 1, 1, 1]), []);
});
