import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import type { Boards } from '../../kit/rules/index.ts';
import { isHidden, isOpen, LAYOUTS, shapeOf, type LayoutName } from './layouts.ts';
import { game, pairsIn, type Action, type Board } from './rules.ts';
import { GONE, HIDDEN, kindOf, nameOf } from './tiles.ts';

testGame(game, import.meta.url, { longest: 400 });

const names = Object.keys(LAYOUTS) as LayoutName[];
type At = Trial<Boards<Board>, Action>;
const board = (at: At, seat = 0) => at.state.boards[seat]!;
/** The small layout with only these tiles on it. */
function only(tiles: Record<number, number>, options = {}): At {
  const at: At = start(game, { layout: 'small', shuffles: 0, ...options }, { seats: 1 });
  board(at).faces = board(at).faces.map((_, n) => tiles[n] ?? GONE);
  return at;
}
const find = (layer: number, x: number, y: number) => shapeOf('small').places.findIndex((one) => one.layer === layer && one.x === x && one.y === y);

test('every layout is whole: each tile has its own room, and lies on others', () => {
  for (const name of names) {
    const { places } = shapeOf(name);
    assert.equal(places.length, name === 'small' ? 72 : 144, name);
    const quarters = places.flatMap(({ layer, x, y }) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => [layer, x + dx!, y + dy!]));
    const taken = new Set(quarters.map(String));
    assert.equal(taken.size, quarters.length, `${name}: two tiles in one place`);
    for (const [layer, x, y] of quarters) assert.ok(!layer || taken.has(String([layer! - 1, x, y])), `${name}: nothing under a tile in layer ${layer}`);
  }
});

test('the full set: four of each of 34 faces, and one of each flower and season', () => {
  for (const layout of names.filter((name) => name !== 'small')) {
    const count: number[] = Array(42).fill(0);
    for (const face of board(start(game, { layout })).faces) count[face]!++;
    assert.deepEqual(count, [...Array(34).fill(4), ...Array(8).fill(1)], layout);
  }
});

test('fewer kinds: 18 with eight tiles each, and nine on the small layout', () => {
  for (const [layout, kinds] of [['turtle', 18], ['small', 9]] as const) {
    const count = new Map<number, number>();
    for (const face of board(start(game, { layout, tiles: 'few' })).faces) count.set(kindOf(face), (count.get(kindOf(face)) ?? 0) + 1);
    assert.deepEqual([...count.values()], Array(kinds).fill(8), layout);
  }
});

/** Looks for a way to clear the board, going back when stuck; it knows every face. */
function canClear(layout: LayoutName, from: number[]): boolean {
  let steps = 60_000;
  const seen = new Set<string>();
  const go = (faces: number[]): boolean => {
    if (faces.every((face) => face === GONE)) return true;
    const key = faces.map((face) => (face === GONE ? '.' : 'x')).join('');
    if (seen.has(key) || steps-- < 0) return false;
    seen.add(key);
    const pairs = pairsIn({ layout, faces });
    const left = (kind: number) => faces.filter((face) => face !== GONE && kindOf(face) === kind).length;
    const sure = pairs.find(([a]) => left(kindOf(faces[a]!)) === 2);
    const { places } = shapeOf(layout);
    const height = ([a, b]: [number, number]) => places[a]!.layer + places[b]!.layer;
    return (sure ? [sure] : pairs.sort((a, b) => height(b) - height(a))).some(([a, b]) => go(faces.map((face, at) => (at === a || at === b ? GONE : face))));
  };
  return go(from);
}
test('a deal can be cleared, and so can what a shuffle leaves', () => {
  for (const layout of ['small', 'tall'] as const) {
    for (let seed = 1; seed <= 4; seed++) {
      const at: At = start(game, { layout, shuffles: 3 }, { seats: 1, seed });
      if (layout === 'small') assert.ok(canClear(layout, board(at).faces), `${layout} ${seed}`);
      while (board(at).faces.filter((face) => face !== GONE).length > 40) at.play(at.moves()[0]!);
      const before = board(at).faces.filter((face) => face !== GONE).sort();
      at.play({ do: 'shuffle' });
      assert.deepEqual(board(at).faces.filter((face) => face !== GONE).sort(), before, 'the same tiles');
      assert.ok(canClear(layout, board(at).faces), `${layout} ${seed}, shuffled`);
    }
  }
});

