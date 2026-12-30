import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gridOf } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import type { Man } from './hall.ts';
import { game, QUIET, type Move, type State } from './rules.ts';

testGame(game, import.meta.url);

const GREAT = { board: 11, king: 'four', armed: true, wall: true, fort: true, ring: true };

/** A game that goes on from a drawn position: a attacker, d defender, k king, . nothing. */
function from(rows: string[], turn: 'attackers' | 'defenders', options: Record<string, unknown> = {}): Trial<State, Move> & { go(way: string): void } {
  const at = start(game, { board: rows.length, ...options } as never);
  at.state.cells = [...rows.join('')].map((one) => '.adk'.indexOf(one) as Man);
  at.state.turn = turn === 'attackers' ? 0 : 1;
  at.state.seen = [];
  return Object.assign(at, { go: (way: string) => void at.play(move(rows.length, way)) });
}
const cellOf = (size: number, name: string) => {
  const grid = gridOf(size);
  return Array.from({ length: grid.size }, (_, cell) => cell).find((cell) => grid.name(cell) === name)!;
};
const move = (size: number, way: string): Move => {
  const [a, b] = way.split('-');
  return { from: cellOf(size, a!), to: cellOf(size, b!) };
};
const stands = (at: Trial<State, Move>, name: string) => at.state.cells[cellOf(at.state.o.board, name)];

test('every set-up: twice as many attackers, the king on the throne, the attackers begin', () => {
  for (const [options, attackers] of [[{}, 8], [{ board: 9 }, 16], [GREAT, 24], [{ ...GREAT, start: 'cross' }, 24]] as const) {
    const { state, turn } = start(game, options);
    const count = (man: number) => state.cells.filter((one) => one === man).length;
    assert.deepEqual([count(1), count(2), count(3)], [attackers, attackers / 2, 1]);
    assert.equal(state.cells[(state.cells.length - 1) / 2], 3);
    assert.deepEqual(turn, [0]);
    // The same from all four sides.
    const size = state.o.board;
    state.cells.forEach((man, cell) => assert.equal(man, state.cells[(cell % size) * size + size - 1 - ((cell / size) | 0)]));
  }
  assert.ok(game.check!({ ...start(game).options, start: 'cross' } as never));
  assert.ok(game.check!({ ...start(game).options, fort: true, escape: 'edge' } as never));
});

test('pieces go straight, and not over others; corners and throne are the king’s', () => {
  const rows = ['.......', '.......', '...d...', 'a......', '.......', '.k.....', '......d'];
  const at = from(rows, 'attackers');
  at.refused(move(7, 'a4-d4'));
  at.refused(move(7, 'a4-a7'));
  at.refused(move(7, 'a4-b5'));
  at.refused(move(7, 'd5-d6'));
  at.go('a4-g4');
  at.refused(move(7, 'd5-d4'));
  at.go('d5-d2');
  assert.equal(stands(at, 'd2'), 2);
  const shut = from(rows, 'attackers', { pass: false });
  shut.refused(move(7, 'a4-e4'));
  shut.go('a4-c4');
  // With any edge as the way out, a corner is a square like the others.
  from(rows, 'attackers', { escape: 'edge' }).go('a4-a7');
});

test('the king may go back to his throne', () => {
  const at = from(['a......', '.......', '.......', '.k.....', '.......', '.......', '.......'], 'defenders');
  at.go('b4-d4');
  assert.equal(stands(at, 'd4'), 3);
});

test('two take one between them, several at once, and nobody by going in between', () => {
  const at = from(['..a....', '.......', 'adk....', '.......', '..d....', '..a....', '...a...'], 'attackers', { king: 'four' });
  at.go('d1-d3');
  assert.equal(stands(at, 'c3'), 2, 'a slant does not take');
  const cross = from(['..a....', '.......', '.......', '.......', 'ad.da..', '.......', '..k....'], 'attackers', { king: 'four' });
  cross.go('c7-c3');
  assert.deepEqual([stands(cross, 'b3'), stands(cross, 'd3')], [0, 0]);
  assert.deepEqual(cross.state.taken.length, 2);
  assert.equal(cross.notes.at(-1)!.kind, 'capture');
  const between = from(['..d....', '.......', '.......', '.......', '.a.a...', '..k....', '.......'], 'defenders');
  between.go('c7-c3');
  assert.equal(stands(between, 'c3'), 2);
});

