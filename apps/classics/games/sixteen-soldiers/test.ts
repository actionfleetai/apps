import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { BOARDS, QUIET } from './boards.ts';
import { game, type Go, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 4000 });

type Options = Partial<State['o']>;
/** 'c5' on this board: the column by its letter, the row counted from the bottom. */
const point = (at: Trial<State, Move>, name: string): number => {
  const net = BOARDS[at.state.o.board];
  const found = net.at.findIndex(([x, y]) => x === 'abcdefg'.indexOf(name[0]!) && y === net.rows - Number(name[1]));
  assert.ok(found >= 0, `there is a point ${name}`);
  return found;
};
/** A game with only these soldiers. Light, seat 0, goes first unless told otherwise. */
function set(light: string, dark: string, options: Options = {}, turn = 0): Trial<State, Move> {
  const at = start<State, Move>(game, options);
  at.state.cells.fill(0);
  for (const name of light.split(' ')) at.state.cells[point(at, name)] = 1;
  for (const name of dark.split(' ')) at.state.cells[point(at, name)] = 2;
  at.state.turn = turn;
  at.state.seen = [`${turn}${at.state.cells.join('')}`];
  return at;
}
const go = (at: Trial<State, Move>, text: string): Go => ({ from: point(at, text.slice(0, 2)), to: point(at, text.slice(2)) });
const play = (at: Trial<State, Move>, moves: string) => moves.split(' ').forEach((one) => at.play(one === 'stop' ? { stop: true } : go(at, one)));
const said = (at: Trial<State, Move>) => at.moves().map((move) => ('stop' in move ? 'stop' : game.say(at.state, at.turn[0]!, move))).sort();

// ---------- the boards ----------

test('the boards: points, soldiers, and lines', () => {
  for (const [board, points, each, empty] of [['soldiers', 37, 16, 5], ['alquerque', 25, 12, 1], ['hourglass', 19, 9, 1]] as const) {
    const { state } = start<State, Move>(game, { board });
    assert.equal(state.cells.length, points);
    for (const [who, many] of [[0, empty], [1, each], [2, each]] as const) assert.equal(state.cells.filter((one) => one === who).length, many);
    const { steps, jumps, at } = BOARDS[board];
    steps.forEach((all, from) => {
      assert.equal(new Set(all).size, all.length, 'two points share one line at most');
      for (const to of all) assert.ok(steps[to]!.includes(from), 'every line goes both ways');
    });
    jumps.forEach((all, from) => {
      for (const { over, to } of all) {
        assert.deepEqual(at[over]!.map((x) => x * 2), at[from]!.map((x, k) => x + at[to]![k]!), 'a jump is straight, over the middle');
        assert.ok(steps[from]!.includes(over) && steps[over]!.includes(to));
      }
    });
    // Turned half round it is the same board, so neither side is better off.
    const turned = (one: number) => at.length - 1 - one;
    steps.forEach((all, from) => assert.deepEqual([...all].map(turned).sort(), [...steps[turned(from)]!].sort()));
  }
  assert.equal(BOARDS.soldiers.steps.flat().length / 2, 56 + 20, 'lines between points: 56 in the square, 10 in each triangle');
});

test('the middle row is empty, and the first moves go into it', () => {
  const at = start<State, Move>(game);
  assert.deepEqual(at.state.cells.slice(16, 21), [0, 0, 0, 0, 0]);
  assert.deepEqual(said(at), ['a4–a5', 'b4–a5', 'b4–b5', 'b4–c5', 'c4–c5', 'd4–c5', 'd4–d5', 'd4–e5', 'e4–e5']);
});

// ---------- stepping ----------

