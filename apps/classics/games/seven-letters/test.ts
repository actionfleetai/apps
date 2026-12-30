import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { commonness, commonWords, dictionary } from '../../kit/words/index.ts';
import { game, type View } from './rules.ts';

const common = [3, 4, 5, 6, 7, 8, 9, 10].flatMap((length) => commonWords(length, 2));
const fits = (word: string, { middle, ring, shortest }: { middle: string; ring: string; shortest: number }) => word.length >= shortest && word.includes(middle) && [...word].every((letter) => (middle + ring).includes(letter));

testGame(game, import.meta.url, {
  longest: 1500,
  anyMove(view: View, rng) {
    if (rng.chance(1, 60)) return { finish: true };
    if (rng.chance(1, 6)) return rng.pick([{ word: '' }, { word: view.middle }, { word: view.ring }, { word: 'zzzz' }, { word: 5 }, { finish: false }, {}]);
    return { word: rng.pick(common.filter((word) => fits(word, view))) };
  },
});

/** Letters and words that are known: 1 + 1 + 2 + 3 + 9 = 16 points. Bloom is from 8. */
function known(options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, options, { seats });
  Object.assign(at.state, { middle: 't', ring: 'painer', words: ['rate', 'neat', 'paint', 'retain', 'painter'] });
  return at;
}
const find = (at: ReturnType<typeof known>, words: string, seat = 0) => words.split(' ').forEach((word) => at.play({ word }, seat));
const seen = (at: ReturnType<typeof known>, seat: number | null = 0) => at.view(seat) as View;

test('points: one for the shortest, one more for each letter, five more for all the letters', () => {
  const at = known({ goal: 70 });
  find(at, 'rate paint retain painter');
  assert.deepEqual(seen(at).found.map(({ points }) => points), [1, 2, 3, 9]);
  assert.deepEqual([seen(at).total, seen(at).count, seen(at).points], [16, 5, 15]);
  assert.equal(seen(at).found[3]!.all, true);
  assert.deepEqual(at.notes.map(({ kind }) => kind), ['score', 'score', 'score', 'chime']);
  const short = known({ shortest: 3 });
  find(short, 'rate');
  assert.equal(seen(short).points, 2, 'three letters give 1 there');
});

test('a word that does not count is refused, says why and costs nothing', () => {
  const at = known();
  assert.match(at.refused({ word: 'trade' }), /D is not one of the letters/);
  assert.match(at.refused({ word: 'tea' }), /at least 4 letters/);
  assert.match(at.refused({ word: 'pear' }), /middle letter, T/);
  assert.match(at.refused({ word: 'tirpa' }), /not in the word list/);
  find(at, 'RATE');
  assert.match(at.refused({ word: 'rate' }), /found already/);
  for (const junk of [null, 'rate', 7, [], {}, { word: null }, { word: 5 }, { word: '' }, { word: 'ra te' }, { word: ['r', 'a', 't', 'e'] }, { finish: 1 }, { finish: false }]) at.refused(junk as never);
  assert.deepEqual(seen(at).found.map(({ word }) => word), ['rate']);
});

test('letters may be used again and again', () => {
  const at = known();
  find(at, 'tattie attire');
  assert.equal(seen(at).found.length, 2);
});

test('rarer words give one point, and five more with all the letters; or they do not count', () => {
  const at = known();
  find(at, 'tapir pertain');
  assert.deepEqual(seen(at).found.map(({ points, rare, all }) => [points, rare, all]), [[1, true, false], [6, true, true]]);
  const strict = known({ rare: false });
  assert.match(strict.refused({ word: 'tapir' }), /not one of those to find/);
  assert.match(strict.refused({ word: 'tirpa' }), /not in the word list/);
});

test('ranks by share of the points, and the goal is one of them', () => {
  const at = known();
  assert.deepEqual(seen(at).ranks.map(({ name, at: from, goal }) => [name, from, goal]), [['Seed', 0, false], ['Sprout', 2, false], ['Leaf', 4, false], ['Bud', 6, false], ['Bloom', 8, true], ['Garden', 12, false]]);
});

test('it ends when the player says so: won from the goal on', () => {
  const at = known();
  find(at, 'painter');
  assert.equal(at.over, null, 'reaching the goal does not end it');
  at.play({ finish: true });
  assert.deepEqual(at.over, { winners: [0], reason: 'Finished at Bloom', scores: [9] });
  const early = known();
  find(early, 'retain neat');
  early.play({ finish: true });
  assert.deepEqual(early.over, { winners: [], reason: 'Finished at Leaf, short of Bloom', scores: [4] });
});

test('it ends with the last word to find, and rarer ones do not stand in for it', () => {
  const at = known();
  find(at, 'rate neat paint retain tapir');
  assert.equal(at.over, null);
  find(at, 'painter');
  assert.deepEqual(at.over, { winners: [0], reason: 'Every word found', scores: [17] });
  assert.deepEqual(at.turn, []);
});

