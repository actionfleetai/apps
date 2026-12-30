import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { DULL, FORT, FOX, GOOSE, POINTS, signOf, type Move, type State } from './field.ts';
import { game } from './rules.ts';

testGame(game, import.meta.url, { longest: 2500 });

type Seen = Trial<State, Move>;
/** Sets the board: the rows from the top, g for a goose, F for a fox, a dot for a free point. */
function set(at: Seen, turn: number, rows: string): Seen {
  const marks = rows.replace(/\s/g, '');
  assert.equal(marks.length, 33);
  POINTS.forEach((cell, n) => (at.state.cells[cell] = { g: GOOSE, F: FOX }[marks[n]!] ?? 0));
  at.state.geese = marks.split('g').length - 1;
  Object.assign(at.state, { turn, hand: 0 });
  return at;
}
/** "d4": columns from the left, rows from the bottom. */
const on = (name: string) => 'abcdefg'.indexOf(name[0]!) + (7 - Number(name[1])) * 7;
const go = (words: string): Move => ({ from: on(words.slice(0, 2)), to: on(words.slice(2)) });
const from = (at: Seen, name: string) => at.moves().filter((move) => move.from === on(name)).map((move) => 'abcdefg'[move.to! % 7] + String(7 - Math.floor(move.to! / 7))).sort();

test('each flock starts where it should', () => {
  for (const [options, flock] of [[{}, 13], [{ geese: 15 }, 15], [{ geese: 17 }, 17], [{ geese: 24, foxes: 2 }, 24]] as const) {
    const at = start(game, options);
    assert.equal(at.state.cells.filter((one) => one === GOOSE).length, flock);
    assert.equal(at.state.cells.filter((one) => one === FOX).length, 'foxes' in options ? 2 : 1);
    assert.deepEqual(at.turn, [0], 'the geese go first');
  }
  assert.equal(start(game).state.cells[on('d4')], FOX, 'the fox starts in the middle');
});

test('the slanting lines meet at every second point only', () => {
  const board = `...  ...  .......  ...F...  .......  ggg  ggg`;
  assert.deepEqual(from(set(start(game), 1, board), 'd4'), ['c3', 'c4', 'c5', 'd3', 'd5', 'e3', 'e4', 'e5']);
  assert.deepEqual(from(set(start(game), 1, `...  ...  .......  ..F....  .......  ggg  ggg`), 'c4'), ['b4', 'c3', 'c5', 'd4']);
  assert.deepEqual(from(set(start(game, { slants: 'none' }), 1, board), 'd4'), ['c4', 'd3', 'd5', 'e4']);
  const goose = `...  ...  .......  ...g...  .......  ggg  ggF`;
  assert.equal(from(set(start(game), 0, goose), 'd4').length, 8);
  assert.equal(from(set(start(game, { slants: 'fox' }), 0, goose), 'd4').length, 4);
  assert.equal(from(set(start(game, { slants: 'fox' }), 1, board), 'd4').length, 8);
});

test('geese that never go back, and geese that only go ahead', () => {
  const board = `...  ...  .......  ...g...  g.....g  .g.  FFg`;
  const side = set(start(game, { steps: 'side', foxes: 2 }), 0, board);
  assert.deepEqual(from(side, 'd4'), ['c3', 'c4', 'd3', 'e3', 'e4']);
  const ahead = set(start(game, { steps: 'ahead', foxes: 2 }), 0, board);
  assert.deepEqual(from(ahead, 'd4'), ['c3', 'd3', 'e3']);
  assert.deepEqual(from(ahead, 'a3'), ['b3'], 'out in the wings it goes in towards the fort');
  assert.deepEqual(from(ahead, 'g3'), ['f3']);
  ahead.refused(go('d4d5'));
});

test('a fox jumps along a line to the point right behind, and never over two', () => {
  const at = set(start(game), 1, `ggg  ...  ...g...  ..gFgg.  .......  .g.  .g.`);
  const all = at.moves();
  for (const jump of ['d4d6', 'd4b4']) assert.ok(all.some((move) => move.from === on('d4') && move.to === on(jump.slice(2))), jump);
  at.refused(go('d4f4'));
  at.refused(go('d4g4'));
  assert.ok(set(start(game), 0, `F..  .g.  .......  .......  .......  ggg  ggg`).moves().every((move) => move.to !== on('b7')), 'geese do not jump');
});

const CHAIN = `ggg  ...  ..g....  ..gF...  .......  ggg  g..`;
test('a chain is one jump at a time, and the fox may stop', () => {
  const at = set(start(game), 1, CHAIN);
  at.play(go('d4b4'));
  assert.deepEqual(at.notes.at(-1), { kind: 'capture', data: { from: on('d4'), to: on('b4'), at: on('c4') } });
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.moves(), [go('b4d6'), { stop: true }]);
  const kept = JSON.parse(JSON.stringify(at.state)) as State;
  at.play({ stop: true });
  assert.deepEqual(at.turn, [0]);
  at.state = kept;
  at.play(go('b4d6'));
  assert.deepEqual(at.state.last, { path: [on('d4'), on('b4'), on('d6')], took: [on('c4'), on('c5')] });
  assert.equal(at.state.geese, 7);
  assert.deepEqual(at.turn, [0]);
});

