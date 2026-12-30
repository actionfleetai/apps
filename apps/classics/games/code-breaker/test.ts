import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { staysHidden } from '../../kit/test/hidden.ts';
import { game, marksOf, type View } from './rules.ts';

testGame(game, import.meta.url, {
  longest: 400,
  anyMove(view: View, rng) {
    if (rng.chance(1, 8)) return rng.pick([{ code: [] }, { code: [9, 9, 9, 9] }, { code: 'abcd' }, { code: [0, 1, 2] }, {}]);
    // Digits from the bottom, so that every variant takes some of them.
    const holes = view.boards[0]!.guesses[0]?.code?.length ?? rng.pick([4, 5]);
    return { code: rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, holes) };
  },
});

/** A race whose code is known. */
function hiding(code: number[], options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, { holes: code.length, ...options }, { seats });
  at.state.codes = at.state.codes.map(() => [...code]);
  return at;
}
const read = (text: string) => ({ code: [...text].map(Number) });
/** `=` for each peg in the right hole, `o` for each in a wrong one. */
const signs = (guess: string, code: string) => {
  const { right, near } = marksOf(read(guess).code, read(code).code);
  return '='.repeat(right) + 'o'.repeat(near);
};

test('marks: right hole, wrong hole, not in it', () => {
  assert.equal(signs('0123', '0123'), '====');
  assert.equal(signs('3210', '0123'), 'oooo');
  assert.equal(signs('0321', '0123'), '==oo');
  assert.equal(signs('4455', '0123'), '');
  assert.equal(signs('1807', '7810'), '=ooo', 'as in Bulls and Cows: one bull, three cows');
});

test('marks: each peg of the code gives one mark, the right hole first', () => {
  assert.equal(signs('0011', '0123'), '=o', 'the second 0 and the second 1 are too many');
  assert.equal(signs('1100', '0011'), 'oooo');
  assert.equal(signs('0001', '1000'), '==oo');
  assert.equal(signs('0000', '0100'), '===');
  assert.equal(signs('1222', '2111'), 'oo');
  assert.equal(signs('00112', '01012'), '===oo');
});

test('marks are the same both ways, and never three right and one near', () => {
  const at = start(game);
  const { rng } = at.ctx();
  for (let k = 0; k < 2000; k++) {
    const [a, b] = [0, 1].map(() => Array.from({ length: 4 }, () => rng.below(6))) as [number[], number[]];
    const marks = marksOf(a, b);
    assert.deepEqual(marks, marksOf(b, a));
    const alike = [0, 1, 2, 3, 4, 5].reduce((sum, peg) => sum + Math.min(a.filter((one) => one === peg).length, b.filter((one) => one === peg).length), 0);
    assert.equal(marks.right + marks.near, alike);
    assert.equal(marks.right, a.filter((peg, n) => peg === b[n]).length);
    assert.ok(!(marks.right === 3 && marks.near === 1));
  }
});

test('found: the score is the guesses', () => {
  const at = hiding([0, 1, 2, 3]);
  at.play(read('0011')).play(read('0123'));
  assert.deepEqual(at.over, { winners: [0], reason: 'Found with 2 guesses', scores: [2] });
  assert.deepEqual(at.turn, []);
});

test('out of guesses: only then is the code shown', () => {
  const at = hiding([0, 1, 2, 3], { guesses: 8 });
  for (const one of ['5555', '5554', '5545', '5455', '4555', '4444', '4445']) at.play(read(one));
  assert.equal(at.view(0).boards[0].code, null);
  assert.equal(at.over, null);
  at.play(read('4454'));
  assert.deepEqual(at.over, { winners: [], reason: 'Out of guesses' });
  assert.deepEqual(at.view(0).boards[0].code, [0, 1, 2, 3]);
});

test('the last guess still wins', () => {
  const at = hiding([0, 1, 2, 3], { guesses: 8 });
  for (const one of ['5555', '5554', '5545', '5455', '4555', '4444', '4445', '0123']) at.play(read(one));
  assert.deepEqual(at.over, { winners: [0], reason: 'Found with 8 guesses', scores: [8] });
});

test('a guess that is refused costs nothing', () => {
  const at = hiding([0, 1, 2, 3]);
  assert.match(at.refused(read('012')), /all 4 holes/);
  assert.match(at.refused(read('01234')), /all 4 holes/);
  assert.match(at.refused(read('0126')), /not in this game/, 'six kinds, and no empty holes');
  for (const junk of [null, {}, { code: null }, { code: '0123' }, { code: [0, 1, 2, null] }, { code: [0, 1, 2, 1.5] }, { code: [0, 1, 2, -1] }]) at.refused(junk as never);
  at.play(read('0011'));
  assert.match(at.refused(read('0011')), /tried/);
  assert.equal(at.view(0).boards[0].guesses.length, 1);
});

test('no repeats: neither in the code nor in a guess', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const at = start(game, { repeats: false, holes: 5 }, { seats: 1, seed });
    assert.equal(new Set(at.state.codes[0]).size, 5);
  }
  assert.match(start(game, { repeats: false }).refused(read('0012')), /different/);
});