test('it ends when time is up, won or lost', () => {
  const at = known({ time: 5 });
  find(at, 'painter');
  at.wait(299_000);
  assert.equal(at.over, null);
  at.wait(1000);
  assert.deepEqual(at.over, { winners: [0], reason: 'Time is up, at Bloom', scores: [9] });
  const slow = known({ time: 3 });
  slow.wait(180_000);
  assert.deepEqual(slow.over, { winners: [], reason: 'Time is up, at Seed, short of Bloom', scores: [0] });
});

test('what was missed is told at the end, not before', () => {
  const at = known();
  find(at, 'rate tapir');
  assert.equal(seen(at).words, null);
  assert.ok(!JSON.stringify(seen(at)).includes('retain'));
  at.play({ finish: true });
  assert.deepEqual(seen(at).words!.map(({ word, by }) => [word, by.length]), [['rate', 1], ['neat', 0], ['paint', 0], ['retain', 0], ['painter', 0], ['tapir', 1]]);
});

test('a race: the same letters, and nobody reads what another finds', () => {
  const at = known({}, 3);
  find(at, 'rate neat', 0);
  find(at, 'rate', 1);
  assert.deepEqual(seen(at, 1).each, [{ points: 2, words: 2 }, { points: 1, words: 1 }, { points: 0, words: 0 }]);
  assert.deepEqual(seen(at, 1).found.map(({ word }) => word), ['rate']);
  assert.deepEqual(seen(at, null).found, []);
  assert.ok(![1, 2, null].some((seat) => JSON.stringify(seen(at, seat)).includes('neat')));
  assert.ok(at.notes.every((note) => note.only?.length === 1));
  assert.equal(game.say(at.state, 0, { word: 'neat' }), '');
});

test('a race without a clock: the first to reach the goal wins at once', () => {
  const at = known({}, 2);
  find(at, 'rate neat', 0);
  find(at, 'painter', 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'First to Bloom', scores: [2, 9] });
  assert.deepEqual(seen(at, 0).words![0], { word: 'rate', rare: false, all: false, by: [0] });
});

test('a race that all finish early: the most points win, level ones share it, none win nothing', () => {
  const at = known({}, 2);
  find(at, 'rate neat', 0);
  at.play({ finish: true }, 0);
  assert.deepEqual(at.turn, [1], 'the other plays on');
  find(at, 'retain', 1);
  at.play({ finish: true }, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Everyone has finished: the most points', scores: [2, 3] });
  const level = known({}, 2);
  find(level, 'rate', 0);
  find(level, 'neat', 1);
  for (const seat of [0, 1]) level.play({ finish: true }, seat);
  assert.deepEqual(level.over, { winners: [0, 1], reason: 'Everyone has finished: as many points', scores: [1, 1] });
  const none = known({}, 2);
  for (const seat of [0, 1]) none.play({ finish: true }, seat);
  assert.deepEqual(none.over, { winners: [], reason: 'Nobody found a word', scores: [0, 0] });
});

test('a race with a clock: the goal does not end it, time does', () => {
  const at = known({ time: 5 }, 2);
  find(at, 'painter', 1);
  assert.equal(at.over, null);
  find(at, 'painter rate', 0);
  at.wait(300_000);
  assert.deepEqual(at.over, { winners: [0], reason: 'Time is up: the most points', scores: [10, 9] });
});

test('together: one list, one result, and it ends when all have finished', () => {
  const at = known({ way: 'together' }, 2);
  find(at, 'rate', 0);
  assert.match(at.refused({ word: 'rate' }, 1), /already/);
  assert.equal(game.say(at.state, 1, { word: 'Painter' }), 'painter');
  find(at, 'painter', 1);
  assert.deepEqual(seen(at, 0).found.map(({ word, seat }) => [word, seat]), [['rate', 0], ['painter', 1]]);
  assert.deepEqual(seen(at, 0).each, [{ points: 1, words: 1 }, { points: 9, words: 1 }]);
  at.play({ finish: true }, 0);
  assert.equal(at.over, null);
  find(at, 'neat', 1);
  at.play({ finish: true }, 1);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Finished at Bloom', scores: [11, 11] });
});

test('every set has a word with all its letters and the right number of words, all of them fit', () => {
  for (const words of ['everyday', 'common']) for (const size of ['usual', 'large']) for (const letters of [6, 7]) for (const shortest of [3, 4]) {
    if (words === 'everyday' && size === 'large') continue;
    for (let seed = 1; seed <= 12; seed++) {
      const { state } = start(game, { words, size, letters, shortest }, { seats: 1, seed });
      const set = state.middle + state.ring;
      assert.equal(new Set(set).size, letters);
      assert.ok(!set.includes('s'));
      assert.ok(state.words.some((word) => new Set(word).size === letters), set);
      const [least, most] = size === 'large' ? [45, 110] : [words === 'common' ? 20 : 15, 60];
      assert.ok(state.words.length >= least && state.words.length <= most, `${set}: ${state.words.length}`);
      for (const word of state.words) assert.ok(fits(word, state) && dictionary().isWord(word) && commonness(word) <= (words === 'everyday' ? 1 : 2), word);
      // The list holds every such word, so that none is called rare that is not.
      assert.equal(new Set(state.words).size, common.filter((word) => fits(word, state) && (words === 'common' || commonness(word) === 1)).length);
    }
  }
  assert.match(game.check!({ ...start(game).options, words: 'everyday', size: 'large' } as never)!, /too few/);
});

test('the puzzle of the day is the same for everyone, and the most points are best', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
    const { middle, ring } = table.view(who).game as View;
    assert.equal(table.view(who).may.undo, false);
    assert.ok(table.send(who, 'move', { move: { finish: true } }).ok);
    assert.equal(table.view(who).phase, 'over');
    return middle + ring;
  };
  assert.equal(day(1), day(2));
  assert.equal(game.daily!.best, 'highest');
});