test('a fox that must jump has nothing else to do, and cannot stop', () => {
  const at = set(start(game, { must: true }), 1, CHAIN);
  assert.deepEqual(at.moves(), [go('d4b4')]);
  assert.equal(at.refused(go('d4d3')), 'You can jump, so you must.');
  at.play(go('d4b4'));
  assert.deepEqual(at.moves(), [go('b4d6')]);
  at.refused({ stop: true });
});

test('the fox wins when fewer than six geese are left', () => {
  const at = set(start(game), 1, `ggg  ...  ...g...  ...F...  .......  ...  g.g`);
  at.play(go('d4d6'));
  assert.deepEqual(at.over, { winners: [1], reason: 'Too few geese are left' });
});

const CORNER = `Fgg  gg.  ..g....  ....g..  .......  ...`;
test('the geese win when the fox cannot move', () => {
  const at = set(start(game), 0, `${CORNER}  ...`);
  at.play(go('e4e5'));
  assert.deepEqual(at.over, { winners: [0], reason: 'The fox is trapped' });
});
test('two foxes are beaten only when neither can move', () => {
  const at = set(start(game, { foxes: 2 }), 0, `${CORNER}  ..F`);
  at.play(go('e4e5'));
  assert.equal(at.over, null);
  assert.ok(at.moves().every((move) => move.from === on('e1')));
});

const FIELD = { geese: 24, foxes: 2, steps: 'ahead', goal: 'fort', must: true };
test('rebels win by filling the fort', () => {
  const at = set(start(game, FIELD), 0, `...  ...  F.....F  ...g...  ..g.g..  ggg  ggg`);
  at.play(go('d4d3'));
  assert.deepEqual(at.over, { winners: [0], reason: 'The fort is taken' });
});
test('rebels win by trapping both officers', () => {
  const at = set(start(game, FIELD), 0, `...  ...  ..ggg..  ..g....  ..g.g..  ggg  FgF`);
  assert.deepEqual(at.game.over(at.state), null);
  at.play(go('e5e4'));
  assert.deepEqual(at.over, { winners: [0], reason: 'The officers are trapped' });
});
test('officers win when fewer than nine rebels are left, or none can move', () => {
  const few = set(start(game, FIELD), 1, `...  ...  ...g...  ...F...  g.....g  ggg  ggF`);
  few.play(go('d4d6'));
  assert.deepEqual(few.over, { winners: [1], reason: 'Too few are left to fill the fort' });
  const stuck = set(start(game, FIELD), 1, `F.F  ...  .......  ..g....  ..g.g..  ggg  ggg`);
  stuck.play(go('c7c6'));
  assert.deepEqual(stuck.over, { winners: [1], reason: 'The rebels cannot move' });
});

test('a fox put on the board by its player: in the fort if there is one', () => {
  const fort = start(game, { ...FIELD, place: true });
  assert.deepEqual(fort.turn, [1]);
  assert.deepEqual(fort.moves().map((move) => move.to), FORT);
  fort.play({ to: on('d2') });
  assert.equal(fort.moves().length, 8);
  fort.play({ to: on('d1') });
  assert.deepEqual(fort.turn, [0]);
  assert.equal(start(game, { place: true }).moves().length, 20);
});

test('drawn when nothing is taken for long enough; a jump starts the count again', () => {
  const at = start(game);
  at.state.quiet = DULL - 1;
  at.play(go('a5a4'));
  assert.deepEqual(at.over, { winners: [], reason: 'Nothing was taken in 100 moves' });
  const jump = set(start(game), 1, CHAIN);
  jump.state.quiet = DULL - 1;
  jump.play(go('d4b4'));
  assert.equal(jump.over, null);
  assert.equal(jump.state.quiet, 0);
});

test('a computer player agrees to a draw only when nothing has been taken for long', () => {
  const at = start(game);
  at.state.quiet = DULL / 2 - 1;
  assert.equal(game.agrees!(at.state, 0), false);
  at.state.quiet++;
  assert.equal(game.agrees!(at.state, 0), true);
});

test('options that do not go together say so', () => {
  assert.match(game.check!({ ...start(game).state.o, geese: 24 }) ?? '', /two foxes/);
  assert.match(game.check!({ ...start(game).state.o, goal: 'fort' }) ?? '', /goes back/);
});

const ask = (at: Seen) => game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.state.o, moves: at.moves(), rng: at.ctx().rng });
test('the computer sees a trap to close, and a goose to take', () => {
  assert.deepEqual(ask(set(start(game), 0, `${CORNER}  ...`)), go('e4e5'));
  assert.deepEqual(ask(set(start(game), 1, `ggg  ...  ...g...  ...F...  .......  ...  g.g`)), go('d4d6'));
});

test('a fox that let a goose go can still take it when the same position comes back', () => {
  const at = set(start(game, { geese: 17, steps: 'side' }), 1, `...  ...  .......  ......g  g..g..g  F..  g.g`);
  // The goose on d3 can only flee to a place that the fox has seen it in, and could have jumped it in, before.
  const before = set(start(game), 1, `...  ...  .......  ......g  g.g...g  .F.  g.g`);
  Object.assign(at.state, { quiet: 5, seen: [signOf(before.state.cells, 1, -1)] });
  assert.deepEqual(ask(at), go('c2d2'));
});
