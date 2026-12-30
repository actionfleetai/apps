import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { deadStones, Goban } from './goban.ts';
import { count, game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { games: FULL ? 12 : 2 });

type Table = Trial<State, Move>;
const cell = (table: Table, name: string) => 'ABCDEFGHJKLMNOPQRST'.indexOf(name[0]!) + (table.state.o.size - Number(name.slice(1))) * table.state.o.size;
/** Plays points by name, one side after the other; "-" passes. */
function go(table: Table, moves: string): Table {
  for (const one of moves.split(' ')) table.play(one === '-' ? { pass: true } : { at: cell(table, one) });
  return table;
}
/** A game with stones on the board already, drawn row by row: X black, O white. */
function set(rows: string, options: Record<string, string | number | boolean> = {}, turn = 0): Table {
  const table = start(game, options);
  table.state.cells = rows.trim().split(/\s+/).flatMap((row) => [...row].map((one) => '.XO'.indexOf(one)));
  table.state.turn = turn;
  table.state.seen = [Goban.of(table.state.o.size, table.state.cells).name];
  return table;
}
const total = (table: Table) => table.state.tally!.map((one) => one.total);

test('a chain without liberties comes off, all of it', () => {
  const table = go(start(game), 'D5 E5 D4 E4 E6 A1 E3 A2 F5 A3 F4');
  assert.deepEqual(table.state.taken, [2, 0]);
  assert.equal(table.state.cells[cell(table, 'E5')], 0);
  assert.equal(table.state.cells[cell(table, 'E4')], 0);
  assert.deepEqual(table.notes.at(-1), { kind: 'capture', data: { at: [cell(table, 'E5'), cell(table, 'E4')] } });
});

test('suicide is not allowed, alone or for a whole chain; taking makes room', () => {
  const table = go(start(game), 'A2 J9 B1 J8 J1');
  assert.match(table.refused({ at: cell(table, 'A1') }), /no liberties/);
  const chain = set(`
    .XO......
    XXO......
    OO.......
    ......... ......... ......... ......... ......... .........`);
  assert.match(chain.refused({ at: 0 }), /no liberties/);
  // The same point, for White, takes three.
  chain.state.turn = 1;
  chain.play({ at: 0 });
  assert.deepEqual(chain.state.taken, [0, 3]);
});

test('ko: not back at once, and then again after a move elsewhere', () => {
  const table = go(start(game), 'D5 E5 E6 F6 E4 F4 J9 G5 F5');
  assert.deepEqual(table.state.taken, [1, 0]);
  assert.equal(table.state.ko, cell(table, 'E5'));
  assert.match(table.refused({ at: cell(table, 'E5') }), /Ko/);
  assert.ok(!table.moves().some((move) => 'at' in move && move.at === cell(table, 'E5')));
  go(table, 'A1 A9 E5');
  assert.deepEqual(table.state.taken, [1, 1]);
  assert.match(table.refused({ at: cell(table, 'F5') }), /Ko/);
});

test('taking more than one back at once is no ko', () => {
  const table = set(`
    OXXX.....
    .OOX.....
    OXXX.....
    XX....... ......... ......... ......... ......... .........`);
  table.play({ at: 9 });
  assert.equal(table.state.taken[0], 4);
  assert.equal(table.state.ko, -1);
});

/** Three kos: each side can always take in one while another may not be taken back. */
const KOS = `
  XO.OXO.O.
  .XO..XO..
  ......... ......... ......... .........
  .........
  .XO......
  X.XO.....`;
const ROUND = 'C9 B1 G9 B9 C1 F9';

test('three kos: the same position a third time is no result', () => {
  const table = set(KOS);
  go(table, `${ROUND} ${ROUND}`);
  assert.deepEqual(table.over, { winners: [], reason: 'No result: the same position came three times' });
});

test('three kos: with superko nothing comes back', () => {
  const table = set(KOS, { superko: true });
  go(table, ROUND.slice(0, -3));
  assert.match(table.refused({ at: cell(table, 'F9') }), /earlier position/);
  assert.ok(!table.moves().some((move) => 'at' in move && move.at === cell(table, 'F9')));
});

test('two passes begin the counting, both agree, and it is over', () => {
  const table = go(start(game), 'E5 - -');
  assert.equal(table.state.phase, 'count');
  assert.deepEqual(table.turn, [0, 1]);
  table.play({ agree: true }, 1);
  assert.deepEqual(table.turn, [0]);
  table.play({ agree: true }, 0);
  assert.deepEqual(table.over, { winners: [0], reason: 'Black 81, White 7½: ahead by 73½ points' });
});

/** A finished game: White's two stones on the right cannot live, nor can Black's one at the bottom. */
const DONE = `
  ...XO....
  ...XO....
  ..XXO....
  .XXOO.X..
  XXOO.....
  OOO......
  .O......O
  ......OO.
  .X....O..`;

