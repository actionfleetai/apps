import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import type { Trial } from '../../kit/test/harness.ts';
import { cornersOf, gridFor, turned } from './board.ts';
import { game, type Move, type State } from './rules.ts';

// At random nobody ever gets home: such a game runs to its limit of turns.
testGame(game, import.meta.url, { games: 2, longest: 4000 });

type At = Trial<State, Move>;
const star = gridFor('star', 10);
/** A hole by its name: rows from the near side as letters, then from the left. */
const hole = (at: At, name: string) => gridFor(at.state.o.board, at.state.o.marbles).names.indexOf(name);
/** Clears the board and puts marbles down, by seat. */
function lay(at: At, ...marbles: string[][]): At {
  at.state.cells.fill(0);
  marbles.forEach((names, seat) => names.forEach((name) => (at.state.cells[hole(at, name)] = seat + 1)));
  return at;
}
const go = (at: At, ...names: string[]) => {
  for (let n = 1; n < names.length; n++) at.play({ from: hole(at, names[n - 1]!), to: hole(at, names[n]!) });
  return at;
};
const targets = (at: At, from: string) => at.moves().flatMap((move) => ('from' in move && move.from === hole(at, from) ? [star.names[move.to]!] : [])).sort();
/** All of a corner but some holes. */
const camp = (corner: number, but: string[] = []) => star.camps[corner]!.map((at) => star.names[at]!).filter((name) => !but.includes(name));

test('the boards: 121 holes, 73 on the small star, 100 on the square', () => {
  assert.equal(star.spots.length, 121);
  assert.equal(gridFor('star', 6).spots.length, 73);
  assert.equal(gridFor('square', 15).spots.length, 100);
  for (const [shape, marbles] of [['star', 6], ['star', 10], ['star', 15], ['square', 6], ['square', 10], ['square', 15]] as const) {
    const grid = gridFor(shape, marbles);
    for (const holes of grid.camps) assert.equal(holes.length, marbles);
    // Turned to any corner, that corner lies where the first one was.
    for (let corner = 0; corner < grid.corners; corner++) {
      const near = new Set(grid.camps[0]!.map((at) => grid.spots[at]!.join()));
      for (const at of grid.camps[corner]!) assert.ok(near.has(turned(shape, grid.spots[at]!, corner).map((n) => n + 0).join()));
    }
  }
  assert.equal(star.names[star.camps[0]!.at(-1)!], 'a1');
});

test('two, three, four or six play, each opposite somebody or an empty point', () => {
  assert.deepEqual([2, 3, 4, 6].map((n) => cornersOf('star', n)), [[0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4, 5]]);
  const { options } = start(game);
  const seats = (some: object) => (game.seats as (o: object) => unknown)({ ...options, ...some });
  assert.deepEqual([{}, { six: true }, { partners: true }, { partners: true, six: true }, { marbles: 15 }, { board: 'square' }].map(seats), [[2, 4], [6, 6], [4, 4], [6, 6], [2, 2], [2, 2]]);
  for (const some of [{ marbles: 15, six: true }, { marbles: 15, partners: true }, { board: 'square', six: true }, { board: 'square', partners: true }]) assert.ok(game.check!({ ...options, ...some } as never));
  const table = new TestTable(game);
  assert.equal(table.send(1, 'open', { seats: 5 }).ok, false);
  assert.equal(table.send(1, 'open', { seats: 5, options: { six: true } }).ok, false);
});

test('a step ends the turn', () => {
  const at = start(game);
  assert.equal(at.moves().length, 14);
  go(at, 'd1', 'e5');
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.hopping, false);
});

test('a hop goes over one marble, anybody’s, and takes nothing', () => {
  const at = lay(start(game), ['i5', 'i3'], ['i6', 'j6']);
  assert.deepEqual(targets(at, 'i5').filter((name) => ['i7', 'j7', 'k7'].includes(name)), ['i7', 'k7']);
  go(at, 'i5', 'i7');
  assert.equal(at.state.cells.filter(Boolean).length, 4);
  assert.equal(at.notes.at(-1)!.kind, 'stone');
});

