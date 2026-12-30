import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { BOARDS, nameOf, starts, type BoardId, type Finish, type Shape } from './boards.ts';
import { game, left, look, type Move, type Sheet } from './rules.ts';
import { solve } from './solver.ts';

testGame(game, import.meta.url, { longest: 200 });

const boards = Object.entries(BOARDS) as [BoardId, Shape][];
const allBut = (shape: Shape, hole: number) => shape.holes.map((_, at) => at !== hole);
/** A game for one. */
const alone = (options: Record<string, number | string> = {}, seed = 1) => start(game, options, { seats: 1, seed });
/** A sheet with pegs only in these holes, of a game that is under way. */
function lay(sheet: Sheet, holes: number[]): void {
  sheet.pegs = sheet.pegs.map((_, at) => (holes.includes(at) ? at : -1));
  sheet.out = [];
}
/** Plays the jumps of the best way found, to its end. */
function follow(at: ReturnType<typeof start<any, any>>, seat = 0): void {
  const sheet = at.state.boards[seat] as Sheet;
  for (const k of look(sheet).path) {
    const [from, , to] = BOARDS[sheet.board].jumps[k]!;
    at.play({ from, to }, seat);
  }
}

// ---------- the boards ----------

test('the boards have the holes they are named for', () => {
  for (const [id, shape] of boards) assert.match(shape.name, new RegExp(`, ${shape.holes.length} holes$`), id);
  assert.equal(BOARDS.english.jumps.length, 76);
  assert.equal(BOARDS.triangle.jumps.length, 36);
  assert.equal(nameOf(BOARDS.english, 16), 'd4');
});

test('from every hole the game lets it begin, the first hint knows a way to the last peg', () => {
  for (const [id, shape] of boards) {
    for (const finish of ['any', 'middle', 'start'] as Finish[]) {
      const from = starts(shape, finish);
      assert.equal(new Set(from).size, from.length);
      // All of them take a while: a few, unless asked for all.
      for (const hole of FULL ? from : [...from.slice(0, 2), ...from.slice(-1)]) {
        const { state } = alone({ board: id });
        const sheet = state.boards[0] as Sheet;
        lay(sheet, [...shape.holes.keys()].filter((at) => at !== hole));
        sheet.goal = finish === 'any' ? -1 : finish === 'middle' ? shape.middle!.at : hole;
        assert.ok(look(sheet).solved, `${id}, hole ${hole}, last peg ${finish}`);
      }
    }
  }
});

test('from a hole marked x one peg cannot be left', () => {
  // Colour the holes in three colours along the slants. A jump changes the count of pegs on every colour by one, so
  // whether two of the counts are odd or even together stays as it was: most last pegs are ruled out by that alone.
  const parity = (shape: Shape, full: boolean[]) => [1, 2].map((way) => {
    const count = [0, 0, 0];
    shape.holes.forEach(([x, y], hole) => full[hole] && count[(x + way * y) % 3]!++);
    return [(count[0]! + count[1]!) % 2, (count[1]! + count[2]!) % 2].join();
  }).join();
  for (const [id, shape] of boards) {
    for (const hole of shape.holes.keys()) {
      if (shape.open.includes(hole)) continue;
      const kind = parity(shape, allBut(shape, hole));
      if (!shape.slant && !shape.holes.some((_, last) => parity(shape, shape.holes.map((_, at) => at === last)) === kind)) continue;
      // The rest: a small board is searched to the end. On the diamond, a long search finds nothing.
      const small = shape.holes.length < 20;
      const { solved, sure } = solve(shape, allBut(shape, hole), -1, small ? 60_000 : FULL ? 6000 : 1000);
      assert.ok(!solved && (sure || !small), `${id}, hole ${hole}`);
    }
  }
});

// ---------- the rules ----------

test('a jump goes over one peg into the empty hole behind it, and takes that peg off', () => {
  const at = alone();
  const sheet = () => at.state.boards[0] as Sheet;
  assert.equal(left(sheet()), 32);
  assert.equal(at.moves().length, 4, 'only the four round the middle');
  at.refused({ from: 16, to: 4 });
  at.refused({ from: 9, to: 16 });
  at.refused({ from: 8, to: 16 });
  at.refused({ lift: 3 });
  at.refused({ stop: true });
  at.play({ from: 4, to: 16 });
  assert.equal(left(sheet()), 31);
  assert.deepEqual([sheet().pegs[4], sheet().pegs[9], sheet().pegs[16]], [-1, -1, 4]);
  assert.deepEqual(sheet().out, [9]);
  assert.deepEqual(sheet().last, [4, 9, 16]);
});

test('the triangle has six ways to jump, the square boards never jump on a slant', () => {
  const at = alone({ board: 'triangle' });
  assert.deepEqual(at.moves(), [{ from: 3, to: 0 }, { from: 5, to: 0 }]);
  const flat = alone({ board: 'square' });
  flat.refused({ from: 0, to: 14 });
});

