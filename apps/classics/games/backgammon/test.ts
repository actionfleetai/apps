import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { mayDouble, OFF, pips, spotOf, type Move, type State } from './board.ts';
import { answer, offers, shots } from './mind.ts';
import { playsOf, reach, sideOf } from './position.ts';
import { game } from './rules.ts';
import { whyNot } from './words.ts';

testGame(game, import.meta.url, { longest: 9000 });

type At = Trial<State, Move>;
/** `[[19, 5], [12, 1]]`: five checkers on step 19, one on step 12. The rest are off. */
type Lay = [number, number][];
const laid = (lay: Lay): number[] => {
  const steps = lay.flatMap(([step, count]) => Array<number>(count).fill(step));
  return [...steps, ...Array<number>(15 - steps.length).fill(OFF)];
};
/** Seat 0 is to play these dice in this position. */
function set(at: At, mine: Lay, theirs: Lay, dice: number[]): At {
  Object.assign(at.state, { steps: [laid(mine), laid(theirs)], turn: 0, by: 0, rolling: !dice.length, faces: dice.length ? dice : [1, 2], left: dice[0] === dice[1] ? [...dice, ...dice] : [...dice] });
  return at;
}
const ways = (at: At): string[] => at.moves().map((move) => `${at.state.steps[at.turn[0]!]![move.piece!]}+${move.by}`).sort();
const go = (at: At, from: number, by: number): At => at.play(at.moves().find((move) => at.state.steps[at.turn[0]!]![move.piece!] === from && move.by === by)!);
const FAR: Lay = [[19, 2]];

test('the start: 167 to go, and the higher die begins with both', () => {
  const at = start(game);
  assert.deepEqual([0, 1].map((seat) => pips(at.state, seat)), [167, 167]);
  const begins = new Set<number>();
  for (let seed = 1; seed < 40; seed++) {
    const { state } = start(game, {}, { seed });
    assert.notEqual(state.faces[0], state.faces[1]);
    assert.equal(state.turn, state.faces[0]! > state.faces[1]! ? 0 : 1);
    assert.equal(state.rolling, false);
    begins.add(state.turn);
  }
  assert.equal(begins.size, 2);
  assert.deepEqual([0, 1].map((seat) => pips(start(game, { start: 'nack' }).state, seat)), [194, 194]);
  assert.equal(pips(start(game, { start: 'hyper' }).state, 0), 69);
});

test('the turn ends by itself after both dice, and a double is four moves', () => {
  const at = set(start(game), [[1, 2], [12, 5]], FAR, [2, 1]);
  go(at, 12, 2);
  assert.deepEqual(at.turn, [0]);
  go(at, 14, 1);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.rolling, true);
  assert.deepEqual(at.moves(), [{ roll: true }]);
  set(at, [[12, 5]], FAR, [1, 1]);
  for (let n = 0; n < 4; n++) {
    assert.deepEqual(at.turn, [0]);
    at.play(at.moves()[0]!);
  }
  assert.deepEqual(at.turn, [1]);
});

test('two hold a point, one alone is hit and goes to the bar', () => {
  // Their steps 23 and 22 are my 2 and 3.
  const at = set(start(game), [[1, 1], [19, 2]], [[23, 2], [22, 1], [1, 1]], [2, 1]);
  assert.ok(!ways(at).includes('1+1'));
  assert.ok(at.refused({ piece: 0, by: 1, to: 2 }));
  go(at, 1, 2);
  assert.ok(at.state.steps[1]!.includes(0));
  assert.deepEqual(at.notes.filter(({ kind }) => kind === 'capture').at(-1)!.data, { from: 'p2', to: 'bar-1' });
});

test('from the bar first', () => {
  const at = set(start(game), [[0, 1], [12, 3]], [[19, 2], [20, 2]], [3, 6]);
  assert.deepEqual(ways(at), ['0+3']);
  go(at, 0, 3);
  assert.ok(ways(at).includes('12+6'));
});

test('nothing can be played: the turn passes, or waits for a tap', () => {
  const shut: Lay = [19, 20, 21, 22, 23, 24].map((step) => [step, 2]);
  const at = set(start(game), [[0, 1], [12, 3]], shut, []);
  at.play({ roll: true });
  assert.deepEqual(at.turn, [1]);
  assert.ok(at.notes.some(({ kind }) => kind === 'pass'));
  const slow = set(start(game, { auto: 'none' }), [[0, 1], [12, 3]], shut, []);
  slow.play({ roll: true });
  assert.deepEqual(slow.moves(), [{ pass: true }]);
  slow.play({ pass: true });
  assert.deepEqual(slow.turn, [1]);
});