test('two in a row cannot be hopped, nor one with the hole behind it taken', () => {
  const at = lay(start(game), ['i3'], ['i4', 'i5']);
  assert.ok(!targets(at, 'i3').includes('i6') && !targets(at, 'i3').includes('i5'));
});

test('a chain: one hop each, only that marble, no hole twice, and a stop', () => {
  const at = lay(start(game), ['i2', 'a1'], ['i3', 'i5', 'i7']);
  go(at, 'i2', 'i4');
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves(), [{ from: hole(at, 'i4'), to: hole(at, 'i6') }, { stop: true }], 'not back to where it came from');
  at.refused({ from: hole(at, 'a1'), to: hole(at, 'b1') });
  at.refused({ from: hole(at, 'i4'), to: hole(at, 'j4') });
  at.play({ stop: true });
  assert.deepEqual(at.turn, [1]);
  at.refused({ stop: true });
  // A chain that cannot go on ends by itself.
  const on = go(lay(start(game), ['i2'], ['i3', 'i5', 'i7']), 'i2', 'i4', 'i6', 'i8');
  assert.deepEqual(on.turn, [1]);
  assert.equal(on.state.paths[0]!.length, 4);
  assert.equal(on.state.turns, 1);
});

test('a stop or a pass that carries a move with it is refused', () => {
  const at = go(lay(start(game), ['i2', 'a1'], ['i3', 'i5', 'i7']), 'i2', 'i4');
  at.refused({ stop: true, from: hole(at, 'a1'), to: hole(at, 'n1') } as never);
  const shut = lay(start(game, { fill: false }), ['q1'], camp(3, ['q1']));
  shut.refused({ pass: true, from: hole(shut, 'q1'), to: hole(shut, 'i5') } as never);
});

test('far hops land as far behind as they started before', () => {
  const at = lay(start(game, { hops: 'far' }), ['i1'], ['i4']);
  assert.ok(targets(at, 'i1').includes('i7'));
  at.state.cells[hole(at, 'i6')] = 2;
  assert.ok(!targets(at, 'i1').includes('i7'), 'every hole on the way must be free');
  const near = lay(start(game), ['i1'], ['i4']);
  assert.ok(!targets(near, 'i1').includes('i7'));
});

test('a marble that is home stays in its point', () => {
  const at = lay(start(game), ['n1', 'i5'], ['a1']);
  assert.deepEqual(targets(at, 'n1'), ['n2', 'o1']);
  // Not by a hop either, nor on the way through.
  const hop = lay(start(game), ['n1', 'l4'], ['m5', 'l5']);
  assert.ok(!targets(hop, 'n1').includes('l5'));
});

test('no move at all: pass', () => {
  const at = lay(start(game, { fill: false }), ['q1'], camp(3, ['q1']));
  assert.deepEqual(at.moves(), [{ pass: true }]);
  at.refused({ stop: true });
  at.play({ pass: true });
  assert.deepEqual(at.turn, [1]);
});

test('all marbles home wins', () => {
  const at = lay(start(game), [...camp(3, ['n1']), 'm5'], ['a1']);
  go(at, 'm5', 'n1');
  assert.deepEqual(at.over, { winners: [0], reason: 'All marbles home', scores: [10, 1] });
  assert.ok(at.notes.some((note) => note.kind === 'score'));
});

test('a full point wins with one of your own in it, unless the option is off', () => {
  const holes = (at: At) => lay(at, ['m5', 'a1'], camp(3, ['n1']));
  const early = go(holes(start(game)), 'm5', 'n1');
  assert.equal(early.over, null, 'not in the first 20 turns: one marble may be across in two');
  const at = holes(start(game));
  at.state.turns = 40;
  go(at, 'm5', 'n1');
  assert.deepEqual(at.over!.winners, [0]);
  assert.equal(at.over!.reason, 'The point opposite is full');
  assert.equal(go(holes(start(game, { fill: false })), 'm5', 'n1').over, null);
  assert.equal(start(game).over, null, 'full of the other side’s alone is not enough');
});