test('a soldier steps along lines only, any way', () => {
  assert.deepEqual(said(set('c5', 'a9')), ['c5–b4', 'c5–b5', 'c5–b6', 'c5–c4', 'c5–c6', 'c5–d4', 'c5–d5', 'c5–d6']);
  assert.deepEqual(said(set('b5', 'a9')), ['b5–a5', 'b5–b4', 'b5–b6', 'b5–c5'], 'no slanting line goes through this point');
  assert.deepEqual(said(set('c7', 'a9')), ['c7–b6', 'c7–b7', 'c7–b8', 'c7–c6', 'c7–c8', 'c7–d6', 'c7–d7', 'c7–d8'], 'the triangle hangs on the middle of the edge');
  assert.deepEqual(said(set('a1', 'a9')), ['a1–b2', 'a1–c1']);
  const at = set('c5 c6', 'a9');
  at.refused(go(at, 'c5c6'));
  at.refused(go(at, 'c5c3'));
  at.refused(go(at, 'a9b8'));
  at.refused({ stop: true });
});

// ---------- taking ----------

test('a jump takes what it goes over, and only over an enemy, on a straight line, to a free point', () => {
  const at = set('c5 b4', 'c6 d6 b5 e9');
  // d6 stands before e7, b5 before a5, c6 before c7; b4 is a friend.
  assert.deepEqual(said(at).filter((one) => one.includes('×')), ['b4 × b6', 'c5 × a5', 'c5 × c7', 'c5 × e7']);
  play(at, 'c5c7');
  assert.equal(at.state.cells[point(at, 'c6')], 0);
  assert.deepEqual(at.state.taken, [1, 0]);
  const shut = set('c5', 'c6 c7');
  assert.ok(!said(shut).some((one) => one.includes('×')));
});

test('a jump runs from a triangle through the corner it hangs on, into the square', () => {
  const at = set('b8', 'c7 e1');
  play(at, 'b8d6');
  assert.deepEqual(at.state.taken, [1, 0]);
});

test('a chain: one soldier jumps on, turns, and its side may stop', () => {
  const at = set('c3 e1', 'c4 b6 a1');
  play(at, 'c3c5');
  assert.deepEqual(at.turn, [0], 'it is still the same turn');
  assert.deepEqual(said(at), ['c5 × a7', 'stop']);
  at.refused(go(at, 'e1d2'));
  play(at, 'c5a7');
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.state.last, { seat: 0, path: ['c3', 'c5', 'a7'].map((one) => point(at, one)), took: ['c4', 'b6'].map((one) => point(at, one)) });
  const stops = set('c3 e1', 'c4 b6 a1');
  play(stops, 'c3c5 stop');
  assert.deepEqual(stops.turn, [1]);
  assert.deepEqual(stops.state.taken, [1, 0]);
});

test('a step cannot be hidden in a stop', () => {
  const at = set('c3 e1', 'c4 b6 a1');
  play(at, 'c3c5');
  const sly = { stop: true, ...go(at, 'a1b2') } as Move;
  if (!game.play(at.state, 0, sly, at.ctx())) assert.equal(at.state.cells[point(at, 'b2')], 0);
  assert.equal(at.state.cells[point(at, 'a1')], 2);
});

test('without chains a turn is one jump', () => {
  const at = set('c3', 'c4 b6', { chain: false });
  play(at, 'c3c5');
  assert.deepEqual(at.turn, [1]);
});

test('forced: who can jump must, and goes on to the end of the chain', () => {
  const at = set('c3 e1', 'c4 b6 a1', { capture: 'forced' });
  assert.deepEqual(said(at), ['c3 × c5']);
  assert.match(at.refused(go(at, 'e1d2')) ?? '', /must take/);
  play(at, 'c3c5');
  assert.deepEqual(said(at), ['c5 × a7']);
  assert.match(at.refused({ stop: true }), /must jump on/);
  assert.ok(said(set('c3 e1', 'c4 b6 a1')).includes('e1–d2'), 'free: a step is as good');
});

// ---------- the end ----------

test('all taken', () => {
  const at = set('c3', 'c4');
  play(at, 'c3c5');
  assert.deepEqual(at.over, { winners: [0], reason: 'Every soldier taken' });
  assert.deepEqual(at.turn, []);
});

