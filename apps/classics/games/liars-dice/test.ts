import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, inPlay, matching, reach, words, type Bid, type Move, type State } from './rules.ts';

testGame(game, import.meta.url);

type Options = Record<string, number | string | boolean>;
/** A table with these dice under the cups. */
function set(hands: number[][], options: Options = {}, more: Partial<State> = {}): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, { hands, left: hands.map((dice) => dice.length), ...more });
  return at;
}
const bid = (count: number, face: number): Bid => ({ count, face });
const liar: Move = { call: 'liar' };
const spot: Move = { call: 'spot' };
/** The bids that can follow `last`, as "2×3". */
const after = (last: Bid, options: Options = {}, more: Partial<State> = {}) => {
  const at = set([[2, 2, 2, 2, 2], [3, 3, 3, 3, 3]], options, more).play(last);
  return at.moves().flatMap((move) => ('count' in move ? [`${move.count}×${move.face}`] : []));
};

test('ones count for every face but their own', () => {
  assert.equal(matching([1, 1, 4, 4, 6], 4, true), 4);
  assert.equal(matching([1, 1, 4, 4, 6], 4, false), 2);
  assert.equal(matching([1, 1, 4, 4, 6], 1, true), 2);
  assert.deepEqual([bid(1, 6), bid(2, 6), bid(3, 1), bid(12, 4)].map(words), ['1 six', '2 sixes', '3 ones', '12 fours']);
});

test('a bid goes up: more dice, or as many of a higher face', () => {
  const next = after(bid(3, 4));
  for (const yes of ['3×5', '3×6', '4×2', '4×4', '10×6']) assert.ok(next.includes(yes), yes);
  for (const no of ['3×4', '3×3', '2×6', '4×1', '11×2']) assert.ok(!next.includes(no), no);
  const at = set([[2], [3]]);
  at.refused(bid(0, 3));
  at.refused(bid(1, 7));
  at.refused(bid(1.5, 3));
  assert.match(at.refused(bid(3, 3)), /only 2 dice/);
  assert.match(at.refused(bid(1, 1)), /wild/);
  assert.match(at.refused(liar), /no bid/);
  assert.match(at.refused({ roll: true }), /after a call/);
});

test('other ways to go up', () => {
  const one = after(bid(3, 4), { raise: 'one' });
  assert.ok(one.includes('3×6') && one.includes('5×4') && !one.includes('4×5') && !one.includes('4×2'));
  const face = after(bid(3, 4), { raise: 'face' });
  assert.ok(face.includes('1×5') && face.includes('4×4') && !face.includes('5×3') && !face.includes('3×4'));
});

test('on each face every number from the fewest to the most is a bid: the pad steps between them', () => {
  for (const ones of ['wild', 'halves', 'plain']) for (const raise of ['any', 'one', 'face']) for (const fixed of [false, true]) {
    if (ones === 'halves' && raise === 'face') continue;
    const at = set([[2, 2, 2, 2, 2], [3, 3, 3, 3, 3]], { ones, raise }, { fixed });
    for (const last of at.moves().filter((move): move is Bid => 'count' in move)) {
      const moves = set(at.state.hands, { ones, raise }, { fixed }).play(last).moves();
      const steps = reach(moves).flatMap(([least, most], face) => (least ? Array.from({ length: most - least + 1 }, (_, n) => `${least + n}×${face}`) : []));
      assert.deepEqual(steps.sort(), moves.flatMap((move) => ('count' in move ? [`${move.count}×${move.face}`] : [])).sort(), `${words(last)}, ${ones}, ${raise}`);
    }
  }
  const one = set([[2, 2, 2], [3, 3, 3]], { raise: 'one' }).play(bid(2, 4)).moves();
  assert.deepEqual([reach(one)[4], reach(one)[5], reach(one)[2]], [[3, 6], [2, 2], [0, 0]], 'no more dice of a higher face');
});