test('a tile is open with nothing on it and one side clear', () => {
  const shape = shapeOf('small');
  const there = () => true;
  const open = (layer: number, x: number, y: number) => isOpen(shape, there, find(layer, x, y));
  assert.ok(open(0, 0, 2) && open(0, 10, 2), 'both ends of a row');
  assert.ok(!open(0, 2, 2), 'covered');
  assert.ok(!open(0, 4, 0), 'held in on both sides');
  assert.ok(open(1, 2, 2) && !open(1, 4, 6), 'an end of the second layer, and what the third covers');
  const turtle = shapeOf('turtle');
  const cap = turtle.places.length - 1;
  assert.deepEqual([turtle.places[cap]!.layer, turtle.above.filter((over) => over.includes(cap)).length], [4, 4], 'the top tile lies on four');
  const ear = turtle.places.findIndex((one) => one.x === 0);
  assert.equal(turtle.right[ear]!.length, 2, 'the left tile holds in two rows');
});

test('only open tiles that match may be taken', () => {
  const [a, b, c, d] = [find(0, 0, 2), find(0, 2, 2), find(0, 4, 2), find(0, 0, 6)] as [number, number, number, number];
  const at = only({ [a]: 3, [b]: 3, [c]: 3, [d]: 4 });
  assert.match(at.refused({ do: 'pair', a, b }), /open/);
  assert.match(at.refused({ do: 'pair', a, b: d }), /match/);
  at.refused({ do: 'pair', a, b: a });
  at.refused({ do: 'pair', a, b: find(0, 0, 4) });
  assert.deepEqual(at.moves(), [{ do: 'pair', a, b: c }]);
  at.play({ do: 'pair', a: c, b: a });
  assert.equal(board(at).faces[a], GONE);
});

test('any flower goes with any flower, any season with any season, and not with each other', () => {
  const [a, b, c, d] = [find(0, 0, 2), find(0, 0, 6), find(0, 0, 10), find(0, 10, 2)] as [number, number, number, number];
  const at = only({ [a]: 34, [b]: 37, [c]: 38, [d]: 41 });
  assert.deepEqual([34, 37, 38, 41].map(nameOf), ['Plum', 'Lotus', 'Spring', 'Winter']);
  at.refused({ do: 'pair', a, b: c });
  at.play({ do: 'pair', a, b });
  assert.equal(at.over, null);
  at.play({ do: 'pair', a: c, b: d });
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});

test('no pairs left: it says so, and it is over when the player stops', () => {
  const [under, on, a, b] = [find(0, 2, 2), find(1, 2, 2), find(0, 0, 10), find(0, 10, 10)] as [number, number, number, number];
  const at = only({ [under]: 5, [on]: 5, [a]: 7, [b]: 7 });
  at.refused({ do: 'end' });
  at.refused({ do: 'shuffle' });
  at.play({ do: 'pair', a, b });
  assert.equal(at.notes.at(-1)!.kind, 'alert');
  assert.equal(at.over, null, 'the last move may still be taken back');
  assert.deepEqual(at.moves(), [{ do: 'end' }]);
  at.play({ do: 'end' });
  assert.deepEqual(at.over, { winners: [], reason: 'No pairs left' });
});

test('two tiles on top of each other: a shuffle lays them side by side', () => {
  const at = only({ [find(0, 2, 2)]: 5, [find(1, 2, 2)]: 5 }, { shuffles: 1 });
  assert.deepEqual(at.moves(), [{ do: 'shuffle' }]);
  at.play({ do: 'shuffle' });
  assert.equal(board(at).shuffles, 0);
  at.play(at.moves()[0]!);
  assert.deepEqual(at.over!.winners, [0]);
});

test('nobody is told the face of a tile that is out of sight', () => {
  const at: At = start(game, { layout: 'fortress' }, { seats: 2 });
  const { faces, under } = at.view(0).board;
  const shape = shapeOf('fortress');
  assert.equal(faces.filter((face: number) => face === HIDDEN).length, 96);
  assert.deepEqual(under, [...under].sort((a: number, b: number) => a - b), 'what is under there, but not where');
  for (const [n, face] of faces.entries()) assert.equal(face === HIDDEN, isHidden(shape, () => true, n));
  const { a, b } = at.moves(0)[0] as { a: number; b: number };
  at.play({ do: 'pair', a, b }, 0);
  assert.ok(at.view(0).board.faces.filter((face: number) => face === HIDDEN).length < 96, 'the tile below comes to light');
});

