import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game } from './rules.ts';

testGame(game, import.meta.url, { longest: 400 });

test('three in a row wins', () => {
  const at = start(game);
  for (const to of [0, 3, 1, 4, 2]) at.play({ at: to });
  assert.deepEqual(at.over, { winners: [0], reason: 'Three in a row' });
});

test('two that cannot lose always draw', () => {
  for (let seed = 1; seed < 5; seed++) {
    const at = start(game, {}, { seed });
    while (!at.over) at.play(game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    assert.deepEqual(at.over.winners, []);
  }
});

test('nine boards: a square sends the other side to its board', () => {
  const at = start(game, { nested: true });
  at.play({ at: 4 * 9 + 2 });
  assert.ok(at.moves().every((move) => ((move.at / 9) | 0) === 2));
  at.refused({ at: 0 });
});

test('a table: sit, play, take back, clock, again', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, clock: { base: 60_000, plus: 1000 } }).ok);
  assert.equal(table.view(1).phase, 'seating');
  assert.equal(table.send(1, 'sit').ok, false);
  assert.ok(table.send(2, 'sit').ok);
  assert.equal(table.view(2).phase, 'play');
  assert.equal(table.send(2, 'move', { move: { at: 0 } }).ok, false);
  table.now += 5000;
  assert.ok(table.send(1, 'move', { move: { at: 4 }, n: 0 }).ok);
  assert.deepEqual(table.view(1).left, [56_000, 60_000]);
  assert.equal(table.view(3).yourTurn, false);
  assert.ok(table.send(1, 'undo').ok);
  assert.equal(table.view(1).n, 1, 'the other side has not agreed yet');
  assert.ok(table.send(2, 'undo').ok);
  assert.equal(table.view(1).n, 0);
  // Nobody plays: the clock runs out.
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result, { winners: [1], reason: 'Player 1 ran out of time' });
  assert.ok(table.send(1, 'again').ok);
  assert.equal(table.view(1).phase, 'over');
  assert.ok(table.send(2, 'again').ok);
  assert.equal(table.view(1).phase, 'play');
  assert.equal(table.view(2).seat, 0, 'whoever went second goes first');
  assert.ok(table.send(2, 'resign').ok);
  assert.deepEqual(table.view(1).result?.winners, [1]);
});

test('a table against the computer: pause, and undo at once', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { bots: 3 }).ok);
  assert.ok(table.send(1, 'move', { move: { at: 0 } }).ok);
  assert.ok(table.send(1, 'pause').ok);
  assert.equal(table.desk.next(), null);
  assert.ok(table.send(1, 'resume').ok);
  assert.ok(table.tick());
  assert.equal(table.view(1).n, 2);
  assert.ok(table.send(1, 'undo').ok);
  assert.equal(table.view(1).n, 0);
});