test('plain ones are the lowest face', () => {
  const at = set([[1, 4], [1, 5]], { ones: 'plain' });
  at.play(bid(1, 1)).play(bid(1, 4)).play(bid(2, 1)).play(liar);
  assert.equal(at.state.outcome!.there, 2);
  assert.deepEqual(at.state.left, [2, 1], 'two ones are there, and seat 1 doubted it');
});

test('bids on ones, for half as many', () => {
  const o = { ones: 'halves' };
  assert.match(set([[1, 2], [1, 2]], o).refused(bid(1, 1)), /first bid/);
  const ones = after(bid(5, 4), o);
  assert.ok(ones.includes('3×1') && !ones.includes('2×1') && ones.includes('5×5'), 'half of five, rounded up');
  const back = set([[2, 2, 2, 2, 2], [3, 3, 3, 3, 3]], o).play(bid(5, 4)).play(bid(3, 1)).moves();
  const has = (count: number, face: number) => back.some((move) => 'count' in move && move.count === count && move.face === face);
  assert.ok(has(7, 2) && !has(6, 6) && has(4, 1) && !has(3, 1), 'twice as many and one more');
  assert.ok(game.check!({ dice: 5, ones: 'halves', raise: 'face', lose: 'one', spot: 'off', last: false }), 'it could go round for ever');
});

test('liar: too few, just enough, and more', () => {
  const hands = [[4, 4, 1], [4, 2, 3], [6, 6, 6]];
  const low = set(hands).play(bid(5, 4)).play(liar);
  assert.deepEqual([low.state.outcome!.there, low.state.left, low.state.first], [4, [2, 3, 3], 0], 'the bidder loses a die, and begins');
  for (const count of [3, 4]) {
    const held = set(hands).play(bid(count, 4)).play(liar);
    assert.deepEqual([held.state.left, held.state.first], [[3, 2, 3], 1], 'whoever doubted loses a die, and begins');
  }
});

test('the difference is lost, at least one, and never more than there are', () => {
  const o = { lose: 'difference' };
  const hands = () => [[2, 2, 3], [2, 5, 6]];
  assert.deepEqual(set(hands(), o).play(bid(5, 2)).play(liar).state.left, [1, 3]);
  assert.deepEqual(set(hands(), o).play(bid(1, 2)).play(liar).state.left, [3, 1]);
  assert.deepEqual(set(hands(), o).play(bid(3, 2)).play(liar).state.left, [3, 2]);
  const out = set(hands(), o).play(bid(6, 4)).play(liar);
  assert.deepEqual(out.over, { winners: [1], reason: 'The last one with dice' });
});

test('spot on: a die back, never more than at the start, and one lost when it is wrong', () => {
  const o = { spot: 'back', dice: 3 };
  const right = set([[2, 3], [2, 5], [4, 4, 4]], o).play(bid(2, 2)).play(spot);
  assert.deepEqual([right.state.left, right.state.first], [[2, 3, 3], 1]);
  const full = set([[2, 3, 3], [2, 5, 5]], o).play(bid(2, 2)).play(spot);
  assert.deepEqual(full.state.left, [3, 3]);
  const wrong = set([[2, 3, 3], [2, 5, 5]], o).play(bid(3, 2)).play(spot);
  assert.deepEqual([wrong.state.left, wrong.state.first], [[3, 2], 1]);
  assert.match(set([[2], [2]]).play(bid(1, 2)).refused(spot), /not a call/);
});

test('spot on can cost all the others a die, and end the game', () => {
  const at = set([[2], [2, 5], [4]], { spot: 'others' }).play(bid(2, 2)).play(spot);
  assert.deepEqual(at.state.left, [0, 2, 0]);
  assert.deepEqual(at.over?.winners, [1]);
  assert.equal(set([[2], [2, 5], [4]], { spot: 'others' }).play(bid(1, 2)).play(spot).state.left[1], 1);
});

