import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import type { PuzzleView, Rng } from '../../kit/rules/index.ts';
import { besides, cellOf, FIXED, HIGH, homeOf, outline, ROOM, straight, TRAY, WIDE } from './cut.ts';
import { game, reach, type Action, type Board } from './rules.ts';

/** Mostly right, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: PuzzleView<Board>, rng: Rng, seat: number): Action {
  const piece = rng.below(board.x.length);
  if (rng.chance(1, 3)) {
    return rng.pick<Action>([
      { do: 'put', piece, x: rng.below(WIDE + 400) - 200, y: rng.below(HIGH + 800) - 400 },
      { do: 'turn', piece }, { do: 'back', piece }, { do: 'tidy' },
    ]);
  }
  return game.bot({ board } as never, { seat, level: 3, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 2500 });

const table = (options: Record<string, unknown> = {}, seats = 1, seed = 1) => {
  const at = start<any, Action>(game as never, { pieces: 48, ...options } as never, { seats, seed });
  const board = (seat = 0) => (at.state as { boards: Board[] }).boards[seat]!;
  /** Puts a piece so far from its place. */
  const put = (piece: number, dx = 0, dy = 0, turn?: number, seat = 0) => {
    const { x, y } = homeOf(board(), piece);
    return at.play({ do: 'put', piece, x: x + dx, y: y + dy, ...(turn !== undefined && { turn }) }, seat);
  };
  return { at, board, put, kinds: () => at.notes.map((note) => note.kind) };
};

test('every cut fills the picture with whole numbers', () => {
  for (const pieces of [12, 24, 48, 96]) {
    const { board } = table({ pieces });
    const { cols, rows, tray, group } = board();
    const { w, h } = cellOf(board());
    assert.equal(cols * rows, pieces);
    assert.deepEqual([w * cols, h * rows], [WIDE, HIGH]);
    assert.deepEqual([...tray].sort((a, b) => a - b), group.map((_, n) => n));
    assert.equal(group.filter((_, n) => straight(board(), n) === 2).length, 4);
    assert.equal(group.filter((_, n) => straight(board(), n) > 0).length, 2 * (cols + rows) - 4);
  }
});

test('a piece near its place clicks in, and stays', () => {
  const { at, board, put, kinds } = table();
  const far = reach(board());
  put(20, far, 0);
  assert.equal(board().group[20], FIXED);
  assert.deepEqual([board().x[20], board().y[20]], Object.values(homeOf(board(), 20)));
  assert.equal(kinds().at(-1), 'stone');
  assert.match(at.refused({ do: 'put', piece: 20, x: 0, y: 0 }), /in its place/);
  put(21, far + 1, 0);
  assert.equal(board().group[21], 21, 'too far off: it lies loose');
  assert.equal(kinds().at(-1), 'tap');
});

test('neighbours click together anywhere, move as one and click in as one', () => {
  const { board, put } = table();
  put(9, 700, 500);
  put(10, 700 + 40, 500 - 30);
  const [a, b] = [board().group[9], board().group[10]];
  assert.equal(a, b);
  assert.equal(board().x[10]! - board().x[9]!, 300);
  assert.equal(board().y[10], board().y[9]);
  // Far from both: they stay together.
  put(10, -300, 900);
  assert.equal(board().x[10]! - board().x[9]!, 300);
  assert.equal(board().y[10], board().y[9]);
  put(9, 20, 20);
  assert.deepEqual([board().group[9], board().group[10]], [FIXED, FIXED]);
});

test('pieces that are not neighbours never join', () => {
  const { board, put } = table();
  put(9, 900, 600);
  const { x, y } = { x: board().x[9]!, y: board().y[9]! };
  const home = homeOf(board(), 11);
  put(11, x + 300 - home.x, y - home.y);
  assert.notEqual(board().group[9], board().group[11]);
});

test('a piece set between two groups joins both', () => {
  const { board, put } = table();
  put(9, 800, 500);
  put(11, 850, 520);
  assert.notEqual(board().group[9], board().group[11]);
  put(10, 820, 510);
  assert.equal(new Set([9, 10, 11].map((one) => board().group[one])).size, 1);
  assert.deepEqual([board().x[11]! - board().x[9]!, board().y[11]! - board().y[9]!], [600, 0]);
});

test('turned pieces: only the same turn joins, and only upright fits the frame', () => {
  const { at, board, put } = table({ turned: true });
  put(20, 0, 0, 1);
  assert.equal(board().group[20], 20, 'in its place, but on its side');
  // Two on their side: the right neighbour lies below.
  const { x, y } = { x: board().x[20]!, y: board().y[20]! };
  at.play({ do: 'put', piece: 21, x: x + 10, y: y + 300 - 10, turn: 0 });
  assert.notEqual(board().group[20], board().group[21]);
  at.play({ do: 'turn', piece: 21 });
  assert.equal(board().group[20], board().group[21]);
  assert.deepEqual([board().x[21]! - board().x[20]!, board().y[21]! - board().y[20]!], [0, 300]);
  // Turned as one, round the piece that was tapped.
  for (let n = 0; n < 2; n++) at.play({ do: 'turn', piece: 20 });
  assert.deepEqual([board().turn[20], board().turn[21]], [3, 3]);
  assert.deepEqual([board().x[21]! - board().x[20]!, board().y[21]! - board().y[20]!], [0, -300]);
  at.play({ do: 'turn', piece: 20 });
  assert.deepEqual([board().group[20], board().group[21]], [FIXED, FIXED]);
});

