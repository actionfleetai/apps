import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { BOARDS, type Cell, type Move } from './board.ts';
import { game, GOATS, TIGERS, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 2500 });

/** The point with this name. */
const p = (name: string, board: 'square' | 'hill' = 'square') => {
  const at = BOARDS[board].names.indexOf(name);
  assert.ok(at >= 0, name);
  return at;
};
const go = (from: string, to: string): Move => ({ from: p(from), to: p(to) });
const put = (to: string): Move => ({ to: p(to) });

/** The classic board as drawn, all goats down: T a tiger, g a goat. */
function set(rows: string, turn: number, more: Partial<State> = {}, options = {}): Trial<State, Move> {
  const at = start(game, options);
  at.state.cells = [...rows.replace(/\s/g, '')].map((one): Cell => (one === 'T' ? 2 : one === 'g' ? 1 : 0));
  Object.assign(at.state, { hand: 0, turn, ...more });
  return at;
}
const ends = (at: Trial<State, Move>, from: string) => at.moves().filter((move) => move.from === p(from)).map((move) => BOARDS.square.names[move.to]).sort();

test('the start: tigers in the corners, twenty goats to come, goats first', () => {
  const at = start(game);
  assert.deepEqual(['a1', 'a5', 'e1', 'e5'].map((name) => at.state.cells[p(name)]), [2, 2, 2, 2]);
  assert.equal(at.state.hand, 20);
  assert.deepEqual(at.turn, [GOATS]);
  assert.equal(at.moves().length, 21);
  assert.deepEqual(start(game, { first: 'tigers' }).turn, [TIGERS]);
});

test('the lines: 112 ways along them, slanting only from every second point', () => {
  const { near, size } = BOARDS.square;
  assert.equal(size, 25);
  assert.equal(near.flat().length, 112);
  assert.equal(near[p('c3')]!.length, 8);
  assert.equal(near[p('c4')]!.length, 4);
  assert.equal(near[p('b4')]!.length, 8);
  assert.equal(near[p('a1')]!.length, 3);
  assert.equal(near[p('a2')]!.length, 3);
  for (const board of Object.values(BOARDS)) board.near.forEach((ways, from) => ways.forEach((to) => assert.ok(board.near[to]!.includes(from))));
});

test('the hill: 23 points, slopes from the top, and every step and leap is straight', () => {
  const { near, jumps, size, spots, tigers, goats } = BOARDS.hill;
  assert.equal(size, 23);
  assert.deepEqual([tigers.length, goats], [3, 15]);
  assert.deepEqual(near[p('a1', 'hill')]!.map((at) => BOARDS.hill.names[at]), ['b2', 'b3', 'b4', 'b5']);
  assert.deepEqual(near[p('b1', 'hill')]!.map((at) => BOARDS.hill.names[at]).sort(), ['b2', 'c1']);
  assert.equal(near[p('c3', 'hill')]!.length, 4);
  jumps.forEach((list, from) => {
    for (const [over, to] of list) {
      const [[ax, ay], [bx, by], [cx, cy]] = [spots[from]!, spots[over]!, spots[to]!];
      const bend = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
      assert.ok(Math.abs(bend) < 0.05, `${from} ${over} ${to}`);
    }
  });
});

test('goats may not move while some are still to come', () => {
  const at = start(game);
  at.play(put('c1')).play(go('a1', 'a2'));
  assert.match(at.refused(go('c1', 'c2')), /every goat/);
  at.refused(put('c1'));
  at.refused(put('a2'));
  for (const move of at.moves()) assert.equal(move.from, undefined);
});

test('tigers cannot be put down, nor goats moved by them', () => {
  const at = start(game);
  at.play(put('c3'));
  at.refused(put('b2'));
  at.refused(go('c3', 'c4'));
  at.refused(go('a1', 'a3'));
});

test('a tiger takes by leaping one goat in a line, also while goats are still coming', () => {
  const at = start(game);
  at.play(put('b2'));
  at.play(go('a1', 'c3'));
  assert.equal(at.state.taken, 1);
  assert.equal(at.state.cells[p('b2')], 0);
  assert.equal(at.state.hand, 19);
  assert.deepEqual(at.state.last, { from: p('a1'), to: p('c3'), took: p('b2') });
  assert.equal(at.notes.at(-1)!.kind, 'capture');
});