test('a race: the same deal for all, and the first to clear it wins', () => {
  const at: At = start(game, { layout: 'small' }, { seats: 2 });
  assert.deepEqual(board(at, 0), board(at, 1));
  at.play(at.moves(0)[0]!, 0);
  assert.notDeepEqual(board(at, 0), board(at, 1));
  board(at, 1).faces = only({ [find(0, 0, 2)]: 1, [find(0, 10, 2)]: 1 }).state.boards[0]!.faces;
  at.play(at.moves(1)[0]!, 1);
  assert.deepEqual(at.over!.winners, [1]);
});

test('in a race nobody learns from the others what they turned up', () => {
  const race = (way: string) => new TestTable(game).must(1, 'open', { seats: 2, options: { layout: 'small', way } }).must(2, 'sit');
  const heard = (table: TestTable, who: number) => table.view(who).last!.notes.map((note) => note.kind);
  const table = race('race');
  table.must(1, 'move', { move: table.view(1).moves![0] });
  assert.deepEqual([1, 2, 3].map((who) => heard(table, who)), [['pop'], [], []], 'the faces and their places are for the one who took them');
  assert.deepEqual(table.view(2).log, [], 'and so is their name');
  assert.equal(table.view(2).game.progress[0].done, 1, 'but how far they are is not');
  table.must(1, 'move', { move: { do: 'shuffle' } });
  assert.deepEqual([heard(table, 2), table.view(2).log], [[], []], 'nor is a shuffle anyone else’s');
  const together = race('together');
  together.must(1, 'move', { move: together.view(1).moves![0] });
  assert.deepEqual(heard(together, 2), ['pop']);
  assert.equal(together.view(2).log.length, 1);
});

test('moves of the wrong shape, and tiles that are gone, are refused', () => {
  const at: At = start(game, { layout: 'small' }, { seats: 1 });
  const pair = at.moves()[0] as { do: 'pair'; a: number; b: number };
  for (const wrong of [{ ...pair, a: String(pair.a) }, { do: 'pair', a: pair.a }, { ...pair, b: pair.b + 0.5 }, { ...pair, b: -1 }, { ...pair, b: 72 }, { ...pair, do: 'toString' }, { do: 'end' }]) at.refused(wrong as Action);
  at.play(pair);
  at.refused(pair);
});

test('together: one table, everyone takes from it, and all win', () => {
  const at: At = start(game, { layout: 'small', way: 'together' }, { seats: 3 });
  assert.equal(at.state.boards.length, 1);
  at.play(at.moves(2)[0]!, 2);
  assert.equal(at.view(0).progress[0].done, 1);
  board(at).faces = only({ [find(0, 0, 2)]: 1, [find(0, 10, 2)]: 1 }).state.boards[0]!.faces;
  at.play(at.moves(1)[0]!, 1);
  assert.deepEqual(at.over!.winners, [0, 1, 2]);
});

test('the hard computer player clears most deals without a shuffle', () => {
  let cleared = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const at: At = start(game, { layout: 'small', shuffles: 0 }, { seats: 1, seed });
    while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!);
    cleared += at.over.winners.length;
  }
  assert.ok(cleared >= 4, `${cleared} of 5`);
});

test('take back alone, also when stuck; and a puzzle of the day that is the same for everyone', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 1, options: { layout: 'small' } });
  const before = table.view(1).game.board;
  table.must(1, 'move', { move: table.view(1).moves![0] });
  table.must(1, 'move', { move: { do: 'shuffle' } });
  table.must(1, 'undo').must(1, 'undo');
  assert.deepEqual(table.view(1).game.board, before);
  const days = [1, 2].map((who) => new TestTable(game).must(who, 'open', { day: '2026-12-25', options: game.daily!.options }).view(who).game.board);
  assert.deepEqual(days[0], days[1]);
  assert.equal(days[0].layout, 'tall');
});
