import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { Position } from './position.ts';
import { game, stateOf, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { games: FULL ? 40 : 2, longest: 4000 });

/** A game from a position, instead of from the start. */
function from(fen: string, quiet = 0): Trial<State, Move> {
  const at = start<State, Move>(game, {});
  at.state = stateOf(at.state.o, fen);
  at.state.quiet = quiet;
  return at;
}
/** "e0" is where Red's general begins: letters from Red's left, rows from Red's side. */
const cell = (name: string) => (9 - Number(name[1])) * 9 + 'abcdefghi'.indexOf(name[0]!);
const nameOf = (at: number) => `${'abcdefghi'[at % 9]}${9 - Math.floor(at / 9)}`;
const move = (text: string): Move => ({ from: cell(text.slice(0, 2)), to: cell(text.slice(2)) });
/** Plays them all; gives back how they are written. */
function line(at: Trial<State, Move>, moves: string): string {
  return moves.split(' ').map((text) => {
    const said = game.say(at.state, at.turn[0]!, move(text));
    at.play(move(text));
    return said;
  }).join(' ');
}
/** Where the piece on a point may go. */
const goes = (at: Trial<State, Move>, name: string) => at.moves().filter((one) => one.from === cell(name)).map((one) => nameOf(one.to)).sort().join(' ');

// ---------- the moves ----------

/** Every position that many moves on, counted. The numbers are the published ones. */
function count(at: Position, depth: number, free = 0): number {
  const end = at.list(free), side = at.turn;
  let sum = 0;
  for (let n = free; n < end; n++) {
    const one = at.moves[n]!;
    at.make(one);
    if (!at.attacked(side)) sum += depth > 1 ? count(at, depth - 1, end) : 1;
    at.back(one);
  }
  return sum;
}
for (const [name, fen, numbers] of [
  ['the start', 'rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR r', [44, 1920, 79666, 3290240]],
  ['the middle of a game', 'r1ea1a3/4kh3/2h1e4/pHp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2EAKAE2 r', [38, 1128, 43929, 1339047]],
  ['a general in check', '1ceak4/9/h2a5/2p1p3p/5cp2/2h2H3/6PCP/3AE4/2C6/3A1K1H1 r', [7, 281, 8620, 326201]],
  ['an ending', '5a3/3k5/3aR4/9/5r3/5h3/9/3A1A3/5K3/2EC2E2 r', [25, 424, 9850, 202884]],
] as [string, string, number[]][]) {
  test(`the moves are counted right: ${name}`, () => {
    const at = Position.read(fen);
    const { low, high } = at;
    numbers.slice(0, FULL ? 4 : 3).forEach((number, n) => assert.equal(count(at, n + 1), number));
    assert.equal(at.write(), fen);
    assert.deepEqual([at.low, at.high], [low, high], 'its name comes back too');
  });
}

