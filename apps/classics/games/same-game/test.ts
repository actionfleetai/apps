import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seeded, type Rng } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { staysHidden } from '../../kit/test/hidden.ts';
import type { AnyGame } from '../../kit/test/trial.ts';
import { BONUS, groupAt, sizeOf } from './groups.ts';
import { game } from './rules.ts';

testGame(game, import.meta.url);

type At = Trial<any, { at: number }>;
const alone = (options = {}, seed = 1): At => start(game, options, { seats: 1, seed });
const board = (at: At, seat = 0) => at.state.boards[seat];
/** A board with these rows at its lower left corner, 10 × 10 unless told: a digit is a colour, a dot is empty. */
function lay(at: At, rows: string[], seat = 0): At {
  const one = board(at, seat);
  const { cols, rows: high } = sizeOf(one.size);
  one.cells = Array(cols * high).fill(0);
  rows.forEach((row, n) => [...row].forEach((sign, col) => (one.cells[(high - rows.length + n) * cols + col] = Number(sign) || 0)));
  one.ids = one.cells.map((colour: number, cell: number) => (colour ? cell + 1 : 0));
  return at;
}
const seen = (at: At, high: number) => {
  const { cells, size } = board(at);
  const { cols } = sizeOf(size);
  return Array.from({ length: high }, (_, n) => cells.slice(cells.length - (high - n) * cols, cells.length - (high - n - 1) * cols || undefined).map((one: number) => one || '.').join(''));
};
const cell = (col: number, up: number) => (9 - up) * 10 + col;

test('a group is joined by its sides, not its corners', () => {
  const at = lay(alone(), ['.1', '122', '1.2']);
  assert.deepEqual(groupAt(board(at), cell(0, 0)).sort(), [cell(0, 1), cell(0, 0)].sort());
  assert.deepEqual(at.moves().length, 2);
  assert.match(at.refused({ at: cell(1, 2) }), /neighbour/);
  assert.match(at.refused({ at: 0 }), /Nothing/);
  assert.match(at.refused({ at: 100 }), /no such/);
});

test('any piece of a group takes it: the rest falls, and empty columns close to the left', () => {
  const at = lay(alone(), ['2.3', '113', '214', '314']);
  const top = board(at).ids[cell(0, 3)];
  at.play({ at: cell(1, 0) });
  assert.deepEqual(seen(at, 4), ['.3........', '23........', '24........', '34........']);
  assert.equal(board(at).ids[cell(0, 2)], top, 'a piece keeps its number as it falls');
});

test('to the middle: both halves fall to the line between them, and columns close from both sides', () => {
  const at = alone({ falls: 'middle' });
  const one = board(at);
  one.cells.fill(0);
  const put = (col: number, row: number, colour: number) => (one.cells[row * 10 + col] = colour);
  for (const row of [4, 5]) put(4, row, 1);
  put(4, 3, 2);
  put(4, 6, 3);
  put(3, 4, 2);
  put(3, 5, 4);
  put(6, 5, 4);
  one.ids = [...one.cells];
  at.play({ at: 44 });
  const left = one.cells.flatMap((colour: number, where: number) => (colour ? [[where, colour]] : []));
  assert.deepEqual(left, [[43, 2], [44, 2], [53, 4], [54, 3], [55, 4]]);
  at.play({ at: 43 });
  assert.deepEqual(one.cells.flatMap((colour: number, where: number) => (colour ? [where] : [])), [53, 54, 55]);
  assert.ok(at.over);
});

test('points: (n − 2)², or n × (n − 1)', () => {
  const rows = ['11222', '1.222'];
  for (const [scoring, three, six] of [['square', 1, 16], ['times', 6, 30]] as const) {
    const at = lay(alone({ scoring }), rows);
    at.play({ at: cell(0, 0) });
    assert.equal(board(at).score, three);
    assert.equal(at.game.say(at.state, 0, { at: cell(0, 0) }), `6 for ${six}`);
    at.play({ at: cell(0, 0) });
    assert.equal(board(at).score, three + six + BONUS);
    assert.deepEqual(at.over, { winners: [0], reason: 'Board cleared', scores: [three + six + BONUS] });
    assert.equal(at.notes.filter((note) => note.kind === 'chime').length, 1);
  }
});

test('it ends when no two alike touch, without the bonus', () => {
  const at = lay(alone(), ['112']);
  at.play({ at: cell(0, 0) });
  assert.deepEqual(at.over, { winners: [0], reason: '1 piece left, finished', scores: [0] });
  assert.deepEqual(at.turn, []);
});