test('the king helps to take, unless he is unarmed', () => {
  const holds = ['.......', '...d...', '.......', '.......', '.......', '.ka....', '......a'];
  const armed = from(holds, 'defenders');
  armed.go('d6-d2');
  assert.equal(stands(armed, 'c2'), 0);
  const bare = from(holds, 'defenders', { armed: false });
  bare.go('d6-d2');
  assert.equal(stands(bare, 'c2'), 1);
  const comes = ['.......', '.......', '.......', '.......', '.......', 'k.ad...', '......a'];
  const strikes = from(comes, 'defenders');
  strikes.go('a2-b2');
  assert.equal(stands(strikes, 'c2'), 0);
  const cannot = from(comes, 'defenders', { armed: false });
  cannot.go('a2-b2');
  assert.equal(stands(cannot, 'c2'), 1);
});

test('corners and the empty throne are enemy squares', () => {
  const corner = ['.d.....', '.......', '..a....', '.......', '....k..', '.......', '......a'];
  const at = from(corner, 'attackers');
  at.go('c5-c7');
  assert.equal(stands(at, 'b7'), 0);
  const off = from(corner, 'attackers', { hostile: false });
  off.go('c5-c7');
  assert.equal(stands(off, 'b7'), 2);
  const edge = from(corner.map((row) => row.replace('....k..', '..k....')), 'attackers', { escape: 'edge' });
  edge.go('c5-c7');
  assert.equal(stands(edge, 'b7'), 2, 'where any edge will do, corners are plain');
  const throne = ['.......', '.......', '.a.....', '..d....', '.......', '.....k.', '......a'];
  const empty = from(throne, 'attackers');
  empty.go('b5-b4');
  assert.equal(stands(empty, 'c4'), 0);
  const home = from(['.......', '.......', '.a.....', '..dk...', '.......', '.......', '......a'], 'attackers');
  home.go('b5-b4');
  assert.equal(stands(home, 'c4'), 2, 'not to his own men while the king is there');
  const theirs = from(['.......', '.......', '.d.....', '..ak...', '.......', '.......', '......a'], 'defenders', { armed: false });
  theirs.go('b5-b4');
  assert.equal(stands(theirs, 'c4'), 0, 'to attackers it always is');
});

test('two take the king in the open, against a corner too', () => {
  const at = from(['.......', '.......', 'a......', '.......', '.......', '.ka....', '.......'], 'attackers');
  at.go('a5-a2');
  assert.deepEqual(at.over, { winners: [0], reason: 'The king is taken' });
  const corner = from(['.k.....', '.......', '..a....', '.......', '.......', '.......', '.......'], 'attackers');
  corner.go('c5-c7');
  assert.deepEqual(corner.over?.winners, [0]);
});

test('how many it takes where: on the throne, beside it, and anywhere else', () => {
  const throne = ['.......', '.......', '...a...', '.a.ka..', '...a...', '.......', '.......'];
  const beside = ['.......', '...a...', 'a..ka..', '.......', '.......', '.......', '.......'];
  const without = (rows: string[], gone: number) => rows.map((row, n) => (n === gone ? '.......' : row));
  const falls = (rows: string[], way: string, king: string) => {
    const at = from(rows, 'attackers', { king });
    at.go(way);
    return at.over?.winners[0] === 0;
  };
  for (const [king, two, three] of [['two', true, true], ['throne', false, true], ['home', false, false], ['four', false, false]] as const) {
    assert.equal(falls(throne, 'b4-c4', king), true, `${king}: four round the throne`);
    assert.equal(falls(without(throne, 2), 'b4-c4', king), two, `${king}: three round the throne`);
    assert.equal(falls(beside, 'a5-c5', king), true, `${king}: three and the throne`);
    assert.equal(falls(without(beside, 1), 'a5-c5', king), three, `${king}: two beside the throne`);
    // The empty throne is no enemy to its own king.
    assert.equal(falls(['a......', '.......', '...k...', '.......', '.......', '.......', '.......'], 'a7-d7', king), false);
    assert.equal(falls(['.......', 'a......', '...k...', '.......', '.......', '.......', '.......'], 'a6-d6', king), false, `${king}: one and the throne`);
  }
});

test('Brandubh: the king has arms, and two take him anywhere', () => {
  const { o } = start(game).state;
  assert.deepEqual([o.board, o.escape, o.king, o.armed, o.pass, o.again], [7, 'corner', 'two', true, true, 'defenders']);
});

test('the computer takes a draw only when it is not ahead', () => {
  const ahead = (rows: string[], seat: number) => game.agrees!(from(rows, 'defenders').state, seat);
  const fallen = ['a.....a', '.......', '..aaa..', '.a.k.a.', '...a...', '.......', '.......'];
  assert.deepEqual([ahead(fallen, 0), ahead(fallen, 1)], [false, true]);
  const loose = ['.......', '..k.d..', '...dd..', 'a..d...', '.......', '.......', '.......'];
  assert.deepEqual([ahead(loose, 0), ahead(loose, 1)], [true, false]);
});

