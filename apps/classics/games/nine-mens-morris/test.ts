import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { nameOf } from './boards.ts';
import { board, game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url);

type At = Trial<State, Move>;
const point = (at: At, name: string) => board(at.state).points.findIndex((_, n) => nameOf(board(at.state), n) === name);
/** "a7" puts a man down, "a7-a4" moves one, "xa7" takes one. */
const read = (at: At, text: string): Move => {
  const names = text.replace('x', '').split('-').map((name) => point(at, name));
  return text[0] === 'x' ? { take: names[0]! } : names.length > 1 ? { from: names[0]!, to: names[1]! } : { at: names[0]! };
};
const play = (at: At, moves: string): At => {
  for (const one of moves.split(' ')) at.play(read(at, one));
  return at;
};
const refused = (at: At, move: string) => at.refused(read(at, move));
/** A position in the middle of a game: all men are down, unless `hand` says how many are not. */
function set(options: Record<string, number | boolean>, light: string, dark: string, more: Partial<State> = {}): At {
  const at = start(game, options);
  at.state.hand = [0, 0];
  for (const [n, names] of [light, dark].entries()) for (const name of names.split(' ')) at.state.cells[point(at, name)] = (n + 1) as 1 | 2;
  Object.assign(at.state, more);
  return at;
}
const names = (at: At, moves: Move[]) => moves.map((move) => game.say(at.state, at.turn[0]!, move)).sort().join(' ');

test('the boards: points, and roads of three', () => {
  for (const [men, diagonals, points, mills, steps] of [[3, false, 9, 6, 24], [3, true, 9, 8, 32], [6, false, 16, 8, 40], [6, true, 16, 8, 48], [9, false, 24, 16, 64], [10, false, 24, 16, 64], [12, true, 24, 20, 80]] as const) {
    const { points: all, mills: rows, near } = board(start(game, { men, diagonals }).state);
    assert.deepEqual([all.length, rows.length, near.flat().length], [points, mills, steps], `${men} men`);
    near.forEach((steps, at) => steps.forEach((to) => assert.ok(near[to]!.includes(at), 'a road goes both ways')));
  }
});

test('first every man is put down, by turns, and only then may they slide', () => {
  const at = start(game);
  play(at, 'a7 d7');
  assert.match(refused(at, 'a7-a4'), /Put all your men/);
  assert.match(refused(at, 'd7'), /not free/);
  play(at, 'g4 a4 d6 d5 b6 f6 f4 g7 b2 c4 d3 e3 a1 g1 d2 c5');
  assert.deepEqual(at.state.hand, [0, 0]);
  assert.match(refused(at, 'c3'), /All your men are on the board/);
  assert.match(refused(at, 'd7-c5'), /your own men/);
  assert.match(refused(at, 'd6-e4'), /one step along a line/);
  assert.match(refused(at, 'd6-d7'), /not free/);
});

test('a man slides one step along a line, never over a corner of the board', () => {
  const at = set({}, 'c5 a1 g1 b2', 'a7 d7 g7 b6');
  assert.equal(names(at, at.moves()), 'a1–a4 a1–d1 b2–b4 b2–d2 c5–c4 c5–d5 g1–d1 g1–g4');
  const lines = set({ diagonals: true }, 'c5 a1 g1 b2', 'a7 d7 g7 b4');
  assert.ok(names(lines, lines.moves()).includes('b2–c3') && names(lines, lines.moves()).includes('c5–b6'), 'with diagonals, over the corners too');
});

test('a mill takes a man, as a move of its own, and the turn stays until it is done', () => {
  const at = play(start(game), 'a7 a1 d7 d1 g7');
  assert.equal(at.state.take, 1);
  assert.deepEqual(at.turn, [0]);
  assert.equal(names(at, at.moves()), '× a1 × d1');
  assert.match(refused(at, 'g4'), /take one of their men/);
  assert.match(refused(at, 'xa7'), /take one of their men/);
  play(at, 'xd1');
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.state.taken, [1, 0]);
  assert.ok(at.notes.some(({ kind }) => kind === 'capture'));
});

test('men in a mill are safe while another stands free, and only then', () => {
  const at = set({}, 'a7 d7 g4 b2', 'a1 d1 g1 f4');
  play(at, 'g4-g7');
  assert.equal(names(at, at.moves()), '× f4');
  assert.match(refused(at, 'xa1'), /safe/);
  const all = set({}, 'a7 d7 g4 b2', 'a1 d1 g1 b6 d6 f6');
  play(all, 'g4-g7');
  assert.equal(all.moves().length, 6, 'all are in mills, so any may go');
});