test('no move left: a loss, or a standstill', () => {
  // Dark, at a9, may go to b8 and c9, and jump to c7 and e9: all four are held.
  const shut = (options: Options) => {
    const at = set('b8 c7 c8 e9', 'a9', options);
    at.state.taken = [3, 1];
    play(at, 'c8c9');
    return at.over;
  };
  assert.deepEqual(shut({}), { winners: [0], reason: 'No move left' });
  assert.deepEqual(shut({ blocked: 'standstill' }), { winners: [0], reason: 'No move left: most taken wins', scores: [3, 1] });
  assert.deepEqual(shut({ blocked: 'standstill', standstill: 'draw' }), { winners: [], reason: 'No move left' });
});

test('the same position a third time', () => {
  const round = 'a1b2 a9b8 b2a1 b8a9';
  const even = set('a1', 'a9');
  play(even, round);
  assert.equal(even.over, null, 'twice is not enough');
  play(even, round);
  assert.deepEqual(even.over, { winners: [], reason: 'The same position three times' });
  const ahead = set('a1', 'a9');
  ahead.state.taken = [4, 6];
  play(ahead, `${round} ${round}`);
  assert.deepEqual(ahead.over, { winners: [1], reason: 'The same position three times: most taken wins', scores: [4, 6] });
});

test('40 moves with nothing taken, and a jump starts the count again', () => {
  const at = set('a1 e3', 'a9 e4');
  at.state.quiet = QUIET - 1;
  play(at, 'e3e5');
  assert.equal(at.state.quiet, 0);
  assert.equal(at.over, null);
  at.state.quiet = QUIET - 1;
  at.state.taken = [5, 5];
  play(at, 'a9b8');
  assert.deepEqual(at.over, { winners: [], reason: 'Nothing taken in 40 moves' });
  const drawn = set('a1', 'a9', { standstill: 'draw' });
  drawn.state.taken = [5, 2];
  drawn.state.quiet = QUIET - 1;
  play(drawn, 'a1b2');
  assert.deepEqual(drawn.over?.winners, []);
});

// ---------- the computer player, and a whole table ----------

const thinks = (at: Trial<State, Move>, level: 1 | 2 | 3) => game.bot(at.state, { seat: at.turn[0]!, level, options: at.state.o, moves: at.moves(), rng: at.ctx().rng });

test('the computer takes two rather than one, and does not step where it is taken', () => {
  const two = set('c3 a3', 'c4 b6 a4 e9');
  assert.deepEqual(thinks(two, 3), go(two, 'c3c5'));
  two.play(go(two, 'c3c5'));
  assert.deepEqual(thinks(two, 3), go(two, 'c5a7'));
  const wary = set('c3 b2', 'c5 a9');
  for (const level of [2, 3] as const) {
    const move = thinks(wary, level) as Go;
    assert.notDeepEqual(move, go(wary, 'c3c4'));
  }
});

test('the computer takes a draw when it is behind, or when nothing has happened for long', () => {
  const agrees = (light: string, dark: string, quiet: number) => {
    const at = set(light, dark);
    at.state.quiet = quiet;
    return [0, 1].map((seat) => game.agrees!(at.state, seat));
  };
  assert.deepEqual(agrees('a1 c1', 'a9', 30), [false, true]);
  assert.deepEqual(agrees('a1', 'a9', 0), [false, false]);
  assert.deepEqual(agrees('a1', 'a9', 30), [true, true]);
});

test('a table: a draw by agreement, taking back, and the clock', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  const first = start<State, Move>(game);
  assert.ok(table.send(1, 'move', { move: go(first, 'c4c5'), n: 0 }).ok);
  assert.ok(table.send(2, 'undo').ok || table.send(1, 'undo').ok);
  assert.ok(table.send(1, 'draw').ok);
  assert.equal(table.view(1).phase, 'play');
  assert.ok(table.send(2, 'draw').ok);
  assert.deepEqual(table.view(1).result, { winners: [], reason: 'Draw agreed' });
  assert.ok(table.send(1, 'again').ok && table.send(2, 'again').ok);
  assert.ok(table.tick());
  assert.match(table.view(1).result!.reason, /ran out of time/);
});