test('both dice must be played if there is a way', () => {
  const at = set(start(game), [[10, 1], [18, 1]], [[8, 2], [2, 2], [1, 2]], [6, 1]);
  // 10+6=16, 18+1=19, 10+1=11 then 11+6=17 (their 8) is held; 18+6=24 (their 1) is held.
  assert.deepEqual(ways(at), ['10+6', '18+1']);
  // 10+1 leaves the 6 without a move.
  assert.equal(reach(sideOf([11, 18]), sideOf(at.state.steps[1]!), [6]), 0);
});

test('if only one can be played, the larger', () => {
  // One checker: 5 or 3, and then 8 on is held either way.
  const at = set(start(game), [[5, 1]], [[12, 2]], [5, 3]);
  assert.deepEqual(ways(at), ['5+5']);
  // The larger is held at once: then the smaller.
  set(at, [[5, 1]], [[12, 2], [15, 2]], [5, 3]);
  assert.deepEqual(ways(at), ['5+3']);
});

test('three of a double are played when the fourth is held', () => {
  const at = set(start(game), [[1, 1]], [[16, 2]], [2, 2]);
  for (let n = 0; n < 3; n++) at.play(at.moves()[0]!);
  assert.equal(at.state.steps[0]![0], 7);
  assert.deepEqual(at.turn, [1]);
});

test('bearing off: only when all are home, exactly, or from the last point', () => {
  const at = set(start(game), [[18, 1], [24, 2]], FAR, [1, 2]);
  assert.ok(!ways(at).includes('24+1'), 'one is still outside');
  set(at, [[21, 1], [23, 2]], FAR, [6, 3]);
  // 6 takes the last one, from 21; 3 only moves it.
  assert.deepEqual(ways(at), ['21+3', '21+6']);
  set(at, [[20, 1], [24, 2]], FAR, [5, 1]);
  assert.ok(ways(at).includes('20+5') && ways(at).includes('24+1'));
  // Hit while bearing off: nothing goes off until it is home again.
  set(at, [[0, 1], [24, 3]], FAR, [1, 4]);
  assert.ok(ways(at).every((way) => way.startsWith('0+')));
});

test('the last checker may go off with either die: the game is over then', () => {
  const at = set(start(game), [[20, 1]], FAR, [5, 1]);
  assert.deepEqual(ways(at), ['20+1', '20+5']);
  assert.deepEqual(go(at, 20, 5).over?.winners, [0]);
  // With two left there is more to play, so both dice count.
  assert.deepEqual(ways(set(start(game), [[23, 1], [24, 1]], FAR, [2, 1])), ['23+1', '23+2', '24+1']);
  assert.deepEqual(ways(set(start(game), [[18, 1], [24, 1]], FAR, [6, 1])), ['18+1', '18+6']);
});

const lastOff = (options: Record<string, number | boolean>, theirs: Lay, cube = 1): At => {
  const at = set(start(game, options), [[24, 1]], theirs, [6, 5]);
  at.state.x.cube = cube;
  return at.play(at.moves()[0]!);
};
test('a game, a gammon and a backgammon', () => {
  assert.deepEqual(lastOff({}, [[20, 5]]).over, { winners: [0], reason: 'All checkers borne off', scores: [1, 0] });
  assert.deepEqual(lastOff({}, [[20, 15]]).over, { winners: [0], reason: 'Won with a gammon', scores: [2, 0] });
  assert.deepEqual(lastOff({}, [[20, 14], [6, 1]]).over, { winners: [0], reason: 'Won with a backgammon', scores: [3, 0] });
  assert.deepEqual(lastOff({}, [[20, 14], [0, 1]]).over?.scores, [3, 0]);
  assert.deepEqual(lastOff({}, [[20, 14], [7, 1]]).over?.scores, [2, 0]);
});

test('Jacoby: a gammon counts once the cube has been turned', () => {
  assert.deepEqual(lastOff({ cube: true, jacoby: true }, [[20, 15]]).over?.scores, [1, 0]);
  assert.deepEqual(lastOff({ cube: true, jacoby: true }, [[20, 15]], 2).over?.scores, [4, 0]);
  const { options } = start(game);
  assert.ok(game.check!({ ...options, jacoby: true } as never));
  assert.ok(game.check!({ ...options, cube: true, jacoby: true, points: 3 } as never), 'a match counts every gammon');
  assert.equal(game.check!({ ...options, cube: true, jacoby: true } as never), null);
});

