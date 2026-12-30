import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 260 });

type At = Trial<State, Move>;
/** "f5" as a square. */
const sq = (name: string, size = 8) => 'abcdefghij'.indexOf(name[0]!) + size * (Number(name.slice(1)) - 1);
const names = (at: At, list: number[]) => list.map((one) => 'abcdefghij'[one % (at.options.size as number)] + (Math.floor(one / (at.options.size as number)) + 1)).sort();
const may = (at: At) => names(at, at.moves().flatMap((move) => ('at' in move ? [move.at] : [])));
/** Sets a board out by hand: x dark, o light, # blocked. */
function lay(at: At, rows: string[], turn = 0): At {
  at.state.cells = [...rows.join('')].map((one) => (one === 'x' ? 1 : one === 'o' ? 2 : one === '#' ? 3 : 0));
  assert.equal(at.state.cells.length, (at.options.size as number) ** 2);
  at.state.turn = turn;
  return at;
}
const counts = (at: At) => [1, 2].map((side) => at.state.cells.filter((cell) => cell === side).length);

test('the start: light on d4 and e5, dark goes first and has four places', () => {
  const at = start(game);
  assert.deepEqual([sq('d4'), sq('e5'), sq('e4'), sq('d5')].map((one) => at.state.cells[one]), [2, 2, 1, 1]);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(may(at), ['c4', 'd3', 'e6', 'f5']);
  at.play({ at: sq('f5') });
  assert.deepEqual(counts(at), [4, 1]);
  assert.deepEqual(may(at), ['d6', 'f4', 'f6']);
  assert.match(at.refused({ at: sq('a1') }), /turn nothing/);
  assert.match(at.refused({ at: sq('d4') }), /not free/);
});

test('as many games of six moves as the known count for this start', () => {
  const count = (state: State, moves: number): number =>
    moves ? game.moves(state, state.turn)!.reduce((sum, move) => {
      const next = JSON.parse(JSON.stringify(state)) as State;
      game.play(next, next.turn, move, start(game).ctx());
      return sum + count(next, moves - 1);
    }, 0) : 1;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((moves) => count(start(game).state, moves)), [4, 12, 56, 244, 1396, 8200]);
});

test('every line that is caught turns, in all eight directions, and nothing past it', () => {
  const at = lay(start(game), [
    'x..x..x.',
    '.o.o.o..',
    '..ooo...',
    'xoo.oo.x',
    '..ooo...',
    '.o.o.o..',
    'x..x..o.',
    '.......x',
  ]);
  at.play({ at: sq('d4') });
  // Nothing lies on g4, so e4 and f4 are not caught.
  assert.deepEqual(names(at, at.state.turned), ['b2', 'b4', 'b6', 'c3', 'c4', 'c5', 'd2', 'd3', 'd5', 'd6', 'e3', 'e5', 'f2', 'f6', 'g7']);
  assert.equal(at.state.cells[sq('e4')], 2);
  assert.deepEqual(at.state.turned.slice(0, 7).every((one) => Math.max(Math.abs((one % 8) - 3), Math.abs(Math.floor(one / 8) - 3)) === 1), true, 'the nearest first');
  assert.equal(at.notes.filter((note) => note.kind === 'turn').length, 15);
});

test('discs that turn over do not catch others in their turn', () => {
  const at = lay(start(game), ['.oox....', '..o.....', '..o.....', '..x.....', '........', '........', '........', '.......o']);
  at.play({ at: sq('a1') });
  assert.deepEqual(names(at, at.state.turned), ['b1', 'c1'], 'c2 and c3 are now between two dark discs, and stay');
});

test('whoever cannot play passes, and nobody else may', () => {
  assert.match(start(game).refused({ pass: true }), /may not pass/);
  const at = lay(start(game), ['xo......', 'xo......', '........', '........', '........', '........', '........', '........'], 1);
  assert.deepEqual(at.moves(), [{ pass: true }]);
  at.refused({ at: sq('c1') });
  assert.equal(game.say(at.state, 1, { pass: true }), 'pass');
  at.play({ pass: true });
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.passed, true);
  at.play({ at: sq('c1') });
  assert.equal(at.state.passed, false);
});

test('it ends when the board is full: the most discs win', () => {
  const at = lay(start(game, { size: 6 }), ['.oxxxx', 'xxxxxx', 'xxxxxx', 'xooooo', 'oooooo', 'oooooo']);
  at.play({ at: 0 });
  assert.deepEqual(at.over, { winners: [0], reason: 'The board is full', scores: [19, 17] });
});