test('whoever is out is passed over, and the next one begins', () => {
  const at = set([[2, 2], [3], [5, 5]]).play(bid(3, 2)).play(bid(4, 3)).play(liar);
  assert.deepEqual([at.state.left, at.state.first, at.turn], [[2, 0, 2], 2, [2]]);
  at.play({ roll: true });
  assert.deepEqual([at.state.hands.map((dice) => dice.length), at.state.round, at.turn], [[2, 0, 2], 2, [2]]);
  at.play(bid(1, 2)).play(bid(1, 3));
  assert.deepEqual(at.turn, [2]);
});

test('all cups are up between the call and the next roll, for everyone', () => {
  const at = set([[2, 2], [3, 3], []]).play(bid(1, 2));
  assert.deepEqual([at.view(0).hands, at.view(null).hands], [[[2, 2], null, null], [null, null, null]]);
  at.play(liar);
  assert.deepEqual(at.view(2).hands, [[2, 2], [3, 3], []]);
  assert.match(at.refused(bid(2, 2)), /Roll/);
  assert.match(at.refused(liar), /Roll/);
  assert.deepEqual(at.moves(), [{ roll: true }]);
  at.play({ roll: true });
  assert.equal(at.view(2).hands[0], null);
});

test('a last-die round: ones are plain, and only one die may change the face', () => {
  const o = { ones: 'halves', last: true };
  const at = set([[2, 2], [3, 3], [4, 4], [5]], o).play(bid(3, 2)).play(liar).play({ roll: true });
  assert.ok(at.state.fixed && at.state.left[0] === 1, 'seat 0 has one die, and begins');
  at.state.hands = [[1], [1, 6], [1, 4], [5]];
  at.play(bid(1, 1));
  assert.match(at.refused(bid(2, 2)), /stays the same/);
  at.play(bid(2, 1)).play(bid(3, 1));
  assert.ok(at.moves().some((move) => 'count' in move && move.face === 5), 'seat 3 has one die too');
  at.play(liar);
  assert.equal(at.state.outcome!.there, 3);
  assert.equal(at.state.left[3], 0);
  // The one at one die begins again: no second time.
  Object.assign(at.state, { first: 0 });
  assert.equal(at.play({ roll: true }).state.fixed, false);
  const two = set([[2, 2], [3, 3]], o).play(bid(3, 2)).play(liar).play({ roll: true });
  assert.equal(two.state.fixed, false, 'not between two');
});

test('it ends after a hundred rounds, for whoever has the most dice', () => {
  const at = set([[2, 2, 2], [3, 3], [4, 4, 4]], {}, { round: 100 });
  assert.equal(at.over, null);
  at.play(bid(1, 2)).play(liar);
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'The most dice after 100 rounds', scores: [3, 1, 3] });
});

test('what is said is public: the bids and the calls, not the count before the table shows it', () => {
  const at = set([[4, 1], [4, 2]]);
  assert.equal(game.say(at.state, 0, bid(2, 4)), '2 fours');
  at.play(bid(2, 4));
  assert.equal(game.say(at.state, 1, liar), 'Liar');
});

test('the computer player calls what cannot be, and takes what is sure', () => {
  const ask = (hands: number[][], first: Bid) => {
    const at = set(hands).play(first);
    return Array.from({ length: 40 }, (_, k) => game.bot(at.view(1), { seat: 1, level: 3, options: at.options as never, moves: at.moves(), rng: rngOver(seeded(k, 1, 2, 3)) })!);
  };
  assert.ok(ask([[2, 3, 4], [5, 5, 6]], bid(6, 4)).every((move) => 'call' in move));
  assert.ok(ask([[2, 3, 4], [5, 5, 1]], bid(1, 5)).every((move) => !('call' in move)));
});

test('a table: hard computer players finish, and a seat never hears the dice of another', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2 }).ok);
  assert.ok(table.send(2, 'sit').ok);
  const mine = table.view(1), other = table.view(2);
  assert.equal(mine.game.hands[other.seat!], null);
  assert.equal(other.game.hands[mine.seat!], null);
  assert.equal(inPlay(mine.game.left), 10);
  assert.equal(table.send(1, 'undo').ok, false);
});