test('no leap over two goats, over a tiger, onto a piece, round a bend or without a line', () => {
  const at = set('T g g . . ' + '. T . . . ' + '. g T . . ' + '. . . . . ' + '. . . . T', TIGERS);
  assert.deepEqual(ends(at, 'a5'), ['a4'], 'two goats in a row, and a tiger on the slant');
  at.refused(go('a5', 'd5'));
  at.refused(go('a5', 'c3'));
  assert.ok(ends(at, 'b4').includes('b2'));
  // From c4 no line slants, so the goat on b3 is out of reach.
  const other = set('T . . . T ' + '. . T . . ' + '. g . . . ' + '. . . . . ' + '. . . . T', TIGERS);
  assert.deepEqual(ends(other, 'c4'), ['b4', 'c3', 'c5', 'd4']);
});

test('taking is not forced, and a tiger takes one goat a turn', () => {
  const at = set('T g . g . ' + '. . . . . ' + '. . . . . ' + '. . . . . ' + 'T g . T T', TIGERS);
  assert.ok(at.moves().length > 2);
  at.play(go('a5', 'c5'));
  assert.deepEqual(at.turn, [GOATS]);
  assert.equal(at.state.taken, 1);
});

test('a goat steps along any line to a free point, and never leaps', () => {
  const at = set('T . . . T ' + '. . . . . ' + '. . g T . ' + '. . . . . ' + 'T . . . .', GOATS);
  assert.deepEqual(ends(at, 'c3'), ['b2', 'b3', 'b4', 'c2', 'c4', 'd2', 'd4']);
  at.refused(go('c3', 'e3'));
});

for (const [need, word] of [[3, 'Three'], [5, 'Five'], [7, 'Seven']] as const) {
  test(`the tigers win with ${need} goats`, () => {
    const at = set('T g . . . ' + '. . . . g ' + '. . . . . ' + 'g . . . . ' + 'T . T . T', TIGERS, { taken: need - 1 }, { need });
    at.play(go('a5', 'c5'));
    assert.deepEqual(at.over, { winners: [TIGERS], reason: `${word} goats taken` });
    assert.deepEqual(at.turn, []);
  });
}

test('the goats win when every tiger is shut in', () => {
  // Only c1 can still move, to d2.
  const at = set('T g g . . ' + 'g g . . . ' + 'g g g g g ' + 'g g g . . ' + 'T T T g g', GOATS);
  assert.equal(at.over, null);
  at.play(go('d3', 'd2'));
  assert.deepEqual(at.over, { winners: [GOATS], reason: 'Every tiger is shut in' });
  assert.equal(at.notes.at(-1)!.kind, 'check');
});

test('the goats can win before all of them are down', () => {
  const at = set('T g g . . ' + 'g g . . . ' + 'g . g . . ' + '. . . . . ' + '. . . . .', GOATS, { hand: 4 });
  at.state.cells[p('c3')] = 0;
  assert.equal(at.moves().length, 25 - 6);
  at.play(put('c3'));
  assert.deepEqual(at.over?.winners, [GOATS]);
});

test('goats may not bring back a board, tigers may, and a goat taken clears the list', () => {
  const at = set('T . . . T ' + '. . . . . ' + '. . . . . ' + '. . g g . ' + 'T . . . T', GOATS);
  at.play(go('c2', 'c1')).play(go('a5', 'a4'));
  at.play(go('c1', 'c2')).play(go('a4', 'a5'));
  assert.deepEqual(at.state.barred, [go('c2', 'c1')]);
  assert.ok(!at.moves().some((move) => move.from === p('c2') && move.to === p('c1')));
  assert.match(at.refused(go('c2', 'c1')), /board they made/);
  // Another tiger elsewhere, and it is another board.
  at.play(go('d2', 'd3')).play(go('e5', 'e4')).play(go('d3', 'd2')).play(go('a1', 'a2'));
  assert.deepEqual(at.state.barred, []);
  at.play(go('c2', 'c1')).play(go('e1', 'd1'));
  at.play(go('d2', 'd3')).play(go('d1', 'b1'));
  assert.equal(at.state.taken, 1);
  assert.deepEqual(at.state.seen, []);
});

test('goats that have no move left have lost', () => {
  // One goat in a corner, with tigers beside it and more of its own kind behind them.
  const at = set('g T . . . ' + 'T T . . . ' + '. . . . . ' + '. . . . . ' + '. . . . T', TIGERS);
  at.play(go('e1', 'd1'));
  assert.deepEqual(at.over, { winners: [TIGERS], reason: 'The goats have no move left' });
});

