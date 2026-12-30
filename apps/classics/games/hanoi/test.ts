import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, home, type Board, type Move } from './rules.ts';

// Moved at random, it goes on to the limit: four players with 4 × 728 moves each, for six discs and neighbours only.
testGame(game, import.meta.url, { longest: 4 * 4 * 728, games: FULL ? 12 : 2 });

type At = Trial<any, Move>;
const boardOf = (at: At, seat = 0): Board => at.state.boards[at.state.shared ? 0 : seat];
const best = (at: At, seat = 0): Move => game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: at.moves(seat), rng: at.ctx().rng })!;
const alone = (options = {}, seed = 1): At => start(game, options, { seats: 1, seed });
const legalTower = ({ pegs, sizes }: Board) => pegs.every((peg) => peg.every((disc, n) => n === 0 || (disc - 1) % sizes <= (peg[n - 1]! - 1) % sizes));

test('never a larger disc on a smaller one', () => {
  const at = alone();
  assert.deepEqual(at.moves(), [{ from: 0, to: 1 }, { from: 0, to: 2 }]);
  at.play({ from: 0, to: 1 });
  assert.equal(at.refused({ from: 0, to: 1 }), 'A larger disc cannot go on a smaller one.');
  assert.equal(at.refused({ from: 2, to: 1 }), 'There is no disc on that peg.');
  assert.equal(at.refused({ from: 1, to: 1 }), 'Choose another peg.');
  assert.equal(at.refused({ from: 0, to: 3 }), 'There is no such peg.');
  for (const odd of [{ from: '0', to: 0 }, { from: '0', to: '2' }, { from: [0], to: 2 }, { from: 0, to: 'length' }, { from: 0 }]) assert.equal(at.refused(odd as never), 'There is no such peg.', JSON.stringify(odd));
  at.play({ from: 0, to: 2 }).play({ from: 1, to: 2 });
  assert.deepEqual(boardOf(at).pegs, [[4, 3], [], [2, 1]]);
  assert.equal(boardOf(at).moves, 3);
});

test('three pegs take 2ⁿ − 1 moves', () => {
  for (let discs = 3; discs <= 9; discs++) assert.equal(boardOf(alone({ discs })).least, 2 ** discs - 1);
});

test('four pegs take what Frame and Stewart said', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9].map((discs) => boardOf(alone({ discs, pegs: 4 })).least), [5, 9, 13, 17, 25, 33, 41]);
});

test('neighbours only: 3ⁿ − 1 moves, and never over a peg', () => {
  for (let discs = 3; discs <= 6; discs++) assert.equal(boardOf(alone({ discs, near: true })).least, 3 ** discs - 1);
  const at = alone({ near: true });
  assert.equal(at.refused({ from: 0, to: 2 }), 'A disc moves only to the peg beside it.');
  assert.deepEqual(at.moves(), [{ from: 0, to: 1 }]);
});

test('the hints lead home in the fewest moves, in every variant and from anywhere', () => {
  for (const options of [{}, { discs: 6, pegs: 4 }, { discs: 4, near: true }, { discs: 4, pegs: 4, near: true }, { discs: 5, start: 'both' }, { discs: 6, start: 'start' }, { two: true, discs: 3 }, { two: true }, { two: true, start: 'both' }, { two: true, near: true }]) {
    for (let seed = 1; seed < 4; seed++) {
      const at = alone(options, seed);
      const { least } = boardOf(at);
      while (!at.over) {
        at.play(best(at));
        assert.ok(legalTower(boardOf(at)));
      }
      assert.deepEqual(at.over, { winners: [0], reason: `The fewest there can be: ${least} moves`, scores: [least] }, JSON.stringify(options));
    }
  }
});

test('the hint is right after a detour too', () => {
  const at = alone({ discs: 3 });
  at.play({ from: 0, to: 1 });
  let more = 0;
  for (; !at.over; more++) at.play(best(at));
  assert.equal(more, 7, 'the first disc went the wrong way: one step more');
  assert.deepEqual(at.over, { winners: [0], reason: '7 would do. It took 8 moves', scores: [8] });
});

test('from any position there is a best move, and it is legal', () => {
  for (const options of [{ discs: 5 }, { two: true }, { two: true, near: true }, { discs: 5, pegs: 4 }]) {
    const at = alone(options);
    for (let n = 0; n < 150 && !at.over; n++) {
      const move = best(at);
      assert.ok(at.moves().some((one) => one.from === move.from && one.to === move.to));
      at.play(at.ctx().rng.pick(at.moves()));
    }
  }
});

test('scrambled: legal, not over at once, and new each time', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    const board = boardOf(alone({ discs: 5, start: 'both' }, seed));
    assert.ok(legalTower(board));
    assert.ok(legalTower({ ...board, pegs: board.goal }));
    assert.ok(board.least >= 10 && board.least <= 31, `${board.least} moves`);
    assert.deepEqual(board.goal.flat().sort(), [1, 2, 3, 4, 5]);
    seen.add(JSON.stringify([board.pegs, board.goal]));
  }
  assert.ok(seen.size > 18);
  assert.deepEqual(boardOf(alone({ discs: 5, start: 'start' })).goal, [[], [], [5, 4, 3, 2, 1]], 'a scrambled start still ends as a tower');
});

