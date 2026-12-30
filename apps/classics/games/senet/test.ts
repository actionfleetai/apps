import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame } from '../../kit/test/harness.ts';
import { cellOf, plan } from './board.ts';
import { game, type Move, type State } from './rules.ts';
import { answer, status, whyNot } from './words.ts';

testGame(game, import.meta.url, { longest: 5000 });

/** A game with the pieces on these squares and this number to play. */
function set(steps: number[][], by: number, options: Record<string, number | string | boolean> = {}, more: Partial<State> = {}) {
  const at = start(game, options);
  Object.assign(at.state, { steps: steps.map((one) => [...one]), left: [by], rolling: false, ...more });
  return at;
}
const by = (moves: Move[]) => moves.map((move) => (move.pass ? 'pass' : `${move.piece}>${move.to}`));

test('the board is an S, and the two sides stand on it by turns', () => {
  assert.deepEqual([1, 10, 11, 20, 21, 30].map((square) => Object.values(cellOf(square))), [[0, 0], [0, 9], [1, 9], [1, 0], [2, 0], [2, 9]]);
  assert.deepEqual(start(game).state.steps, [[1, 3, 5, 7, 9, 11, 13], [2, 4, 6, 8, 10, 12, 14]]);
  assert.deepEqual(start(game, { pieces: 5 }).state.steps, [[1, 3, 5, 7, 9], [2, 4, 6, 8, 10]]);
});

test('the sticks: 1 to 4 for the flat sides, 6 for none; 1, 4 and 6 roll again', () => {
  const { dice, again } = plan(start(game).state.o);
  const faces = [0, 1, 2, 3, 4].map((flat) => [0, 1, 2, 3].map((n) => (n < flat ? 1 : 0)));
  assert.deepEqual(faces.map((one) => dice.read(one)[0]), [6, 1, 2, 3, 4]);
  assert.deepEqual([1, 2, 3, 4, 6].filter((n) => again!([n])), [1, 4, 6]);
  for (let seed = 1; seed < 30; seed++) {
    const at = start(game, {}, { seed }).play({ roll: true });
    const [n] = at.state.left;
    at.play(at.moves()[0]!);
    assert.deepEqual([at.turn[0], at.moves()], [n === 2 || n === 3 ? 1 : 0, [{ roll: true }]]);
  }
});

test('landing on a lone rival changes places; landing on your own is not allowed', () => {
  const at = set([[5, 7], [8, 20]], 3);
  assert.deepEqual(by(at.moves()), ['0>8', '1>10']);
  assert.equal(game.say(at.state, 0, at.moves()[0]!), '5×8');
  at.play(at.moves()[0]!);
  assert.deepEqual(at.state.steps, [[8, 7], [5, 20]]);
  assert.deepEqual(by(set([[5, 7], [18, 20]], 2).moves()), ['1>9']);
});

test('two in a row are safe, also round a bend; two with a gap are not', () => {
  assert.deepEqual(by(set([[5, 1], [8, 9]], 3).moves()), ['1>4']);
  assert.deepEqual(by(set([[7, 1], [10, 11]], 3).moves()), ['1>4']);
  assert.deepEqual(by(set([[5, 1], [8, 10]], 3).moves()), ['0>8', '1>4']);
  // They can be passed.
  assert.deepEqual(by(set([[5, 2], [7, 8]], 4).moves()), ['0>9', '1>6']);
});

test('three in a row cannot be passed by the other side, only by their own', () => {
  assert.deepEqual(by(set([[5, 20], [6, 7, 8]], 4).moves()), ['1>24']);
  assert.deepEqual(by(set([[5, 20], [6, 7, 9]], 6).moves()), ['0>11', '1>26']);
  assert.deepEqual(by(set([[5, 6, 7, 8], [20]], 4).moves()), ['0>9', '1>10', '2>11', '3>12']);
  // Nor when going back.
  assert.deepEqual(by(set([[9], [6, 7, 8, 13, 14]], 4).moves()), ['pass']);
});

test('nobody passes the House of Beauty without a stop', () => {
  assert.deepEqual(by(set([[24, 3], [1, 2]], 4).moves()), ['1>7']);
  assert.deepEqual(by(set([[24, 3], [1, 2]], 2).moves()), ['0>26', '1>5']);
});

test('from the House of Beauty: water, the three houses, or straight off with a 6', () => {
  for (const [n, to] of [[1, 15], [2, 28], [3, 29], [4, 30], [6, 31]] as const) assert.deepEqual(by(set([[26], [1]], n).moves()), [`0>${to}`]);
  const at = set([[26, 3], [1, 2]], 6).play({ piece: 0, by: 6, to: 31 });
  assert.deepEqual(at.state.steps[0], [31, 3]);
});

test('the water carries a piece to the House of Rebirth, or to the first free square before it', () => {
  const at = set([[26], [1]], 1);
  assert.equal(game.say(at.state, 0, at.moves()[0]!), '26–27–15');
  at.play({ piece: 0, by: 1, to: 15 });
  assert.ok(at.notes.some(({ kind }) => kind === 'splash'));
  assert.deepEqual(at.state.steps, [[15], [1]]);
  assert.deepEqual(by(set([[26], [15, 14]], 1).moves()), ['0>13']);
});

test('28 needs a 3, 29 a 2 and 30 a 1; they never go back, nor from house to house', () => {
  const only = (square: number) => [1, 2, 3, 4, 6].filter((n) => by(set([[square], [1]], n).moves())[0] !== 'pass');
  assert.deepEqual([28, 29, 30].map(only), [[3], [2], [1]]);
  assert.equal(game.say(set([[28], [1]], 3).state, 0, { piece: 0, by: 3, to: 31 }), '28 off');
});