test('sliding out of a mill and back closes it again', () => {
  const at = set({}, 'a7 d7 g7 b2', 'a1 c3 c4 f4 e3');
  play(at, 'g7-g4 f4-f2 g4-g7');
  assert.equal(at.state.take, 1);
  const staying = set({}, 'a7 d7 g7 b2', 'a1 c3 c4 f4 e3');
  play(staying, 'b2-b4');
  assert.equal(staying.state.take, 0, 'a mill that just stands takes nothing');
});

test('two mills at once take one man, or one for each', () => {
  const at = (each: boolean) => set({ each }, 'a7 g7 d6 d5', 'a1 d1 g4 b2 f2 c4', { hand: [1, 1] });
  const one = play(at(false), 'd7');
  assert.equal(one.state.closed.length, 2);
  assert.equal(one.state.take, 1);
  const two = play(at(true), 'd7 xa1');
  assert.deepEqual([two.turn[0], two.state.take], [0, 1]);
  play(two, 'xd1');
  assert.deepEqual([two.turn[0], two.state.taken[0]], [1, 2]);
});

test('with two men left you have lost, before the second of two is taken', () => {
  const at = play(set({ each: true }, 'a7 g7 d6 d5', 'a1 b2 f4', { hand: [1, 0] }), 'd7 xa1');
  assert.deepEqual(at.over, { winners: [0], reason: 'Only two men left' });
  const early = play(set({}, 'a7 d7', 'a1 b2', { hand: [1, 1] }), 'g7 xa1');
  assert.deepEqual(early.over?.winners, [0], 'men still in the hand count');
  assert.equal(play(set({}, 'a7 d7', 'a1 b2', { hand: [1, 2] }), 'g7 xa1').over, null);
});

test('three men left may fly, if the game has it', () => {
  const at = set({}, 'a7 d5 g1', 'a1 b2 f4 c4');
  assert.equal(at.moves().length, 3 * 17);
  play(at, 'a7-e3');
  assert.match(refused(at, 'a1-g7'), /one step/);
  const waiting = set({ early: true }, 'a7 d5', 'a1 b2 f4 c4', { hand: [1, 0] });
  assert.match(refused(waiting, 'a7-e3'), /one step/, 'not while one is still in the hand');
  assert.match(refused(set({ fly: false }, 'a7 d5 g1', 'a1 b2 f4 c4'), 'a7-e3'), /one step/);
});

test('whoever cannot move has lost', () => {
  const at = set({}, 'a4 d6 g4 d2', 'a7 d7 g7 e3', { turn: 1 });
  play(at, 'e3-e4 d6-b6');
  assert.equal(at.over, null, 'dark can still slide down from d7');
  const shut = set({}, 'a4 b6 g4 d2', 'a7 d7 g7 g1 d1');
  play(shut, 'b6-d6');
  assert.equal(shut.over, null, 'dark still has a1');
  const stuck = set({}, 'a4 b6 g4 a1 d2', 'a7 d7 g7 g1 d1');
  play(stuck, 'b6-d6');
  assert.deepEqual(stuck.over, { winners: [0], reason: 'No man can move' });
});

test('the same position three times is a draw', () => {
  const at = set({}, 'a7 d5 g1 b4', 'a1 b2 f4 c4');
  play(at, 'a7-d7 f4-f6 d7-a7 f6-f4 a7-d7 f4-f6 d7-a7 f6-f4');
  assert.equal(at.over, null);
  play(at, 'a7-d7');
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});

test('50 moves each without a mill are a draw, and a mill starts the count again', () => {
  const at = set({}, 'a7 d7 g4 b2', 'a1 c3 c4 f4', { quiet: 99 });
  assert.deepEqual(play(at, 'b2-b4').over, { winners: [], reason: 'No mill in 50 moves' });
  const mill = play(set({}, 'a7 d7 g4 b2', 'a1 c3 c4 f4', { quiet: 99 }), 'g4-g7 xa1');
  assert.equal(mill.over, null);
  assert.equal(mill.state.quiet, 0);
});

test('twelve men: the diagonals make mills, and a full board without one is a draw', () => {
  const at = play(start(game, { men: 12, diagonals: true }), 'a7 a4 b6 d7 c5');
  assert.equal(at.state.take, 1);
  const full = set({ men: 12, diagonals: true }, 'a7 b6 d6 f6 g4 f4 c4 b4 e3 d3 a1 d2', 'd7 g7 c5 d5 e5 a4 e4 c3 b2 f2 g1', { hand: [0, 1], turn: 1 });
  play(full, 'd1');
  assert.deepEqual(full.over, { winners: [], reason: 'The board is full' });
});