test('counting by area and by territory, with prisoners and komi', () => {
  const dead = [33, 73];
  const table = set(DONE, { komi: 15 });
  assert.deepEqual(deadStones(9, table.state.cells), dead);
  go(table, '- -');
  assert.deepEqual(table.state.dead, dead);
  // Black: eight stones that live, round nine points.
  assert.deepEqual(table.state.tally![0], { land: 18, stones: 16, extra: 0, total: 34 });
  assert.equal(table.state.tally![1].total, 2 * 81 - 34 + 15);
  const other = count({ ...table.state.o, scoring: 'territory', komi: 13 }, table.state.cells, dead, [3, 1]);
  assert.deepEqual(other.tally[0], { land: 18, stones: 6, extra: 0, total: 24 });
  assert.equal(other.tally[1].stones, 2 * (1 + 2));
});

test('marking: a tap turns a whole group, takes back who agreed, and play may go on', () => {
  const table = go(set(DONE), '- -');
  table.play({ agree: true }, 0);
  // Nothing but free points parts the two black stones: they go together.
  table.play({ dead: 33 }, 1);
  assert.deepEqual(table.state.dead, []);
  assert.deepEqual(table.state.agreed, []);
  // The dead stone lives again: nobody owns the points it shares.
  assert.ok(table.state.owner[34] === 0);
  table.play({ dead: 33 }, 0);
  assert.deepEqual(table.state.dead, [33, 73]);
  table.refused({ dead: 0 }, 0);
  table.refused({ pass: true }, 0);
  table.play({ resume: true }, 1);
  assert.equal(table.state.phase, 'play');
  assert.equal(table.turn[0], 0);
  assert.deepEqual(table.state.dead, []);
});

test('neutral points are nobody\'s, and neither is the eye of a group that lives by a standoff', () => {
  // Each has one eye at the edge, and whoever fills the point they share is taken.
  const table = set(`
    .X.O.OX..
    XXOOOOX..
    OOOXXXX..
    XXXX.....
    ......... ......... ......... ......... .........`, { scoring: 'territory' });
  const eyes = ({ owner }: { owner: number[] }) => [0, 2, 4, 80].map((one) => owner[one]);
  assert.deepEqual(deadStones(9, table.state.cells), []);
  assert.deepEqual(eyes(count(table.state.o, table.state.cells, [], [0, 0])), [0, 0, 0, 1]);
  assert.deepEqual(eyes(count({ ...table.state.o, scoring: 'area' }, table.state.cells, [], [0, 0])), [1, 0, 2, 1]);
  const open = count(table.state.o, set('X........ O........ ......... ......... ......... ......... ......... ......... .........').state.cells, [], [0, 0]);
  assert.ok(open.owner.every((one) => one === 0));
});

test('level points are a draw', () => {
  const rows = 'XXXX.OOOO '.repeat(9);
  const table = go(set(rows, { komi: 0 }), '- -').play({ agree: true }, 0).play({ agree: true }, 1);
  assert.deepEqual(table.over, { winners: [], reason: '36 points each' });
  const half = go(set(rows, { komi: 1 }), '- -');
  assert.deepEqual(total(half), [72, 73]);
  half.play({ agree: true }, 0).play({ agree: true }, 1);
  assert.deepEqual(half.over, { winners: [1], reason: 'Black 36, White 36½: ahead by ½ point' });
});

test('handicap: stones on the star points, White first, and points back when counting by area', () => {
  for (const size of [9, 13, 19]) for (const handicap of [2, 3, 4, 5, 6, 7, 8, 9]) {
    const table = start(game, { size, handicap });
    assert.equal(table.state.cells.filter(Boolean).length, handicap);
    assert.deepEqual(table.turn, [1]);
    assert.equal(table.state.cells[(size * size - 1) / 2] === 1, handicap === 5 || handicap === 7 || handicap === 9);
  }
  const table = go(start(game, { handicap: 4, komi: 1 }), '- -');
  assert.equal(table.state.tally![1].extra, 1 + 6);
  assert.equal(go(start(game, { handicap: 4, komi: 1, scoring: 'territory' }), '- -').state.tally![1].extra, 1);
});

test('capture games: the first stone, or the fifth', () => {
  const first = go(start(game, { goal: 1, komi: 0 }), 'D5 D4 A9 D6 A8 C5 A7 E5');
  assert.deepEqual(first.over, { winners: [1], reason: 'A stone captured' });
  const five = set(`
    .OOOOX...
    XXXXX....
    OX....... ......... ......... ......... ......... ......... .........`, { goal: 5, warn: true });
  five.play({ at: 27 });
  assert.equal(five.state.taken[0], 1);
  assert.equal(five.over, null);
  assert.deepEqual(five.state.danger, [1, 2, 3, 4]);
  go(five, 'J1').play({ at: 0 });
  assert.deepEqual(five.over, { winners: [0], reason: '5 stones captured' });
});

test('a game that will not end is counted', () => {
  const table = start(game);
  table.state.played = 242;
  table.play({ at: 40 });
  assert.match(table.over!.reason, /^Counted after 243 moves\. Black 81/);
});