test('repeats and empty holes turn up in codes', () => {
  const codes = (options: Record<string, Value>) => Array.from({ length: 60 }, (_, seed) => start(game, options, { seats: 1, seed: seed + 1 }).state.codes[0]!);
  assert.ok(codes({}).some((code) => new Set(code).size < 4));
  assert.ok(codes({}).every((code) => code.every((peg) => peg < 6)));
  assert.ok(codes({ gaps: true }).some((code) => code.includes(6)));
  // Without repeats, one hole at most is empty.
  assert.ok(codes({ gaps: true, repeats: false }).every((code) => code.filter((peg) => peg === 6).length < 2));
});

test('an empty hole has marks as a peg has', () => {
  const at = hiding([0, 6, 2, 3], { gaps: true });
  at.play(read('0612')).play(read('6000'));
  assert.deepEqual(at.view(0).boards[0].guesses.map(({ right, near }: { right: number; near: number }) => [right, near]), [[2, 1], [0, 2]]);
});

test('digits: ten of them, and no empty holes', () => {
  assert.ok(game.check!({ ...start(game, { kinds: 10 }).options, gaps: true } as never));
  const at = hiding([9, 0, 4, 7], { kinds: 10, repeats: false });
  at.play(read('9074'));
  assert.deepEqual(at.view(0).boards[0].guesses[0], { code: [9, 0, 7, 4], right: 2, near: 2 });
});

test('a race: the same code, own boards, and pegs that others do not see', () => {
  const at = start(game, {}, { seats: 3, seed: 3 });
  assert.deepEqual(at.state.codes[0], at.state.codes[2]);
  at.state.codes = at.state.codes.map(() => [0, 1, 2, 3]);
  at.play(read('0011'), 1);
  assert.deepEqual(at.turn, [0, 1, 2], 'nobody waits for anybody');
  assert.deepEqual(at.view(0).boards[1].guesses, [{ code: null, right: 1, near: 1 }]);
  assert.deepEqual(at.view(null).boards[1].guesses, [{ code: null, right: 1, near: 1 }]);
  assert.deepEqual(at.view(1).boards[1].guesses[0].code, [0, 0, 1, 1]);
  assert.ok(at.view(1).boards.every((board: View['boards'][number]) => board.code === null));
});

test('a race: the fewest guesses win, and the rest may only draw level', () => {
  const at = hiding([0, 1, 2, 3], {}, 3);
  at.play(read('5555'), 0).play(read('0123'), 0);
  assert.deepEqual(at.turn, [1, 2]);
  assert.equal(at.view(0).boards[0].code, null, 'the others are still looking');
  at.play(read('5555'), 1).play(read('4444'), 1);
  assert.deepEqual(at.turn, [2], 'two guesses, and seat 1 can no longer win');
  at.play(read('5555'), 2).play(read('0123'), 2);
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'Level, each with 2 guesses. Not found counts as 11', scores: [2, 11, 2] });
  assert.deepEqual(at.view(1).boards[0].guesses[0].code, [5, 5, 5, 5]);
});

test('once someone has found theirs, the others know how many guesses still count', () => {
  const at = hiding([0, 1, 2, 3], {}, 3);
  assert.equal(at.view(0).most, 10);
  at.play(read('5555'), 0).play(read('4455'), 0).play(read('0123'), 0);
  assert.equal(at.view(1).most, 3);
  at.play(read('0123'), 1);
  assert.equal(at.view(2).most, 1);
  assert.deepEqual(at.turn, [2]);
});

test('a hard computer player ends on a guess that can be right, also when a race is cut short', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const at = hiding([0, 1, 2, 3], {}, 2);
    at.play(read('5555'), 1).play(read('4444'), 1).play(read('0123'), 1).play(read('1333'), 0).play(read('1000'), 0);
    const { rng } = start(game, {}, { seed }).ctx();
    const { code } = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng })!;
    for (const one of ['1333', '1000']) assert.deepEqual(marksOf(read(one).code, code), marksOf(read(one).code, [0, 1, 2, 3]), `${code} cannot be the code`);
  }
});

test('a race that all win, or nobody, is a draw', () => {
  const level = hiding([0, 1, 2, 3], {}, 2);
  level.play(read('0123'), 0).play(read('0123'), 1);
  assert.deepEqual(level.over, { winners: [], reason: 'Level, each with 1 guess', scores: [1, 1] });
  const lost = hiding([0, 1, 2, 3], { guesses: 8 }, 2);
  for (const one of ['5555', '5554', '5545', '5455', '4555', '4444', '4445', '4454']) lost.play(read(one), 0).play(read(one), 1);
  assert.deepEqual(lost.over, { winners: [], reason: 'Nobody found the code' });
});