test('one peg left solves it, alone', () => {
  const at = alone();
  follow(at);
  assert.deepEqual(at.over, { winners: [0], reason: 'Down to one peg', scores: [1] });
  assert.deepEqual(at.turn, []);
});

test('finish in the middle: a last peg elsewhere does not count', () => {
  const at = alone({ finish: 'middle' });
  const sheet = at.state.boards[0] as Sheet;
  assert.equal(sheet.goal, 16);
  lay(sheet, [1, 4]);
  at.play({ from: 1, to: 9 });
  assert.equal(at.over, null, 'it can still be taken back');
  at.play({ stop: true });
  assert.deepEqual(at.over, { winners: [], reason: 'One peg left, but not in the marked hole', scores: [1] });
  const good = alone({ finish: 'middle' });
  follow(good);
  assert.deepEqual(good.over?.winners, [0]);
  assert.ok((good.state.boards[0] as Sheet).pegs[16]! >= 0);
});

test('stuck alone: the player says when it is over, and until then can take back', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 1, options: { board: 'triangle' } });
  const sheet = () => table.view(1).game.board as Sheet;
  while (!('stop' in table.view(1).moves![0])) table.must(1, 'move', { move: table.view(1).moves![0] });
  const stuck = left(sheet());
  assert.ok(stuck > 1);
  assert.equal(table.view(1).phase, 'play');
  table.must(1, 'undo');
  assert.equal(left(sheet()), stuck + 1);
  table.must(1, 'move', { move: table.view(1).moves![0] });
  while (!('stop' in table.view(1).moves![0])) table.must(1, 'move', { move: table.view(1).moves![0] });
  table.must(1, 'move', { move: { stop: true } });
  assert.deepEqual(table.view(1).result, { winners: [], reason: `${left(sheet())} pegs left`, scores: [left(sheet())] });
});

test('choosing the first hole: only holes from which it can be solved, and the last peg comes back to it', () => {
  const at = alone({ board: 'french', hole: 'choose' });
  assert.equal(at.moves().length, BOARDS.french.open.length);
  at.refused({ lift: 18 });
  at.refused({ lift: 99 });
  at.refused({ from: 4, to: 18 });
  at.play({ lift: 0 });
  at.refused({ lift: 2 });
  assert.equal(left(at.state.boards[0]), 36);
  const round = alone({ hole: 'choose', finish: 'start' });
  round.play({ lift: 3 });
  assert.equal((round.state.boards[0] as Sheet).goal, 3);
  follow(round);
  assert.deepEqual(round.over?.winners, [0]);
  assert.ok((round.state.boards[0] as Sheet).pegs[3]! >= 0);
});

test('a last peg that has to come back: not from the holes where no way back is known', () => {
  const holes = (board: BoardId) => alone({ board, hole: 'choose', finish: 'start' }).moves().map((move) => ('lift' in move ? move.lift : -1)).sort((a, b) => a - b);
  assert.deepEqual(holes('triangle'), [0, 1, 2, 3, 5, 6, 9, 10, 11, 12, 13, 14]);
  assert.equal(holes('plus').length, 41);
  assert.ok(![1, 18, 26, 43].some((hole) => holes('plus').includes(hole)));
  alone({ board: 'triangle', hole: 'choose', finish: 'start' }).refused({ lift: 4 });
});

test('any hole: another one each time, always one that can be solved', () => {
  const holes = new Set<number>();
  for (let seed = 1; seed < 30; seed++) holes.add((alone({ board: 'diamond', hole: 'random' }, seed).state.boards[0] as Sheet).pegs.indexOf(-1));
  assert.ok(holes.size > 5);
  for (const hole of holes) assert.ok(BOARDS.diamond.open.includes(hole));
});

test('pegs set out can always be solved, and are not the same twice', () => {
  const seen = new Set<string>();
  for (const [board, pegs, finish] of [['english', 6, 'any'], ['english', 10, 'middle'], ['english', 14, 'middle'], ['plus', 14, 'any'], ['star', 6, 'any'], ['french', 14, 'middle'], ['diamond', 10, 'middle'], ['triangle', 6, 'any'], ['four', 6, 'any']] as const) {
    for (let seed = 1; seed < (FULL ? 40 : 6); seed++) {
      const at = alone({ board, pegs, finish }, seed);
      const sheet = at.state.boards[0] as Sheet;
      assert.equal(left(sheet), pegs);
      seen.add(JSON.stringify([board, sheet.pegs]));
      follow(at);
      assert.deepEqual(at.over?.winners, [0], `${board}, ${pegs}, seed ${seed}`);
    }
  }
  assert.ok(seen.size > 20);
});