test('time that runs out while counting costs nothing', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).must(2, 'sit');
  table.must(1, 'move', { move: { at: 40 } }).must(2, 'move', { move: { pass: true } }).must(1, 'move', { move: { pass: true } });
  table.must(1, 'move', { move: { agree: true } });
  assert.ok(table.tick());
  assert.deepEqual(table.view(2).result?.winners, [0]);
  assert.match(table.view(2).result!.reason, /^Black 81/);
});

const ask = (table: Table, level: 1 | 2 | 3) => game.bot(table.state, { seat: table.turn[0]!, level, options: table.state.o, moves: table.moves(), rng: rngOver(seeded(level, 2, 3, 4)) });

test('the computer takes what wins, takes what matters, and passes when nothing is left', () => {
  const win = set('......... ......... ...XX.... ..XOO.... ...XX.... ......... ......... ......... .........', { goal: 1 });
  for (const level of [1, 2, 3] as const) assert.deepEqual(ask(win, level), { at: 32 });
  // Both sides have a large group with one liberty: who takes first wins the board.
  const take = set(`
    .X.XO.O..
    X.XXO.OO.
    .X.XO.O.O
    XXXXO.O..
    XXX.OOOOO
    .XOOXXXO.
    XXOOXXXOO
    .XOOXXXOO
    XXOOXX.O.`);
  for (const level of [2, 3] as const) assert.deepEqual(ask(take, level), { at: 39 });
  const done = `
    ..XXO.O..
    .X.XO.OO.
    X.XXOO.O.
    .XXOO.OO.
    XXXO.O.O.
    .XXOOOOO.
    X.XXXOO.O
    .X.XXO.O.
    ..XXOO.O.`;
  for (const level of [1, 2, 3] as const) {
    assert.deepEqual(ask(set(done), level), { pass: true });
    assert.deepEqual(ask(go(set(done), '-'), level), { pass: true });
  }
});

test('the computer agrees with a fair count, and plays on when a won game is marked away', () => {
  const table = go(set(DONE), '- -');
  const answer = (seat: number) => game.bot(table.state, { seat, level: 2, options: table.state.o, moves: table.moves(1), rng: rngOver(seeded(1, 2, 3, 4)) });
  assert.deepEqual(answer(1), { agree: true });
  table.play({ dead: 4 }, 0);
  assert.ok(total(table)[0]! > total(table)[1]!);
  assert.deepEqual(answer(1), { resume: true });
  assert.deepEqual(answer(0), { agree: true });
});

test('while counting, only a stone can be marked: nothing else gets into the state', () => {
  const table = go(start(game), 'E5 - -');
  for (const dead of ['length', '40', [40], 'map', 0, -1, 81]) assert.match(table.refused({ dead } as never), /Mark dead stones/);
  assert.deepEqual(table.state.dead, []);
});

test('time that runs out does not turn marks that nobody agreed to into a win', () => {
  const counting = () => {
    const table = go(set(DONE), '- -');
    const fair = total(table);
    assert.ok(fair[1]! > fair[0]!);
    table.play({ dead: 4 }, 0);
    assert.ok(total(table)[0]! > total(table)[1]!);
    return table;
  };
  assert.deepEqual(game.timeUp!(counting().state, 0)!.winners, [1]);
  // One's own word for one's own marks changes nothing.
  assert.deepEqual(game.timeUp!(counting().play({ agree: true }, 0).state, 0)!.winners, [1]);
});

test('territory: an eye of two points does not count either in a standoff, and two eyes always do', () => {
  // Black's two at the top and White's two on the right: whoever fills E7 is taken.
  const cells = set(`
    .OOX..XOX
    OOOXXXXOX
    .OOX.OOOX
    OOOXXO.OX
    .OOXXO.OX
    OOOXXOOOX
    .OOXXOXXX
    OOOXXOX.X
    .OOXXOXX.`).state.cells;
  const { owner } = count(start(game, { scoring: 'territory' }).state.o, cells, [], [0, 0]);
  assert.deepEqual([4, 5, 33, 42].map((one) => owner[one]), [0, 0, 0, 0]);
  assert.deepEqual([0, 18, 70, 80].map((one) => owner[one]), [2, 2, 1, 1]);
});

test('capture games: the computer passes sooner than give the game away, and stops when it is ahead', () => {
  // Every free point is an eye, or would leave White's stones to be taken.
  const full = `
    O.OOO.O.X
    OO.OO.OOO
    OOOO.O.OO
    O..OOXOOX
    OOOOOXOXX
    XOXXOXXXX
    XXXOOX.XX
    .XXXXXXXX
    XX.XXXX.X`;
  for (const level of [1, 2, 3] as const) {
    const table = set(full, { goal: 1, komi: 0 });
    const move = ask(table, level);
    if (move && 'at' in move) assert.notEqual(Goban.of(9, table.state.cells).after(Goban.of(9, table.state.cells).point(move.at), 1), 1, `level ${level} puts its own stone in danger`);
    assert.deepEqual(ask(go(set(full, { goal: 1, komi: 0 }), '-'), level), { pass: true });
  }
});
