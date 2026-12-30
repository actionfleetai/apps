import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rng } from '../../kit/rules/index.ts';
import { start, testGame } from '../../kit/test/harness.ts';
import { game, leastOf, type Move, type State } from './rules.ts';
import { scoringIn, valueOf, type Scoring } from './score.ts';

testGame(game, import.meta.url, { longest: 12000 });

const roll: Move = { roll: true };
const take: Move = { take: true };
const O: Scoring = { kinds: 'double', straight: 1500, pairs: 1500 };

/** A game whose dice are known. */
function rigged(options: object, dice: number[], seats = 2) {
  const one = start<State, Move>(game, options as never, { seats });
  const luck = one.ctx.bind(one);
  one.ctx = () => ({ ...luck(), rng: { roll: () => dice.shift()! } as unknown as Rng });
  return one;
}
const on = (...dice: number[]): Move => ({ keep: dice.reduce((all, n) => all | (1 << (n - 1)), 0), bank: false });
const bank = (...dice: number[]): Move => ({ ...on(...dice), bank: true }) as Move;
const miss = [2, 2, 3, 3, 4, 6];

test('what dice are worth', () => {
  const worth = (o: Partial<Scoring>, ...dice: number[]) => valueOf({ ...O, ...o }, dice);
  assert.deepEqual([worth({}, 1), worth({}, 5), worth({}, 1, 1, 5)], [100, 50, 250]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((face) => worth({}, face, face, face)), [1000, 200, 300, 400, 500, 600]);
  assert.deepEqual([worth({}), worth({}, 2), worth({}, 4, 4), worth({}, 4, 4, 4, 3), worth({}, 1, 2)], [0, 0, 0, 0, 0], 'every die must score');
  assert.deepEqual([worth({}, 4, 4, 4, 4), worth({}, 4, 4, 4, 4, 4), worth({}, 1, 1, 1, 1, 1, 1)], [800, 1600, 8000]);
  assert.deepEqual([worth({ kinds: 'fixed' }, 2, 2, 2, 2), worth({ kinds: 'fixed' }, 2, 2, 2, 2, 2), worth({ kinds: 'fixed' }, 6, 6, 6, 6, 6, 6)], [1000, 2000, 3000]);
  assert.equal(worth({ kinds: 'fixed' }, 1, 1, 1, 1), 1100, 'three ones and one more are worth more than four alike');
  assert.deepEqual([worth({ kinds: 'three' }, 2, 2, 2, 2), worth({ kinds: 'three' }, 5, 5, 5, 5), worth({ kinds: 'three', pairs: 0 }, 2, 2, 2, 2, 2, 2)], [0, 550, 400]);
  assert.equal(worth({}, 2, 2, 2, 3, 3, 3), 500, 'two threes add up');
});

test('one to six, and three pairs', () => {
  assert.deepEqual([valueOf(O, [3, 1, 2, 6, 5, 4]), valueOf({ ...O, straight: 1000 }, [1, 2, 3, 4, 5, 6]), valueOf({ ...O, straight: 0 }, [1, 2, 3, 4, 5, 6])], [1500, 1000, 0]);
  assert.deepEqual([valueOf(O, [2, 2, 3, 3, 4, 4]), valueOf({ ...O, pairs: 500 }, [2, 2, 3, 3, 4, 4]), valueOf({ ...O, pairs: 0 }, [2, 2, 3, 3, 4, 4])], [1500, 500, 0]);
  assert.equal(valueOf(O, [2, 2, 2, 2, 3, 3]), 1500, 'four alike and a pair are three pairs');
  assert.equal(valueOf(O, [1, 1, 1, 1, 5, 5]), 2100, 'the better of the two counts');
  assert.equal(valueOf(O, [1, 2, 3, 4, 5]), 0, 'only all six');
});