test('the general and his advisers stay in the palace', () => {
  const at = from('3k5/9/9/9/9/9/9/5A3/4K4/5A3 r');
  assert.equal(goes(at, 'e1'), 'e0 e2 f1');
  assert.equal(goes(at, 'f2'), '');
  assert.equal(goes(at, 'f0'), '');
  assert.equal(goes(from('3k5/9/9/9/9/9/9/9/4A4/5K3 r'), 'e1'), 'd0 d2 f2');
});
test('the generals may not face each other', () => {
  const at = from('4k4/9/9/9/9/4R4/9/9/9/3K5 r');
  assert.equal(goes(at, 'd0'), 'd1 e0', 'with the rook between them he may');
  const bare = from('4k4/9/9/9/9/9/9/9/R8/3K5 r');
  assert.equal(goes(bare, 'd0'), 'd1');
  assert.match(bare.refused(move('d0e0')), /face each other/);
  const pinned = from('4k4/9/9/9/4H4/9/9/9/9/4K4 r');
  assert.equal(goes(pinned, 'e5'), '');
  assert.match(pinned.refused(move('e5f7')), /face each other/);
});
test('the elephant stays on its bank, and is blocked in the middle', () => {
  assert.equal(goes(from('3k5/9/9/9/9/2E6/9/9/9/4K4 r'), 'c4'), 'a2 e2');
  assert.equal(goes(from('3k5/9/9/9/9/2E6/3P5/9/9/4K4 r'), 'c4'), 'a2');
  assert.equal(goes(from('3k5/9/9/9/2e6/9/9/9/9/4K4 b'), 'c5'), 'a7 e7');
});
test('a horse goes one step and one slantwise, and its leg can be blocked', () => {
  assert.equal(goes(from('3k5/9/9/9/9/4H4/9/9/9/4K4 r'), 'e4'), 'c3 c5 d2 d6 f2 f6 g3 g5');
  assert.equal(goes(from('3k5/9/9/9/4p4/4HP3/9/9/9/4K4 r'), 'e4'), 'c3 c5 d2 f2');
  // A blocked leg gives no check either.
  assert.equal(from('4k4/3P5/3H5/9/9/9/9/9/9/3K5 b').state.check, -1);
  assert.equal(from('4k4/9/3H5/9/9/9/9/9/9/3K5 b').state.check, cell('e9'));
});
test('a cannon moves like a rook, and takes over exactly one piece', () => {
  const at = from('3k5/4r4/4p4/9/9/4C4/9/9/4P4/5K3 r');
  assert.equal(goes(at, 'e4'), 'a4 b4 c4 d4 e2 e3 e5 e6 e8 f4 g4 h4 i4');
  at.refused(move('e4e7'));
  at.play(move('e4e8'));
  assert.deepEqual(at.state.taken, [['r'], []]);
  assert.equal(at.state.quiet, 0);
  assert.equal(from('4k4/9/9/9/9/9/9/4C4/9/3K5 b').state.check, -1);
  assert.equal(from('4k4/9/9/4p4/9/9/9/4C4/9/3K5 b').state.check, cell('e9'));
  assert.equal(from('4k4/9/4a4/4p4/9/9/9/4C4/9/3K5 b').state.check, -1);
});
test('a soldier goes ahead, over the river to the side too, and never back', () => {
  assert.equal(goes(from('3k5/9/9/9/9/4P4/9/9/9/5K3 r'), 'e4'), 'e5');
  assert.equal(goes(from('3k5/9/9/9/4P4/9/9/9/9/5K3 r'), 'e5'), 'd5 e6 f5');
  assert.equal(goes(from('P2k5/9/9/9/9/9/9/9/9/5K3 r'), 'a9'), 'b9');
  assert.equal(goes(from('3k5/9/9/9/9/4p4/9/9/9/5K3 b'), 'e4'), 'd4 e3 f4');
});
test('a check must be answered, and the state says who gives it', () => {
  const at = from('4k4/9/9/9/9/9/9/9/4r4/3AK3R r');
  assert.deepEqual([at.state.check, at.state.by], [cell('e0'), [cell('e1')]]);
  assert.match(at.refused(move('i0i5')), /in check/);
  assert.equal(goes(at, 'd0'), 'e1');
  at.play(move('d0e1'));
  assert.equal(at.state.check, -1);
  // The horse steps off the column of its rook: both give check.
  const both = from('4k4/9/9/9/4H4/9/9/4R4/9/3K5 r');
  both.play(move('e5f7'));
  assert.deepEqual(both.state.by.map(nameOf).sort(), ['e2', 'f7']);
});

// ---------- how it ends ----------

