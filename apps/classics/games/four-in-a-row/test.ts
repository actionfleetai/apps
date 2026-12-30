import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Hole, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 260 });

const drops = (at: Trial<State, Move>, cols: string) => {
  for (const col of cols) at.play({ col: Number(col) - 1 });
  return at;
};
/** Sets a position from a drawing: x and o are the two sides, # a block. */
const rack = (at: Trial<State, Move>, rows: string[], turn: number) => {
  at.state.cells = [...rows.join('')].map((one) => '.xo#'.indexOf(one) as Hole);
  at.state.turn = turn;
  return at;
};

test('a line wins across, up and both ways aslant', () => {
  assert.deepEqual(drops(start(game), '1122334').over, { winners: [0], reason: 'Four in a row' });
  assert.deepEqual(drops(start(game), '1212121').over?.winners, [0]);
  assert.deepEqual(drops(start(game), '12233434414').over?.winners, [0]);
  assert.deepEqual(drops(start(game), '76655454474').over?.winners, [0]);
  const second = drops(start(game), '71122334');
  assert.deepEqual(second.over?.winners, [1]);
  assert.deepEqual(second.state.won?.line, [35, 36, 37, 38]);
});

test('three is not enough, and a line longer than four is all lit', () => {
  assert.equal(drops(start(game), '112233').over, null);
  const at = drops(start(game), '1122445533').over;
  assert.equal(at?.winners[0], 0);
  assert.equal(drops(start(game), '112244553').state.won?.line.length, 5);
});

test('a disc rests on the one below, and a full column takes no more', () => {
  const at = drops(start(game), '444444');
  assert.deepEqual([3, 10, 17, 24, 31, 38].map((cell) => at.state.cells[cell]), [2, 1, 2, 1, 2, 1]);
  assert.match(at.refused({ col: 3 }), /full/);
  at.refused({ col: 7 });
  at.refused({ col: -1 });
  assert.equal(at.moves().length, 6);
});

test('a full rack without a line is a draw', () => {
  const at = rack(start(game), ['.oxoxox', 'oxoxoxo', 'oxoxoxo', 'xoxoxox', 'xoxoxox', 'oxoxoxo'], 0);
  assert.equal(at.over, null);
  at.play({ col: 0 });
  assert.deepEqual(at.over, { winners: [], reason: 'The rack is full' });
});

test('five in a row: four is not enough', () => {
  const at = drops(start(game, { size: '9x7', line: 5 }), '11223344');
  assert.equal(at.over, null);
  assert.deepEqual(at.play({ col: 4 }).over, { winners: [0], reason: 'Five in a row' });
});

test('line loses: whoever has one loses', () => {
  assert.deepEqual(drops(start(game, { lose: true }), '1122334').over, { winners: [1], reason: 'Four in a row loses' });
  assert.equal(drops(start(game, { size: '9x7', line: 5, lose: true }), '112233445').over?.reason, 'Five in a row loses');
});

test('take out: only your own, only the lowest, and the column falls', () => {
  start(game).refused({ col: 0, pop: true });
  const at = drops(start(game, { pop: true }), '1211');
  assert.deepEqual(at.moves().filter((move) => move.pop), [{ col: 0, pop: true }]);
  at.refused({ col: 1, pop: true });
  at.refused({ col: 5, pop: true });
  const [low, middle, top] = [35, 28, 21].map((cell) => at.state.ids[cell]);
  at.play({ col: 0, pop: true });
  assert.ok(low);
  assert.deepEqual([35, 28, 21].map((cell) => at.state.ids[cell]), [middle, top, 0]);
  assert.deepEqual([35, 28, 21].map((cell) => at.state.cells[cell]), [1, 2, 0]);
});

test('take out: a line for the other side is theirs, one for both is for whoever took', () => {
  const other = ['.......', '.......', '.......', '.......', 'o......', 'xooo...'];
  assert.deepEqual(rack(start(game, { pop: true }), other, 0).play({ col: 0, pop: true }).over, { winners: [1], reason: 'Four in a row' });
  const both = ['.......', '.......', '.......', 'x......', 'oxxx...', 'xooo...'];
  assert.deepEqual(rack(start(game, { pop: true }), both, 0).play({ col: 0, pop: true }).over?.winners, [0]);
  assert.deepEqual(rack(start(game, { pop: true, lose: true }), both, 0).play({ col: 0, pop: true }).over?.winners, [1]);
});

