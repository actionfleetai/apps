import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { Position } from './position.ts';
import { game, nameOf, stateOf, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { games: FULL ? 20 : 2, longest: 1200 });

type Options = Partial<State['o']>;
/** A game from a position, instead of from the start. */
function from(text: string, options: Options = {}): Trial<State, Move> {
  const at = start<State, Move>(game, options);
  at.state = stateOf(at.state.o, text);
  return at;
}
const cell = (name: string, size = 9) => 'abcdefghi'.indexOf(name[1]!) * size + size - Number(name[0]);
/** '7g7f', '8h2b+', 'P*5e'. */
function move(text: string, size = 9): Move {
  if (text[1] === '*') return { drop: text[0]!, to: cell(text.slice(2), size) };
  return { from: cell(text.slice(0, 2), size), to: cell(text.slice(2, 4), size), ...(text[4] === '+' && { up: true as const }) };
}
/** Plays them all; gives back how they are written. */
const line = (at: Trial<State, Move>, moves: string): string => moves.split(' ').map((text) => {
  const one = move(text, at.state.o.size);
  const said = game.say(at.state, at.turn[0]!, one);
  at.play(one);
  return said;
}).join(' ');
const may = (at: Trial<State, Move>, text: string) => at.moves().some((one) => JSON.stringify(one) === JSON.stringify(move(text, at.state.o.size)));
const no = (at: Trial<State, Move>, text: string) => {
  assert.ok(!may(at, text), `${text} is listed`);
  return at.refused(move(text, at.state.o.size));
};
const now = (at: Trial<State, Move>) => at.state.seen.at(-1)!;

// ---------- the moves ----------

