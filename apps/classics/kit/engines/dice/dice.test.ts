import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../rules/index.ts';
import { atLeast, average, bestKeep, throwsOf, worthRolling } from './chance.ts';
import { alike, along, counts, endTurn, everyDie, firstTurn, groups, hasRun, keptOf, longestRun, standing, sum, throwAgain, throwDice } from './rules.ts';

test('kept dice stay in their places, and the others roll', () => {
  const rng = rngOver(seeded(1, 2, 3, 4));
  const dice = throwDice(rng, 6);
  assert.ok(dice.length === 6 && dice.every((die) => die >= 1 && die <= 6));
  for (let k = 0; k < 50; k++) {
    const next = throwAgain(rng, dice, 0b100101);
    for (const n of [0, 2, 5]) assert.equal(next[n], dice[n]);
  }
  assert.deepEqual(throwAgain(rng, dice, everyDie(6)), dice);
  assert.deepEqual(keptOf([1, 2, 3, 4], 0b1010), [2, 4]);
});

test('what a set of dice holds', () => {
  assert.equal(sum([1, 5, 6]), 12);
  assert.deepEqual(counts([3, 3, 6]), [0, 0, 0, 2, 0, 0, 1]);
  assert.equal(alike([2, 2, 5, 5, 1], 2), 5);
  assert.equal(alike([2, 2, 5, 5, 1], 3), 0);
  assert.deepEqual(groups([2, 2, 5, 5, 5], [3, 2]), [5, 2]);
  assert.equal(groups([5, 5, 5, 5, 5], [3, 2]), null, 'two groups are two faces');
  assert.deepEqual(groups([6, 6, 1, 1, 1, 1], [4, 2]), [1, 6]);
  assert.deepEqual(groups([1, 1, 2, 2, 6, 6], [2, 2]), [6, 2]);
  assert.ok(hasRun([5, 3, 4, 2, 6], 2, 6) && !hasRun([5, 3, 4, 2, 6], 1, 5));
  assert.equal(longestRun([1, 2, 3, 5, 6, 3]), 3);
  assert.equal(longestRun([4]), 1);
});

test('rounds end after the last seat', () => {
  const turns = firstTurn(2);
  for (const won of [3, 4, 5]) endTurn(turns, won, { rounds: 2 });
  assert.deepEqual([turns.seat, turns.round, turns.done], [1, 2, false]);
  endTurn(turns, 1, { rounds: 2 });
  assert.ok(turns.done);
  assert.deepEqual(standing(turns.scores, 'Done'), { winners: [0], reason: 'Done', scores: [8, 5] });
  assert.deepEqual(standing([4, 2, 2], 'Done', 'fewest').winners, [1, 2]);
});

test('a target ends it at once, or after one more turn for each of the others', () => {
  const now = firstTurn(3);
  endTurn(now, 10, { target: 10 });
  assert.ok(now.done && now.seat === 0);
  const turns = firstTurn(3);
  const ends = { target: 10, chase: true };
  endTurn(turns, 4, ends);
  endTurn(turns, 10, ends);
  assert.deepEqual([turns.first, turns.done, turns.seat], [1, false, 2]);
  endTurn(turns, 12, ends);
  assert.deepEqual([turns.done, turns.seat, turns.round], [false, 0, 2]);
  endTurn(turns, 1, ends);
  assert.ok(turns.done);
  assert.deepEqual(standing(turns.scores, 'x').winners, [2]);
  const alone = firstTurn(1);
  endTurn(alone, 10, ends);
  assert.ok(alone.done, 'alone there is nobody to wait for');
});

test('chances are exact', () => {
  assert.deepEqual([1, 2, 5, 6].map((n) => throwsOf(n).length), [6, 21, 252, 462]);
  assert.equal(throwsOf(6).reduce((all, one) => all + one.ways, 0), 46656);
  assert.equal(average(2, (dice) => sum(dice) * 100), 700);
  assert.equal(atLeast(1, 1), 1666);
  assert.equal(atLeast(4, 1), 5177, 'the bet that began it all');
  assert.equal(atLeast(5, 0), 10_000);
  assert.equal(atLeast(3, 4), 0);
  assert.equal(atLeast(2, 2, 2), 1111);
  // Pig: at 20 points one more roll neither pays nor costs.
  const pig = (pot: number) => worthRolling(1, ([die]) => (die === 1 ? -pot : die!));
  assert.ok(pig(19) && !pig(20));
});

test('what to keep: five alike in three rolls come 4.6 times in a hundred', () => {
  const five = (dice: readonly number[]) => (alike(dice, 5) ? 1_000_000 : 0);
  assert.ok(Math.abs(bestKeep([], 3, five, 5).worth - 46_029) < 5);
  assert.deepEqual(bestKeep([4, 2, 4, 1, 4], 2, five).keep, 0b10101);
  assert.equal(bestKeep([4, 4, 4, 4, 4], 2, five).keep, everyDie(5), 'stop: it cannot be better');
  // The sum of one die with one more roll: roll again below 4.
  assert.deepEqual([1, 3, 4, 6].map((die) => bestKeep([die], 1, (dice) => sum(dice) * 100).keep), [0, 0, 1, 1]);
  assert.equal(bestKeep([2, 3], 0, sum).worth, 5);
});

test('how far along the way some points are', () => {
  assert.deepEqual([along(0, 200), along(50, 200), along(1, 3), along(200, 200)], [0, 250, 333, 1000]);
  assert.deepEqual([along(-5, 50), along(56, 50)], [0, 1000], 'never past either end');
});