test('the puzzle of the day: finding every word gives the same points in any order, and a fifth of them is enough for the board', () => {
  const day = game.daily!.options!;
  const at = known(day);
  assert.match(at.refused({ word: 'tapir' }), /not one of those to find/);
  find(at, 'painter');
  assert.equal(seen(at).ranks.find(({ goal }) => goal)!.name, 'Leaf');
  find(at, 'neat rate retain paint');
  assert.deepEqual(at.over, { winners: [0], reason: 'Every word found', scores: [seen(at).total] });
});

test('whoever gives up a race sees every word too', () => {
  const table = new TestTable(game).must(1, 'open', { options: {}, seats: 2, bots: 1 });
  assert.equal((table.view(1).game as View).words, null);
  table.must(1, 'resign');
  const { words, count } = table.view(1).game as View;
  assert.equal(words?.length, count);
});

test('in a race everyone has a list of their own, so what others find does not take away a hint', () => {
  const apart = (options: Record<string, Value>, seats: number) => new TestTable(game).must(1, 'open', { options, seats, bots: 1 }).view(1).apart;
  assert.deepEqual([apart({}, 2), apart({ way: 'together' }, 2), apart({}, 1)], [true, false, false]);
});

test('pausing stops the clock', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { options: { time: 3 }, seats: 1 }).ok);
  assert.ok(table.send(1, 'pause').ok);
  table.now += 3_600_000;
  assert.ok(table.send(1, 'resume').ok);
  assert.equal(table.view(1).phase, 'play');
  assert.ok(table.tick());
  assert.match(table.view(1).result!.reason, /Time is up/);
});

test('a computer player finishes once the others only wait and it leads, or shares their list', () => {
  const at = known({ time: 10 }, 2);
  const ask = (seat: number, level: 1 | 2 | 3) => game.bot(at.view(seat), { seat, level, options: at.options as never, moves: null, rng: at.ctx().rng });
  find(at, 'rate', 0);
  at.play({ finish: true }, 0);
  assert.ok('word' in ask(1, 1)!);
  find(at, 'retain', 1);
  assert.deepEqual(ask(1, 1), { finish: true });
  const shared = known({ way: 'together' }, 2);
  shared.play({ finish: true }, 0);
  assert.deepEqual(game.bot(shared.view(1), { seat: 1, level: 3, options: shared.options as never, moves: null, rng: shared.ctx().rng }), { finish: true });
});

test('a hint is always one of the words to find', () => {
  for (const words of ['everyday', 'common']) {
    const at = start(game, { words, letters: 6, shortest: 3 }, { seats: 1 });
    while (!at.over) {
      const move = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!;
      assert.ok('word' in move && at.state.words.includes(move.word));
      at.play(move);
    }
    assert.equal(at.over.reason, 'Every word found');
  }
});

test('a harder computer player has more points in the same time', () => {
  const points = ([1, 2, 3] as const).map((level) => {
    let all = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const at = start(game, { time: 5 }, { seats: 2, seed });
      while (!at.over) {
        const wait = game.pace!(at.state, 1, level);
        if (at.now + wait >= at.wakes) {
          at.wait(at.wakes - at.now);
          break;
        }
        at.wait(wait);
        at.play(game.bot(at.view(1), { seat: 1, level, options: at.options as never, moves: null, rng: at.ctx().rng })!, 1);
        if (at.state.done.includes(1)) break;
      }
      all += seen(at, 1).each[1]!.points;
    }
    return all / 10;
  });
  assert.ok(points[0]! * 1.3 < points[1]! && points[1]! * 1.3 < points[2]!, points.join(', '));
});