function count(at: Position, depth: number, free = 0): number {
  const { checked } = at;
  const end = at.list(free, 'all', checked);
  let sum = 0;
  for (let n = free; n < end; n++) {
    const one = at.moves[n]!;
    at.make(one);
    if (at.fair(one, checked, end)) sum += depth > 1 ? count(at, depth - 1, end) : 1;
    at.back(one);
  }
  return sum;
}
// The numbers are the published ones. The last position has the most moves there can be.
const COUNTS: [name: string, text: string, size: number, numbers: number[]][] = [
  ['the start', 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b -', 9, [30, 900, 25470, 719731]],
  ['the small start', 'rbsgk/4p/5/P4/KGSBR b -', 5, [14, 181, 2512, 35401, 533203]],
  ['full hands and checks', 'l6nl/5+P1gk/2np1S3/p1p4Pp/3P2Sp1/1PPb2P1P/P5GS1/R8/LN4bKL w RGgsn5p', 9, [207, 28684, 4809015]],
  ['the most there can be', 'R8/2K1S1SSk/4B4/9/9/9/9/9/1L1L1L3 b RBGSNLP3g3n17p', 9, [593]],
];
for (const [name, text, size, numbers] of COUNTS) {
  test(`the count of moves is the known one: ${name}`, () => {
    const at = Position.read(text, size);
    const kept = [at.low, at.high];
    for (const [n, want] of numbers.entries()) if (FULL || want < 200_000) assert.equal(count(at, n + 1), want, `${n + 1} moves deep`);
    assert.deepEqual([at.low, at.high], kept, 'taking moves back leads to the same position');
  });
}
test('a position has one name, however it came about', () => {
  for (const [, text, size] of COUNTS) {
    const luck = rngOver(seeded(text.length, 1, 2, 3));
    const at = Position.read(text, size);
    for (let n = 0; n < 90; n++) {
      const legal = at.legal();
      if (!legal.length) break;
      at.make(luck.pick(legal));
      const twin = Position.read(at.write(), size);
      assert.deepEqual([twin.low, twin.high, ...twin.hands, ...twin.kings], [at.low, at.high, ...at.hands, ...at.kings]);
    }
  }
});

// ---------- the start ----------

test('handicaps: white lacks its pieces and moves first', () => {
  const first = (options: Options) => now(start<State, Move>(game, options));
  assert.equal(first({}), 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b -');
  assert.equal(first({ handicap: 'lance' }), 'lnsgkgsn1/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w -');
  assert.equal(first({ handicap: 'bishop' }), 'lnsgkgsnl/1r7/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w -');
  assert.equal(first({ handicap: 'rook' }), 'lnsgkgsnl/7b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w -');
  assert.equal(first({ handicap: 'two' }), 'lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w -');
  assert.equal(first({ handicap: 'two', size: 5 }), '2sgk/4p/5/P4/KGSBR w -');
  assert.deepEqual(start(game, { handicap: 'two' }).turn, [1]);
  assert.match(game.check!({ size: 5, handicap: 'lance' })!, /no lances/);
});

// ---------- promotion ----------

test('promotion: into, within and out of the three far rows, by choice', () => {
  const at = from('4k4/9/9/S8/9/9/9/9/4K3R b -');
  assert.ok(may(at, '9d9c') && may(at, '9d9c+') && may(at, '9d8c+'));
  assert.ok(!may(at, '9d8e+') && may(at, '9d8e'), 'not outside them');
  assert.ok(may(at, '1i1c+') && !may(at, '1i1d+'));
  assert.ok(may(from('4k4/9/S8/9/9/9/9/9/4K4 b -'), '9c8d+'), 'on the way out');
  assert.match(no(at, '9d8e+'), /cannot promote/);
  const white = from('4k4/9/9/9/9/9/8s/9/4K4 w -');
  assert.ok(may(white, '1g2f+') && may(white, '1g1h+'), 'the same for white, at the other end');
});
test('promotion: forced where a piece could never move again', () => {
  const at = from('4k4/P7L/N8/2N6/9/9/9/9/4K4 b -');
  for (const text of ['9b9a', '1b1a', '9c8a', '7d6b', '7d8b']) {
    assert.match(no(at, text), /must promote/);
    assert.ok(may(at, `${text}+`));
  }
  assert.ok(may(from('4k4/9/L8/9/9/9/9/9/4K4 b -'), '9c9b'), 'a lance may still go to the last row but one');
});
test('gold, king and what is promoted do not promote', () => {
  const at = from('4k4/9/2+S6/G8/9/9/9/9/4K4 b -');
  assert.ok(may(at, '9d9c') && !may(at, '9d9c+') && !may(at, '7c7b+'));
});
test('on 5 × 5 only the last row promotes', () => {
  const at = from('4k/5/1S3/5/K4 b -', { size: 5 });
  assert.ok(may(at, '4c4b') && !may(at, '4c4b+'));
  assert.ok(may(from('4k/1S3/5/5/K4 b -', { size: 5 }), '4b4a+'));
});
test('a promoted piece goes as it should, and is plain again once taken', () => {
  const at = from('4k4/9/9/9/4+R4/9/9/9/4K4 b -');
  assert.deepEqual(['5e4d', '5e6f', '5e3c'].map((text) => may(at, text)), [true, true, false]);
  assert.ok(may(from('4k4/9/9/9/4+B4/9/9/9/4K4 b -'), '5e5d') && may(from('4k4/9/9/9/4+B4/9/9/9/4K4 b -'), '5e1a'));
  const taken = from('4k4/9/9/9/4+P4/4r4/9/9/3K5 w -');
  line(taken, '5f5e');
  assert.equal(now(taken), '4k4/9/9/9/4r4/9/9/9/3K5 b p');
  assert.deepEqual(taken.state.men.filter((man) => man.at < 0), [{ kind: 'P', side: 1, at: -1 }]);
});

// ---------- drops ----------

test('a drop: on any empty square, as itself, and it leaves the hand', () => {
  const at = from('4k4/9/9/9/9/9/9/9/4K4 b 2S');
  assert.match(no(at, 'S*5a'), /empty square/);
  assert.match(at.refused({ drop: 'G', to: 40 }), /cannot go there/);
  at.refused({ drop: 'S', to: 40, up: true } as never);
  line(at, 'S*1a');
  assert.equal(now(at), '4k3S/9/9/9/9/9/9/9/4K4 w S');
});
test('no two pawns in a column, unless one is promoted', () => {
  const at = from('4k4/9/9/9/4P4/3+P5/2p6/9/4K4 b P');
  assert.match(no(at, 'P*5c'), /already have a pawn/);
  assert.ok(may(at, 'P*6e') && may(at, 'P*7e'), 'a promoted one does not count, nor one of the other side');
});
test('no drop where a piece could never move again', () => {
  const at = from('4k4/9/9/9/9/9/9/9/4K4 b PLNS');
  for (const text of ['P*1a', 'L*1a', 'N*1a', 'N*1b']) assert.match(no(at, text), /never move again/);
  assert.ok(may(at, 'S*1a') && may(at, 'P*1b') && may(at, 'L*1b') && may(at, 'N*1c'));
  assert.ok(!may(from('4k4/9/9/9/9/9/9/9/3K5 w n'), 'N*1h') && may(from('4k4/9/9/9/9/9/9/9/3K5 w n'), 'N*1g'));
});
test('no mate by dropping a pawn', () => {
  const at = from('7nk/9/8G/9/9/9/9/9/4K4 b PL');
  assert.match(no(at, 'P*1b'), /mate by dropping a pawn/);
  line(at, 'L*1b');
  assert.deepEqual(at.over, { winners: [0], reason: 'Checkmate' }, 'any other piece may');
  // The king steps aside, or somebody takes the pawn: then it is only check.
  assert.ok(may(from('8k/9/8G/9/9/9/9/9/4K4 b P'), 'P*1b'));
  assert.ok(may(from('7nk/7r1/8G/9/9/9/9/9/4K4 b P'), 'P*1b'));
  // Nor to get out of check, and the reason is still the pawn.
  assert.match(no(from('6k2/4Gr2K/4B1G2/9/9/9/9/9/9 b P'), 'P*3b'), /mate by dropping a pawn/);
  // Whoever could take it is held by a rook, so it is mate after all.
  assert.ok(!may(from('4R2sk/9/8G/9/9/9/9/9/4K4 b P'), 'P*1b'));
});
test('a pawn on the board may give mate', () => {
  const at = from('7nk/9/7GP/9/9/9/9/9/4K4 b -');
  line(at, '1c1b');
  assert.equal(at.over?.reason, 'Checkmate');
});

// ---------- check ----------

test('check: step aside, take, or stand in between, also with a drop', () => {
  const at = from('4k4/9/9/9/4r4/9/9/9/4K4 b G');
  assert.equal(at.state.check, cell('5i'));
  const drops = at.moves().flatMap((one) => ('drop' in one ? [nameOf(9, one.to)] : []));
  assert.deepEqual(drops, ['5h', '5g', '5f']);
  assert.match(no(at, 'G*1e'), /in check/);
  const two = from('4k4/9/9/9/4r4/9/5n3/9/4K4 b G');
  assert.ok(two.moves().every((one) => 'from' in one), 'nothing dropped stops two at once');
});
test('a piece that covers its king stays in the way', () => {
  const at = from('4k4/9/9/9/4r4/9/4G4/9/4K4 b -');
  assert.ok(may(at, '5g5f'));
  assert.match(no(at, '5g4g'), /leave your king open/);
});

// ---------- the end ----------

test('checkmate', () => {
  const at = from('4k4/9/4G4/9/9/9/9/9/4K4 b G');
  line(at, 'G*5b');
  assert.deepEqual(at.over, { winners: [0], reason: 'Checkmate' });
  assert.deepEqual(at.turn, []);
});
test('no move left loses, though it is not check', () => {
  const at = from('8k/9/7G1/4B4/9/9/9/9/4K4 b -');
  line(at, '5i5h');
  assert.deepEqual(at.over, { winners: [0], reason: 'No move left' });
});
const again = (at: Trial<State, Move>, round: string, times: number) => {
  for (let n = 0; n < times; n++) {
    assert.equal(at.over, null);
    line(at, round);
  }
};
test('the same position four times is a draw', () => {
  const at = start<State, Move>(game);
  again(at, '2h3h 8b7b 3h2h 7b8b', 3);
  assert.deepEqual(at.over, { winners: [], reason: 'The same position four times' });
});
test('check after check, four times the same, loses', () => {
  const at = from('4k3R/9/9/9/9/9/9/9/4K4 w -');
  again(at, '5a5b 1a1b 5b5a 1b1a', 3);
  assert.deepEqual(at.over?.winners, [1]);
  // The same, when it is the one who gives check that is to move.
  const other = from('4k4/8R/9/9/9/9/9/9/4K4 b -');
  again(other, '1b1a 5a5b 1a1b 5b5a', 3);
  assert.deepEqual(other.over?.winners, [1]);
  // One quiet move in the round, and nobody is to blame.
  const quiet = from('4k4/8R/9/9/9/9/9/9/4K4 b -');
  again(quiet, '1b1c 5a4a 1c1b 4a5a', 2);
  line(quiet, '1b1a 5a5b 1a1b 5b5a');
  assert.deepEqual(quiet.over?.winners, []);
});
test('500 moves without mate is a draw, once no check is left', () => {
  const at = from('4k4/9/9/9/9/9/9/9/4K3R b -');
  at.state.seen.unshift(...Array.from({ length: 498 }, (_, n) => `before ${n}`));
  line(at, '5i5h');
  assert.equal(at.over, null);
  const check = from('4k4/9/9/9/9/9/9/9/4K3R b -');
  check.state.seen.unshift(...Array.from({ length: 499 }, (_, n) => `before ${n}`));
  line(check, '1i1a+');
  assert.equal(check.over, null, 'a mate that has begun may be finished');
  line(check, '5a5b');
  assert.equal(check.over, null, 'so whoever attacks may give the next check');
  line(check, '1a1b 5b5a');
  assert.equal(check.over, null);
  line(check, '1b2b');
  assert.match(check.over!.reason, /500 moves/, 'the first quiet move ends it');
});
test('a king that got through wins with ten pieces and 28 points, or 27 for who moved second', () => {
  const mine = '+R+R+B+BK4/PPPPPPPP1/9/9/9/9/9/9/4k4';
  const at = from(`${mine} b -`);
  assert.deepEqual(at.moves().at(-1), { claim: true });
  assert.deepEqual(game.bot(at.state, { seat: 0, level: 1, options: at.state.o, moves: at.moves(), rng: at.ctx().rng }), { claim: true });
  assert.equal(game.say(at.state, 0, { claim: true }), 'King through');
  at.refused({ claim: 1 } as never);
  at.play({ claim: true });
  assert.deepEqual(at.over?.winners, [0]);
  const claims = (text: string, options: Options = {}) => from(text, options).moves().some((one) => 'claim' in one);
  assert.ok(!claims('+R+R+B+BK4/PPPPPPP2/9/9/9/9/9/9/4k4 b -'), 'one point short');
  assert.ok(claims('+R+R+B+BK4/PPPPPPP2/9/9/9/9/9/9/4k4 b P'), 'what is in hand counts');
  assert.ok(!claims('+R+R+B+B5/PPPPPPPP1/9/4K4/9/9/9/9/4k4 b P'), 'the king itself must be there');
  assert.ok(!claims('+R+R+B+BK4/PPPPP4/9/9/9/9/9/9/4k4 b 5P'), 'so must ten others');
  assert.ok(claims('4K4/9/9/9/9/9/9/1ppppppp1/4k+b+b+r+r w -'), 'white moved second and needs 27');
  const rook = '4K4/9/9/9/9/9/9/pppppppp1/4k+b+b+r1 w -';
  assert.ok(!claims(rook), '23 points');
  assert.ok(claims(rook, { handicap: 'rook' }), 'what white gave away counts for white, who then needs 28');
  assert.ok(!claims(rook.replace('pppppppp1', '1ppppppp1'), { handicap: 'rook' }));
  assert.match(from('4k4/9/9/9/9/9/9/9/4K4 b -').refused({ claim: true }), /not got through/);
});

// ---------- how moves are written ----------

test('notation', () => {
  assert.equal(line(start<State, Move>(game), '7g7f 3c3d 8h2b+ 3a2b B*5e'), 'P-7f P-3d Bx2b+ Sx2b B*5e');
  assert.equal(line(start<State, Move>(game), '4i5h'), 'G4i-5h', 'two golds could');
  assert.equal(line(from('4k4/9/9/S8/9/9/9/9/4K4 b -'), '9d9c 5a4a 9c9b+ 4a5a 9b8b'), 'S-9c= K-4a S-9b+ K-5a +S-8b');
});

// ---------- notes, the table, the computer ----------

test('what is told: taking, dropping, promoting, check', () => {
  const at = from('4k4/9/4p4/9/9/9/9/9/4R3K b -');
  line(at, '5i5c+');
  assert.deepEqual(at.notes.map((one) => one.kind), ['capture', 'promote', 'check']);
  line(at, '5a4a P*1b');
  assert.equal(at.notes.at(-1)!.kind, 'stone');
});
test('a table: the clock runs out, and moves are taken back', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 3000 } }).must(2, 'sit');
  table.now += 10_000;
  table.must(1, 'move', { move: move('7g7f') });
  assert.deepEqual(table.view(1).left, [53_000, 60_000]);
  table.must(2, 'move', { move: move('3c3d') }).must(1, 'move', { move: move('8h2b+') });
  assert.equal((table.view(2).game as State).men.filter((man) => man.at < 0).length, 1);
  table.must(1, 'undo').must(2, 'undo');
  assert.equal((table.view(2).game as State).men.filter((man) => man.at < 0).length, 0);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [1]);
});
test('the computer player finds mate, and takes what is free', () => {
  const best = (at: Trial<State, Move>, level: 2 | 3) => game.bot(at.state, { seat: at.turn[0]!, level, options: at.state.o, moves: at.moves(), rng: at.ctx().rng })!;
  for (const level of [2, 3] as const) {
    const at = from('8k/9/7G1/9/9/9/9/9/4K4 b G');
    at.play(best(at, level));
    assert.equal(at.over?.reason, 'Checkmate');
    const free = from('4k4/9/9/4r4/9/9/9/4R4/4K4 b -');
    assert.deepEqual(best(free, level), move('5h5d'));
  }
});
test('the computer player takes a draw, but not when it is ahead', () => {
  const agrees = (text: string, seat: number, before = 0) => {
    const { state } = from(text);
    state.seen.unshift(...Array.from({ length: before }, (_, n) => `before ${n}`));
    return game.agrees!(state, seat);
  };
  const rook = '4k4/9/9/9/9/9/PPPPPPPPP/7R1/4K4 b -';
  assert.deepEqual([agrees(rook, 0, 200), agrees(rook, 1, 200)], [false, true]);
  assert.ok(!agrees(rook.replace(' b ', ' w '), 0, 200), 'whoever is to move');
  const even = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b -';
  assert.deepEqual([agrees(even, 1), agrees(even, 1, 300)], [false, true], 'an even game is played on for a while');
});
test('each level beats the one below it', () => {
  for (const [strong, weak, size] of [[2, 1, 9], [3, 2, 5]] as const) {
    let won = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const at = start<State, Move>(game, { size }, { seed });
      const { rng } = at.ctx();
      while (!at.over) at.play(game.bot(at.state, { seat: at.turn[0]!, level: at.turn[0] === seed % 2 ? strong : weak, options: at.state.o, moves: at.moves(), rng })!);
      won += Number(at.over.winners[0] === seed % 2);
    }
    assert.ok(won >= 3, `level ${strong} won ${won} of 4`);
  }
});