test('checkmate', () => {
  const at = from('4k4/R8/9/9/9/9/9/9/8R/3K5 r');
  at.play(move('i1i9'));
  assert.deepEqual(at.over, { winners: [0], reason: 'Checkmate' });
  assert.deepEqual(at.turn, []);
});
test('whoever has no move left loses', () => {
  const at = from('3k5/9/4P4/9/9/9/9/9/9/4K4 r');
  at.play(move('e7e8'));
  assert.deepEqual(at.over, { winners: [0], reason: 'No move left' });
});
test('check without end loses for the one who checks', () => {
  const at = from('3k5/9/9/9/9/9/9/9/R8/4K4 r');
  line(at, 'a1a9 d9d8 a9a8 d8d9 a8a9 d9d8');
  assert.equal(at.state.repeat, 0, 'he is warned');
  line(at, 'a9a8 d8d9');
  assert.equal(at.over, null);
  line(at, 'a8a9');
  assert.deepEqual(at.over, { winners: [1], reason: 'Check without end is not allowed' });
});
test('one quiet move in the round, and it is only a draw', () => {
  const at = from('3k5/9/9/9/9/9/9/9/R8/4K4 r');
  line(at, 'a1a9 d9d8 a9a1 d8d9 a1a9 d9d8 a9a1');
  assert.equal(at.state.repeat, 2);
  line(at, 'd8d9');
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});
test('when both check with every move it is a draw', () => {
  const at = from('9/9/5k3/3r5/3c5/3R5/5C3/9/9/3K5 r');
  for (const one of 'd4f4 d5f5 f4d4 f5d5 d4f4 d5f5 f4d4 f5d5'.split(' ')) {
    assert.ok(at.state.check >= 0);
    line(at, one);
  }
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});
test('60 moves each without a capture', () => {
  const at = from('3k5/9/9/9/9/9/9/9/R8/4K4 r', 119);
  at.play(move('a1a2'));
  assert.deepEqual(at.over, { winners: [], reason: '60 moves without a capture' });
  const mate = from('4k4/R8/9/9/9/9/9/9/8R/3K5 r', 119);
  mate.play(move('i1i9'));
  assert.equal(mate.over!.reason, 'Checkmate', 'mate on the last of them counts');
  const taken = from('3k5/9/9/9/9/9/p8/9/R8/4K4 r', 119);
  taken.play(move('a1a3'));
  assert.equal(taken.over, null);
});
test('nothing left that can cross the river', () => {
  const at = from('3k1a3/9/9/9/9/9/9/4E4/4r4/4K4 r');
  at.play(move('e0e1'));
  assert.deepEqual(at.over, { winners: [], reason: 'Nothing left that can cross the river' });
});
test('time runs out: a loss, unless the other side has nothing to win with', () => {
  assert.equal(game.timeUp!(from('3k5/9/9/9/9/9/9/9/R8/4K4 r').state, 1), null);
  assert.deepEqual(game.timeUp!(from('3k5/9/9/9/9/9/9/9/R8/4K4 r').state, 0)!.winners, []);
});
test('a draw by agreement, taking back by asking, and the clock', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).must(2, 'sit');
  table.must(1, 'move', { move: move('h2e2') }).must(2, 'move', { move: move('h9g7') });
  table.must(1, 'undo');
  assert.equal(table.view(1).n, 2);
  table.must(2, 'undo');
  assert.equal(table.view(1).n, 0);
  table.must(1, 'move', { move: move('c3c4') }).must(1, 'draw');
  assert.equal(table.view(2).phase, 'play');
  table.must(2, 'draw');
  assert.deepEqual(table.view(2).result, { winners: [], reason: 'Draw agreed' });
});

// ---------- the options ----------

test('Red gives a horse, both, or a rook; either side may go first', () => {
  const at = (o: Partial<State['o']>) => start<State, Move>(game, o).state;
  const gone = (o: Partial<State['o']>) => at(o).cells.flatMap((one, n) => (one === at({}).cells[n] ? [] : [nameOf(n)])).join(' ');
  assert.equal(gone({}), '');
  assert.equal(gone({ handicap: 'horse' }), 'b0');
  assert.equal(gone({ handicap: 'horses' }), 'b0 h0');
  assert.equal(gone({ handicap: 'rook' }), 'a0');
  assert.equal(at({}).turn, 0);
  assert.equal(at({ first: 'black' }).turn, 1);
});