test('a duel: each sets a code for the other, in any order, and it stays hidden', () => {
  const at = start(game, { play: 'duel' });
  assert.deepEqual(at.turn, [0, 1]);
  assert.match(at.refused(read('01')), /all 4 holes/);
  at.play(read('0123'), 1);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.view(1).boards[0].code, [0, 1, 2, 3]);
  assert.equal(at.view(0).boards[0].code, null);
  assert.ok(!JSON.stringify(at.view(null)).includes('[0,1,2,3]'));
  at.play(read('4455'), 0);
  assert.deepEqual(at.turn, [0, 1]);
  at.play(read('0011'), 0);
  assert.deepEqual(at.view(1).boards[0].guesses, [{ code: [0, 0, 1, 1], right: 1, near: 1 }], 'you may watch the search for your code');
  assert.equal(at.view(null).boards[0].guesses[0].code, null);
  at.play(read('4455'), 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Found with 1 guess. Not found counts as 11', scores: [11, 1] }, 'one guess more could not have won');
  assert.deepEqual(at.view(0).boards.map((board: View['boards'][number]) => board.code), [[0, 1, 2, 3], [4, 4, 5, 5]]);
});

test('a duel keeps to the rules for codes', () => {
  const at = start(game, { play: 'duel', kinds: 10, repeats: false });
  assert.match(at.refused(read('1123')), /different/);
  assert.equal(start(game, { play: 'duel' }).seats, 2);
});

test('on one device: both codes first, then all guesses of one, then the other', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { options: { play: 'duel' }, seats: 2, same: true });
  assert.equal(table.view(1).seat, 0);
  table.must(1, 'move', { move: read('0123') });
  assert.equal(table.view(1).seat, 1);
  table.must(1, 'move', { move: read('4455') });
  assert.equal(table.view(1).seat, 0);
  table.must(1, 'move', { move: read('0011') });
  assert.equal(table.view(1).seat, 0);
  table.must(1, 'move', { move: read('4455') });
  assert.equal(table.view(1).seat, 1);
  table.must(1, 'move', { move: read('1111') }).must(1, 'move', { move: read('0123') });
  assert.deepEqual(table.view(1).result, { winners: [], reason: 'Level, each with 2 guesses', scores: [2, 2] });
});

test('what a seat cannot see is dealt again, and fits all that it can see', () => {
  const at = hiding([0, 1, 2, 3], {}, 3);
  at.play(read('0011'), 0).play(read('1230'), 1).play(read('2301'), 1).play(read('4455'), 2).play(read('0123'), 2);
  const { rng } = at.ctx();
  const again = (seat: number) => game.redeal!(JSON.parse(JSON.stringify(at.state)), seat, rng);
  const codes = new Set<string>();
  for (let k = 0; k < 40; k++) {
    const state = again(0);
    assert.deepEqual(state.codes, [state.codes[0], state.codes[0], state.codes[0]], 'one code for all');
    assert.deepEqual(marksOf([0, 0, 1, 1], state.codes[0]!), { right: 1, near: 1 });
    assert.deepEqual(state.tries[1]!.map((one) => marksOf(one, state.codes[1]!)), [{ right: 0, near: 4 }, { right: 0, near: 4 }]);
    assert.notDeepEqual(state.tries[1]![0], state.tries[1]![1]);
    assert.deepEqual(state.tries[2]![1], state.codes[2]);
    codes.add(String(state.codes[0]));
  }
  assert.ok(codes.size > 10);
  assert.deepEqual(again(2).codes, at.state.codes, 'whoever found the code knows it');

  const duel = start(game, { play: 'duel' });
  duel.play(read('0123'), 1);
  const [wanted, other] = game.redeal!(JSON.parse(JSON.stringify(duel.state)), 0, rng).codes;
  assert.notDeepEqual(wanted, [0, 1, 2, 3]);
  assert.equal(other, null);
});

test('nothing hidden gets out with three or four in a race', () => {
  const anyMove = (_: unknown, rng: { below(n: number): number }) => ({ code: Array.from({ length: 4 }, () => rng.below(6)) });
  for (const seats of [3, 4]) for (let seed = 1; seed <= (FULL ? 8 : 2); seed++) staysHidden(game, start(game, {}, { seats }).options as never, { seats, seed, anyMove });
});

test('the puzzle of the day is the same for everyone', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    table.must(who, 'open', { day: '2026-12-25' }).must(who, 'move', { move: read('0011') });
    assert.equal(table.view(who).may.undo, false);
    return (table.view(who).game as View).boards[0]!.guesses;
  };
  assert.deepEqual(day(1), day(2));
});

test('a harder computer player needs fewer guesses', () => {
  const rounds = FULL ? 120 : 40;
  const average = ([1, 2, 3] as const).map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= rounds; seed++) {
      const at = start(game, { guesses: 12 }, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      sum += at.over.scores?.[0] ?? 13;
    }
    return sum / rounds;
  });
  assert.ok(average[0]! > average[1]! + 0.8 && average[1]! > average[2]! + 0.1 && average[2]! < 4.8, average.join(', '));
});

test('whoever gives up is shown the code, and not before', () => {
  const table = new TestTable(game);
  const code = () => (table.view(1).game as View).boards[0]!.code;
  table.must(1, 'open', { seats: 1 }).must(1, 'move', { move: read('0011') });
  assert.equal(code(), null);
  table.must(1, 'resign');
  assert.equal(code()?.length, 4);
});