test('refill: the board stays full until the moves are played', () => {
  const at = alone({ refill: 10 });
  for (let n = 0; n < 10; n++) {
    assert.equal(at.over, null);
    at.play(at.moves()[0]!);
    assert.ok(board(at).cells.every(Boolean));
    assert.equal(new Set(board(at).ids).size, 100, 'every piece has a number of its own');
  }
  assert.equal(at.over?.reason, 'All 10 moves played');
  assert.deepEqual(at.moves(0), []);
  assert.equal('coming' in at.view(0).board, false, 'what comes next is not told');
});

test('a race: the same board, and the same pieces to come, whatever the order', () => {
  const at = start(game, { refill: 10 }, { seats: 2 }) as At;
  assert.deepEqual(board(at, 0), board(at, 1));
  const both = ['1122', '3434'];
  for (const seat of [0, 1]) lay(at, both, seat);
  // The left group first, or the right group first: columns 0 to 3 are given one piece each time.
  for (const seat of [0, 1]) board(at, seat).cells = board(at, seat).cells.map((colour: number, n: number) => colour || (n % 2 === ((n / 10) | 0) % 2 ? 3 : 4));
  const top = cell(0, 1), other = cell(2, 1);
  at.play({ at: top }, 0).play({ at: other }, 1);
  const group = groupAt(board(at, 0), other), rest = groupAt(board(at, 1), top);
  assert.deepEqual([group.length, rest.length], [2, 2]);
  at.play({ at: other }, 0).play({ at: top }, 1);
  assert.deepEqual(board(at, 0).cells, board(at, 1).cells);
});

test('a race: the most points win, once everyone has finished', () => {
  const at = start(game, {}, { seats: 3 }) as At;
  lay(at, ['1112'], 0);
  lay(at, ['11112'], 1);
  lay(at, ['11113'], 2);
  at.play({ at: cell(0, 0) }, 1);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 2]);
  at.play({ at: cell(0, 0) }, 0).play({ at: cell(0, 0) }, 2);
  assert.deepEqual(at.over, { winners: [1, 2], reason: 'Everyone has finished', scores: [1, 4, 4] });
  assert.ok(at.notes.every((note) => note.only?.length === 1), 'in a race each hears their own');
});

test('together: one board, and one score for all', () => {
  const at = lay(start(game, { way: 'together' }, { seats: 2 }) as At, ['1122']);
  at.play({ at: cell(0, 0) }, 1).play({ at: cell(0, 0) }, 0);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Board cleared', scores: [BONUS, BONUS] });
});

test('each computer player outscores the one below it, with refill too', () => {
  const score = (options: object, level: 1 | 2 | 3) => {
    let sum = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const at = alone(options, seed);
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      sum += at.over.scores![0]!;
    }
    return sum;
  };
  for (const options of [{}, { refill: 20 }]) {
    const [easy, medium, hard] = [score(options, 1), score(options, 2), score(options, 3)];
    assert.ok(medium * 10 > easy * 13 && hard * 10 > medium * 13, `${JSON.stringify(options)}: ${easy}, ${medium}, ${hard}`);
  }
});

test('a day has one board for everyone, and one try at it', () => {
  const tables = [1, 2].map(() => new TestTable(game).must(1, 'open', { seats: 1, day: '2027-01-01' }));
  const [one, two] = tables.map((table) => table.view(1).game.board);
  assert.deepEqual(one, two);
  const table = tables[0]!;
  table.must(1, 'move', { move: table.view(1).moves![0] });
  assert.equal(table.view(1).may.undo, false);
});

test('taking back: the same pieces come again alone, and nobody can look at them first in a race', () => {
  const played = (refill: number, seats: number) => {
    const table = new TestTable(game).must(1, 'open', { options: { refill }, seats, bots: 1 });
    const before = table.view(1).game.board;
    const move = table.view(1).moves![0];
    table.must(1, 'move', { move });
    return { table, before, move, after: table.view(1).game.board };
  };
  for (const [refill, seats] of [[0, 1], [0, 2], [10, 1]] as const) {
    const { table, before, move, after } = played(refill, seats);
    table.must(1, 'undo');
    assert.deepEqual(table.view(1).game.board, before);
    table.must(1, 'move', { move });
    assert.deepEqual(table.view(1).game.board, after);
  }
  const { table } = played(10, 2);
  assert.equal(table.view(1).may.undo, false);
  assert.equal(table.send(1, 'undo').ok, false);
});

test('what a refill brings next is told to nobody', () => {
  const redeal = (state: At['state'], _seat: number, rng: Rng) => {
    for (const one of state.boards) one.coming = one.coming.map(() => seeded(rng.next(), rng.next(), rng.next(), rng.next()));
    return state;
  };
  for (const way of ['race', 'together']) staysHidden({ ...game, redeal } as AnyGame, { refill: 10, way }, { seats: 2 });
});