test('a king that four must take is safe from two, and on the edge', () => {
  const at = from(['.......', 'a......', '.......', '.......', '.......', '.ka....', '.......'], 'attackers', { king: 'four' });
  at.go('a6-a2');
  assert.equal(at.over, null);
  const open = from(['.......', '.a.....', 'aka....', '.......', '.a.....', '.......', '.......'], 'attackers', { king: 'four' });
  open.go('b3-b4');
  assert.deepEqual(open.over?.winners, [0]);
  const edge = from(['.a.....', '.......', 'a......', 'ka.....', '.......', 'a......', '.......'], 'attackers', { king: 'four' });
  edge.go('a2-a3');
  assert.equal(edge.over?.reason, 'The king and his men cannot move');
});

test('the king wins at a corner, or at any edge', () => {
  const at = from(['..k....', '.......', '.......', 'a......', '.......', '.......', '.......'], 'defenders');
  at.go('c7-g7');
  assert.deepEqual(at.over, { winners: [1], reason: 'The king reached a corner' });
  const edge = from(['.......', '..k....', '.......', 'a......', '.......', '.......', '.......'], 'defenders', { escape: 'edge' });
  edge.go('c6-c7');
  assert.deepEqual(edge.over, { winners: [1], reason: 'The king reached the edge' });
  const not = from(['.......', '..k....', '.......', 'a......', '.......', '.......', '.......'], 'defenders');
  not.go('c6-c7');
  assert.equal(not.over, null);
  assert.equal(not.state.ways.length, 2);
  assert.equal(not.notes.at(-1)!.kind, 'check');
});

test('the king in danger is told', () => {
  const at = from(['.......', '.......', 'a......', '.......', '.......', '.k.a...', '.......'], 'attackers');
  at.go('d2-c2');
  assert.equal(at.state.danger, true);
  assert.equal(at.notes.at(-1)!.kind, 'check');
});

test('a shield wall falls together, and the king in it stays', () => {
  const rows = ['...ddd.....', '...aaa....a', ...Array(6).fill('...........'), '..a........', '....k......', '...........'];
  const at = from(rows.map((row, n) => (n === 0 ? '...ddda....' : row)), 'attackers', GREAT);
  at.go('c3-c11');
  assert.deepEqual([stands(at, 'd11'), stands(at, 'e11'), stands(at, 'f11')], [0, 0, 0]);
  const open = from(rows, 'attackers', GREAT);
  open.go('c3-c11');
  assert.equal(stands(open, 'e11'), 2, 'the other end is open');
  const gap = from(rows.map((row, n) => (n === 0 ? '...ddda....' : n === 1 ? '...a.a....a' : row)), 'attackers', GREAT);
  gap.go('c3-c11');
  assert.equal(stands(gap, 'e11'), 2, 'one has nobody before it');
  const off = from(rows.map((row, n) => (n === 0 ? '...ddda....' : row)), 'attackers', { ...GREAT, wall: false });
  off.go('c3-c11');
  assert.equal(stands(off, 'e11'), 2);
  const king = from(rows.map((row, n) => (n === 0 ? '...dkda....' : n === 9 ? '...........' : row)), 'attackers', GREAT);
  king.go('c3-c11');
  assert.deepEqual([stands(king, 'd11'), stands(king, 'e11'), stands(king, 'f11')], [0, 3, 0]);
  const corner = from(['.dd........', '.aa........', ...Array(6).fill('...........'), '...a.......', '....k......', '...........'], 'attackers', GREAT);
  corner.go('d3-d11');
  assert.deepEqual([stands(corner, 'b11'), stands(corner, 'c11')], [0, 0], 'a corner closes an end');
  const theirs = from(['...aad.....', '...dd......', ...Array(3).fill('...........'), '..........a', ...Array(2).fill('...........'), '..d........', '....k......', '...........'], 'defenders', GREAT);
  theirs.go('c3-c11');
  assert.deepEqual([stands(theirs, 'd11'), stands(theirs, 'e11')], [0, 0], 'the defenders do it too');
});

test('a full ring round the king and all his men wins', () => {
  const rows = ['...........', '...........', '....aaa....', '...a...a...', '...a.k.a...', '...a.d.....', '....aaa....', '...........', '.......a...', '...........', '...........'];
  const at = from(rows, 'attackers', GREAT);
  at.go('h3-h6');
  assert.deepEqual(at.over, { winners: [0], reason: 'The king and his men are shut in' });
  const off = from(rows, 'attackers', { ...GREAT, ring: false });
  off.go('h3-h6');
  assert.equal(off.over, null);
  const one = from(rows.map((row, n) => (n === 9 ? 'd..........' : row)), 'attackers', GREAT);
  one.go('h3-h6');
  assert.equal(one.over, null, 'one of his men is outside');
});

