import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { game, GIVEN } from './rules.ts';
import { sheetOf } from './sheet.ts';

testGame(game, import.meta.url, { longest: 120 });

/** The lines round a box of a 3 × 3 sheet: above, right, below, left. */
const [above, right, below, left] = sheetOf(3).round[0]! as [number, number, number, number];
const lineUp = (at: ReturnType<typeof start<any, any>>, lines: number[]) => lines.forEach((line) => at.play({ line }));

test('a sheet: every inner line is between two boxes, every outer one beside one', () => {
  for (const size of [3, 4, 5, 6, 7]) {
    const { lines, beside, round } = sheetOf(size);
    assert.equal(lines, 2 * size * (size + 1));
    assert.equal(beside.filter((boxes) => boxes.length === 1).length, 4 * size);
    assert.ok(round.every((sides, box) => new Set(sides).size === 4 && sides.every((line) => beside[line]!.includes(box))));
  }
});

test('whoever draws the fourth side owns the box and goes again', () => {
  const at = start(game, { size: 3 });
  lineUp(at, [above, right, below]);
  assert.deepEqual(at.turn, [1]);
  at.play({ line: left });
  assert.equal(at.state.boxes[0], 2);
  assert.deepEqual(at.state.score, [0, 1]);
  assert.deepEqual(at.turn, [1], 'the same seat again');
  assert.deepEqual(at.state.run, [left]);
  at.play({ line: 11 });
  assert.deepEqual(at.state.run, [left, 11]);
  assert.deepEqual(at.turn, [0]);
  at.play({ line: 10 });
  assert.deepEqual(at.state.run, [10]);
});

test('one line can close two boxes', () => {
  const at = start(game, { size: 3 });
  const [first, second] = [sheetOf(3).round[0]!, sheetOf(3).round[1]!];
  const shared = first.find((line) => second.includes(line))!;
  lineUp(at, [...first, ...second].filter((line) => line !== shared));
  const seat = at.turn[0]!;
  assert.equal(game.say(at.state, seat, { line: shared }), 'b4–b3 +2');
  at.play({ line: shared });
  assert.equal(at.state.score[seat], 2);
  assert.equal(at.notes.filter(({ kind }) => kind === 'score').length, 2);
  assert.deepEqual(at.turn, [seat]);
});

test('turn by turn: a closed box does not give another turn', () => {
  const at = start(game, { size: 3, again: false });
  lineUp(at, [above, right, below, left]);
  assert.equal(at.state.boxes[0], 2);
  assert.deepEqual(at.turn, [0]);
});

test('a line that is drawn, or is none, is refused', () => {
  const at = start(game, { size: 3, start: 'two' });
  at.play({ line: above });
  at.refused({ line: above });
  at.refused({ line: left });
  for (const line of [-1, 24, 1.5, '3', null, undefined]) at.refused({ line } as never);
});

test('borders: all round, or the left and lower sides', () => {
  const given = (border: string) => start(game, { size: 4, start: border }).state.lines.flatMap((by, line) => (by === GIVEN ? [line] : []));
  const { edge } = sheetOf(4);
  const sorted = (lines: number[]) => lines.sort((a, b) => a - b);
  assert.deepEqual(given('blank'), []);
  assert.deepEqual(given('two'), sorted([...edge.left, ...edge.below]));
  assert.deepEqual(given('all'), sorted([...edge.left, ...edge.below, ...edge.above, ...edge.right]));
});

