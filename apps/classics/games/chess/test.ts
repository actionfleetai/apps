import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, FULL, type Trial } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { asOf, Position, toOf, type Goal } from './position.ts';
import { backRow, game, stateOf, type Letter, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { games: FULL ? 40 : 2, longest: 1500 });

type Options = Partial<State['o']>;
/** A game from a position, instead of from the start. */
function from(fen: string, options: Options = {}, quiet = 0): Trial<State, Move> {
  const at = start<State, Move>(game, options);
  at.state = stateOf(at.state.o, fen);
  at.state.quiet = quiet;
  return at;
}
const cell = (name: string, size = 8) => (size - Number(name[1])) * size + 'abcdefgh'.indexOf(name[0]!);
/** 'e2e4', 'e7e8q'. */
const move = (text: string, size = 8): Move => ({ from: cell(text.slice(0, 2), size), to: cell(text.slice(2, 4), size), ...(text[4] && { as: text[4] as Letter }) });
/** Plays them all; gives back how they are written. */
function line(at: Trial<State, Move>, moves: string): string {
  return moves.split(' ').map((text) => {
    const one = move(text, at.state.o.size);
    const said = game.say(at.state, at.turn[0]!, one);
    at.play(one);
    return said;
  }).join(' ');
}
const names = (at: Trial<State, Move>) => at.moves().map((one) => game.say(at.state, at.turn[0]!, one));

// ---------- the moves ----------

