import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { gridOf, rngOver, seeded, type Value } from '../../kit/rules/index.ts';
import { judge } from './lines.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 800 });

/** A position from a drawing: x dark, o light. Dark plays next, or `stone`. */
function set(rows: string[], options: Record<string, Value> = {}, stone: 1 | 2 = 1) {
  const size = (options.size as number) ?? 15;
  const at = start<State, Move>(game, options);
  rows.forEach((row, y) => [...row.replaceAll(' ', '')].forEach((one, x) => {
    if (one !== '.' && one !== '*') at.state.cells[y * size + x] = one === 'x' ? 1 : 2;
  }));
  Object.assign(at.state, { count: at.state.cells.filter(Boolean).length + 4, stone, turn: stone - 1 });
  return at;
}
/** Where the * is. */
const star = (rows: string[], size = 15): number => {
  const y = rows.findIndex((row) => row.includes('*'));
  return y * size + rows[y]!.replaceAll(' ', '').indexOf('*');
};
const pad = (rows: string[]) => ['', '', ...rows.map((row) => `...${row.replaceAll(' ', '')}`)];
const think = (at: ReturnType<typeof set>, level: 1 | 2 | 3, seed = 1) =>
  game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: null, rng: rngOver(seeded(seed, 2, 3, 4)) })!;

// ---------- lines ----------

test('five in a line win, each way', () => {
  for (const rows of [['xxxx*'], ['x', 'x', 'x', 'x', '*'], ['x', '.x', '..x', '...x', '....*'], ['....x', '...x', '..*', '.x', 'x']]) {
    const drawn = pad(rows);
    const at = set(drawn);
    at.play({ at: star(drawn) });
    assert.deepEqual(at.over, { winners: [0], reason: 'Five in a row' });
    assert.equal(at.state.won!.line.length, 5);
  }
});

test('a line does not go round the edge', () => {
  const at = set(['.............xx', 'xxx']);
  at.play({ at: 5 * 15 });
  assert.equal(at.over, null);
});

test('six together: free, exactly five, and with limits', () => {
  const rows = pad(['xxx*xx']);
  assert.ok(set(rows).play({ at: star(rows) }).over);
  assert.equal(set(rows, { exact: true }).play({ at: star(rows) }).over, null);
  assert.equal(says(['xxx*xx']), 'long');
  const light = pad(['ooo*oo']);
  assert.deepEqual(set(light, { limits: true }, 2).play({ at: star(light) }).over?.winners, [1], 'light may go past five');
});

test('a point is a whole number, and nothing that looks like one', () => {
  const at = start<State, Move>(game);
  for (const sent of ['112', [112], 112.5, 225, -1, null]) at.refused({ at: sent } as never);
  const barred = set(pad(['....', '..xx.', '....x', '....x']), { limits: true });
  barred.state.barred = [3 * 15 + 7];
  barred.refused({ at: String(3 * 15 + 7) } as never);
});

test('no line can be made any more: a draw', () => {
  const at = start<State, Move>(game, { size: 13 });
  // Pairs, shifted by rows of two: nobody ever has more than two together, but in columns of two.
  at.state.cells = at.state.cells.map((_, cell) => ((((cell % 13) + 2 * ((cell / 13) | 0)) >> 1) % 2 ? 1 : 2));
  at.state.cells[0] = 0;
  at.state.count = 168;
  at.play({ at: 0 });
  assert.deepEqual(at.over, { winners: [], reason: 'No line can be made any more' });
});

// ---------- limits ----------