test('a fort on the edge that cannot be broken wins', () => {
  const none = '...........';
  const build = (top: string[], options = {}) => {
    const at = from([...top, ...Array(5 - top.length).fill(none), '.....a.....', none, none, none, 'd..........', none], 'defenders', { ...GREAT, ...options });
    at.go('a2-a3');
    return at.over;
  };
  // The king has e11 to move to, and no piece of the wall has an attacker's square on two opposite sides.
  const fort = ['..dk.d.....', '...dd......'];
  assert.deepEqual(build(fort), { winners: [1], reason: 'The king is safe in a fort' });
  assert.equal(build(fort, { fort: false }), null);
  assert.equal(build(['..dk.d.....', '...d.d.....']), null, 'an attacker can walk in');
  assert.equal(build(['..dkd......', '...d.......']), null, 'the king has no room to move');
  assert.equal(build(['...........', '..dddd.....', '..dk.d.....', '..dddd.....']), null, 'he is not on the edge');
  const deep = ['..dkd......', '..d.d......', '..d.d......', '...d.......'];
  assert.equal(build(deep), null, 'd8 can be taken, and then the wall is open');
  assert.deepEqual(build([...deep.slice(0, 3), '..ddd......'])?.winners, [1]);
});

test('no attackers left, or no move left', () => {
  const at = from(['.......', '...d...', '.......', '.......', '.......', '.ka....', '.......'], 'defenders');
  at.go('d6-d2');
  assert.deepEqual(at.over, { winners: [1], reason: 'All attackers are taken' });
  const shut = from(['.ad....', 'd......', '.......', '...k...', '.d.....', '.......', '.......'], 'defenders', { hostile: false });
  shut.go('b3-b6');
  assert.deepEqual(shut.over, { winners: [1], reason: 'The attackers cannot move' });
});

test('the same position three times: the rule of the table decides', () => {
  const round = (again: string) => {
    const at = start(game, { again });
    for (let n = 0; n < 2; n++) for (const way of ['d6-c6', 'd5-c5', 'c6-d6', 'c5-d5']) at.play(move(7, way));
    return at.over;
  };
  assert.deepEqual(round('defenders')?.winners, [0]);
  assert.deepEqual(round('draw')?.winners, []);
  // The defenders brought it about.
  assert.deepEqual(round('mover')?.winners, [0]);
  const late = start(game, { again: 'mover' });
  late.play(move(7, 'd6-c6')).play(move(7, 'd5-c5'));
  for (let n = 0; n < 2; n++) for (const way of ['c6-d6', 'c5-d5', 'd6-c6', 'd5-c5']) if (!late.over) late.play(move(7, way));
  assert.equal(late.over?.reason, 'The same position came three times');
});

test('nothing taken for long is a draw, and a capture starts the count again', () => {
  const at = from(['.......', 'a......', '.......', '.k.....', '.......', '....d..', '....a..'], 'attackers', { king: 'four' });
  at.state.seen = Array.from({ length: QUIET }, (_, n) => `x${n}`);
  at.go('a6-b6');
  assert.deepEqual(at.over, { winners: [], reason: 'Nothing taken in 100 moves' });
  const fresh = from(['.......', '.......', '.......', '.k.....', 'da.....', '.....a.', '..d....'], 'defenders');
  fresh.state.seen = Array.from({ length: QUIET }, (_, n) => `x${n}`);
  fresh.go('c1-c3');
  assert.equal(fresh.over, null);
  assert.equal(fresh.state.seen.length, 1);
});

test('how moves are written', () => {
  const at = start(game);
  assert.equal(game.say(at.state, 0, move(7, 'd6-c6')), 'd6–c6');
  const last = from(['.......', '.......', 'a......', '.......', '.......', '.ka....', '.......'], 'attackers');
  assert.equal(game.say(last.state, 0, move(7, 'a5-a2')), 'a5–a2×');
  assert.equal(game.say(from(['..k....', '.......', '.......', 'a......', '.......', '.......', '.......'], 'defenders').state, 1, move(7, 'c7-g7')), 'Kc7–g7');
});

test('the computer sees a win for either side', () => {
  for (const level of [2, 3] as const) {
    const win = (rows: string[], turn: 'attackers' | 'defenders') => {
      const at = from(rows, turn);
      at.play(game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      return at.over?.winners;
    };
    assert.deepEqual(win(['..k....', '.......', '.......', 'a.....a', '.......', '.......', '.......'], 'defenders'), [1]);
    assert.deepEqual(win(['.......', '.......', 'a......', '......a', '.......', '.ka..d.', '.......'], 'attackers'), [0]);
  }
});

test('a table: the clock runs, and a draw can be agreed', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, clock: { base: 180_000, plus: 2000 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  assert.ok(table.send(1, 'move', { move: move(7, 'd6-c6'), n: 0 }).ok);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result, { winners: [0], reason: 'Player 2 ran out of time' });
});