test('what scores in a throw is found', () => {
  const found = (dice: number[], o = O) => scoringIn(o, dice).map((one) => [one.faces.join(''), one.points]);
  assert.deepEqual(found([5, 2, 1, 2, 2, 5]), [['1', 100], ['222', 200], ['5', 50], ['5', 50]]);
  assert.deepEqual(found([1, 2, 3, 4, 5, 6]), [['123456', 1500]]);
  assert.deepEqual(found([1, 2, 3, 4, 5, 6], { ...O, straight: 0 }), [['1', 100], ['5', 50]]);
  assert.deepEqual(found([4, 4, 4, 4, 2], { ...O, kinds: 'three' }), [['444', 400]]);
  assert.deepEqual(found([2, 3, 4, 6]), []);
  assert.deepEqual(found([1, 1, 1, 1, 2, 2]), [['1111', 2000]], 'more than three pairs');
  assert.deepEqual(found([5, 5, 5, 5, 2, 2]), [['225555', 1500]]);
  assert.deepEqual(found([6, 6, 6, 6, 5, 5], { ...O, pairs: 500 }), [['5', 50], ['5', 50], ['6666', 1200]]);
});

test('set aside, roll the rest, and bank', () => {
  const one = rigged({}, [1, 5, 2, 3, 3, 4, 2, 2, 2, 6]);
  assert.deepEqual(one.moves(), [roll]);
  one.refused(on(1));
  one.play(roll);
  one.refused(roll);
  one.refused(on(3));
  one.refused(on(1, 3));
  one.refused({ keep: 0, bank: false });
  one.refused({ keep: 64, bank: false });
  one.refused({ keep: 1 } as never);
  one.refused(bank(1));
  one.play(on(1, 2));
  assert.deepEqual([one.state.turns.pot, one.state.aside, one.state.dice, one.turn], [150, 3, [1, 5, 2, 2, 2, 6], [0]]);
  one.refused(on(1));
  one.refused(bank(3, 4, 5));
  assert.deepEqual(one.moves(), [on(3, 4, 5)], '350 is not enough for the first bank');
});

test('points are banked, and dice of two throws do not score together', () => {
  const one = rigged({ entry: 0 }, [1, 1, 2, 3, 3, 4, 1, 2, 4, 6]);
  one.play(roll).play(on(1, 2)).play(bank(3));
  assert.deepEqual([one.state.turns.scores, one.turn, one.state.turns.pot], [[300, 0], [1], 0]);
});

test('a throw that scores nothing loses the turn', () => {
  const one = rigged({ entry: 0 }, [1, 2, 3, 3, 4, 6, 2, 3, 3, 4, 6]);
  one.play(roll).play(on(1));
  assert.deepEqual([one.state.fell, one.state.turns.scores, one.turn, one.state.live], [{ seat: 0, lost: 100, fine: 0 }, [0, 0], [1], false]);
});

test('a miss can be read before the computer goes on, and the next turn tells of it', () => {
  const wait = (change: Partial<State>) => game.pace!({ ...start<State, Move>(game, {}, { seats: 2 }).state, ...change }, 1, 1);
  const fell = { seat: 0, lost: 400, fine: 0 };
  assert.ok(wait({ fell }) >= wait({}) + 1000);
  assert.ok(wait({ fell: { ...fell, fine: 1000 } }) > wait({ fell }));
  const told = (change: Partial<State>) => game.say({ ...start<State, Move>(game, {}, { seats: 2 }).state, ...change }, 1, roll);
  assert.deepEqual([told({}), told({ fell }), told({ fell: { ...fell, fine: 1000 } }), told({ fell: { ...fell, lost: 0 } })], ['', 'Begins after a miss that cost 400', 'Begins after a miss that cost 1,400', 'Begins after a miss']);
});

test('with every die set aside, all six are rolled again, or the points banked', () => {
  const dice = [1, 2, 3, 4, 5, 6, 5, 2, 2, 3, 3, 4];
  const one = rigged({}, [...dice]);
  one.play(roll).play(on(1, 2, 3, 4, 5, 6));
  assert.deepEqual([one.state.aside, one.state.turns.pot, one.state.dice, one.turn], [0, 1500, [5, 2, 2, 3, 3, 4], [0]]);
  one.play(bank(1));
  assert.equal(one.state.turns.scores[0], 1550);
  const two = rigged({}, [...dice]);
  assert.equal(two.play(roll).play(bank(1, 2, 3, 4, 5, 6)).state.turns.scores[0], 1500);
});