const says = (rows: string[]) => {
  const drawn = pad(rows);
  return judge([...set(drawn).state.cells], 15, star(drawn));
};
test('two open threes are barred, one is not', () => {
  assert.equal(says(['....', '..xx*', '....x', '....x']), 'threes');
  assert.equal(says(['....', '..xx*', '....x', '.....']), null);
});
test('a three that is shut in at one end does not count', () => {
  assert.equal(says(['....', '.oxx*', '....x', '....x']), null);
});
test('a three with a gap counts', () => {
  assert.equal(says(['....', '.x.x*', '....x', '....x']), 'threes');
});
test('a three whose next stone is barred does not count', () => {
  // Across, the four could only come by a point that makes two fours of its own.
  const free = says(['.......', '..o*xx..o', '...x', '...x']);
  assert.equal(free, null);
});
test('two fours are barred, also in one line', () => {
  assert.equal(says(['oxxx*', '....x', '....x', '....x', '....o']), 'fours');
  assert.equal(says(['x.x*x.x']), 'fours');
  assert.equal(says(['xx.*x.xx']), 'fours');
  assert.equal(says(['.xx*x.']), null, 'a straight four is one four');
});
test('a four and a three are the way to win', () => {
  assert.equal(says(['oxxx*', '....x', '....x']), null);
});
test('five wins, whatever else it makes', () => {
  assert.equal(says(['xxxx*', '...x', '..x', '....x', '....x', '....x']), 'five');
  assert.equal(says(['xxxx*', '....x', '....x', '....x', '....x', '....x']), 'five', 'and is not too long the other way');
});
test('barred points are shown, refused with the reason, and free to light', () => {
  const rows = pad(['....', '..xx.', '....x', '....x']);
  const point = 3 * 15 + 7;
  const at = set(rows, { limits: true });
  at.state.cells[14 * 15] = 0;
  at.state.stone = 2;
  at.state.turn = 1;
  at.play({ at: 14 * 15 });
  assert.deepEqual(at.state.barred, [point]);
  assert.ok(!at.moves().some((move) => 'at' in move && move.at === point));
  assert.equal(at.refused({ at: point }), 'Dark may not make two open threes at once.');
  at.play({ at: 14 * 15 + 14 });
  at.play({ at: point });
});
test('with limits, the first stone goes in the middle', () => {
  const at = start<State, Move>(game, { limits: true });
  assert.deepEqual(at.moves(), [{ at: 112 }]);
  at.refused({ at: 0 });
});
test('dark passes when every free point is barred', () => {
  const at = start<State, Move>(game, { limits: true });
  const rows = pad(['xxx*xx']);
  at.state = set(rows, { limits: true }).state;
  at.state.cells = at.state.cells.map((stone, cell) => (stone || cell === star(rows) ? stone : 2));
  at.state.barred = [star(rows)];
  assert.deepEqual(at.moves(), [{ pass: true }]);
  at.play({ pass: true });
  assert.deepEqual(at.turn, [1]);
  at.refused({ pass: true });
});

// ---------- openings ----------

test('far: the second dark stone keeps away from the middle', () => {
  const at = start<State, Move>(game, { opening: 'far', size: 19 });
  assert.deepEqual(at.moves(), [{ at: 180 }]);
  at.play({ at: 180 }).play({ at: 181 });
  at.refused({ at: 178 });
  assert.equal(at.moves().length, 361 - 25);
  at.play({ at: 177 }).play({ at: 178 });
});

test('swap: one lays three, the other picks; light goes on', () => {
  for (const [take, next] of [['dark', 0], ['light', 1]] as const) {
    const at = start<State, Move>(game, { opening: 'swap' });
    at.play({ at: 112 }, 0).play({ at: 113 }, 0).play({ at: 130 }, 0);
    assert.deepEqual([at.state.cells[112], at.state.cells[113], at.state.cells[130]], [1, 2, 1]);
    assert.deepEqual(at.turn, [1]);
    at.refused({ at: 0 });
    at.refused({ take: 'more' });
    at.play({ take });
    assert.deepEqual([at.turn, at.state.stone, at.state.dark], [[next], 2, 1 - next]);
  }
});

test('swap twice: two more stones, and the first player picks', () => {
  const at = start<State, Move>(game, { opening: 'swap2' });
  for (const cell of [112, 113, 130]) at.play({ at: cell }, 0);
  at.play({ take: 'more' }, 1).play({ at: 98 }, 1).play({ at: 97 }, 1);
  assert.deepEqual([at.state.cells[98], at.state.cells[97]], [2, 1]);
  assert.deepEqual(at.moves(0), [{ take: 'dark' }, { take: 'light' }]);
  at.play({ take: 'dark' }, 0);
  assert.deepEqual([at.turn, at.state.stone, at.state.dark], [[1], 2, 0]);
});