test('the cube: offered before the roll, taken, and then the taker’s', () => {
  const at = set(start(game, { cube: true, points: 7 }), [[12, 5]], FAR, []);
  assert.deepEqual(at.moves(), [{ roll: true }, { double: true }]);
  at.play({ double: true });
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.moves(), [{ take: true }, { drop: true }]);
  at.refused({ roll: true });
  at.play({ take: true });
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual([at.state.x.cube, at.state.x.owner], [2, 1]);
  assert.deepEqual(at.moves(), [{ roll: true }], 'it is the other side’s to turn now');
  at.refused({ double: true });
  Object.assign(at.state, { turn: 1 });
  at.play({ double: true }).play({ take: true });
  assert.deepEqual([at.state.x.cube, at.state.x.owner], [4, 0]);
});

test('a double refused loses the game at what it stood at, and the next one starts', () => {
  const at = set(start(game, { cube: true, points: 3 }), [[12, 5]], FAR, []);
  at.play({ double: true }).play({ drop: true });
  assert.deepEqual(at.state.x.score, [1, 0]);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves(), [{ next: true }]);
  at.refused({ roll: true });
  at.play({ next: true });
  assert.deepEqual([pips(at.state, 0), at.state.x.cube, at.state.x.owner, at.state.x.end], [167, 1, -1, null]);
  assert.deepEqual(at.state.x.score, [1, 0]);
  const one = set(start(game, { cube: true }), [[12, 5]], FAR, []).play({ double: true }).play({ drop: true });
  assert.deepEqual(one.over, { winners: [0], reason: 'The double was refused', scores: [1, 0] });
});

test('Crawford: one game without the cube, then it is back', () => {
  const at = lastOff({ cube: true, points: 3 }, [[20, 15]]);
  assert.deepEqual(at.state.x.score, [2, 0]);
  at.play({ next: true });
  assert.equal(at.state.x.crawford, 'now');
  Object.assign(at.state, { turn: 1, rolling: true });
  assert.ok(!mayDouble(at.state));
  at.refused({ double: true });
  // The one behind wins that game.
  at.state.steps = [laid([[19, 5]]), laid([[24, 1]])];
  Object.assign(at.state, { rolling: false, left: [6, 5], faces: [6, 5] });
  at.play(at.moves()[0]!).play({ next: true });
  assert.equal(at.state.x.crawford, 'past');
  assert.deepEqual(at.state.x.score, [2, 1]);
  Object.assign(at.state, { turn: 1, rolling: true });
  assert.ok(mayDouble(at.state));
  Object.assign(at.state, { turn: 0 });
  assert.ok(!mayDouble(at.state), 'one point short, a double has nothing to give');
  const without = lastOff({ cube: true, points: 3, crawford: false }, [[20, 15]]).play({ next: true });
  assert.equal(without.state.x.crawford, 'later');
});

test('rolls by itself, unless there is a double to offer', () => {
  const at = set(start(game, { roll: true }), [[1, 2], [12, 5]], [[1, 2]], [2, 1]);
  const { rolls } = at.state;
  go(at, 12, 2);
  go(at, 12, 1);
  assert.equal(at.state.rolls, rolls + 1);
  assert.equal(at.state.rolling, false);
  const cube = set(start(game, { roll: true, cube: true }), [[1, 2], [12, 5]], [[1, 2]], [2, 1]);
  go(cube, 12, 2);
  go(cube, 12, 1);
  assert.equal(cube.state.rolling, true);
  cube.play({ double: true }).play({ take: true });
  assert.equal(cube.state.rolling, false, 'nothing left to choose, so the dice roll');
});

test('it stops after 4000 moves', () => {
  const at = set(start(game), [[12, 5]], [[1, 5]], [2, 1]);
  at.state.count = 3999;
  at.play(at.moves()[0]!);
  assert.deepEqual(at.over, { winners: [0], reason: 'Furthest after 4000 moves', scores: [1, 0] });
});

test('moves in the usual notation', () => {
  const at = set(start(game), [[1, 1], [0, 1], [24, 1]], [[21, 1]], [4, 1]);
  const said = (from: number, by: number) => game.say(at.state, 0, { piece: at.state.steps[0]!.indexOf(from), by, to: Math.min(OFF, from + by) });
  assert.deepEqual([said(0, 4), said(1, 4), said(24, 1)], ['bar/21*', '24/20', '1/off']);
});