test('fifty moves each without a goat taken is a draw', () => {
  const at = set('T . . . T ' + '. . . . . ' + '. . . . . ' + '. . g g . ' + 'T . . . T', TIGERS, { quiet: 99 });
  at.play(go('a5', 'a4'));
  assert.deepEqual(at.over, { winners: [], reason: 'No goat taken in 50 moves' });
  const taking = set('T g . . T ' + '. . . . . ' + '. . . . . ' + '. . g g . ' + 'T . . . T', TIGERS, { quiet: 99 });
  taking.play(go('a5', 'c5'));
  assert.equal(taking.over, null);
  assert.equal(taking.state.quiet, 0);
});

test('putting goats down is not counted as a quiet move', () => {
  const at = start(game);
  at.play(put('c1')).play(go('a1', 'a2')).play(put('c5')).play(go('a2', 'a1'));
  assert.equal(at.state.quiet, 0);
  assert.deepEqual(at.state.seen, []);
  // The last goat makes a board that may not come back, and is no quiet move: each side still has all its fifty.
  const last = set('T . . . T ' + '. . . . . ' + '. . . . . ' + '. . g g . ' + 'T . . . T', GOATS, { hand: 1 });
  last.play(put('c1'));
  assert.deepEqual([last.state.quiet, last.state.seen.length], [0, 1]);
  last.play(go('a5', 'a4'));
  assert.equal(last.state.quiet, 1);
});

test('the computer takes a draw after twenty quiet moves each, and not when it is ahead', () => {
  const agrees = (taken: number, quiet: number, options = {}) => {
    const { state } = set('T . . . T ' + '. . . . . ' + '. . . . . ' + '. . g g . ' + 'T . . . T', GOATS, { taken, quiet }, options);
    return [GOATS, TIGERS].map((seat) => game.agrees!(state, seat));
  };
  assert.deepEqual(agrees(2, 39), [false, false]);
  assert.deepEqual(agrees(2, 40), [true, true]);
  assert.deepEqual(agrees(4, 90), [true, false]);
  assert.deepEqual(agrees(1, 90), [false, true]);
  assert.deepEqual(agrees(3, 90, { need: 7 }), [true, false]);
});

test('moves in words', () => {
  const at = start(game);
  assert.equal(game.say(at.state, GOATS, put('b2')), 'b2');
  at.play(put('b2'));
  assert.equal(game.say(at.state, TIGERS, go('a1', 'c3')), 'a1×c3');
  assert.equal(game.say(at.state, TIGERS, go('a1', 'a2')), 'a1–a2');
});

test('the computer takes a goat for the win, saves one in danger, and shuts the last tiger in', () => {
  const ask = (at: Trial<State, Move>) => game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  assert.deepEqual(ask(set('T g . . . ' + '. . . . g ' + '. . . . . ' + '. . . . . ' + 'T . T . T', TIGERS, { taken: 4 })), go('a5', 'c5'));
  const danger = start(game);
  danger.play(put('b1')).play(go('a5', 'a4'));
  assert.deepEqual(ask(danger), put('c1'));
  assert.deepEqual(ask(set('T g g . . ' + 'g g . . . ' + 'g . . . . ' + '. . . . . ' + '. . . . .', GOATS, { hand: 4 })), put('c3'));
});

test('a stronger computer wins on either side', () => {
  for (const [goats, tigers, winner] of [[3, 1, GOATS], [1, 3, TIGERS]] as const) {
    for (const board of ['square', 'hill']) {
      const at = start(game, { board }, { seed: 4 });
      while (!at.over) {
        const seat = at.turn[0]!;
        at.play(game.bot(at.state, { seat, level: seat === GOATS ? goats : tigers, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      }
      assert.deepEqual(at.over.winners, [winner], `${board}: ${at.over.reason}`);
    }
  }
});

test('at a table: taking a move back, a draw agreed, and the clock', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  assert.ok(table.send(1, 'move', { move: put('b2') }).ok);
  assert.ok(table.send(2, 'move', { move: go('a1', 'c3') }).ok);
  assert.ok(table.send(2, 'undo').ok);
  assert.ok(table.send(1, 'undo').ok);
  assert.equal((table.view(1).game as State).taken, 0);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [GOATS]);
});