test('pieces in the tray turn too, and nothing turns when that is off', () => {
  const one = table({ turned: true });
  const before = one.board().turn[7]!;
  one.at.play({ do: 'turn', piece: 7 });
  assert.equal(one.board().turn[7], (before + 1) % 4);
  assert.equal(one.board().group[7], TRAY);
  const other = table();
  assert.ok(other.board().turn.every((turn) => turn === 0));
  other.at.refused({ do: 'turn', piece: 7 });
  other.at.refused({ do: 'put', piece: 7, x: 0, y: 0, turn: 1 });
});

test('holding to each other: the frame holds corners, and what joins them', () => {
  const { board, put } = table({ holds: 'pieces' });
  put(20);
  assert.equal(board().group[20], 20, 'the middle of the frame holds nothing');
  put(1);
  assert.equal(board().group[1], 1, 'nor does its edge');
  put(0, 30, 30);
  assert.equal(board().group[0], FIXED);
  assert.equal(board().group[1], FIXED, 'beside the corner it does');
  put(2, 10, 0);
  assert.equal(board().group[2], FIXED, 'and so on along the edge');
});

test('holding to each other: what already lies beside a piece holds with it', () => {
  const { at, board, put } = table({ holds: 'pieces', pieces: 12 });
  // All but the corners, first the two in the middle: nothing holds them yet.
  for (const piece of [5, 6, 1, 2, 4, 7, 9, 10]) put(piece, 20, -20);
  assert.ok(!board().group.includes(FIXED));
  put(0);
  assert.ok([0, 1, 2, 4, 5, 6, 7, 9, 10].every((piece) => board().group[piece] === FIXED));
  const { pieces } = at.notes.at(-1)!.data as { pieces: number[] };
  assert.equal(new Set(pieces).size, 9, 'all of them are told to have clicked');
  // Too far from their place, or turned: they stay loose.
  const other = table({ holds: 'pieces', pieces: 12, turned: true });
  other.put(1, reach(other.board()) + 1, 0, 0);
  other.put(4, 0, 0, 1);
  other.put(0, 0, 0, 0);
  assert.deepEqual([0, 1, 4].map((piece) => other.board().group[piece]), [FIXED, 1, 4]);
});

test('whole in one piece, it is done wherever it lies', () => {
  const { at, board } = table({ holds: 'pieces', pieces: 12, turned: true });
  const { w, h } = cellOf(board());
  // On its head, piece by piece from the last corner.
  for (let piece = 0; piece < 12; piece++) {
    assert.equal(at.over, null);
    at.play({ do: 'put', piece, x: WIDE - (piece % 4) * w - w / 2 - 40, y: HIGH - Math.floor(piece / 4) * h - h / 2 - 40, turn: 2 });
  }
  assert.equal(at.over?.reason, 'Solved');
  assert.ok(board().group.every((group) => group === FIXED));
  assert.ok(board().turn.every((turn) => turn === 0));
  assert.equal(at.notes.at(-1)!.kind, 'stone');
});

test('nothing falls off the table', () => {
  const { at, board, put } = table();
  put(0, -4000, -4000);
  assert.ok(board().x[0]! > -ROOM.x && board().y[0]! > -ROOM.y);
  put(9, 800, 500);
  put(10, 800, 500);
  put(9, 2400, 2000);
  assert.equal(board().x[10]! - board().x[9]!, 300);
  assert.ok(board().x[10]! < WIDE + ROOM.x);
  at.refused({ do: 'put', piece: 3, x: 10, y: 9999 });
  at.refused({ do: 'put', piece: 3, x: 10.5, y: 10 });
  at.refused({ do: 'put', piece: 99, x: 10, y: 10 });
  at.refused({ do: 'put', piece: -0, x: 10, y: 10 });
  at.refused({ do: 'none', piece: 3 } as never);
});

test('back to the tray: loose pieces only, one by one or all', () => {
  const { at, board, put } = table();
  at.refused({ do: 'tidy' });
  put(9, 800, 500);
  put(10, 800, 500);
  put(30, -300, 200);
  put(33, 400, 0);
  at.refused({ do: 'back', piece: 9 });
  at.refused({ do: 'back', piece: 2 });
  at.play({ do: 'back', piece: 30 });
  assert.equal(board().tray.at(-1), 30);
  at.play({ do: 'tidy' });
  assert.equal(board().tray.at(-1), 33);
  assert.deepEqual([...board().pile].sort((a, b) => a - b), [9, 10]);
  at.refused({ do: 'tidy' });
});