test('take out: a full rack goes on, unless no disc of yours is at the bottom', () => {
  const full = ['.oxoxox', 'oxoxoxo', 'oxoxoxo', 'xoxoxox', 'xoxoxox', 'oxoxoxo'];
  const at = rack(start(game, { pop: true }), full, 0).play({ col: 0 });
  assert.equal(at.over, null);
  assert.ok(at.moves().every((move) => move.pop));
  const stuck = rack(start(game, { pop: true }), [...full.slice(0, 5), 'xxxoxxx'], 1);
  stuck.state.cells[0] = 1;
  stuck.state.cells[38] = 1;
  assert.deepEqual(stuck.over, { winners: [], reason: 'No move left' });
});

test('take out: the same position three times is a draw', () => {
  const at = drops(start(game, { pop: true }), '14');
  for (let k = 0; k < 2; k++) {
    assert.equal(at.over, null);
    at.play({ col: 6 }).play({ col: 5 }).play({ col: 6, pop: true }).play({ col: 5, pop: true });
  }
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});

test('take out: the empty rack at the start counts as once', () => {
  const at = start(game, { pop: true });
  for (let k = 0; k < 2; k++) {
    assert.equal(at.over, null);
    at.play({ col: 0 }).play({ col: 6 }).play({ col: 0, pop: true }).play({ col: 6, pop: true });
  }
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});

test('take out: 200 moves are the most', () => {
  const at = drops(start(game, { pop: true }), '1');
  at.state.n = 199;
  assert.deepEqual(at.play({ col: 3 }).over, { winners: [], reason: 'No line in 200 moves' });
});

test('blocks lie at the foot, two high at most, are nobody’s and stay', () => {
  for (let seed = 1; seed < 30; seed++) {
    const at = start(game, { blocks: 5, pop: true }, { seed });
    const cells = at.state.cells;
    assert.equal(cells.filter((one) => one === 3).length, 5);
    cells.forEach((one, cell) => one === 3 && assert.ok(cell >= 28 && (cell >= 35 || cells[cell + 7] === 3)));
    assert.ok(at.moves().every((move) => !move.pop));
  }
  const at = rack(start(game, { blocks: 3 }), ['.......', '.......', '.......', '.......', '.......', '###....'], 0);
  assert.equal(at.play({ col: 0 }).state.last, 28);
  assert.equal(drops(rack(start(game), ['.......', '.......', '.......', '.......', '.......', '#xxx...'], 0), '7').over, null);
});

const thinks = (at: Trial<State, Move>, level: 1 | 2 | 3) => game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;

test('medium and hard take a win, and stop one', () => {
  for (const level of [2, 3] as const) {
    assert.deepEqual(thinks(drops(start(game), '112233'), level), { col: 3 });
    assert.deepEqual(thinks(drops(start(game), '1212171'.slice(0, 5)), level), { col: 0 }, 'three up, to be stopped');
    assert.deepEqual(thinks(drops(start(game), '11223'), level), { col: 3 }, 'three across, open at one end');
  }
});

test('hard sees a line it would give away by taking a disc out', () => {
  const at = rack(start(game, { pop: true }), ['.......', '.......', '.......', '.......', 'o......', 'xooo..x'], 0);
  assert.notDeepEqual(thinks(at, 3), { col: 0, pop: true });
});

test('hard, first to play, starts in the middle', () => {
  const at = start(game);
  assert.deepEqual(thinks(at, 3), { col: 3 });
});

test('a table with a clock: time runs out, and a disc is taken back', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 2000 } }).must(2, 'sit').must(1, 'move', { move: { col: 3 } });
  table.must(1, 'undo').must(2, 'undo');
  assert.equal(table.view(1).n, 0);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [1]);
});