test('the first bank needs enough, the next ones do not', () => {
  const one = rigged({}, [1, 1, 1, 2, 3, 4, ...miss, 5, 2, 3, 3, 4, 4], 2);
  one.state.o.pairs = 0;
  one.play(roll).play(bank(1, 2, 3)).play(roll);
  assert.deepEqual([one.turn, leastOf(one.state, 0), leastOf(one.state, 1)], [[0], 0, 500]);
  one.play(roll).play(bank(1));
  assert.equal(one.state.turns.scores[0], 1050);
});

test('must beat: more than the one before, unless they missed', () => {
  const one = rigged({ entry: 0, beat: true }, [1, 1, 2, 3, 3, 4, 1, 1, 5, 3, 3, 4, ...miss, 5, 2, 3, 3, 4, 4], 3);
  one.state.o.pairs = 0;
  one.play(roll).play(bank(1, 2)).play(roll);
  one.refused(bank(1, 2));
  one.play(bank(1, 2, 3));
  assert.equal(leastOf(one.state, 2), 300);
  one.play(roll);
  assert.equal(leastOf(one.state, 0), 0);
  one.play(roll).play(bank(1));
  assert.deepEqual(one.state.turns.scores, [250, 250, 0]);
});

test('steal: go on with the points and the dice of the one before', () => {
  const one = rigged({ entry: 500, steal: true }, [1, 1, 1, 2, 3, 4, 5, 5, 5, 2, 3, 4, 1, 4, 6, 4, 4, 6]);
  one.play(roll).play(bank(1, 2, 3));
  assert.deepEqual(one.moves(), [roll], 'not before you have banked yourself');
  one.refused(take);
  one.play(roll).play(bank(1, 2, 3));
  assert.deepEqual(one.moves(), [roll, take]);
  one.play(take);
  assert.deepEqual([one.state.turns.pot, one.state.dice, one.state.turns.scores], [500, [5, 5, 5, 1, 4, 6], [1000, 500]], 'they keep what they banked');
  one.play(bank(4));
  assert.deepEqual(one.state.turns.scores, [1600, 500]);
  one.play(take);
  assert.deepEqual([one.state.fell, one.moves()], [{ seat: 1, lost: 600, fine: 0 }, [roll]], 'after a miss there is nothing to steal');
});

test('steal: all six dice when they left none', () => {
  const one = rigged({ entry: 0, steal: true }, [1, 2, 3, 4, 5, 6, 1, 1, 2, 3, 4, 4]);
  one.state.opened[1] = true;
  one.play(roll).play(bank(1, 2, 3, 4, 5, 6)).play(take);
  assert.deepEqual([one.state.turns.pot, one.state.aside, one.state.dice], [1500, 0, [1, 1, 2, 3, 4, 4]]);
});

test('three misses in a row cost 1,000, and never more than there is', () => {
  const one = rigged({ misses: true, pairs: 0 }, [...miss, ...miss, ...miss, ...miss, ...miss, ...miss]);
  one.state.turns.scores = [1300, 400];
  for (let n = 0; n < 4; n++) one.play(roll);
  assert.deepEqual([one.state.turns.scores, one.state.misses], [[1300, 400], [2, 2]]);
  one.play(roll);
  assert.deepEqual([one.state.turns.scores, one.state.fell, one.state.misses], [[300, 400], { seat: 0, lost: 0, fine: 1000 }, [0, 2]]);
  one.play(roll);
  assert.deepEqual([one.state.turns.scores, one.state.misses], [[300, 0], [0, 0]]);
});

test('a bank ends the row of misses', () => {
  const one = rigged({ misses: true, entry: 0 }, [1, 2, 2, 3, 3, 4]);
  one.state.misses = [2, 0];
  assert.deepEqual(one.play(roll).play(bank(1)).state.misses, [0, 0]);
});