/** A sheet whose boxes are owned as told, but for the last line of the last box. */
function nearly(owners: number[], options: Record<string, unknown>, seats: number) {
  const at = start(game, options as never, { seats });
  const last = sheetOf(3).round[8]![2]!;
  at.state.lines = at.state.lines.map((_, line) => (line === last ? 0 : 1));
  at.state.boxes = [...owners.map((seat) => seat + 1), 0];
  at.state.score = Array.from({ length: seats }, (_, seat) => owners.filter((one) => one === seat).length);
  return at.play({ line: last });
}
test('the ways it ends', () => {
  // The first seat takes the ninth box in each.
  assert.deepEqual(nearly([0, 0, 0, 0, 1, 1, 1, 1], { size: 3 }, 2).over, { winners: [0], reason: '5 boxes to 4', scores: [5, 4] });
  assert.deepEqual(nearly([0, 0, 0, 0, 1, 1, 1, 1], { size: 3, few: true }, 2).over, { winners: [1], reason: '4 boxes to 5, and the fewest win', scores: [5, 4] });
  assert.deepEqual(nearly([0, 0, 0, 0, 0, 0, 0, 1], { size: 3, few: true }, 2).over?.reason, '1 box to 8, and the fewest win');
  assert.deepEqual(nearly([0, 0, 1, 1, 1, 2, 2, 2], { size: 3 }, 3).over, { winners: [], reason: '3 boxes each', scores: [3, 3, 3] });
  assert.deepEqual(nearly([0, 0, 0, 1, 1, 1, 1, 2], { size: 3 }, 3).over, { winners: [0, 1], reason: 'Most boxes: 4', scores: [4, 4, 1] });
  assert.deepEqual(nearly([0, 0, 1, 1, 1, 2, 2, 3], { size: 3, few: true }, 4).over, { winners: [3], reason: 'Fewest boxes: 1', scores: [3, 3, 2, 1] });
});

test('a box may be left open, and once it is over nothing can be drawn', () => {
  const at = start(game, { size: 3 });
  lineUp(at, [above, right, below]);
  at.play({ line: 11 });
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.state.score, [0, 0]);
  const done = nearly([0, 0, 0, 0, 1, 1, 1, 1], { size: 3 }, 2);
  assert.deepEqual(done.moves(), []);
  for (let line = 0; line < 24; line++) done.refused({ line });
});

test('a table: nobody draws out of turn, and a box taken back is nobody’s', () => {
  const table = new TestTable(game);
  const draw = (who: number, line: number) => table.send(who, 'move', { move: { line } }).ok;
  assert.ok(table.send(1, 'open', { seats: 2, options: { size: 3 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  assert.ok(draw(1, above));
  assert.equal(draw(1, right), false);
  assert.ok(draw(2, right) && draw(1, below) && draw(2, left));
  assert.deepEqual(table.view(1).game.score, [0, 1]);
  assert.equal(draw(1, 11), false, 'whoever closed the box goes on');
  assert.ok(table.send(2, 'undo').ok && table.send(1, 'undo').ok);
  assert.deepEqual(table.view(1).game.score, [0, 0]);
  assert.equal(table.view(1).game.boxes[0], 0);
  assert.equal(table.view(2).yourTurn, true);
});

/** Seats play at these levels until it is over. */
function match(levels: (1 | 2 | 3)[], options: Record<string, unknown>, seed: number): number[] {
  const at = start(game, options as never, { seats: levels.length, seed });
  const rng = rngOver(seeded(seed, 3, 5, 7));
  while (!at.over) at.play(game.bot(at.state, { seat: at.turn[0]!, level: levels[at.turn[0]!]!, options: at.options as never, moves: at.moves(), rng })!);
  return at.state.score;
}
test('each level of the computer beats the one below it', () => {
  const rounds = FULL ? 40 : 10;
  const sets: [Record<string, unknown>, number][] = [[{}, 8], [{ start: 'all', size: 4 }, 7], [{ size: 4, few: true }, 7], [{ size: 4, again: false }, 6]];
  for (const [options, least] of sets) {
    for (const level of [2, 3] as const) {
      let points = 0;
      for (let k = 0; k < rounds; k++) {
        const [a, b] = match(k % 2 ? [level, level - 1 as 1] : [level - 1 as 1, level], options, k + 1) as [number, number];
        const ahead = (k % 2 ? a - b : b - a) * (options.few ? -1 : 1);
        points += ahead > 0 ? 2 : ahead === 0 ? 1 : 0;
      }
      if (process.env.TELL) console.log(options, level, points / 2, 'of', rounds);
      assert.ok(points * 10 >= least * rounds * 2, `${JSON.stringify(options)}: level ${level} won ${points / 2} of ${rounds}`);
    }
  }
});
test('the hard computer leaves the last two boxes of a chain, so as to be given the next', () => {
  const at = start(game, {}, { seed: 4 });
  // Five rows of five boxes, each closed above and below: whoever opens one gives it all.
  at.state.lines = at.state.lines.map((_, line) => (line < 30 ? 1 : 0));
  at.play({ line: 30 });
  while (at.turn[0] === 1) at.play(game.bot(at.state, { seat: 1, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
  assert.deepEqual(at.state.score, [0, 3]);
  assert.deepEqual(at.state.run, [31, 32, 33, 35]);
});