test('after a swap the win goes to whoever has the colour', () => {
  const at = start<State, Move>(game, { opening: 'swap' });
  for (const cell of [0, 100, 1]) at.play({ at: cell }, 0);
  at.play({ take: 'dark' }, 1);
  for (const cell of [102, 2, 104, 3, 130, 4]) at.play({ at: cell });
  assert.deepEqual(at.over, { winners: [1], reason: 'Five in a row' });
});

// ---------- two stones a turn ----------

test('six in a row: one stone, then two a turn, and five are not enough', () => {
  const at = start<State, Move>(game, { six: true, size: 19 });
  at.play({ at: 0 }, 0).play({ at: 100 }, 1).play({ at: 102 }, 1);
  assert.deepEqual(at.state.last, [100, 102]);
  at.play({ at: 1 }, 0).play({ at: 2 }, 0).play({ at: 200 }, 1).play({ at: 202 }, 1).play({ at: 3 }, 0).play({ at: 4 }, 0);
  assert.equal(at.over, null);
  at.play({ at: 300 }, 1).play({ at: 302 }, 1).play({ at: 5 }, 0);
  assert.deepEqual(at.over, { winners: [0], reason: 'Six in a row' });
  assert.match(game.check!({ ...at.options, captures: true } as never)!, /no other rule/);
});

// ---------- captures ----------

