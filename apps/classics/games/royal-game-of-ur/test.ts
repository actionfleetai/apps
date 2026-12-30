import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import type { Move, State } from './rules.ts';
import { plan, ROSETTES, whyNot } from './board.ts';
import { game } from './rules.ts';

/** Every square there is: three rows of eight, less two gaps. */
const SQUARES = Array.from({ length: 24 }, (_, at) => at).filter((at) => ![4, 5, 20, 21].includes(at));

testGame(game, import.meta.url, { longest: 5000 });

function set(steps: number[][], left: number[], options: Record<string, number | string | boolean> = {}, more: Partial<State> = {}) {
  const at = start(game, options);
  Object.assign(at.state, { steps: steps.map((one) => [...one]), left, rolling: false, ...more });
  return at;
}
const by = (moves: Move[]) => moves.map((move) => move.pass ? 'pass' : `${move.piece}+${move.by}>${move.to}`);
const WAIT = [0, 0, 0, 0, 0, 0, 0];

test('the paths: 14 squares or 16, all on the board, side by side, with their rosettes', () => {
  for (const [path, length, rosettes] of [['short', 14, [4, 8, 14]], ['long', 16, [4, 8, 12, 16]]] as const) {
    const { paths } = plan(start(game, { path }).state.o);
    for (const one of paths) {
      assert.equal(one.length, length);
      assert.equal(new Set(one).size, length);
      assert.ok(one.every((at) => SQUARES.includes(at)));
      assert.deepEqual(one.flatMap((at, n) => (ROSETTES.includes(at) ? [n + 1] : [])), rosettes);
      for (let n = 1; n < length; n++) assert.equal(Math.abs((one[n]! % 8) - (one[n - 1]! % 8)) + Math.abs((one[n]! >> 3) - (one[n - 1]! >> 3)), 1);
    }
    // They share the middle; on the long path the far end too.
    assert.equal(paths[0]!.filter((at) => paths[1]!.includes(at)).length, path === 'short' ? 8 : 12);
  }
});

test('the dice: four count 0 to 4; with three, nothing is 4', () => {
  const read = (dice: number, up: number) => plan(start(game, { dice }).state.o).dice.read(Array.from({ length: dice }, (_, k) => (k < up ? 1 : 0)));
  assert.deepEqual([0, 1, 2, 3, 4].map((up) => read(4, up)[0]), [0, 1, 2, 3, 4]);
  assert.deepEqual([0, 1, 2, 3].map((up) => read(3, up)[0]), [4, 1, 2, 3]);
});

test('a throw of nothing passes the turn, and any other moves', () => {
  let nothing = 0;
  for (let seed = 1; seed < 80; seed++) {
    const at = start(game, {}, { seed }).play({ roll: true });
    const sum = at.state.faces.reduce((a, b) => a + b, 0);
    assert.deepEqual([at.turn[0], at.state.rolling], sum ? [0, false] : [1, true]);
    if (!sum) nothing++;
    else assert.deepEqual(by(at.moves()), [`0+${sum}>${sum}`]);
  }
  assert.ok(nothing > 0);
});

test('one piece to a square; a rosette gives another roll', () => {
  assert.deepEqual(by(set([[2, 1, 0, 0, 0, 0, 0], WAIT], [1]).moves()), ['0+1>3']);
  const at = set([[2, 0, 0, 0, 0, 0, 0], WAIT], [2]).play({ piece: 0, by: 2, to: 4 });
  assert.deepEqual([at.turn[0], at.moves()], [0, [{ roll: true }]]);
  assert.equal(set([[2, 0, 0, 0, 0, 0, 0], WAIT], [1]).play({ piece: 0, by: 1, to: 3 }).turn[0], 1);
});

test('captures in the middle, not on your own side, nor on a rosette unless that is off', () => {
  const both = (one: number, two: number): number[][] => [[one, 0, 0, 0, 0, 0, 0], [two, 0, 0, 0, 0, 0, 0]];
  assert.deepEqual(set(both(5, 7), [2]).play({ piece: 0, by: 2, to: 7 }).state.steps, both(7, 0));
  assert.deepEqual(set(both(1, 3), [2]).play({ piece: 0, by: 2, to: 3 }).state.steps, both(3, 3));
  assert.deepEqual(by(set(both(5, 8), [3]).moves()), ['1+3>3']);
  assert.deepEqual(set(both(5, 8), [3], { safe: false }).play({ piece: 0, by: 3, to: 8 }).state.steps, both(8, 0));
  // On the long path step 13 of one side is step 15 of the other: the far corner of its own side.
  assert.deepEqual(set(both(12, 15), [1], { path: 'long' }).play({ piece: 0, by: 1, to: 13 }).state.steps, both(13, 0));
});