test('what was touched last lies on top', () => {
  const { board, put } = table();
  put(9, 800, 500);
  put(30, -300, 200);
  put(9, 700, 500);
  assert.deepEqual(board().pile, [30, 9]);
});

test('a race: the same puzzle for each, and the first picture wins', () => {
  const { at, board, put } = table({ pieces: 12, turned: true }, 3);
  assert.deepEqual(board(0), board(2));
  for (let piece = 0; piece < 12; piece++) {
    if (piece < 11) put(piece, 0, 0, 0, 1);
    put(piece, 0, 0, 0, 2);
  }
  assert.deepEqual(at.over, { winners: [2], reason: 'Solved' });
  assert.deepEqual(at.view(1).progress.map((one: { done: number }) => one.done), [0, 11, 12]);
  assert.ok(at.notes.every((note) => note.only), 'the others do not hear it');
});

test('together: one table, eight pairs of hands, and all have won', () => {
  const { at, board, put } = table({ pieces: 24, way: 'together' }, 8);
  assert.equal((at.state as { boards: Board[] }).boards.length, 1);
  for (let piece = 0; piece < 24; piece++) put(piece, 5, 5, undefined, piece % 8);
  assert.equal(at.over?.winners.length, 8);
  assert.ok(board().group.every((group) => group === FIXED));
});

test('the computer player solves every kind, and its moves always hold', () => {
  for (const options of [{}, { holds: 'pieces', turned: true }, { pieces: 96 }]) {
    for (const level of [1, 2, 3] as const) {
      const { at } = table(options);
      let moves = 0;
      for (; !at.over; moves++) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      assert.equal(moves, (at.state as { boards: Board[] }).boards[0]!.x.length);
    }
  }
});

/** How long a computer player takes over a race of its own, in seconds. */
function raceTime(options: Record<string, unknown>, seat: number, level: 1 | 2 | 3, seed: number): number {
  const { at } = table(options, 3, seed);
  let ms = 0;
  while (!at.over) {
    ms += game.pace!(at.state as never, seat, level);
    at.play(game.bot(at.view(seat), { seat, level, options: at.options as never, moves: null, rng: at.ctx().rng })!, seat);
  }
  return ms / 1000;
}

test('computer players race at their level, and no seat is always the first', () => {
  const first = [0, 0, 0];
  for (let seed = 1; seed <= 20; seed++) {
    const [easy, medium, hard] = ([1, 2, 3] as const).map((level) => raceTime({}, 1, level, seed)) as [number, number, number];
    assert.ok(easy > 480 && easy < 780, `easy leaves a child time: ${easy} s`);
    assert.ok(hard * 1.4 < medium && medium * 1.4 < easy, `${easy}, ${medium}, ${hard}`);
    const times = [0, 1, 2].map((seat) => raceTime({ pieces: 24 }, seat, 2, seed));
    assert.equal(new Set(times).size, 3, 'they do not play in step');
    first[times.indexOf(Math.min(...times))]!++;
  }
  assert.ok(Math.max(...first) < 18, `${first}`);
});

test('the day has one puzzle for everyone', () => {
  const cuts = [1, 2].map((who) => {
    const day = new TestTable(game as never);
    day.must(who, 'open', { day: '2026-12-25' });
    return JSON.stringify(day.view(who).game.board);
  });
  assert.equal(cuts[0], cuts[1]);
});

test('knobs: neighbours share one line, the edge is straight, and none reaches far', () => {
  for (const [cols, rows] of [[4, 3], [12, 8]] as const) {
    const cut = { cols, rows, cut: 12345 };
    const { w, h } = cellOf(cut);
    const key = (points: number[]) => points.map((one) => Math.round(one * 10)).join();
    for (let piece = 0; piece < cols * rows; piece++) {
      const sides = outline(cut, piece);
      assert.equal(sides.length, 4);
      assert.equal(sides.filter((side) => side.length === 1).length, straight(cut, piece));
      const mine = new Set(sides.filter((side) => side.length > 1).flatMap((side) => side.map((curve) => key(curve.slice(4)))));
      for (const other of besides(cut, piece)) {
        const theirs = outline(cut, other).filter((side) => side.length > 1).flatMap((side) => side.map((curve) => key(curve.slice(4))));
        assert.ok(theirs.filter((one) => mine.has(one)).length >= 5, `${piece} and ${other} share a line`);
      }
      const { x, y } = homeOf(cut, piece);
      for (const curve of sides.flat()) for (let k = 0; k < 6; k += 2) assert.ok(Math.abs(curve[k]! - x) < w * 0.95 && Math.abs(curve[k + 1]! - y) < h * 0.95);
    }
  }
});
