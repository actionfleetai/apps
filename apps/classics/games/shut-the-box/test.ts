import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copy, type Rng } from '../../kit/rules/index.ts';
import { start, testGame } from '../../kit/test/harness.ts';
import { fewest, planFor } from './bot.ts';
import { diceFor, fitting, game, numbersOf, pointsOf, type Move, type O, type State } from './rules.ts';

// Chance has the last word in a single game: how well the levels play is measured below.
testGame(game, import.meta.url, { beats: null });

const O: O = { flaps: 9, one: 'high', match: 'sum', score: 'sum', rounds: 1, shut: 'wins' };
const end: Move = { end: true };
const mask = (...numbers: number[]) => numbers.reduce((all, n) => all | (1 << (n - 1)), 0);
const shut = (...numbers: number[]): Move => ({ shut: mask(...numbers) });
const sets = (flaps: number[]) => flaps.map((one) => numbersOf(one).join('+')).sort();

/** A game whose dice are known. */
function rigged(options: Partial<O>, dice: number[], seats = 2) {
  const one = start<State, Move>(game, options as never, { seats });
  const luck = one.ctx.bind(one);
  one.ctx = () => ({ ...luck(), rng: { roll: () => dice.shift()! } as unknown as Rng });
  return one;
}

test('any flaps that add up to the roll fit', () => {
  assert.deepEqual(sets(fitting(O, [4, 5])), ['1+2+6', '1+3+5', '1+8', '2+3+4', '2+7', '3+6', '4+5', '9']);
  assert.deepEqual(sets(fitting(O, [1, 1])), ['2'], 'there is only one 1');
  assert.deepEqual(sets(fitting(O, [3])), ['1+2', '3']);
  assert.ok(sets(fitting({ ...O, flaps: 12 }, [6, 6])).includes('12'));
  assert.ok(!sets(fitting(O, [6, 6])).includes('12'), 'there is no flap 12 in a box of nine');
  assert.equal(fitting({ ...O, flaps: 12 }, [6, 6]).length, 15);
});

test('dice or sum: both numbers, or the one flap that is their sum', () => {
  const o: O = { ...O, match: 'dice' };
  assert.deepEqual(sets(fitting(o, [2, 5])), ['2+5', '7']);
  assert.deepEqual(sets(fitting(o, [3, 3])), ['3', '6'], 'a double: its number once, or the sum');
  assert.deepEqual(sets(fitting(o, [5, 6])), ['5+6'], 'there is no flap 11');
  assert.deepEqual(sets(fitting(o, [4])), ['4']);
  const one = rigged({ match: 'dice' }, [2, 5, 2, 6]);
  one.play({ roll: 2 });
  one.refused(shut(3, 4));
  one.play(shut(2, 5)).play({ roll: 2 });
  assert.deepEqual(one.moves(), [shut(8)], 'the 2 is shut, so the 6 alone does not fit');
});

test('a turn: roll, shut what fits, and roll again', () => {
  const one = rigged({}, [3, 4, 6, 6]);
  one.refused(shut(7));
  one.refused(end);
  one.refused({ roll: 3 });
  one.play({ roll: 2 });
  one.refused({ roll: 2 });
  one.refused(shut(8));
  one.refused(end);
  one.play(shut(3, 4));
  assert.deepEqual([numbersOf(one.state.open), one.turn], [[1, 2, 5, 6, 7, 8, 9], [0]]);
  one.play({ roll: 2 });
  assert.ok(!one.moves().some((move) => 'shut' in move && numbersOf(move.shut).includes(4)), 'what is shut stays shut');
});

test('a move is just what is listed, with nothing beside it', () => {
  const one = rigged({}, [3, 4]);
  // Else the list of moves would tell of flaps that were never shut.
  one.refused({ roll: 2, shut: mask(1, 2, 3) } as never);
  one.refused({ roll: 2, end: true } as never);
  one.play({ roll: 2 });
  one.refused({ shut: mask(3, 4), end: true } as never);
  one.refused({ shut: String(mask(3, 4)) } as never);
  one.play(shut(3, 4));
});

test('one die: once 7 and up are shut, or 6 or less is open, or never', () => {
  assert.deepEqual(diceFor(O, mask(1, 2, 7)), [2]);
  assert.deepEqual(diceFor(O, mask(1, 2, 3, 4, 5, 6)), [2, 1]);
  assert.deepEqual(diceFor({ ...O, flaps: 12 }, mask(1, 12)), [2]);
  assert.deepEqual(diceFor({ ...O, one: 'low' }, mask(3, 4)), [2]);
  assert.deepEqual(diceFor({ ...O, one: 'low' }, mask(2, 4)), [2, 1]);
  assert.deepEqual(diceFor({ ...O, one: 'never' }, mask(1)), [2]);
  const one = rigged({}, [2]);
  one.refused({ roll: 1 });
  one.state.open = mask(1, 2, 6);
  one.play({ roll: 1 });
  assert.deepEqual([one.state.dice, one.moves()], [[2], [shut(2)]]);
});

test('stuck: the turn ends, what is open counts, and the box is opened again', () => {
  const one = rigged({}, [6, 6]);
  one.state.open = mask(1, 4, 9);
  one.play({ roll: 2 });
  assert.deepEqual(one.moves(), [end]);
  one.play(end);
  assert.deepEqual([one.state.turns.scores, one.turn, numbersOf(one.state.open).length], [[14, 0], [1], 9]);
  assert.deepEqual(one.state.before, { seat: 0, points: 14 });
});