/** Every position that many moves on, counted. The numbers are the published ones; those of 5 × 5 are another program's. */
function count(at: Position, depth: number, free = 0): number {
  let end = at.goal === 'give' ? at.list(free, 'takes') : free;
  if (end === free) end = at.list(free, 'all');
  let sum = 0;
  for (let n = free; n < end; n++) {
    const one = at.moves[n]!;
    at.make(one);
    if (at.fair) sum += depth > 1 ? count(at, depth - 1, end) : 1;
    at.back(one);
  }
  return sum;
}
const COUNTS: [name: string, fen: string, numbers: number[], goal?: Goal, size?: number][] = [
  ['the start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', [20, 400, 8902, 197281, 4865609]],
  ['castling, passing and pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862, 4085603]],
  ['passing that opens a row', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238, 674624]],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467, 422333]],
  ['promotion by capture', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', [44, 1486, 62379, 2103487]],
  ['a random start, 1', 'bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf -', [21, 528, 12189, 326672]],
  ['a random start, 2', '2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe -', [21, 807, 18002, 667366]],
  ['a random start, 3', 'b1q1rrkb/pppppppp/3nn3/8/P7/1PPP4/4PPPP/BQNNRKRB w GE -', [20, 479, 10471, 273318]],
  ['giveaway', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - -', [20, 400, 8067, 153299, 2732672], 'give'],
  ['racing kings', '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - -', [21, 421, 11264, 296242], 'race'],
  ['6 × 6', 'rnqknr/pppppp/6/6/PPPPPP/RNQKNR w - -', [10, 100, 1212, 14332, 191846], 'mate', 6],
  ['5 × 5', 'rnbqk/ppppp/5/PPPPP/RNBQK w - -', [7, 53, 506, 4775], 'mate', 5],
  ['5 × 5, promotions', 'r1b1k/P1P1p/1n1p1/1PQ1P/R2BK w - -', [12, 150, 1903, 21403], 'mate', 5],
];
for (const [name, fen, numbers, goal = 'mate', size = 8] of COUNTS) {
  test(`the count of moves is the known one: ${name}`, () => {
    const at = Position.read(fen, size, goal);
    const kept = [at.low, at.high];
    for (const [n, want] of numbers.entries()) if (FULL || want < 300_000) assert.equal(count(at, n + 1), want, `${n + 1} moves deep`);
    assert.deepEqual([at.low, at.high], kept, 'taking moves back leads to the same position');
  });
}

test('a position has one name, however it came about', () => {
  for (const [, fen, , goal = 'mate', size = 8] of COUNTS) {
    const luck = rngOver(seeded(fen.length, 1, 2, 3));
    const at = Position.read(fen, size, goal);
    for (let n = 0; n < 80; n++) {
      const legal = at.legal();
      if (!legal.length) break;
      at.make(luck.pick(legal));
      const twin = Position.read(at.write(true, at.ep > 0), size, goal);
      assert.deepEqual([twin.low, twin.high, twin.rights, twin.ep], [at.low, at.high, at.rights, at.ep]);
    }
  }
});

// ---------- castling ----------

test('castling: the king goes two, the rook jumps over it', () => {
  const at = from('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -');
  assert.equal(line(at, 'e1g1 e8c8'), 'O-O O-O-O');
  assert.equal(at.state.cells.slice(56).join(''), 'RRK');
  assert.deepEqual([at.state.cells[cell('f1')], at.state.cells[cell('c8')], at.state.cells[cell('d8')]], ['R', 'k', 'r']);
  assert.deepEqual(at.notes.slice(0, 2).map((one) => one.data), [{ from: 60, to: 62 }, { from: 63, to: 61 }]);
});
test('castling: not out of check, not through it, not into it; the rook may be attacked', () => {
  const may = (fen: string) => names(from(fen)).filter((one) => one.startsWith('O')).sort();
  assert.deepEqual(may('4k3/8/8/8/8/8/8/R3K2R w KQ -'), ['O-O', 'O-O-O']);
  assert.deepEqual(may('4k3/4r3/8/8/8/8/8/R3K2R w KQ -'), []);
  assert.deepEqual(may('4k3/5r2/8/8/8/8/8/R3K2R w KQ -'), ['O-O-O']);
  assert.deepEqual(may('4k3/6r1/8/8/8/8/8/R3K2R w KQ -'), ['O-O-O']);
  assert.deepEqual(may('4k3/1r5r/8/8/8/8/8/R3K2R w KQ -'), ['O-O', 'O-O-O'], 'b1 and h1 may be attacked');
  assert.deepEqual(may('4k3/8/8/8/8/8/8/RN2K1NR w KQ -'), [], 'the way must be clear');
  assert.deepEqual(may('4k3/8/8/8/8/8/8/R3K2R w - -'), []);
});
test('castling: gone for good once the king or that rook has moved, or the rook was taken', () => {
  const at = from('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -');
  line(at, 'h1g1 a8b8 g1h1 b8a8');
  assert.deepEqual(names(at).filter((one) => one.startsWith('O')), ['O-O-O']);
  line(at, 'e1e2 h8h1');
  assert.ok(!names(at).some((one) => one.startsWith('O')));
  const taken = from('4k2r/8/8/8/8/8/6n1/R3K2R b KQk -');
  line(taken, 'h8h1');
  assert.equal(taken.state.check, cell('e1'));
  assert.ok(!names(taken).some((one) => one.startsWith('O')));
});
test('after a random start, castling ends on the same squares, wherever it began', () => {
  // The king and the rook change places.
  const near = from('4k3/8/8/8/8/8/8/5KR1 w G -', { start: 'random' });
  assert.equal(line(near, 'f1g1'), 'O-O');
  assert.deepEqual([near.state.cells[61], near.state.cells[62]], ['R', 'K']);
  // The king does not move at all.
  const still = from('4k3/8/8/8/8/8/8/6KR w H -', { start: 'random' });
  assert.equal(line(still, 'g1h1'), 'O-O');
  assert.deepEqual([still.state.cells[61], still.state.cells[62], still.state.cells[63]], ['R', 'K', '']);
  // The rook stood between the king and an attacker.
  const pinned = from('4k3/8/8/8/8/8/8/rR1K4 w B -', { start: 'random' });
  assert.ok(!names(pinned).includes('O-O-O'));
  // A plain step beside the rook is another move than castling.
  const both = from('4k3/8/8/8/8/8/8/4K2R w H -', { start: 'random' });
  assert.ok(names(both).includes('Kf1') && names(both).includes('O-O') && names(both).includes('Rg1'));
});
test('the 960 back rows: all different, each by the rule', () => {
  const rows = Array.from({ length: 960 }, (_, n) => backRow(n));
  assert.equal(new Set(rows).size, 960);
  assert.equal(rows[518], 'rnbqkbnr');
  assert.equal(rows[0], 'bbqnnrkr');
  assert.equal(rows[959], 'rkrnnqbb');
  for (const row of rows) {
    assert.equal([...row].sort().join(''), 'bbknnqrr');
    assert.notEqual(row.indexOf('b') % 2, row.lastIndexOf('b') % 2, row);
    assert.ok(row.indexOf('r') < row.indexOf('k') && row.indexOf('k') < row.lastIndexOf('r'), row);
  }
  assert.ok(new Set(Array.from({ length: 12 }, (_, seed) => start<State, Move>(game, { start: 'random' }, { seed: seed + 1 }).state.seen[0])).size > 9);
});

// ---------- pawns ----------

test('en passant: only at once, and never if it opens a check', () => {
  const at = start<State, Move>(game);
  assert.equal(line(at, 'e2e4 a7a6 e4e5 d7d5 e5d6'), 'e4 a6 e5 d5 exd6');
  assert.equal(at.state.cells[cell('d5')], '');
  assert.deepEqual(at.state.taken, [['p'], []]);
  const late = start<State, Move>(game);
  line(late, 'e2e4 a7a6 e4e5 d7d5 h2h3 h7h6');
  assert.match(late.refused(move('e5d6')), /cannot go there/);
  const pinned = from('8/8/8/KPp4r/8/8/8/7k w - c6');
  assert.ok(!names(pinned).includes('bxc6'));
});
test('promotion: to a queen, rook, bishop or knight, and it must be said', () => {
  const at = from('8/P6k/8/8/8/8/7K/8 w - -');
  assert.deepEqual(names(at).filter((one) => one.startsWith('a')).sort(), ['a8=B', 'a8=N', 'a8=Q', 'a8=R']);
  assert.match(at.refused(move('a7a8')), /what the pawn becomes/);
  at.refused(move('a7a8k'));
  line(at, 'a7a8n');
  assert.equal(at.state.cells[0], 'N');
  from('8/P6k/8/8/8/8/7K/8 w - -', { goal: 'give' }).play(move('a7a8k'));
});

// ---------- how it is written ----------

test('notation: which of two, checks and mate', () => {
  assert.equal(line(from('4k3/8/8/8/8/5N2/8/1N2K3 w - -'), 'b1d2'), 'Nbd2');
  assert.equal(line(from('R7/8/8/8/8/4k3/8/R3K3 w - -'), 'a1a4'), 'R1a4');
  assert.equal(line(from('8/8/8/7k/8/2Q5/8/Q1Q1K3 w - -'), 'c3b2'), 'Q3b2');
  assert.equal(line(from('8/8/8/8/Q5k1/8/8/Q2QK3 w - -'), 'a1d4'), 'Qa1d4+', 'one shares its column, another its row');
  assert.equal(line(from('4k3/8/8/8/8/5N2/8/r2NK3 w - -'), 'f3d2'), 'Nd2', 'the other one may not move');
  assert.equal(line(from('4k3/P7/8/8/8/8/8/4K3 w - -'), 'a7a8r'), 'a8=R+');
  assert.equal(line(from('r6k/1P6/8/8/8/8/8/4K3 w - -'), 'b7a8q'), 'bxa8=Q+');
});

// ---------- how it ends ----------

test('checkmate', () => {
  const at = start<State, Move>(game);
  assert.equal(line(at, 'f2f3 e7e5 g2g4 d8h4'), 'f3 e5 g4 Qh4#');
  assert.deepEqual(at.over, { winners: [1], reason: 'Checkmate' });
  assert.deepEqual(at.turn, []);
  assert.equal(at.state.check, cell('e1'));
});
test('stalemate', () => {
  const at = from('7k/8/6K1/8/8/8/8/5Q2 w - -');
  line(at, 'f1f7');
  assert.deepEqual(at.over, { winners: [], reason: 'Stalemate' });
});
test('in check, only what saves the king', () => {
  const at = from('4k3/8/8/8/8/8/3P4/r3K3 w - -');
  assert.deepEqual(names(at).sort(), ['Ke2', 'Kf2']);
  assert.match(at.refused(move('d2d3')), /in check/);
});
test('the same position three times', () => {
  const at = start<State, Move>(game);
  line(at, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
  assert.equal(at.over, null);
  line(at, 'f6g8');
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});
test('the same squares are another position while castling or passing differs', () => {
  const castle = from('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -');
  line(castle, 'a1b1 a8b8 b1a1 b8a8 a1b1 a8b8 b1a1 b8a8');
  assert.equal(castle.over, null, 'at first both could castle long');
  assert.equal(line(castle, 'a1b1 a8b8'), 'Rb1 Rb8');
  assert.equal(castle.state.end?.reason, 'The same position three times');
  const passing = from('4k3/3p4/8/4P3/8/8/8/4K3 b - -');
  line(passing, 'd7d5 e1e2 e8e7 e2e1 e7e8 e1e2 e8e7 e2e1 e7e8');
  assert.equal(passing.over, null, 'at first the pawn could be taken in passing');
});
test('fifty moves each without a capture or a pawn move, unless the last one is mate', () => {
  const at = from('4k3/8/8/8/8/8/R7/4K3 w - -', {}, 98);
  line(at, 'a2a3');
  assert.equal(at.over, null);
  line(at, 'e8d8');
  assert.deepEqual(at.over, { winners: [], reason: '50 moves without a capture or a pawn move' });
  const mate = from('4k3/R7/4K3/8/8/8/8/1R6 w - -', {}, 99);
  line(mate, 'b1b8');
  assert.equal(mate.over?.reason, 'Checkmate');
  const pawn = from('4k3/8/8/8/8/8/P7/4K3 w - -', {}, 99);
  line(pawn, 'a2a3');
  assert.equal(pawn.over, null);
  assert.equal(pawn.state.quiet, 0);
});
test('not enough pieces to win', () => {
  const drawn = (fen: string, options: Options = {}) => stateOf(from(fen, options).state.o, fen).end?.reason ?? null;
  const reason = 'Not enough pieces to win';
  assert.equal(drawn('4k3/8/8/8/8/8/8/4K3 w - -'), reason);
  assert.equal(drawn('4k3/8/8/8/8/8/8/4KN2 w - -'), reason);
  assert.equal(drawn('4k3/8/8/8/8/8/8/4KB2 w - -'), reason);
  assert.equal(drawn('4kb2/8/8/8/8/8/8/2B1K3 w - -'), reason, 'bishops on one colour');
  assert.equal(drawn('2b1k3/8/8/8/8/8/8/2B1K3 w - -'), null, 'bishops on two');
  assert.equal(drawn('4k3/8/8/8/8/8/8/3NKN2 w - -'), null);
  assert.equal(drawn('4kn2/8/8/8/8/8/8/4KN2 w - -'), null);
  assert.equal(drawn('4k3/8/8/8/8/8/P7/4K3 w - -'), null);
  assert.equal(drawn('4k3/8/8/8/8/8/8/4K3 w - -', { goal: 'hill' }), null, 'a king alone can still climb');
  assert.equal(drawn('4k3/8/8/8/8/8/8/4KN2 w - - +0+0', { goal: 'checks' }), null, 'a knight can still give check');
  assert.equal(drawn('4k3/8/8/8/8/8/8/4K3 w - - +0+0', { goal: 'checks' }), reason);
  const at = from('4k3/8/8/8/8/8/4r3/4K3 w - -');
  line(at, 'e1e2');
  assert.equal(at.over?.reason, reason);
});

// ---------- other goals ----------

test('king of the hill: a king in the middle wins, and mate still does', () => {
  const at = from('4k3/8/8/8/8/3K4/7p/8 w - -', { goal: 'hill' });
  line(at, 'd3d4');
  assert.deepEqual(at.over, { winners: [0], reason: 'The king is on the hill' });
  const barred = from('3rk3/8/8/8/8/2K5/8/8 w - -', { goal: 'hill' });
  assert.match(barred.refused(move('c3d4')), /cannot go there/, 'not into check');
  const mate = from('6k1/5ppp/8/8/8/8/8/R3K3 w - -', { goal: 'hill' });
  line(mate, 'a1a8');
  assert.equal(mate.over?.reason, 'Checkmate');
  const small = from('4k/5/5/3K1/5 w - -', { goal: 'hill', size: 5 });
  line(small, 'd2c3');
  assert.deepEqual(small.over?.winners, [0], 'an odd board has one middle square');
});
test('three checks: the third one wins, and two at once are one', () => {
  const at = from('4k3/8/8/8/8/8/8/R3K3 w - - +1+0', { goal: 'checks' });
  line(at, 'a1a8');
  assert.deepEqual(at.state.checks, [2, 0]);
  assert.equal(at.over, null);
  line(at, 'e8e7 a8a7');
  assert.deepEqual(at.over, { winners: [0], reason: 'Three checks' });
  const twice = from('4k3/8/8/8/4N3/8/8/K3R3 w - - +0+0', { goal: 'checks' });
  line(twice, 'e4f6');
  assert.deepEqual(twice.state.checks, [1, 0]);
});
test('giveaway: whoever can take must, the king is like any piece, and nothing left wins', () => {
  const at = start<State, Move>(game, { goal: 'give' });
  assert.equal(line(at, 'e2e4 d7d5'), 'e4 d5');
  assert.deepEqual(names(at), ['exd5']);
  assert.match(at.refused(move('a2a3')), /must take/);
  const king = from('8/8/8/8/8/8/3k4/4K3 w - -', { goal: 'give' });
  assert.deepEqual(names(king), ['Kxd2']);
  line(king, 'e1d2');
  assert.deepEqual(king.over, { winners: [1], reason: 'Every piece given away' });
  const stuck = from('8/8/8/7p/8/7P/8/8 w - -', { goal: 'give' });
  line(stuck, 'h3h4');
  assert.deepEqual(stuck.over, { winners: [1], reason: 'No move left' });
  const never = from('8/8/8/8/8/8/1b6/B1n5 w - -', { goal: 'give' });
  line(never, 'a1b2 c1a2');
  assert.equal(never.over, null);
  assert.equal(stateOf(never.state.o, '2b5/8/8/8/8/8/8/2B5 w - -').end?.reason, 'The bishops can never meet');
  assert.equal(stateOf(never.state.o, '5b2/8/8/8/8/8/8/2B5 w - -').end, null);
  assert.ok(!names(from('4k3/8/8/8/8/8/8/R3K2R w - -', { goal: 'give' })).includes('O-O'));
});
test('racing kings: no checks at all, and black may draw level', () => {
  const at = start<State, Move>(game, { goal: 'race' });
  assert.ok(!names(at).some((one) => /[+#]/.test(one)));
  assert.match(at.refused(move('d1b2')), /cannot go there/);
  const first = from('8/7K/k7/8/8/8/8/8 w - -', { goal: 'race' });
  line(first, 'h7h8');
  assert.deepEqual(first.over, { winners: [0], reason: 'First to the far side' });
  const level = from('8/k6K/8/8/8/8/8/8 w - -', { goal: 'race' });
  line(level, 'h7h8');
  assert.equal(level.over, null, 'black has one more move');
  line(level, 'a7a8');
  assert.deepEqual(level.over, { winners: [], reason: 'Both kings got there' });
  const missed = from('8/k6K/8/8/8/8/8/8 w - -', { goal: 'race' });
  line(missed, 'h7h8 a7a6');
  assert.deepEqual(missed.over?.winners, [0]);
  const barred = from('8/k6K/8/8/8/8/8/1R6 w - -', { goal: 'race' });
  line(barred, 'h7g8');
  assert.equal(barred.over, null, 'a8 is still free');
  const black = from('8/k6K/8/8/8/8/8/8 b - -', { goal: 'race' });
  line(black, 'a7a8');
  assert.deepEqual(black.over?.winners, [1], 'white has had as many moves');
});
test('a wrong move is refused in words that fit it', () => {
  const at = from('r3k2r/8/8/8/8/8/P7/R3K2R w KQkq -');
  // Castling is the king's move of two: not onto the rook, and nothing becomes anything.
  for (const text of ['e1h1', 'e1g1q', 'a2a3q', 'a2a5', 'e8e7']) assert.match(at.refused(move(text)), /cannot go there/, text);
});
test('small boards: one step for a pawn, no castling, and no bishops on 6 × 6', () => {
  const five = start<State, Move>(game, { size: 5 });
  assert.equal(five.state.cells.join('').length, 20);
  assert.equal(five.moves().length, 7);
  five.refused(move('a2a4', 5));
  const six = from('5k/P5/6/6/6/K5 w - -', { size: 6 });
  assert.deepEqual(names(six).filter((one) => one.startsWith('a')).sort(), ['a6=N', 'a6=Q+', 'a6=R+']);
});
test('options that do not go together are refused', () => {
  const wrong = (options: Options) => game.check!({ goal: 'mate', start: 'usual', size: 8, ...options } as State['o']);
  assert.equal(wrong({}), null);
  assert.ok(wrong({ goal: 'race', size: 5 }));
  assert.ok(wrong({ goal: 'race', start: 'random' }));
  assert.ok(wrong({ start: 'random', size: 6 }));
  assert.equal(wrong({ start: 'random', goal: 'give' }), null);
});

// ---------- at the table ----------

test('a draw by agreement, taking back by asking, and the clock', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  assert.ok(table.send(1, 'move', { move: move('e2e4') }).ok);
  assert.ok(table.send(2, 'move', { move: move('e7e5') }).ok);
  assert.ok(table.send(1, 'undo').ok);
  assert.equal(table.view(1).n, 2);
  assert.ok(table.send(2, 'undo').ok);
  assert.equal(table.view(1).n, 0);
  assert.ok(table.send(1, 'move', { move: move('d2d4') }).ok);
  assert.ok(table.send(1, 'draw').ok);
  assert.equal(table.view(2).phase, 'play');
  assert.ok(table.send(2, 'draw').ok);
  assert.deepEqual(table.view(2).result, { winners: [], reason: 'Draw agreed' });
});

test('a computer player takes a draw when it is behind, or when nothing happens any more', () => {
  const agrees = (fen: string, seat: number, quiet = 0, options: Options = {}) => game.agrees!(from(fen, options, quiet).state, seat);
  const even = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
  const ahead = '3qk3/pppp4/8/8/8/8/PPPP4/4K3 b - -';
  assert.deepEqual([agrees(even, 0), agrees(even, 1), agrees(even, 0, 70)], [false, false, true]);
  assert.deepEqual([agrees(ahead, 0), agrees(ahead, 1), agrees(ahead, 1, 70)], [true, false, false]);
  // Black still has its queen, and is about to lose it.
  assert.deepEqual([0, 1].map((seat) => agrees('4k3/pppp4/8/8/8/2q5/1P6/R3K2R w KQ -', seat)), [false, true]);

  const table = new TestTable(game).must(1, 'open', { seats: 2, bots: 2 });
  assert.equal((table.send(1, 'draw') as { refusal?: string }).refusal, 'declined');
});

test('time running out loses, unless the other side could never win', () => {
  const late = (fen: string, options: Options = {}) => game.timeUp!(from(fen, options).state, 0);
  const drawn = { winners: [], reason: 'Time ran out, but the other side has too few pieces to win' };
  for (const fen of ['4k3/8/8/8/8/8/P7/4K2R w - -', '4k1n1/8/8/8/8/8/8/3QK3 w - -', '4kb2/8/8/8/8/8/8/R3K3 w - -']) assert.deepEqual(late(fen), drawn, fen);
  // A knight or a bishop can mate a king that is hemmed in by its own men; two knights can too.
  for (const fen of ['4k1n1/8/8/8/8/8/P7/4K3 w - -', '4kb2/8/8/8/8/8/P7/4K3 w - -', '4kbn1/8/8/8/8/8/8/3QK3 w - -', '4k3/p7/8/8/8/8/8/3QK3 w - -', '1n2k1n1/8/8/8/8/8/8/3QK3 w - -']) assert.equal(late(fen), null, fen);
  assert.equal(late('4k3/8/8/8/8/8/P7/4K2R w - -', { goal: 'hill' }), null);
  assert.deepEqual(late('4k3/8/8/8/8/8/P7/4K2R w - -', { goal: 'checks' }), drawn);

  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).ok);
  assert.ok(table.send(2, 'sit').ok);
  assert.ok(table.send(1, 'move', { move: move('e2e4') }).ok);
  assert.ok(table.send(2, 'move', { move: move('e7e5') }).ok);
  while (table.view(1).phase === 'play') assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [1]);
});

// ---------- the computer player ----------

const ask = (at: Trial<State, Move>, level: 1 | 2 | 3, seed = 1) =>
  game.bot(at.state, { seat: at.turn[0]!, level, options: at.state.o, moves: at.moves(), rng: rngOver(seeded(seed, 4, 5, 6)) })!;

test('it finds the short wins of every goal', () => {
  const best = (fen: string, options: Options = {}, level: 1 | 2 | 3 = 3) => {
    const at = from(fen, options);
    return game.say(at.state, at.turn[0]!, ask(at, level));
  };
  assert.equal(best('6k1/5ppp/8/8/8/8/8/R3K3 w - -'), 'Ra8#');
  assert.equal(best('6k1/5ppp/8/8/8/8/8/R3K3 w - -', {}, 2), 'Ra8#');
  assert.equal(best('r1bq2rk/pp3pbp/2p1p1pQ/7P/3P4/2PB1N2/PP3PPR/2KR4 w - -'), 'Qxh7+');
  assert.equal(best('2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - -'), 'Qg6');
  assert.equal(best('4k3/pppppppp/8/8/8/3K4/8/8 w - -', { goal: 'hill' }).slice(0, 1), 'K');
  assert.equal(best('4k3/8/8/8/8/8/8/R3K3 w - - +2+0', { goal: 'checks' }), 'Ra8+');
  assert.equal(best('8/8/8/8/8/8/p7/1K6 w - -', { goal: 'give' }), 'Kxa2');
  assert.match(best('8/7K/k7/8/8/8/8/8 w - -', { goal: 'race' }), /^K[gh]8$/);
});
test('on the board with one middle square, too, its king goes for the hill', () => {
  const at = from('4k/5/5/5/K4 w - -', { goal: 'hill', size: 5 });
  const near = Array.from({ length: 10 }, (_, seed) => ask(at, 1, seed).to).filter((to) => to === cell('b2', 5));
  assert.ok(near.length >= 7, `${near.length} of 10`);
});
test('it wins won endings: queen, rook, two bishops, bishop and knight, and a pawn', () => {
  for (const fen of ['8/8/8/4k3/8/8/8/Q3K3 w - -', '8/8/8/4k3/8/8/8/R3K3 w - -', '8/8/8/4k3/8/8/8/2B1KB2 w - -', '8/8/8/4k3/8/8/8/2B1K1N1 w - -', '8/8/8/4k3/8/4K3/4P3/8 w - -']) {
    const at = from(fen);
    for (let n = 0; n < 120 && !at.over; n++) at.play(ask(at, at.turn[0] ? 2 : 3, n));
    assert.deepEqual(at.over, { winners: [0], reason: 'Checkmate' }, fen);
  }
});
test('each level beats the one below', () => {
  for (const [better, worse] of [[2, 1], [3, 2]] as const) {
    let points = 0;
    const rounds = FULL ? 6 : 2;
    for (let k = 0; k < rounds; k++) {
      const at = start<State, Move>(game, {}, { seed: k + 1 });
      for (let n = 0; !at.over; n++) at.play(ask(at, n % 2 === k % 2 ? better : worse, 100 * k + n));
      points += at.over.winners.includes(k % 2) ? 2 : at.over.winners.length ? 0 : 1;
    }
    assert.ok(points > rounds, `level ${better} has ${points / 2} of ${rounds}`);
  }
});