const CAPTURES = { captures: true, size: 19 };
test('two shut in are taken; one or three are not, and moving in between is safe', () => {
  const at = set(['xoo.', 'xo.', 'xooo.'], CAPTURES);
  at.play({ at: 3 });
  assert.deepEqual([at.state.cells[1], at.state.cells[2], at.state.pairs], [0, 0, [1, 0]]);
  assert.deepEqual(new Set(at.state.gone), new Set([1, 2]));
  const other = set(['xoo.', 'xo.', 'xooo.'], CAPTURES);
  other.play({ at: 19 + 2 }).play({ at: 200 }).play({ at: 38 + 4 });
  assert.deepEqual(other.state.pairs, [0, 0]);
  const safe = set(['ox.o'], CAPTURES);
  safe.play({ at: 2 });
  assert.deepEqual([safe.state.cells[1], safe.state.cells[2]], [1, 1]);
});
test('one stone takes several pairs, and the fifth pair wins', () => {
  const at = set(['xoo.oox', '...o', '...o', '...x'], CAPTURES);
  at.state.pairs = [2, 0];
  at.play({ at: 3 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Five pairs taken' });
  assert.equal(at.state.cells.filter((stone) => stone === 2).length, 0);
  assert.deepEqual(at.notes.map((note) => note.kind), ['stone', 'capture']);
});
test('exactly five: taking a stone off six leaves a five, and that wins', () => {
  // The pair goes down from the end of light's six.
  const at = set(['', '......x', '.oooooo', '......o', '......*'], { ...CAPTURES, exact: true });
  at.play({ at: 4 * 19 + 6 });
  assert.deepEqual(at.state.pairs, [1, 0]);
  assert.deepEqual(at.over, { winners: [1], reason: 'Five in a row' });
});
test('with captures, a full board is a draw', () => {
  const at = start<State, Move>(game, CAPTURES);
  at.state.cells = at.state.cells.map((_, cell) => ((((cell % 19) + 2 * ((cell / 19) | 0)) >> 1) % 2 ? 1 : 2));
  at.state.cells[0] = 0;
  at.state.count = 360;
  // Nothing next to it that could be taken.
  at.state.cells[3] = at.state.cells[3 * 19] = at.state.cells[3 * 19 + 3] = 2;
  at.play({ at: 0 });
  assert.deepEqual(at.over, { winners: [], reason: 'The board is full' });
});

// ---------- the computer player ----------

const point = (rows: string[], options: Record<string, Value>, level: 2 | 3, stone: 1 | 2 = 1) => {
  const move = think(set(pad(rows), options, stone), level);
  assert.ok('at' in move);
  const [col, row] = [move.at % 15 - 3, ((move.at / 15) | 0) - 2];
  return `${col},${row}`;
};
test('it makes five, and stops a four', () => {
  for (const level of [2, 3] as const) {
    assert.ok(['0,1', '5,1'].includes(point(['', '.xxxx.', '.oooo'], {}, level)));
    assert.equal(point(['', 'xoooo.', '..xx'], {}, level), '5,1');
    assert.ok(['0,1', '1,1', '5,1', '6,1'].includes(point(['', '..ooo.', '...x'], {}, level)), 'an open three');
  }
});
test('hard finds a win by fours', () => {
  const at = set(pad(['oxxx.', '......', '....x', '....x', '.oo.x..', '.oo', '....']));
  for (let n = 0; n < 6 && !at.over; n++) at.play(think(at, 3));
  assert.deepEqual(at.over?.winners, [0]);
});
test('light drives dark onto a barred point', () => {
  // Dark must stop the four at the one point that would make its line too long.
  const at = set(pad(['....x', '....x', '....x', 'xooo..', '....x', '....x', '....x']), { limits: true }, 2);
  assert.equal(judge([...at.state.cells], 15, 5 * 15 + 7), 'long');
  at.play(think(at, 3));
  assert.deepEqual(at.state.last, [5 * 15 + 8]);
  at.play({ at: 0 }).play(think(at, 3));
  assert.deepEqual(at.over?.winners, [1]);
});
test('it takes the fifth pair', () => {
  const at = set(['xoo.', '', '..o'], CAPTURES);
  at.state.pairs = [4, 0];
  for (const level of [2, 3] as const) assert.deepEqual(think(at, level), { at: 3 });
});
test('with two stones a turn it finishes four, and stops four', () => {
  const at = set(['', '', '...xxxx'], { six: true, size: 19 });
  at.state.left = 2;
  at.play(think(at, 3)).play(think(at, 3));
  assert.deepEqual(at.over?.winners, [0]);
  const stop = set(['', '', '......oooo'], { six: true, size: 19 });
  stop.state.left = 2;
  stop.play(think(stop, 3)).play(think(stop, 3));
  const grid = gridOf(19);
  assert.ok(grid.lines(6).every((line) => line.filter((cell) => stop.state.cells[cell] === 2).length < 4 || line.some((cell) => stop.state.cells[cell] === 1)));
});
test('it takes a draw only when it is not ahead', () => {
  const at = set(pad(['.xxxx.', '', '.oo']));
  at.state.count = 70;
  assert.deepEqual([game.agrees!(at.state, 0), game.agrees!(at.state, 1)], [false, true]);
  at.state.count = 20;
  assert.equal(game.agrees!(at.state, 1), false, 'too soon');
});
test('hard beats medium, and medium beats easy, also with two stones a turn', () => {
  for (const [strong, weak, options] of [[3, 2, {}], [2, 1, {}], [3, 2, { six: true, size: 19 }]] as const) {
    let wins = 0;
    for (let k = 0; k < 4; k++) {
      const at = start<State, Move>(game, options);
      for (let n = 0; n < 361 && !at.over; n++) at.play(think(at, at.turn[0] === k % 2 ? strong : weak, k * 300 + n));
      if (at.over?.winners[0] === k % 2) wins++;
    }
    assert.ok(wins >= 3, `level ${strong} won ${wins} of 4 against level ${weak}`);
  }
});

// ---------- a table ----------

test('a table: a draw by agreement, taking back, and the clock', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 1000 }, options: { captures: true } }).must(2, 'sit');
  table.must(1, 'move', { move: { at: 0 } }).must(2, 'move', { move: { at: 1 } });
  table.must(2, 'undo').must(1, 'undo');
  assert.equal(table.view(1).n, 1);
  table.must(2, 'draw').must(1, 'draw');
  assert.deepEqual(table.view(1).result?.winners, []);
  table.must(1, 'again').must(2, 'again');
  assert.ok(table.tick());
  assert.match(table.view(1).result!.reason, /ran out of time/);
});
