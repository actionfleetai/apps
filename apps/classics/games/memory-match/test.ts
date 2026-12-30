import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { copy } from '../../kit/rules/index.ts';
import { game, type Move, type State } from './rules.ts';

// A player who remembers nothing needs about 2000 cards for eight threes.
testGame(game, import.meta.url, { longest: 9000 });

type At = Trial<State, Move>;
/** Places that hold the same picture, one list for each picture still on the table. */
const sets = ({ state }: At): number[][] => {
  const all = new Map<number, number[]>();
  state.faces.forEach((face, at) => state.by[at]! < 0 && all.set(face, [...(all.get(face) ?? []), at]));
  return [...all.values()];
};
const turnAll = (at: At, places: number[]) => places.forEach((one) => at.play({ at: one }));
const hit = (at: At) => turnAll(at, sets(at)[0]!);
const miss = (at: At) => turnAll(at, sets(at).slice(0, at.state.o.match).map((all) => all[0]!));

test('the deal: each picture as often as it must be, and never the same twice', () => {
  for (const [sets_, match] of [[6, 2], [12, 2], [24, 2], [8, 3], [15, 3]] as const) {
    const at = start(game, { sets: sets_, match });
    assert.equal(at.state.faces.length, sets_ * match);
    assert.equal(sets(at).length, sets_);
    assert.ok(sets(at).every((all) => all.length === match));
  }
  assert.notDeepEqual(start(game, {}, { seed: 1 }).state.faces, start(game, {}, { seed: 2 }).state.faces);
  assert.ok(game.check!({ sets: 18, match: 3, again: true, look: 0, move: false }));
});

test('a pair is taken, counts, and gives another turn', () => {
  const at = start(game, {}, { seats: 2 });
  const [a, b] = sets(at)[0]!;
  at.play({ at: a! });
  assert.deepEqual(at.turn, [0], 'the same player turns the second card');
  at.play({ at: b! });
  assert.deepEqual(at.state.won, [1, 0]);
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.moves().length, 22, 'they are off the table');
  at.refused({ at: a! });
});

test('without another turn, a pair passes it on', () => {
  const at = start(game, { again: false }, { seats: 3 });
  hit(at);
  assert.deepEqual(at.turn, [1]);
  miss(at);
  assert.deepEqual(at.turn, [2]);
  miss(at);
  assert.deepEqual(at.turn, [0]);
});

test('after a miss both cards stay up until the next is turned, and may be turned again', () => {
  const at = start(game, {}, { seats: 2 });
  const [a, b, c] = sets(at).map((all) => all[0]!) as [number, number, number];
  turnAll(at, [a, b]);
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.view(1).faces.flatMap((face: number | null, place: number) => (face ? [place] : [])), [a, b].sort((x, y) => x - y));
  at.play({ at: a });
  assert.deepEqual(at.state.open, [a]);
  assert.equal(at.view(1).faces[b], null);
  at.refused({ at: a });
  at.play({ at: c });
  assert.deepEqual(at.turn, [0]);
});

test('threes: three cards every turn, also when the first two differ', () => {
  const at = start(game, { sets: 6, match: 3 }, { seats: 2 });
  const [one, two] = sets(at) as [number[], number[]];
  turnAll(at, [one[0]!, two[0]!]);
  assert.deepEqual(at.turn, [0]);
  at.play({ at: one[1]! });
  assert.deepEqual([at.turn, at.state.won], [[1], [0, 0]]);
  turnAll(at, one);
  assert.deepEqual([at.turn, at.state.won], [[1], [0, 1]]);
});

test('nobody is told what lies face down', () => {
  const at = start(game, { move: true }, { seats: 2 });
  for (let n = 0; n < 40 && !at.over; n++) {
    at.play(n % 9 === 8 ? { at: sets(at).find((all) => all.some((one) => at.moves().some((move) => 'at' in move && move.at === one)))![0]! } : at.ctx().rng.pick(at.moves()));
    const { open, shown, by } = at.state;
    for (const seat of [0, 1, null]) {
      const view = at.view(seat);
      view.faces.forEach((face: number | null, place: number) => assert.equal(face !== null, open.includes(place) || !!shown?.at.includes(place) || by[place]! >= 0));
      for (const name of ['seen', 'slid', 'salt', 'clock', 'o']) assert.ok(!(name in view), `the view has ${name}`);
    }
  }
  assert.ok(at.notes.every(({ data }) => !data || Object.keys(data as object).join() === 'at'), 'nor by what is heard');
});

test('a first look: nobody plays until the cards have turned down', () => {
  const at = start(game, { look: 3 });
  assert.deepEqual(at.turn, []);
  assert.ok(at.view(0).faces.every(Boolean));
  at.wait(2999);
  assert.deepEqual(at.turn, []);
  at.wait(1);
  assert.deepEqual(at.turn, [0]);
  assert.ok(at.view(0).faces.every((face: number | null) => face === null));
});