test('two colours: two towers of each in turn, sorted in the end', () => {
  const at = alone({ two: true, discs: 3 });
  const board = boardOf(at);
  assert.deepEqual(board.pegs, [[3, 5, 1], [], [6, 2, 4]]);
  assert.deepEqual(board.goal, [[3, 2, 1], [], [6, 5, 4]]);
  assert.equal(home(board), 2, 'the largest two are in place');
  // A disc may lie on the other of its size.
  at.play({ from: 0, to: 2 });
  assert.deepEqual(boardOf(at).pegs[2], [6, 2, 4, 1]);
  at.refused({ from: 0, to: 2 });
});

test('options that do not go together', () => {
  const wrong = (options: object) => game.check!({ discs: 4, pegs: 3, start: 'tower', near: false, two: false, way: 'race', ...options } as never);
  assert.ok(wrong({ two: true, pegs: 4 }));
  assert.ok(wrong({ two: true, discs: 5 }));
  assert.ok(wrong({ near: true, discs: 7 }));
  assert.equal(wrong({ near: true, discs: 6 }), null);
});

test('it ends when the moves run out', () => {
  const at = alone();
  const { limit } = boardOf(at);
  for (let n = 0; n < limit; n++) at.play({ from: n % 2, to: 1 - (n % 2) });
  assert.deepEqual(at.over, { winners: [], reason: 'Out of moves', scores: [limit] });
});

test('a race: the fewest moves win, though not the first to finish', () => {
  const at = start(game, { discs: 3 }, { seats: 2 }) as At;
  at.play({ from: 0, to: 1 }, 0);
  while (at.turn.includes(0)) at.play(best(at, 0), 0);
  assert.deepEqual(at.turn, [1], 'the other can still do better');
  while (!at.over) at.play(best(at, 1), 1);
  assert.deepEqual(at.over.winners, [1]);
  assert.deepEqual(at.over.scores, [8, 7]);
});

test('a race: over once nobody can do better, and of two with as few the first wins', () => {
  const at = start(game, { discs: 3 }, { seats: 2 }) as At;
  for (let n = 0; n < 6; n++) for (const seat of [1, 0]) at.play(best(at, seat), seat);
  assert.deepEqual(at.turn, [0, 1]);
  at.play(best(at, 1), 1);
  assert.deepEqual(at.over!.winners, [1], 'the other can only do as well, and later');
  const slow = start(game, { discs: 3 }, { seats: 2 }) as At;
  for (let n = 0; n < 7; n++) slow.play({ from: n % 2, to: 1 - (n % 2) }, 1);
  while (!slow.over) slow.play(best(slow, 0), 0);
  assert.deepEqual(slow.over.winners, [0]);
  const long = start(game, { discs: 3 }, { seats: 2 }) as At;
  for (let n = 0; n < 9; n++) long.play({ from: n % 2, to: 1 - (n % 2) }, 1);
  long.play({ from: 0, to: 1 }, 0);
  while (!long.over) long.play(best(long, 0), 0);
  assert.deepEqual(long.over, { winners: [0], reason: '7 would do. It took 8 moves. Nobody else can beat that now', scores: [8, 9] });
});

test('a race: over at once when someone needs only the least', () => {
  const at = start(game, {}, { seats: 2 }) as At;
  while (at.turn.includes(0)) at.play(best(at, 0), 0);
  assert.deepEqual(at.over?.winners, [0], 'the other has not moved, and could only do as well');
  assert.deepEqual(at.over!.scores, [15, 0]);
});

test('a race: whoever can no longer do better is out, and the rest play on', () => {
  const at = start(game, {}, { seats: 3 }) as At;
  const wander = (moves: number, seat: number) => { for (let n = 0; n < moves; n++) at.play({ from: n % 2, to: 1 - (n % 2) }, seat); };
  wander(4, 0);
  wander(6, 1);
  while (at.turn.includes(0)) at.play(best(at, 0), 0);
  assert.equal(boardOf(at, 0).moves, 19);
  assert.deepEqual(at.turn, [2], 'six moves for nothing are too many against four');
  at.play({ from: 0, to: 2 }, 2);
  assert.deepEqual(at.turn, [2]);
  while (!at.over) at.play(best(at, 2), 2);
  assert.deepEqual(at.over.winners, [2]);
  assert.deepEqual(at.over.scores, [19, 6, 16]);
});

test('together: one tower, and everyone wins', () => {
  const at = start(game, { discs: 3, way: 'together' }, { seats: 3 }) as At;
  for (let seat = 0; !at.over; seat = (seat + 1) % 3) at.play(best(at, seat), seat);
  assert.deepEqual(at.over.winners, [0, 1, 2]);
  assert.deepEqual(at.over.scores, [7, 7, 7]);
});

test('alone, a move can be taken back, and then it does not count', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 1 }).must(1, 'move', { move: { from: 0, to: 1 } }).must(1, 'undo');
  assert.equal((table.view(1).game as any).board.moves, 0);
});