test('the fewest points win once everyone had a turn, and can be shared', () => {
  const play = (left: number[][]) => {
    const one = rigged({}, left.flatMap(() => [6, 6]), left.length);
    for (const open of left) {
      one.state.open = mask(...open);
      one.play({ roll: 2 }).play(end);
    }
    return one.over;
  };
  assert.deepEqual(play([[1, 9], [2, 4], [8]]), { winners: [1], reason: 'The least left open', scores: [10, 6, 8] });
  assert.deepEqual(play([[2, 4], [7], [1, 5]])?.winners, [0, 2]);
  assert.deepEqual(play([[2, 4]]), { winners: [], reason: '6 left open', scores: [6] }, 'alone, only a shut box wins');
});

test('a shut box wins at once, before the others have played', () => {
  const one = rigged({}, [6], 3);
  one.state.open = mask(1, 5);
  one.play({ roll: 1 }).play(shut(1, 5));
  assert.deepEqual(one.over, { winners: [0], reason: 'The box is shut' });
  const alone = rigged({}, [6], 1);
  alone.state.open = mask(6);
  alone.play({ roll: 1 }).play(shut(6));
  assert.deepEqual(alone.over, { winners: [0], reason: 'The box is shut', scores: [0] });
});

test('rounds: the lowest total wins, and a shut box can count 0', () => {
  const one = rigged({ rounds: 3, shut: 'zero' }, [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6]);
  const turn = (...open: number[]) => {
    one.state.open = mask(...open);
    one.play({ roll: 2 }).play(end);
  };
  turn(9);
  turn(8);
  assert.equal(one.state.turns.round, 2);
  one.state.open = mask(6);
  one.play({ roll: 1 }).play(shut(6));
  assert.deepEqual([one.over, one.turn, one.moves()], [null, [0], [end]], 'the shut box is there to be seen');
  one.play(end);
  assert.deepEqual([one.state.turns.scores, one.turn], [[9, 8], [1]]);
  turn(1);
  turn(2, 3);
  turn(4);
  assert.deepEqual(one.over, { winners: [1], reason: 'Lowest total after 3 rounds', scores: [14, 13] });
  const alone = rigged({ rounds: 5, shut: 'zero' }, [6, 6], 1);
  Object.assign(alone.state, { open: mask(1) });
  Object.assign(alone.state.turns, { round: 5, scores: [40] });
  alone.play({ roll: 2 }).play(end);
  assert.deepEqual(alone.over, { winners: [0], reason: 'After 5 rounds', scores: [41] });
});

test('points are added up, or read as one number', () => {
  assert.equal(pointsOf(O, mask(2, 5, 9)), 16);
  assert.equal(pointsOf({ ...O, score: 'digits' }, mask(2, 5, 9)), 259);
  assert.equal(pointsOf({ ...O, score: 'digits', flaps: 12 }, mask(1, 10, 12)), 11012);
  assert.equal(pointsOf({ ...O, score: 'digits' }, 0), 0);
});

test('the table of best play is right where it can be counted by hand', () => {
  const { worth, rolling } = fewest(O);
  // A lone 1: one die shuts it once in six, two dice never do.
  assert.equal(worth[mask(1)], -834);
  assert.equal(rolling(mask(1), 2), -1000);
  // 1 and 2: with one die a 3 shuts both, a 1 leaves the 2, a 2 leaves the 1, and else 3 points are left.
  assert.equal(worth[mask(1, 2)], Math.floor((0 + Math.floor((-2000 * 5) / 6) - 834 - 3 * 3000) / 6));
  // The chance to shut a box of nine with the best play is known to be close to one in ten.
  const most = planFor(O, (open) => (open ? 0 : 1_000_000)).worth[mask(1, 2, 3, 4, 5, 6, 7, 8, 9)]!;
  assert.ok(most > 90_000 && most < 110_000, String(most));
});

test('hard plays for the win when it knows what is to be beaten', () => {
  const ask = (scores: number[], open: number[], dice: number[], options: Partial<O> = {}) => {
    const one = start<State, Move>(game, options as never, { seats: 2 });
    Object.assign(one.state, { open: mask(...open), dice, rolled: true });
    Object.assign(one.state.turns, { scores, seat: 1 });
    return game.bot(copy(one.state), { seat: 1, level: 3, options: one.options as never, moves: one.moves(1), rng: one.ctx().rng });
  };
  // 4 and 5 leave the fewest points on average; 2 and 7 come under 6 more often.
  assert.deepEqual(ask([30, 0], [2, 4, 5, 6, 7], [4, 5], { rounds: 3 }), shut(4, 5), 'there are more rounds to come');
  assert.deepEqual(ask([6, 0], [2, 4, 5, 6, 7], [4, 5]), shut(2, 7));
  assert.deepEqual(ask([0, 0], [2, 4, 5, 6, 7], [4, 5], { shut: 'zero' }), shut(4, 5), 'it cannot win any more');
});

test('each level plays better than the one below', () => {
  const average = (level: 1 | 2 | 3) => {
    let all = 0;
    const games = 400;
    for (let seed = 1; seed <= games; seed++) {
      const one = start<State, Move>(game, { rounds: 1, shut: 'zero' } as never, { seats: 1, seed });
      while (!one.over) one.play(game.bot(one.state, { seat: 0, level, options: one.options as never, moves: one.moves(), rng: one.ctx().rng })!);
      all += one.over.scores![0]!;
    }
    return all / games;
  };
  const [easy, medium, hard] = [average(1), average(2), average(3)];
  assert.ok(easy > medium + 3 && medium > hard, `${easy}, ${medium}, ${hard}`);
});