test('26, 28, 29 and 30 are safe from swaps', () => {
  assert.deepEqual(by(set([[24, 3], [26, 1]], 2).moves()), ['1>5']);
  assert.deepEqual([2, 3, 4].map((n) => by(set([[26], [n + 26, 1]], n).moves())[0]), ['pass', 'pass', 'pass']);
});

test('when nothing goes forward, a piece goes back, and may swap there', () => {
  const at = set([[25, 12], [15, 16, 19]], 6);
  // 25 cannot pass 26; 12 lands on 18.
  assert.deepEqual(by(at.moves()), ['1>18']);
  const back = set([[25, 24], [21, 10]], 4);
  assert.deepEqual(by(back.moves()), ['0>21', '1>20']);
  back.play({ piece: 0, by: -4, to: 21 });
  assert.deepEqual(back.state.steps, [[21, 24], [25, 10]]);
  assert.equal(back.turn[0], 1);
  // Not over the edge of the board.
  assert.deepEqual(by(set([[2, 25], [8, 9, 19, 20]], 6).moves()), ['pass']);
});

test('without going back the turn passes; without swaps a rival is in the way', () => {
  assert.deepEqual(by(set([[25, 24], [21, 10]], 4, { back: false }).moves()), ['pass']);
  assert.deepEqual(by(set([[5, 7], [8, 20]], 3, { swap: false }).moves()), ['1>10']);
});

test('a roll that nobody can use passes by itself, and again if it gave another roll', () => {
  let passed = 0;
  for (let seed = 1; seed < 40; seed++) {
    const at = start(game, {}, { seed });
    at.state.steps = [[28], [1]];
    at.play({ roll: true });
    const n = plan(at.state.o).dice.read(at.state.faces)[0]!;
    if (n === 3) assert.deepEqual(by(at.moves()), ['0>31']);
    else assert.deepEqual([at.state.rolling, at.turn[0]], [true, n === 2 ? 1 : 0]);
    if (n !== 3) passed++;
  }
  assert.ok(passed > 10);
});

test('the last piece off wins', () => {
  const at = set([[31, 31, 30], [31, 28, 1]], 1).play({ piece: 2, by: 1, to: 31 });
  assert.deepEqual(at.over, { winners: [0], reason: 'All pieces off the board', scores: [3, 1] });
});

test('a game that goes on for ever ends, and whoever is further on wins', () => {
  const at = set([[5, 7], [18, 20]], 3, {}, { count: 1499 }).play({ piece: 0, by: 3, to: 8 });
  assert.deepEqual(at.over, { winners: [1], reason: 'Furthest after 1500 moves', scores: [0, 0] });
});

test('the computer player pairs up out of danger, and keeps out of the water', () => {
  const ask = (at: ReturnType<typeof set>) => at.game.bot(at.state, { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  assert.equal(ask(set([[26, 10], [2, 3]], 1))!.piece, 1);
  // Two rivals behind: next to its own piece on 21 it is safe.
  assert.deepEqual(ask(set([[21, 18, 1], [15, 13]], 2)), { piece: 1, by: 2, to: 20 });
  // With nothing to fear or to hit, reaching the last houses is worth more than the same steps further back.
  assert.deepEqual(ask(set([[8, 24, 5], [1, 2]], 2)), { piece: 1, by: 2, to: 26 });
});

test('a piece that stays where it is has a reason', () => {
  const why = (steps: number[][], by: number, from: number, options = {}) => whyNot(set(steps, Math.abs(by), options).state as never, from, by);
  assert.match(why([[5, 8], [1]], 3, 5), /Your own piece/);
  assert.match(why([[5], [8, 9]], 3, 5), /Two side by side/);
  assert.match(why([[5], [8]], 3, 5, { swap: false }), /is taken$/);
  assert.match(why([[5], [6, 7, 8]], 4, 5), /Three in a row/);
  assert.match(why([[9], [6, 7, 8]], -4, 9), /Three in a row/);
  assert.match(why([[24], [1]], 4, 24), /stop at the House of Beauty/);
  assert.match(why([[24], [26]], 2, 24), /nobody is swapped out/);
  assert.match(why([[28], [1]], 2, 28), /needs a 3/);
  assert.match(why([[26], [1]], -2, 26), /no piece goes back/);
  assert.match(why([[2], [1]], -4, 2), /over the edge/);
});

test('the page says what happened, and what a tap finds', () => {
  const seats = [{ name: 'Ada', you: true }, { name: 'Pip', you: false }] as never;
  const seen = (at: ReturnType<typeof set>, notes: { kind: string; data?: unknown }[] = []) => ({ game: at.state, seats, over: null, yourTurn: at.turn[0] === 0, moves: at.turn[0] === 0 ? at.moves() : null, last: { n: 1, seat: 1, notes } as never });
  const at = set([[5, 7], [8, 20]], 3).play({ piece: 0, by: 3, to: 8 });
  assert.equal(status(seen(at, at.notes as never)), 'You swapped with Pip.');
  const wet = set([[26], [1]], 1).play({ piece: 0, by: 1, to: 15 });
  assert.equal(status(seen(wet, wet.notes as never)), 'You fell into the water.');
  assert.equal(status(seen(set([[25, 24], [21, 10]], 4))), 'No way forward, go back 4');
  assert.equal(answer(seen(set([[5, 8], [20]], 3)), 5), 'Your own piece is in the way');
  assert.equal(answer(seen(set([[5, 8], [20]], 3)), 20), 'You move the cones');
  assert.match(answer(seen(set([[5, 8], [20]], 3)), 27)!, /^House of Water: /);
  assert.equal(answer(seen(set([[5, 8], [20]], 3)), 12), null);
});