test('cards that move: two others change places after a miss, never after a pair', () => {
  const at = start(game, { sets: 6, move: true }, { seats: 2 });
  hit(at);
  assert.equal(at.state.swap, null);
  while (sets(at).length > 2) hit(at);
  const before = [...at.state.faces];
  miss(at);
  const [a, b] = at.state.swap!;
  assert.ok(!at.state.shown!.at.includes(a!) && !at.state.shown!.at.includes(b!));
  assert.deepEqual([at.state.faces[a!], at.state.faces[b!]], [before[b!], before[a!]]);
  assert.equal(at.view(0).faces[a!], null);
  hit(at);
  assert.equal(at.state.swap, null);
});

test('most pairs win', () => {
  const at = start(game, { sets: 6 }, { seats: 2 });
  hit(at);
  miss(at);
  while (!at.over) hit(at);
  assert.deepEqual(at.over, { winners: [1], reason: 'All pairs found', scores: [1, 5] });
});

test('the same number: those who have it share the win, and if all do nobody wins', () => {
  const two = start(game, { sets: 6 }, { seats: 2 });
  for (let n = 0; n < 3; n++) hit(two);
  miss(two);
  while (!two.over) hit(two);
  assert.deepEqual(two.over, { winners: [], reason: 'All pairs found', scores: [3, 3] });
  const three = start(game, { sets: 8, again: false }, { seats: 3 });
  while (!three.over) hit(three);
  assert.deepEqual(three.over, { winners: [0, 1], reason: 'All pairs found', scores: [3, 3, 2] });
});

test('alone: the score is the number of turns', () => {
  const at = start(game, { sets: 6 }, { seats: 1 });
  miss(at);
  while (!at.over) hit(at);
  assert.deepEqual(at.over, { winners: [0], reason: '7 turns, everything found', scores: [7] });
});

test('it ends when nothing is found for a very long time', () => {
  for (const seats of [1, 2]) {
    const at = start(game, { sets: 6 }, { seats });
    while (!at.over) miss(at);
    assert.deepEqual([at.over.winners, at.over.reason], [[], 'No match for a long time']);
    assert.equal(at.state.dull, 120);
  }
});

test('computer players remember by level, and nothing they could not have seen', () => {
  const turnsOf = (level: number, options = {}) => {
    let turns = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const at = start(game, options, { seats: 1, seed });
      if (!at.turn.length) at.wait(60_000);
      while (!at.over) at.play({ recall: level });
      turns += at.state.turns[0]!;
    }
    return turns / 25;
  };
  const [easy, medium, hard] = [1, 2, 3].map((level) => turnsOf(level)) as [number, number, number];
  assert.ok(easy > medium * 1.3 && medium > hard * 1.1, `${easy}, ${medium}, ${hard}`);
  // Twelve pairs cannot be found in fewer than about 19 turns without luck: less would be cheating.
  assert.ok(hard > 17 && hard < 23, `hard took ${hard} turns`);
  assert.ok(turnsOf(3, { look: 6 }) < hard, 'a first look helps');
  start(game).refused({ recall: 4 });
});

test('a computer player turns the same card whatever lies where nobody has looked', () => {
  let tried = 0;
  for (const options of [{ match: 2, move: true }, { match: 3, move: false }]) {
    const at = start(game, options, { seats: 2 });
    while (!at.over) {
      const { state } = at;
      const never = state.seen.flatMap((when, place) => (when ? [] : [place]));
      const dealt = at.ctx().rng.shuffle(never.map((place) => state.faces[place]!));
      const other = { ...copy(state), faces: state.faces.map((face, place) => (never.includes(place) ? dealt[never.indexOf(place)]! : face)) };
      for (const level of [1, 2, 3]) {
        const [one, two] = [copy(state), copy(other)].map((table) => {
          game.play(table, state.turn, { recall: level }, start(game).ctx());
          return table.open.at(-1) ?? table.shown!.at.at(-1);
        });
        assert.equal(one, two);
        tried++;
      }
      at.play({ recall: 1 });
    }
  }
  assert.ok(tried > 200);
});

test('without another turn, one player alone simply goes on', () => {
  const at = start(game, { sets: 6, again: false }, { seats: 1 });
  while (!at.over) hit(at);
  assert.deepEqual(at.over, { winners: [0], reason: '6 turns, everything found', scores: [6] });
});

test('six players: the turn goes round, also past who found a pair and then missed', () => {
  const at = start(game, { sets: 24 }, { seats: 6 });
  for (const seat of [0, 1, 2, 3, 4, 5, 0]) {
    assert.deepEqual(at.turn, [seat]);
    hit(at);
    assert.deepEqual(at.turn, [seat]);
    miss(at);
  }
  assert.deepEqual(at.state.won, [2, 1, 1, 1, 1, 1]);
});

test('at a table: a computer player lets everyone look, and a first look can be paused', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { bots: 1, options: { look: 6 } });
  assert.deepEqual([table.view(1).yourTurn, table.view(1).moves], [false, null]);
  table.now += 2000;
  table.must(1, 'pause');
  table.now += 50_000;
  table.must(1, 'resume');
  const from = table.now;
  assert.ok(table.tick());
  assert.equal(table.now - from, 4000);
  assert.ok(table.view(1).yourTurn);
  // Turn until a miss passes the turn on.
  while (table.view(1).yourTurn) table.must(1, 'move', { move: table.view(1).moves![0] });
  const missed = table.now;
  assert.ok(table.tick());
  assert.ok(table.now - missed >= 2000);
  assert.equal(table.send(1, 'undo').ok, false);
});