test('options that do not go together are said so', () => {
  const wrong = (options: object) => game.check!({ board: 'english', finish: 'any', hole: 'usual', pegs: 0, way: 'race', ...options } as never);
  assert.equal(wrong({}), null);
  assert.match(wrong({ board: 'french', finish: 'middle' })!, /middle/);
  assert.match(wrong({ board: 'french', finish: 'start' })!, /first hole/);
  // What is said to be impossible has to be: on these a last peg can come back, from most holes.
  for (const board of ['plus', 'triangle']) assert.equal(wrong({ board, finish: 'start' }), null, board);
  // The middle of these is out of reach from a full board, and not from a few pegs set out for it.
  assert.match(wrong({ board: 'star', finish: 'middle', pegs: 6 })!, /middle/, 'no peg can ever jump there');
  for (const board of ['french', 'diamond']) {
    assert.match(wrong({ board, finish: 'middle' })!, /middle/);
    assert.equal(wrong({ board, finish: 'middle', pegs: 6 }), null, board);
  }
  assert.match(wrong({ board: 'triangle', pegs: 10 })!, /too small/);
  assert.match(wrong({ pegs: 10, finish: 'start' })!, /no first hole/);
  assert.match(wrong({ board: 'square', pegs: 10, finish: 'middle' })!, /middle/);
});

test('the puzzle of the day has one try: no jump goes back, and who is stuck can still finish', () => {
  const table = new TestTable(game).must(1, 'open', { options: game.daily!.options, day: '2026-12-25' });
  table.must(1, 'move', { move: table.view(1).moves![0] });
  assert.equal(table.view(1).may.undo, false);
  while (table.view(1).phase === 'play') table.must(1, 'move', { move: table.view(1).moves![0] });
  assert.ok(table.view(1).result);
});

// ---------- with others ----------

test('a race: the first to get down to one peg wins at once', () => {
  const at = start(game, {}, { seats: 3 });
  at.play({ from: 4, to: 16 }, 0);
  follow(at, 2);
  assert.deepEqual(at.over?.winners, [2]);
  assert.equal(at.over?.scores?.[0], 31);
});

test('a race nobody solves: the fewest pegs win, then whoever was there first', () => {
  const finish = (one: number[], two: number[], first: number) => {
    const at = start(game, {}, { seats: 2 });
    lay(at.state.boards[0], one);
    lay(at.state.boards[1], two);
    for (const seat of [first, 1 - first]) at.play({ from: 1, to: 9 }, seat);
    return at.over;
  };
  // A jump from the top, and pegs far off that can do nothing.
  assert.deepEqual(finish([1, 4, 30], [1, 4, 30, 6], 1), { winners: [0], reason: '2 pegs left', scores: [2, 3] });
  assert.deepEqual(finish([1, 4, 30], [1, 4, 30], 1), { winners: [1], reason: '2 pegs left, and there first', scores: [2, 2] });
});

test('together: all jump on one board, and win or lose together', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  at.play({ from: 4, to: 16 }, 1);
  follow(at, 0);
  assert.deepEqual(at.over?.winners, [0, 1]);
  const lost = start(game, { way: 'together' }, { seats: 2 });
  lay(lost.state.boards[0], [1, 4, 30]);
  lost.play({ from: 1, to: 9 }, 1);
  assert.deepEqual(lost.over, { winners: [], reason: '2 pegs left', scores: [2, 2] });
});

// ---------- the computer player ----------

test('a hint knows what can no longer be solved', () => {
  const at = alone();
  lay(at.state.boards[0], [1, 4, 30]);
  const ask = { seat: 0, level: 3 as const, options: at.options as never, moves: at.moves() as Move[], rng: at.ctx().rng };
  assert.deepEqual(game.bot(at.view(0), ask), { from: 1, to: 9, best: 2, sure: true });
  const fresh = alone();
  assert.ok(!('best' in game.bot(fresh.view(0), ask)!));
});

test('hard solves every preset board, medium leaves a few pegs, easy leaves more', () => {
  const play = (level: 1 | 2 | 3, options: Record<string, number | string>, seed: number) => {
    const at = alone(options, seed);
    const { rng } = at.ctx();
    while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves() as Move[], rng })!);
    return at.over.scores![0]!;
  };
  for (const options of [{ finish: 'any' }, { finish: 'middle' }, ...['triangle', 'star', 'french', 'plus', 'diamond'].map((board) => ({ board }))]) assert.equal(play(3, options, 1), 1, JSON.stringify(options));
  const mean = (level: 1 | 2) => Array.from({ length: 12 }, (_, seed) => play(level, {}, seed + 1)).reduce((a, b) => a + b) / 12;
  const [easy, medium] = [mean(1), mean(2)];
  assert.ok(medium > 1.4 && medium < 4, `medium leaves ${medium}`);
  assert.ok(easy > medium + 1, `easy leaves ${easy}`);
});