test('going back home to block makes the other side win', () => {
  const at = lay(start(game), ['q1', 'i5'], [...camp(3, ['q1', 'n1']), 'm5']);
  at.state.turns = 40;
  at.play({ from: hole(at, 'i5'), to: hole(at, 'i6') });
  go(at, 'm5', 'n1');
  assert.deepEqual(at.over!.winners, [0]);
});

test('partners win together, and help once they are home', () => {
  const at = start(game, { partners: true });
  assert.deepEqual(game.sides!(at.options as never, 4), [0, 1, 0, 1]);
  const goal = (seat: number) => (cornersOf('star', 4)[seat]! + 3) % 6;
  lay(at, camp(goal(0)), ['i5'], [...camp(goal(2), ['d1']), 'e5'], ['i7']);
  assert.equal(at.over, null, 'one of them is not enough');
  assert.ok(at.moves().every((move) => 'from' in move && at.state.cells[move.from] === 3), 'the first moves the partner’s');
  go(at, 'e5', 'd1');
  assert.deepEqual(at.over!.winners, [0, 2]);
  assert.deepEqual(at.over!.scores, [10, 0, 10, 0]);
});

test('it ends after 120 turns each: whoever is furthest along wins, and equal is a draw', () => {
  const at = lay(start(game), ['i5'], ['i7']);
  at.state.turns = 238;
  go(at, 'i5', 'j5');
  assert.equal(at.over, null);
  go(at, 'i7', 'i6');
  assert.deepEqual(at.over!.winners, [0]);
  assert.match(at.over!.reason, /120 turns each/);
  const even = lay(start(game), ['i5'], ['i7']);
  even.state.turns = 238;
  go(even, 'i5', 'j5');
  go(even, 'i7', 'h7');
  assert.deepEqual(even.over!.winners, []);
  assert.doesNotMatch(even.over!.reason, /wins/);
});

test('the square board: eight ways to go, from corner to corner', () => {
  const at = lay(start(game, { board: 'square', marbles: 15 }), ['e5'], ['f6']);
  assert.equal(at.moves().length, 8);
  assert.ok(at.moves().some((move) => 'to' in move && move.to === hole(at, 'g7')));
  // Fifteen on each side at the start, and none on the way.
  assert.equal(start(game, { board: 'square', marbles: 15 }).state.cells.filter(Boolean).length, 30);
});

test('computer players finish, the better ones first', () => {
  for (const [options, seats] of [[{}, 2], [{ marbles: 6, hops: 'far' }, 2], [{ partners: true }, 4], [{}, 3], [{ six: true }, 6], [{ board: 'square' }, 2]] as const) {
    let good = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const at = start(game, options, { seats, seed });
      const sides = game.sides!(at.options as never, seats);
      const { rng } = at.ctx();
      while (!at.over) {
        const seat = at.turn[0]!;
        at.play(game.bot(at.state, { seat, level: sides[seat] === seed % 2 ? 3 : 1, options: at.options as never, moves: at.moves(), rng })!);
      }
      assert.doesNotMatch(at.over.reason, /Nobody/);
      if (sides[at.over.winners[0]!] === seed % 2) good++;
    }
    assert.ok(good >= 2, `${JSON.stringify(options)}: ${good} of 3`);
  }
});

test('two of the best do not wait for each other for ever', () => {
  const at = start(game, { hops: 'far' }, { seed: 1 });
  const { rng } = at.ctx();
  while (!at.over) at.play(game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.options as never, moves: at.moves(), rng })!);
  assert.doesNotMatch(at.over.reason, /Nobody/);
});

test('a hop is one move to take back', () => {
  const table = new TestTable(game).must(1, 'open', { bots: 1 });
  const at = start(game);
  table.must(1, 'move', { move: { from: hole(at, 'c1'), to: hole(at, 'e5') } });
  assert.equal(table.view(1).yourTurn, false, 'nothing to hop on over');
  table.must(1, 'undo');
  assert.equal(table.view(1).n, 0);
});
