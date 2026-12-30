import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, type Move, type Seen } from './rules.ts';
import { fuse, highest, stepOf, value, type Join } from './tiles.ts';

// On 6 × 6 by Fibonacci numbers even slides at random go on to the last of the 20,000 moves, for each in a race.
testGame(game, import.meta.url, { longest: 100_000 });

type Options = Parameters<typeof start>[1];
/** A game with the board laid out by hand: steps, row by row, 0 for an empty place. */
function laid(steps: number[], options: Options = {}, seats = 1) {
  const at = start(game, { size: Math.sqrt(steps.length), ...options }, { seats });
  for (const board of at.state.boards) {
    board.cells = steps.map((step) => (step ? { id: board.next++, step } : null));
  }
  return at;
}
const go = (at: ReturnType<typeof laid>, to: Move['to'], seat = 0) => at.play({ to }, seat);
/** The steps on the board, without the new tile. */
const old = (at: ReturnType<typeof laid>) => {
  const { cells, fresh } = at.state.boards[0]!;
  return cells.map((tile) => (tile && tile.id !== fresh ? tile.step : 0));
};
const over = (at: ReturnType<typeof laid>) => game.over(at.state);
const row = (steps: number[], join: Join = 'twos') => {
  const at = laid([...steps, ...Array(steps.length * (steps.length - 1)).fill(0)], { join, goal: 0 });
  go(at, 'left');
  return old(at).slice(0, steps.length);
};
const ways = (at: ReturnType<typeof laid>) => at.moves(0).map((move) => move.to);

