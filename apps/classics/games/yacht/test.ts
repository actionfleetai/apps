import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame } from '../../kit/test/harness.ts';
import { rulesOf } from './boxes.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url);

const O = { rules: 'yacht', dice: 5, sheet: 'whole', order: 'free', rolls: 3 } as const;
const points = (o: object, box: string, dice: number[]) => rulesOf({ ...O, ...o } as never).boxes.find((one) => one.id === box)!.score(dice);
const at = (o: Record<string, never> | object = {}, seats = 1) => start<State, Move>(game, o as never, { seats });

test('Yacht: what each box is worth', () => {
  for (const [box, dice, worth] of [
    ['ones', [1, 1, 3, 4, 1], 3], ['sixes', [6, 6, 6, 6, 6], 30], ['sixes', [1, 2, 3, 4, 5], 0],
    ['full', [2, 2, 5, 5, 5], 19], ['full', [5, 5, 5, 5, 5], 0], ['full', [2, 2, 5, 5, 6], 0],
    ['four', [3, 3, 3, 3, 6], 12], ['four', [3, 3, 3, 3, 3], 12], ['four', [3, 3, 3, 1, 6], 0],
    ['low', [5, 4, 3, 2, 1], 30], ['low', [6, 5, 4, 3, 2], 0], ['high', [6, 5, 4, 3, 2], 30],
    ['chance', [1, 2, 6, 6, 5], 20], ['all', [4, 4, 4, 4, 4], 50], ['all', [4, 4, 4, 4, 1], 0],
  ] as const) assert.equal(points({}, box, [...dice]), worth, `${box} ${dice}`);
});

test('Yatzy: pairs, straights and sums', () => {
  for (const [box, dice, worth] of [
    ['pair', [3, 3, 5, 5, 1], 10], ['pairs', [3, 3, 5, 5, 1], 16], ['pairs', [5, 5, 5, 5, 1], 0], ['three', [2, 2, 2, 2, 6], 6], ['four', [2, 2, 2, 2, 6], 8],
    ['low', [1, 2, 3, 4, 5], 15], ['high', [2, 3, 4, 5, 6], 20], ['full', [6, 6, 6, 1, 1], 20], ['full', [6, 6, 6, 6, 6], 0],
  ] as const) assert.equal(points({ rules: 'yatzy' }, box, [...dice]), worth, `${box} ${dice}`);
  assert.equal(rulesOf({ ...O, rules: 'yatzy' }).boxes.length, 15);
});

test('American: fixed points, and the sum of all five', () => {
  for (const [box, dice, worth] of [
    ['three', [2, 2, 2, 5, 6], 17], ['four', [2, 2, 2, 2, 6], 14], ['full', [2, 2, 3, 3, 3], 25],
    ['low', [1, 2, 3, 4, 4], 30], ['low', [1, 2, 3, 5, 6], 0], ['high', [1, 2, 3, 4, 5], 40], ['high', [3, 4, 5, 6, 6], 0],
  ] as const) assert.equal(points({ rules: 'american' }, box, [...dice]), worth, `${box} ${dice}`);
});

test('Six dice: towers, villas and a bonus of 100', () => {
  for (const [box, dice, worth] of [
    ['trio', [1, 1, 2, 2, 6, 6], 18], ['tower', [3, 3, 3, 3, 6, 6], 24], ['villa', [3, 3, 3, 6, 6, 6], 27], ['villa', [6, 6, 6, 6, 6, 6], 0],
    ['whole', [6, 5, 4, 3, 2, 1], 21], ['low', [1, 2, 3, 4, 5, 5], 15], ['full', [6, 6, 6, 5, 5, 5], 28], ['five', [4, 4, 4, 4, 4, 1], 20], ['all', [2, 2, 2, 2, 2, 2], 100],
  ] as const) assert.equal(points({ dice: 6 }, box, [...dice]), worth, `${box} ${dice}`);
  assert.equal(rulesOf({ ...O, dice: 6 }).boxes.length, 20);
  assert.ok(game.check!({ ...O, dice: 6 }));
});

test('three rolls, kept dice stay, and then a box', () => {
  const one = at();
  one.refused({ score: 'ones' });
  one.refused({ keep: 1 });
  one.play({ keep: 0 });
  const [a, , c] = one.state.dice;
  one.play({ keep: 0b101 });
  assert.deepEqual([one.state.dice[0], one.state.dice[2]], [a, c]);
  one.refused({ keep: 31 });
  one.play({ keep: 0 });
  one.refused({ keep: 0 });
  assert.equal(one.moves().length, 12, 'only the boxes are left');
  const sum = one.state.dice.reduce((x, y) => x + y, 0);
  one.play({ score: 'chance' });
  assert.deepEqual([one.state.turns.scores[0], one.state.turns.round, one.state.used], [sum, 2, 0]);
  one.play({ keep: 0 });
  assert.equal(one.refused({ score: 'chance' }), 'That box is filled.');
  one.refused({ score: 'none' });
});

test('four rolls, when the table says so', () => {
  const one = at({ rolls: 4 });
  for (let k = 0; k < 4; k++) one.play({ keep: 0 });
  one.refused({ keep: 0 });
});