test('the target ends it after a last turn for the others, or at once', () => {
  const last = rigged({}, [1, 2, 3, 3, 4, 4, 1, 1, 1, 2, 3, 4], 2);
  Object.assign(last.state, { opened: [true, true] });
  last.state.turns.scores = [9900, 9000];
  last.play(roll).play(bank(1));
  assert.equal(last.over, null);
  last.play(roll).play(bank(1, 2, 3));
  assert.deepEqual(last.over, { winners: [0, 1], reason: '10,000 points reached', scores: [10000, 10000] }, 'level, both win');

  const once = rigged({ target: 5000, chase: false }, [1, 2, 3, 3, 4, 4], 2);
  once.state.opened = [true, true];
  once.state.turns.scores = [4900, 4950];
  once.play(roll).play(bank(1));
  assert.deepEqual(once.over, { winners: [0], reason: '5,000 points reached', scores: [5000, 4950] });
});

test('alone it counts the turns; without an end it stops after 100 rounds', () => {
  const one = rigged({}, [...miss, 1, 2, 3, 3, 4, 4], 1);
  one.state.o.pairs = 0;
  one.state.opened = [true];
  one.state.turns.scores = [9900];
  one.play(roll).play(roll).play(bank(1));
  assert.deepEqual(one.over, { winners: [0], reason: 'Done in 2 turns', scores: [10_000] });

  const long = rigged({ pairs: 0 }, [...miss, ...miss]);
  Object.assign(long.state.turns, { round: 100, scores: [700, 600] });
  long.play(roll).play(roll);
  assert.deepEqual(long.over, { winners: [0], reason: 'Nobody had 10,000 points after 100 rounds', scores: [700, 600] });

  const never = rigged({ pairs: 0 }, [...miss], 1);
  Object.assign(never.state.turns, { round: 100, scores: [700] });
  assert.deepEqual(never.play(roll).over?.winners, [], 'alone it is not won without the points');
});

test('the last turn is had by all, also after the 100th round', () => {
  const one = rigged({ pairs: 0 }, [1, 2, 3, 3, 4, 4, ...miss, ...miss], 3);
  one.state.opened = [true, true, true];
  Object.assign(one.state.turns, { seat: 1, round: 100, scores: [9000, 9900, 0] });
  one.play(roll).play(bank(1)).play(roll);
  assert.deepEqual([one.over, one.turn], [null, [0]]);
  assert.deepEqual(one.play(roll).over?.winners, [1]);
});

test('hard knows when to stop', () => {
  const ask = (dice: number[], pot: number, change: Partial<State> = {}, options: object = {}, scores = [2000, 2000], first = -1) => {
    const one = start<State, Move>(game, options as never, { seats: 2 });
    Object.assign(one.state, { dice, live: true, opened: [true, true] }, change);
    Object.assign(one.state.turns, { pot, scores, first });
    return game.bot(one.state, { seat: 0, level: 3, options: one.options as never, moves: null, rng: one.ctx().rng });
  };
  assert.deepEqual(ask([1, 2, 3, 3, 4, 6], 0), on(1), 'five dice and little to lose');
  assert.deepEqual(ask([1, 1, 1, 5, 4, 6], 0), bank(1, 2, 3, 4));
  assert.deepEqual(ask([1, 1, 1, 2, 2, 2], 0), on(1, 2, 3, 4, 5, 6), 'all six again');
  assert.equal((ask([1, 1, 1, 5, 4, 6], 0, {}, {}, [8000, 10500], 1) as { bank: boolean }).bank, false, 'less than the most is nothing');
  assert.deepEqual(ask([1, 1, 1, 5, 4, 6], 0, {}, {}, [9500, 10500], 1), bank(1, 2, 3, 4));
  assert.equal((ask([1, 2, 3, 3, 4, 6], 0, {}, {}, [9900, 9900]) as { bank: boolean }).bank, false, 'ahead by 100 is not enough when the other has a last turn');
  assert.deepEqual(ask([1, 2, 3, 3, 4, 6], 0, {}, { chase: false }, [9900, 9900]), bank(1), 'without a last turn it is');
  assert.equal((ask([1, 1, 5, 3, 4, 6], 0, { opened: [false, true] }) as { bank: boolean }).bank, false, 'not enough for the first bank');
});