test('two alike join, once in a slide, the pair nearest the wall first', () => {
  assert.deepEqual(row([1, 0, 0, 1]), [2, 0, 0, 0]);
  assert.deepEqual(row([1, 1, 1, 0]), [2, 1, 0, 0]);
  assert.deepEqual(row([1, 1, 1, 1]), [2, 2, 0, 0]);
  assert.deepEqual(row([2, 1, 1, 0]), [2, 2, 0, 0], 'what has just been made does not join again');
  assert.deepEqual(row([0, 1, 2, 1]), [1, 2, 1, 0], 'others between them keep two apart');
});
test('the wall that the tiles slide to counts, in all four ways', () => {
  const column = [1, 0, 0, 1, 0, 0, 1, 0, 0];
  const down = laid(column, { goal: 0 });
  go(down, 'down');
  assert.deepEqual(old(down), [0, 0, 0, 1, 0, 0, 2, 0, 0]);
  const up = laid(column, { goal: 0 });
  go(up, 'up');
  assert.deepEqual(old(up), [2, 0, 0, 1, 0, 0, 0, 0, 0]);
  const right = laid([1, 1, 1, 0, 0, 0, 0, 0, 0], { goal: 0 });
  go(right, 'right');
  assert.deepEqual(old(right), [0, 1, 2, 0, 0, 0, 0, 0, 0]);
});
test('by threes: three alike in a line triple, two do not', () => {
  assert.deepEqual(row([0, 1, 1, 0, 0], 'threes'), [1, 1, 0, 0, 0]);
  assert.deepEqual(row([1, 0, 1, 1, 1], 'threes'), [2, 1, 0, 0, 0]);
  assert.deepEqual(row([2, 1, 1, 1, 2], 'threes'), [2, 2, 2, 0, 0]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((step) => value('threes', step)), [1, 3, 9, 27, 81, 243]);
});
test('Fibonacci: neighbours add up, and two 1s', () => {
  assert.deepEqual(row([1, 1, 0, 0], 'fibonacci'), [2, 0, 0, 0]);
  assert.deepEqual(row([1, 2, 3, 0], 'fibonacci'), [3, 3, 0, 0]);
  assert.deepEqual(row([3, 0, 3, 5], 'fibonacci'), [3, 3, 5, 0], 'two alike do not join');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 15].map((step) => value('fibonacci', step)), [1, 2, 3, 5, 8, 13, 987]);
  assert.equal(fuse('fibonacci', [4, 5], 0), 2);
});
test('a join scores what it makes; a new tile comes after every slide', () => {
  const at = laid([3, 3, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  go(at, 'left');
  const board = at.state.boards[0]!;
  assert.equal(board.score, 16 + 8);
  assert.equal(board.cells.filter(Boolean).length, 3);
  const fresh = board.cells.find((tile) => tile?.id === board.fresh)!;
  assert.ok(fresh.step === 1 || fresh.step === 2);
  assert.equal(board.joined.length, 4);
});
test('a tile keeps its id as it slides, and what is made gets a new one', () => {
  const at = laid([0, 0, 5, 1, 0, 1, 0, 0, 0], { goal: 0 });
  const [stays, ...pair] = [2, 3, 5].map((k) => at.state.boards[0]!.cells[k]!.id);
  go(at, 'left');
  const { cells, joined } = at.state.boards[0]!;
  assert.equal(cells[0]!.id, stays);
  assert.deepEqual(joined.map((one) => [one.id, one.at]), pair.map((id) => [id, 3]));
  assert.ok(!pair.includes(cells[3]!.id));
});
test('a slide that moves nothing is refused, and no tile comes', () => {
  const at = laid([1, 2, 0, 0, 0, 0, 0, 0, 0], { goal: 0 });
  assert.deepEqual(ways(at), ['down', 'right']);
  at.refused({ to: 'left' });
  at.refused({ to: 'back' });
  at.refused({ to: 'stop' });
  assert.equal(at.state.boards[0]!.made, 0);
});

test('taking back: three times, with the same luck again', () => {
  const at = start(game, {}, { seats: 1 });
  const first = JSON.stringify(at.state.boards[0]!.cells);
  const to = ways(at)[0]!;
  go(at, to);
  const second = JSON.stringify(at.state.boards[0]!.cells);
  for (let k = 0; k < 3; k++) {
    go(at, 'back');
    assert.equal(JSON.stringify(at.state.boards[0]!.cells), first);
    assert.equal(at.state.boards[0]!.score, 0);
    assert.equal(at.state.boards[0]!.made, 0);
    go(at, to);
    assert.equal(JSON.stringify(at.state.boards[0]!.cells.map((tile) => tile?.step)), JSON.stringify((JSON.parse(second) as ({ step: number } | null)[]).map((tile) => tile?.step)));
  }
  assert.ok(!ways(at).includes('back'));
  at.refused({ to: 'back' });
});
test('taking back: never, or freely', () => {
  const never = start(game, { undo: 0 }, { seats: 1 });
  go(never, ways(never)[0]!);
  assert.ok(!ways(never).includes('back'));
  const free = start(game, { undo: -1 }, { seats: 1 });
  for (let k = 0; k < 10; k++) go(free, ways(free).find((to) => to !== 'back')!);
  for (let k = 0; k < 10; k++) go(free, 'back');
  assert.equal(free.state.boards[0]!.made, 0);
});

/** One empty place, and one slide left. What lands then stays there. */
const LAST = [4, 5, 6, 5, 4, 5, 6, 3, 0];
test('nothing slides and nothing can be taken back: it is lost', () => {
  const at = laid(LAST, { goal: 128, undo: 0 });
  go(at, 'right');
  assert.deepEqual(at.over?.winners, []);
  assert.match(at.over!.reason, /^No moves left\. Best tile 64 after 1 move$/);
});
test('nothing slides, but a move may be taken back: finish, or go back', () => {
  const at = laid(LAST, { goal: 128 });
  go(at, 'right');
  assert.equal(over(at), null);
  assert.deepEqual(ways(at), ['back', 'stop']);
  go(at, 'back');
  assert.ok(ways(at).includes('right'));
  go(at, 'right');
  go(at, 'stop');
  assert.deepEqual(at.over?.winners, []);
  assert.equal(at.turn.length, 0);
});
test('the goal does not end it: go on, or finish and win', () => {
  const at = laid([6, 6, 0, 0, 0, 0, 0, 0, 0], { goal: 128 });
  go(at, 'left');
  assert.equal(over(at), null);
  assert.ok(at.notes.some((note) => note.kind === 'good'));
  assert.ok(ways(at).includes('stop') && ways(at).length > 2);
  go(at, ways(at)[0]!);
  go(at, 'stop');
  assert.deepEqual(at.over, { winners: [0], reason: 'Best tile 128 after 2 moves', scores: at.over!.scores });
});
test('endless: any end counts, and from 512 on you may finish', () => {
  const at = laid([7, 7, 0, 0, 0, 0, 0, 0, 0], { goal: 0 });
  go(at, 'left');
  assert.ok(!ways(at).includes('stop'));
  const more = laid([8, 8, 0, 0, 0, 0, 0, 0, 0], { goal: 0 });
  go(more, 'left');
  go(more, 'stop');
  assert.deepEqual(more.over?.winners, [0]);
});
test('a limit of moves ends it', () => {
  const at = start(game, { goal: 0, moves: 100, size: 6 }, { seats: 1 });
  while (!at.over) go(at, ways(at)[0]!);
  assert.equal(at.state.boards[0]!.made, 100);
  assert.deepEqual(at.over.winners, [0]);
});

test('to and fro for ever is not possible, even with taking back freely', () => {
  const at = start(game, { undo: -1 }, { seats: 1 });
  let backs = 0;
  for (let n = 0; n < 2000; n++) {
    const back = ways(at).includes('back');
    go(at, back ? 'back' : ways(at)[0]!);
    if (back) backs++;
    else if (backs === 500) break;
  }
  assert.equal(backs, 500);
  assert.ok(!ways(at).includes('back') && ways(at).length > 0, 'the game goes on without it');
});

test('a race: the same tiles for the same slides', () => {
  const at = start(game, {}, { seats: 3 });
  const board = (n: number) => JSON.stringify([at.state.boards[n]!.cells, at.state.boards[n]!.score]);
  for (let k = 0; k < 20; k++) {
    const to = ways(at).find((way) => way !== 'back')!;
    for (const seat of [2, 0, 1]) go(at, to, seat);
  }
  assert.equal(board(0), board(1));
  assert.equal(board(0), board(2));
});
test('a race: first to the goal wins', () => {
  const at = laid([6, 6, 0, 0, 0, 0, 0, 0, 0], { goal: 128 }, 2);
  go(at, 'left', 1);
  assert.deepEqual(at.over && [at.over.winners, at.over.reason], [[1], 'First to 128']);
});
test('a race: the highest score wins once the others are done and behind', () => {
  const at = laid(LAST, { goal: 0, undo: 0 }, 2);
  const [first, second] = at.state.boards;
  first!.score = 100;
  go(at, 'right', 0);
  assert.equal(over(at), null, 'the other may still catch up');
  second!.score = 200;
  assert.deepEqual(at.over?.winners, [1]);
  assert.equal(at.over?.reason, 'The highest score');
});
test('a race without a goal or a limit is 500 moves each', () => {
  const at = start(game, { goal: 0, size: 6 }, { seats: 2 });
  at.state.boards[0]!.made = 499;
  go(at, ways(at)[0]!, 0);
  assert.deepEqual(at.state.done, [0]);
});
test('together: one board, and anyone slides', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  go(at, ways(at)[0]!, 1);
  go(at, ways(at)[0]!, 0);
  assert.equal(at.state.boards.length, 1);
  assert.equal(at.state.boards[0]!.made, 2);
});

test('a goal has to fit on the board', () => {
  assert.equal(highest('twos', 9), 10, '1024 is the most that nine places can hold');
  const o = { size: 3, join: 'twos', goal: 2048, undo: 3, moves: 0, way: 'race' };
  assert.match(game.check!(o as never)!, /2048 never fits/);
  assert.equal(game.check!({ ...o, goal: 1024 } as never), null);
  assert.match(game.check!({ ...o, join: 'threes', goal: 512 } as never)!, /729 never fits/);
  assert.equal(value('fibonacci', stepOf('fibonacci', 512)), 610);
});
test('a goal has to be within reach of the moves', () => {
  const o = { size: 4, join: 'twos', goal: 2048, undo: 3, moves: 500, way: 'race' };
  assert.match(game.check!(o as never)!, /2048 takes more than 500 moves/);
  assert.equal(game.check!({ ...o, goal: 1024 } as never), null);
  assert.match(game.check!({ ...o, join: 'fibonacci', goal: 512 } as never)!, /610 takes more/);
});
test('nobody is told which tiles come next, not by the board of another either', () => {
  const at = laid(LAST, { goal: 0, undo: 0 }, 2);
  for (const seat of [0, 1, null]) assert.doesNotMatch(JSON.stringify(at.view(seat)), /"(seed|past)"/);
  at.state.boards[1]!.score = 100;
  go(at, 'right', 1);
  assert.equal(over(at), null);
  assert.equal(at.view(0).others.length, 0, 'who still plays does not see what came to the other');
  assert.equal(at.view(1).others.length, 1, 'who is done does');
  go(at, 'right', 0);
  assert.equal(at.view(0).others.length, 1, 'and everyone at the end');
});
test('together: a computer player does not finish while a move can be taken back', () => {
  const at = laid(LAST, { goal: 128, way: 'together' }, 2);
  const bot = () => game.bot(at.view(1), { seat: 1, level: 3, options: at.options as never, moves: at.moves(1), rng: at.ctx().rng });
  go(at, 'right');
  assert.deepEqual(ways(at), ['back', 'stop']);
  assert.equal(bot(), null);
  go(at, 'back');
  assert.notEqual(bot(), null);
});
test('the hard computer player makes points of what it has before the moves run out', () => {
  let won = 0;
  const score = (level: 2 | 3, seed: number) => {
    const at = start(game, { goal: 0, undo: 0, moves: 100 }, { seats: 1, seed });
    while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    return at.over.scores![0]!;
  };
  for (let seed = 1; seed <= 10; seed++) won += Math.sign(score(3, seed) - score(2, seed));
  assert.ok(won >= 6, `ahead by ${won} of 10`);
});
test('each level of the computer player is better than the one before', () => {
  const sum = ([1, 2, 3] as const).map((level) => {
    let score = 0;
    for (let seed = 1; seed <= (FULL ? 12 : 5); seed++) {
      const at = start(game, { size: 3, goal: 0, undo: 0 }, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0) as { board: Seen } as never, { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      score += at.over.scores![0]!;
    }
    return score;
  });
  assert.ok(sum[0]! * 2 < sum[1]! && sum[1]! < sum[2]!, sum.join(', '));
});
test('the day’s board: played by one, the score counts', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
  assert.ok(table.send(1, 'move', { move: table.view(1).moves![0] }).ok);
  assert.equal(table.view(1).phase, 'play');
  assert.equal(table.view(1).may.undo, false, 'taking back is a move of the game');
});