test('three men: the first three in a row wins, and nothing is taken', () => {
  const at = play(start(game, { men: 3, diagonals: true }), 'a3 b3 b2 a1 c1');
  assert.deepEqual(at.over, { winners: [0], reason: 'Three in a row' });
  const later = play(start(game, { men: 3, diagonals: true }), 'a3 b2 c3 b3 b1 c2 b1-a2 c2-b1');
  assert.deepEqual(later.over?.winners, [1]);
});

test('six men: the squares are joined in the middle, and that makes no mill', () => {
  const at = play(start(game, { men: 6, fly: false }), 'a5 a3 b4 b3 e5 d3');
  assert.equal(at.state.take, 0);
  play(at, 'c5');
  assert.equal(at.state.take, 1);
});

test('moving early: slide or put down, as you like', () => {
  const at = play(start(game, { men: 10, early: true }), 'a7 d2 a7-d7');
  assert.deepEqual(at.state.hand, [9, 9]);
  assert.equal(at.state.quiet, 1);
});

test('a move of the wrong shape is refused, even when it reads like a right one', () => {
  const wrong = (at: At, moves: unknown[]) => moves.forEach((move) => at.refused(move as Move));
  wrong(start(game), [null, {}, { at: '4' }, { at: [4] }, { at: 24 }, { at: -1 }, { at: 'length' }, { at: 4, to: 5 }, { from: 0, to: 1 }, { take: 0 }]);
  const flying = set({}, 'a7 d5 g1', 'a1 b2 f4 c4');
  const { from, to } = read(flying, 'a7-e3') as { from: number; to: number };
  wrong(flying, [{ from: `${from}`, to }, { from, to: `${to}` }, { from: [from], to }, { from, to, take: 0 }, { from, to: from }, { from }, { at: to }]);
  const mill = play(start(game), 'a7 a1 d7 d1 g7');
  wrong(mill, [{ take: `${point(mill, 'a1')}` }, { take: point(mill, 'a4') }, { take: null }]);
});

test('three mills at once, at a corner with diagonals, take three', () => {
  const at = play(set({ men: 12, diagonals: true, each: true }, 'd7 g7 a4 a1 b6 c5', 'd1 g1 f4 e3 d5 c4', { hand: [1, 0] }), 'a7');
  assert.equal(at.state.take, 3);
  play(at, 'xd1 xg1 xf4');
  assert.deepEqual([at.turn[0], at.state.taken[0]], [1, 3]);
});

test('once it is over it is nobody’s turn', () => {
  const at = play(start(game, { men: 3, diagonals: true }), 'a3 b3 b2 a1 c1');
  assert.deepEqual(game.turn(at.state), []);
});

test('the computer takes a draw only once all men are down, and never when it is ahead', () => {
  const agrees = (at: At) => [0, 1].map((seat) => game.agrees!(at.state, seat));
  assert.deepEqual(agrees(start(game)), [false, false]);
  assert.deepEqual(agrees(set({}, 'a7 d7 g4 b2', 'a1 c3 c4 f4')), [true, true]);
  assert.deepEqual(agrees(set({}, 'a7 d7 g4 b2 d3', 'a1 c3 c4 f4')), [false, true]);
  assert.deepEqual(agrees(play(set({}, 'a7 d7 g4 b2', 'a1 c3 c4 f4'), 'g4-g7')), [false, true], 'a man about to be taken counts');
});

test('a table: the clock, a mill in one turn, and an agreed draw', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).must(2, 'sit');
  const spot = (name: string) => point(start(game), name);
  for (const [n, name] of ['a7', 'a1', 'd7', 'd1', 'g7'].entries()) table.must((n % 2) + 1, 'move', { move: { at: spot(name) } });
  assert.equal(table.view(1).yourTurn, true);
  table.now += 5000;
  table.must(1, 'move', { move: { take: spot('a1') } });
  assert.deepEqual(table.view(2).left, [55_000, 60_000]);
  table.must(1, 'draw').must(2, 'draw');
  assert.deepEqual(table.view(1).result?.winners, []);
});

test('the computer closes a mill, takes, and stops one', () => {
  const ask = (at: At, level: 2 | 3) => names(at, [game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!]);
  const ready = () => set({}, 'a7 d7 g4 b2 d3', 'a1 c3 c4 f4 f2');
  assert.equal(ask(ready(), 3), 'g4–g7');
  assert.equal(ask(play(ready(), 'g4-g7'), 3).slice(0, 2), '× ');
  for (const level of [2, 3] as const) assert.equal(ask(play(start(game), 'a7 b2 d7'), level), 'g7');
});