test('off by the exact roll, and the last piece wins', () => {
  assert.deepEqual(by(set([[13, 15, 15, 15, 15, 15, 15], WAIT], [3]).moves()), ['pass']);
  const at = set([[13, 15, 15, 15, 15, 15, 15], WAIT], [2]).play({ piece: 0, by: 2, to: 15 });
  assert.deepEqual(at.over, { winners: [0], reason: 'All pieces off the board', scores: [7, 0] });
});

test('a rival on the middle rosette is in the way, and on the last rosette nobody meets', () => {
  // The only move is onto the rosette the other side holds: it passes by itself.
  const at = start(game, { pieces: 3 });
  Object.assign(at.state, { steps: [[7, 15, 15], [8, 0, 0]], rolling: true });
  for (let k = 0; k < 40 && at.state.faces.reduce((a, b) => a + b, 0) !== 1; k++) {
    Object.assign(at.state, { turn: 0, rolling: true, left: [], again: false, steps: [[7, 15, 15], [8, 0, 0]] });
    at.play({ roll: true });
  }
  assert.deepEqual([at.turn[0], at.state.steps], [1, [[7, 15, 15], [8, 0, 0]]]);
  assert.ok(at.notes.some(({ kind }) => kind === 'pass'));
  // Both may stand on step 14: each on its own side.
  assert.equal(set([[12, 0, 0, 0, 0, 0, 0], [14, 0, 0, 0, 0, 0, 0]], [2]).play({ piece: 0, by: 2, to: 14 }).turn[0], 0);
});

test('a piece that cannot move says why', () => {
  const why = (steps: number[][], left: number[], at: number | string, more = {}) => whyNot(plan(set(steps, left).state.o), { ...set(steps, left).state, ...more }, at);
  const steps = [[1, 7, 14, 0, 0, 0, 0], [8, 0, 0, 0, 0, 0, 0]];
  assert.equal(why(steps, [1], 3, { rolling: true }), 'Roll the dice first');
  assert.equal(why(steps, [1], 'yard-0-4'), 'Your own piece is in the way');
  assert.equal(why(steps, [1], 10), 'That rosette is taken');
  assert.equal(why(steps, [2], 6), 'It needs exactly 1 to get off');
  // A piece that can move, one of the other side, an empty square.
  for (const at of [3, 11, 9, 'yard-1-2']) assert.equal(why(steps, [1], at), null);
});

test('a move has to be made when there is one, and only by the number rolled', () => {
  const at = set([[13, 1, 15, 15, 15, 15, 15], WAIT], [3]);
  assert.deepEqual(by(at.moves()), ['1+3>4']);
  at.refused({ pass: true });
  at.refused({ roll: true });
  at.refused({ piece: 0, by: 2, to: 15 });
  assert.equal(start(game).refused({ piece: 0, by: 2, to: 2 }), 'Roll first.');
});

test('the second side wins too, and nobody rolls after the end', () => {
  const at = set([WAIT, [14, 15, 15, 15, 15, 15, 15]], [1], {}, { turn: 1 }).play({ piece: 0, by: 1, to: 15 });
  assert.deepEqual([at.over?.winners, at.turn], [[1], []]);
});

test('a game that goes on for ever ends: whoever is further wins', () => {
  const at = set([[5, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]], [1], {}, { count: 3999 }).play({ piece: 0, by: 1, to: 6 });
  assert.deepEqual([at.over?.winners, at.over?.reason], [[0], 'Furthest after 4000 moves']);
});

test('level when it stops: a draw, not two winners', () => {
  const at = set([[2, 0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0, 0]], [1], {}, { count: 3999 }).play({ piece: 0, by: 1, to: 3 });
  assert.deepEqual(at.over, { winners: [], reason: 'Level after 4000 moves', scores: [0, 0] });
});

test('the computer player takes a win, a capture and a rosette when nothing speaks against it', () => {
  const mind = start(game);
  const best = (at: ReturnType<typeof set>) => game.bot(at.state, { seat: 0, level: 3, options: at.state.o, moves: at.moves(), rng: mind.ctx().rng });
  assert.equal(best(set([[14, 13, 15, 15, 15, 15, 15], WAIT], [1]))?.to, 15);
  assert.equal(best(set([[9, 1, 0, 0, 0, 0, 0], [11, 0, 0, 0, 0, 0, 0]], [2]))?.to, 11);
  assert.equal(best(set([[6, 1, 0, 0, 0, 0, 0], [5, 0, 0, 0, 0, 0, 0]], [2]))?.to, 8);
});

test('a whole table against the computer', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { bots: 3, options: { pieces: 3 } }).ok);
  assert.ok(table.view(1).yourTurn);
  for (let k = 0; k < 4000 && table.view(1).phase === 'play'; k++) {
    const view = table.view(1);
    if (view.yourTurn) assert.ok(table.send(1, 'move', { move: view.moves![0] }).ok);
    else assert.ok(table.tick());
  }
  assert.equal(table.view(1).phase, 'over');
  assert.equal(table.view(1).result?.reason, 'All pieces off the board');
});