test('it ends early when neither side can play', () => {
  const at = lay(start(game), ['.ox.....', '........', '........', '........', '........', '........', '........', '.......#']);
  at.state.cells[sq('h1')] = 2;
  at.play({ at: 0 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Neither side can play', scores: [3, 1] });
  assert.deepEqual(at.turn, []);
});

test('it ends when one side has no discs left', () => {
  const at = lay(start(game), ['.ox.....', ...Array<string>(7).fill('........')]);
  at.play({ at: 0 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Every disc is the same colour', scores: [3, 0] });
});

test('the same number of discs is a draw', () => {
  for (const goal of ['most', 'least']) {
    const at = lay(start(game, { size: 6, goal }), ['.oxxxx', 'xxxxxx', 'xxxxxo', 'oooooo', 'oooooo', 'ooooox']);
    at.play({ at: 0 });
    assert.deepEqual(at.over, { winners: [], reason: 'The board is full', scores: [18, 18] });
  }
});

test('fewest wins: the same end, the other winner', () => {
  const at = lay(start(game, { goal: 'least' }), ['.ox.....', ...Array<string>(7).fill('........')]);
  at.play({ at: 0 });
  assert.deepEqual(at.over?.winners, [1]);
  assert.match(at.over!.reason, /fewest discs win/);
});

test('old opening: the middle is filled in turn, nothing turns, then the game goes on', () => {
  const at = start(game, { opening: 'free' });
  assert.deepEqual(may(at), ['d4', 'd5', 'e4', 'e5']);
  assert.match(at.refused({ at: 0 }), /middle/);
  at.refused({ pass: true });
  for (const to of ['d4', 'd5', 'e4', 'e5']) at.play({ at: sq(to) });
  assert.deepEqual(counts(at), [2, 2]);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(may(at), ['c6', 'd6', 'e6', 'f6'], 'side by side is allowed too');
});

test('blocked corners: nobody plays there, and no line goes across', () => {
  const at = start(game, { blocked: 'corners' });
  assert.deepEqual([0, 7, 56, 63].map((one) => at.state.cells[one]), [3, 3, 3, 3]);
  at.refused({ at: 0 });
  lay(at, ['xo.#ox..', ...Array<string>(7).fill('........')], 1);
  assert.deepEqual(may(at), ['g1']);
  lay(at, ['xoo#.oox', ...Array<string>(7).fill('........')]);
  assert.deepEqual(may(at), ['e1']);
});

test('a lost square: one, away from the middle, and not always the same', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed < 30; seed++) {
    const cells = start(game, { blocked: 'one', size: 6 }, { seed }).state.cells;
    const holes = cells.flatMap((cell, at) => (cell === 3 ? [at] : []));
    assert.equal(holes.length, 1);
    const [x, y] = [holes[0]! % 6, Math.floor(holes[0]! / 6)];
    assert.ok(x % 5 === 0 || y % 5 === 0);
    assert.ok(!(x % 5 === 0 && y % 5 === 0), 'not a corner');
    seen.add(holes[0]!);
  }
  assert.ok(seen.size > 8);
});

const bot = (at: At, level: 1 | 2 | 3) => game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;

test('the computer takes a corner, and gives it away when the fewest win', () => {
  const rows = ['.ooox...', '..xo....', '..xoo...', '..xoo...', '..xxo...', '....o...', '........', '........'];
  assert.deepEqual(bot(lay(start(game), rows), 3), { at: 0 });
  assert.deepEqual(bot(lay(start(game), rows), 2), { at: 0 });
  assert.notDeepEqual(bot(lay(start(game, { goal: 'least' }), rows), 3), { at: 0 });
});

test('the computer plays the last squares without a mistake', () => {
  /** The best that can still come of it, by trying everything. */
  const best = (at: At): number => {
    if (at.over) return Math.sign(at.over.scores![0]! - at.over.scores![1]!);
    const kept = JSON.stringify(at.state);
    const seat = at.turn[0]!;
    const all = at.moves().map((move) => {
      at.play(move);
      const worth = best(at);
      at.state = JSON.parse(kept) as State;
      return worth;
    });
    return seat ? Math.min(...all) : Math.max(...all);
  };
  for (let seed = 1; seed <= 6; seed++) {
    const at = start(game, { size: 6 }, { seed });
    const { rng } = at.ctx();
    while (!at.over && at.state.cells.filter((cell) => !cell).length > 7) at.play(rng.pick(at.moves()));
    if (at.over) continue;
    const seat = at.turn[0]!;
    const worth = best(at);
    at.play(bot(at, 3), seat);
    assert.equal(best(at), worth, `seed ${seed}`);
  }
});

test('each level beats the one below, on every goal', () => {
  for (const goal of ['most', 'least']) {
    for (const strong of [2, 3] as const) {
      let points = 0;
      const games = FULL ? 12 : 4;
      for (let k = 0; k < games; k++) {
        const at = start(game, { size: 6, goal }, { seed: 40 + k });
        while (!at.over) at.play(bot(at, at.turn[0] === k % 2 ? strong : ((strong - 1) as 1 | 2)));
        points += at.over.winners.includes(k % 2) ? 2 : at.over.winners.length ? 0 : 1;
      }
      assert.ok(points > games, `level ${strong}, ${goal}: ${points / 2} of ${games}`);
    }
  }
});

test('a table with a clock: a pass is a move, and time runs out', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 120_000, plus: 1000 } }).must(2, 'sit').must(1, 'move', { move: { at: sq('f5') } });
  assert.equal(table.view(2).yourTurn, true);
  assert.equal(table.send(2, 'move', { move: { pass: true } }).ok, false);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [0]);
});