// ---------- how moves are written ----------

test('moves are written from each side\'s own right', () => {
  const at = from('rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR r');
  assert.equal(line(at, 'h2e2 h9g7 h0g2 i9h9 i0h0 g6g5 b0c2 c9e7 a0a1 d9e8 h0h6 b7b3'), 'C2=5 H8+7 H2+3 R9=8 R1=2 P7+1 H8+7 E3+5 R9+1 A4+5 R2+6 C2+4');
  assert.equal(line(at, 'h6h5'), 'R2-1');
});
test('two in one column, and more soldiers than that', () => {
  const say = (fen: string, text: string) => {
    const at = from(fen);
    return game.say(at.state, at.state.turn, move(text));
  };
  assert.equal(say('3k5/9/2R6/9/9/9/2R6/9/9/4K4 r', 'c7d7'), 'R+=6');
  assert.equal(say('3k5/9/2R6/9/9/9/2R6/9/9/4K4 r', 'c3c5'), 'R-+2');
  assert.equal(say('3k5/9/2r6/9/9/9/2r6/9/9/4K4 b', 'c3c2'), 'R++1', 'the front one is the one further from home');
  const crowd = '3k5/2P3P2/9/2P3P2/2P6/9/9/9/9/4K4 r';
  assert.deepEqual(['g8g9', 'g6g7', 'c8c9', 'c6b6', 'c5d5'].map((one) => say(crowd, one)), ['Pa+1', 'Pb+1', 'Pc+1', 'Pd=8', 'Pe=6']);
});

// ---------- the computer player ----------

const best = (fen: string, level: 1 | 2 | 3 = 3, seed = 1) => {
  const at = from(fen);
  const { from: a, to: b } = game.bot(at.state, { seat: at.state.turn, level, options: at.state.o, moves: null, rng: rngOver(seeded(seed, 2, 3, 4)) })!;
  return `${nameOf(a)}${nameOf(b)}`;
};
test('it sees a mate, and takes what is free', () => {
  assert.equal(best('4k4/R8/9/9/9/9/9/9/8R/3K5 r'), 'i1i9');
  assert.equal(best('4k4/R8/9/9/9/9/9/9/8R/3K5 r', 2), 'i1i9');
  assert.equal(best('3k5/9/4P4/9/9/9/9/9/9/4K4 r'), 'e7e8', 'no move left is a win too');
  assert.equal(best('4k4/9/9/r7R/9/9/9/9/9/3K5 r'), 'i6a6');
});
test('it takes a draw when it is behind, or when a game that is even gets nowhere, and not when it is winning', () => {
  const agrees = (fen: string, seat: number, quiet = 0) => game.agrees!(from(fen, quiet).state, seat);
  const ahead = '3k5/9/9/9/9/9/9/9/R8/4K4';
  for (const turn of ['r', 'b']) {
    for (const quiet of [0, 119]) {
      assert.equal(agrees(`${ahead} ${turn}`, 0, quiet), false);
      assert.equal(agrees(`${ahead} ${turn}`, 1, quiet), true);
    }
  }
  const even = '3k5/r8/9/9/9/9/9/9/R8/5K3 r';
  assert.equal(agrees(even, 1), false);
  assert.equal(agrees(even, 1, 80), true);
});
test('it does not check without end when that would lose', () => {
  // Red is far behind and has nothing but the check.
  const at = from('3k5/9/9/9/9/2h6/9/9/R4p3/r3K4 r');
  const rng = rngOver(seeded(1, 2, 3, 4));
  for (let n = 0; n < 60 && !at.over; n++) at.play(game.bot(at.state, { seat: at.state.turn, level: 3, options: at.state.o, moves: null, rng })!);
  assert.notEqual(at.over?.reason, 'Check without end is not allowed');
});