test('the computer player: shots, opening moves, and the cube', () => {
  const none = sideOf([]);
  assert.equal(none[OFF], 0);
  // A checker six away is hit by 17 of 36 rolls, seven away by 6, one away by 11.
  const alone = sideOf([10]);
  assert.deepEqual([1, 6, 7].map((n) => shots(alone, sideOf([25 - 10 - n]), 10)), [11, 17, 6]);
  // 3-1 makes the five point: every book says so.
  const at = start(game);
  Object.assign(at.state, { turn: 0, by: 0, rolling: false, faces: [3, 1], left: [3, 1] });
  while (at.turn[0] === 0) at.play(game.bot(at.state, { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
  assert.equal(at.state.steps[0]!.filter((step) => step === 20).length, 2);
  // Far ahead it doubles, and the other side gives up; level it does not, and would take.
  const race = set(start(game, { cube: true }), [[20, 10]], [[10, 5], [20, 5]], []).state;
  assert.ok(offers(race, 3) && !answer(race, 1, 3));
  const level = set(start(game, { cube: true }), [[12, 5], [19, 10]], [[12, 5], [19, 10]], []).state;
  assert.ok(!offers(level, 3) && answer(level, 1, 3));
  // On the bar against three points held at home: played out 1500 times it is worth 730 of 1000 to the other side, and 640 is the most to take.
  const barred = set(start(game, { cube: true }), [[5, 1], [8, 1], [12, 2], [17, 2], [19, 2], [20, 3], [21, 1], [22, 3]], [[0, 1], [12, 4], [18, 3], [19, 6], [22, 1]], []).state;
  assert.ok(!answer(barred, 1, 3));
});

test('every play uses as many dice as any can', () => {
  const at = start(game, {}, { seed: 9 });
  for (let n = 0; n < 200 && !at.over; n++) {
    if (!at.state.rolling) {
      const [mine, theirs] = [at.turn[0]!, 1 - at.turn[0]!].map((seat) => sideOf(at.state.steps[seat]!)) as [number[], number[]];
      const plays = playsOf(mine, theirs, at.state.left);
      assert.ok(plays.every(({ hops }) => hops.length === reach(mine, theirs, at.state.left)));
      const first = new Set(at.moves().map((move) => `${at.state.steps[at.turn[0]!]![move.piece!]}+${move.by}`));
      assert.ok(plays.every(({ hops }) => first.has(`${hops[0]!.from}+${hops[0]!.by}`)));
    }
    at.play(at.ctx().rng.pick(at.moves()));
  }
});

test('a tap that does nothing is explained, and one that does something never is', () => {
  const says = (at: At, step: number, picked: number | null = null) => whyNot(at.state, spotOf(at.state.turn, step), picked === null ? null : spotOf(at.state.turn, picked));
  const at = set(start(game), [[1, 2], [12, 5], [19, 5]], [[1, 2], [19, 5]], [5, 4]);
  assert.match(says(at, 1)!, /^Play so|^This one/);
  assert.match(says(at, 6, 1)!, /hold that point/);
  assert.match(says(at, 1 + 9, 1)!, /9 steps away/);
  assert.match(says(at, 11, 12)!, /other way/);
  assert.match(says(at, 24)!, /light/);
  assert.match(says(at, OFF, 19)!, /home/);
  assert.equal(says(at, 9), null);
  set(at, [[0, 1], [12, 5]], [[1, 2]], [5, 4]);
  assert.match(says(at, 12)!, /bar/);
  set(at, [[12, 5]], FAR, []);
  assert.match(says(at, 12)!, /Roll/);
  // Over whole games: whatever cannot be moved has a reason, whatever it is.
  for (let seed = 1; seed <= 6; seed++) {
    const long = start(game, {}, { seed });
    for (let n = 0; n < 300 && !long.over; n++) {
      const moves = long.moves();
      const { steps, turn, rolling } = long.state;
      const free = new Set(moves.map((move) => (move.piece === undefined ? -1 : steps[turn]![move.piece]!)));
      if (!rolling) for (const step of steps[turn]!) if (step < OFF && !free.has(step)) assert.ok(says(long, step), `${step} with ${long.state.left}`);
      long.play(moves[(n * 7 + seed) % moves.length]!);
    }
  }
});