test('top to bottom, only the next box is open', () => {
  const one = at({ order: 'down' });
  one.play({ keep: 0 });
  assert.deepEqual(one.moves().filter((move) => 'score' in move), [{ score: 'ones' }]);
  one.refused({ score: 'sixes' });
  one.play({ score: 'ones' }).play({ keep: 0 });
  assert.deepEqual(one.moves().filter((move) => 'score' in move), [{ score: 'twos' }]);
});

/** Fills a box with these dice. */
const fill = (one: ReturnType<typeof at>, box: string, dice: number[]) => {
  one.play({ keep: 0 });
  one.state.dice = dice;
  one.play({ score: box });
};

test('the bonus comes once, with the box that reaches it', () => {
  const one = at({ rules: 'yatzy' });
  fill(one, 'sixes', [6, 6, 6, 6, 1]);
  fill(one, 'fives', [5, 5, 5, 5, 1]);
  fill(one, 'fours', [4, 4, 4, 4, 1]);
  assert.equal(one.state.turns.scores[0], 60);
  fill(one, 'threes', [3, 1, 1, 2, 2]);
  assert.equal(one.state.turns.scores[0], 113);
  fill(one, 'twos', [2, 2, 1, 1, 1]);
  assert.equal(one.state.turns.scores[0], 117);
});

test('stars: a further five of a kind brings 100, and can stand for a straight', () => {
  const one = at({ rules: 'american' });
  const fours = [4, 4, 4, 4, 4];
  fill(one, 'all', fours);
  assert.equal(one.state.turns.scores[0], 50);
  fill(one, 'fours', fours);
  assert.deepEqual([one.state.turns.scores[0], one.state.stars[0]], [170, 1]);
  assert.equal(game.say({ ...one.state, dice: fours }, 0, { score: 'high' }), 'Long straight 40 ★');
  fill(one, 'high', fours);
  assert.deepEqual([one.state.turns.scores[0], one.state.stars[0]], [310, 2]);
  const none = at({ rules: 'american' });
  fill(none, 'all', [1, 2, 3, 4, 5]);
  fill(none, 'fours', fours);
  assert.equal(none.state.turns.scores[0], 20, 'no star once five alike was given up');
});

test('more fives of a kind: first the box of their number, then a lower one, then nothing in the others', () => {
  const one = at({ rules: 'american' });
  const twos = [2, 2, 2, 2, 2];
  const boxes = () => one.moves().flatMap((move) => ('score' in move ? [move.score] : []));
  const rolled = () => {
    one.play({ keep: 0 });
    one.state.dice = [...twos];
  };
  rolled();
  assert.equal(boxes().length, 13, 'the first may go anywhere');
  // Given up for nothing: the same boxes are open after it, but no star comes.
  one.state.dice = [1, 2, 3, 4, 6];
  one.play({ score: 'all' });
  rolled();
  assert.deepEqual(boxes(), ['twos']);
  assert.match(one.refused({ score: 'full' }), /its own number/);
  one.play({ score: 'twos' });
  rolled();
  assert.deepEqual(boxes(), ['three', 'four', 'full', 'low', 'high', 'chance']);
  one.refused({ score: 'ones' });
  one.play({ score: 'low' });
  assert.deepEqual([one.state.turns.scores[0], one.state.stars[0]], [40, 0]);
  for (const box of ['three', 'four', 'full', 'high', 'chance']) fill(one, box, [1, 2, 3, 5, 6]);
  const before = one.state.turns.scores[0]!;
  rolled();
  assert.deepEqual(boxes(), ['ones', 'threes', 'fours', 'fives', 'sixes']);
  one.play({ score: 'ones' });
  assert.equal(one.state.turns.scores[0], before);
});

test('it ends when every sheet is full, and the most points win', () => {
  const one = at({ rules: 'yatzy', sheet: 'upper' }, 2);
  for (const box of ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes']) {
    fill(one, box, [6, 6, 6, 1, 1]);
    assert.equal(one.over, null);
    fill(one, box, [1, 1, 2, 3, 3]);
  }
  assert.deepEqual(one.over, { winners: [0], reason: 'Every box is filled', scores: [20, 10] });
});

test('six players with the same points win together', () => {
  const one = at({ sheet: 'upper' }, 6);
  for (const { id } of rulesOf({ ...O, sheet: 'upper' }).boxes) for (let seat = 0; seat < 6; seat++) fill(one, id, [1, 2, 3, 4, 5]);
  assert.deepEqual(one.over, { winners: [0, 1, 2, 3, 4, 5], reason: 'Every box is filled', scores: Array(6).fill(15) });
});

test('hard is close to the best there is, and each level beats the one below', () => {
  const mean = (options: object, level: 1 | 2 | 3, games: number) => {
    let all = 0;
    for (let seed = 1; seed <= games; seed++) {
      const one = at(options);
      while (!one.over) one.play(game.bot(one.state, { seat: 0, level, options: one.options as never, moves: null, rng: one.ctx().rng })!);
      all += one.state.turns.scores[0]!;
    }
    return all / games;
  };
  const games = FULL ? 300 : 40;
  const [easy, medium, hard] = [mean({ rules: 'american' }, 1, games), mean({ rules: 'american' }, 2, games), mean({ rules: 'american' }, 3, games)];
  // Perfect play has 254 on average.
  assert.ok(hard > (FULL ? 243 : 225), `hard has ${hard}`);
  assert.ok(easy + 15 < medium && medium + 5 < hard, `${easy}, ${medium}, ${hard}`);
});
