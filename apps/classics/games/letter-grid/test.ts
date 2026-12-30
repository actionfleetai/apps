import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { commonness, dictionary } from '../../kit/words/index.ts';
import { neighbours, trace } from './path.ts';
import { game, wordsOf, type State, type View } from './rules.ts';

testGame(game, import.meta.url, {
  longest: 1500,
  anyMove(view: View, rng, seat) {
    if (!view.begun[seat]) return rng.chance(1, 8) ? { word: 'tree' } : { start: true };
    if (rng.chance(1, 40)) return { done: true };
    if (rng.chance(1, 4)) return rng.pick([{ word: 'zzz' }, { word: '' }, { word: 5 }, {}, { start: true }, { word: 'a b' }]);
    const words = [...wordsOf(view.grid!, view.gold, 4).keys()];
    return { word: rng.pick(words) };
  },
});

const GRID = 'c a t s  r e n o  i qu l d  t e m p'.split(/\s+/);
/** A game on a known grid, everyone under way. */
function on(options: Record<string, Value> = {}, { seats = 2, grid = GRID, gold = [] as number[] } = {}) {
  const at = start<State, any>(game, { size: Math.sqrt(grid.length), ...options }, { seats });
  Object.assign(at.state, { grid, gold });
  for (let seat = 0; seat < seats; seat++) if (!at.state.begun[seat]) at.play({ start: true }, seat);
  return at;
}
const find = (at: ReturnType<typeof on>, words: string, seat = 0) => words.split(' ').forEach((word) => at.play({ word }, seat));
const finish = (at: ReturnType<typeof on>) => at.turn.forEach((seat) => at.play({ done: true }, seat));

test('neighbours: across, down and corner to corner, not round the edge', () => {
  assert.deepEqual(neighbours(4)[0], [1, 4, 5]);
  assert.deepEqual(neighbours(4)[3], [2, 6, 7]);
  assert.equal(neighbours(4)[5]!.length, 8);
  assert.deepEqual(neighbours(5)[24], [18, 19, 23]);
});

test('a word goes from neighbour to neighbour, each cell once', () => {
  const at = on();
  find(at, 'cat cats ten care');
  assert.match(at.refused({ word: 'tenet' }, 0), /cannot be joined/, 'the first T and E would be used twice');
  assert.match(at.refused({ word: 'cost' }, 0), /cannot be joined/);
  assert.match(at.refused({ word: 'act' }, 0), /cannot be joined/, 'C is in the corner: A, C, T do not follow each other');
  assert.deepEqual(at.state.words[0]!.map((one) => one.word), ['cat', 'cats', 'ten', 'care']);
});

test('refused: too short, unknown, twice, and what is no word at all', () => {
  const at = on();
  find(at, 'cat');
  assert.match(at.refused({ word: 'at' }, 0), /3 letters or more/);
  assert.match(at.refused({ word: 'cae' }, 0), /not in the word list/);
  assert.match(at.refused({ word: 'CAT' }, 0), /already/);
  for (const word of [null, 5, '', ['cat'], 'c t', 'x'.repeat(200)]) at.refused({ word }, 0);
  for (const move of [null, 'cat', {}, { start: false }, { done: 1 }, { start: true }]) at.refused(move, 0);
  assert.equal(at.state.words[0]!.length, 1);
});

test('four letters at least, where that is the rule', () => {
  const at = on({ shortest: 4 });
  assert.match(at.refused({ word: 'cat' }, 0), /4 letters or more/);
  find(at, 'cats');
});

test('Qu is one tile and two letters', () => {
  const grid = 'qu i t  e e n  k c s'.split(/\s+/);
  assert.deepEqual(trace(grid, 3, 'quit'), [0, 1, 2]);
  assert.equal(trace(grid, 3, 'qit'), null);
  assert.deepEqual(trace(grid, 3, 'q', { begun: true }), [0]);
  assert.equal(trace(grid, 3, 'q'), null);
  const words = wordsOf(grid, [], 3);
  assert.equal(words.get('quit'), 1);
  assert.equal(words.get('queen'), 2, 'counted as five letters');
  assert.equal(words.get('quick'), undefined, 'I and C do not touch');
});

test('points by length', () => {
  const grid = 'r e l a  n o i t  s h i p  a b c d'.split(/\s+/);
  const words = wordsOf(grid, [], 3);
  for (const [word, points] of words) assert.equal(points, [0, 0, 0, 1, 1, 2, 3, 5, 11][Math.min(8, word.length)], word);
  assert.equal(words.get('ship'), 1);
});

test('the words of a grid are all that can be joined, and no others', () => {
  const words = [...wordsOf(GRID, [], 3).keys()];
  assert.equal(new Set(words).size, words.length);
  for (const word of words) assert.ok(dictionary().isWord(word) && trace(GRID, 4, word), word);
  // The slow way round: ask of every common word whether it lies there.
  for (const word of ['cat', 'cats', 'rent', 'tend', 'temp', 'lemon', 'care', 'quiet', 'clean', 'sent']) assert.equal(words.includes(word), trace(GRID, 4, word) !== null, word);
});

test('a word that two found counts for neither, in the end', () => {
  const at = on({}, { seats: 3 });
  find(at, 'cat cats ten', 0);
  find(at, 'cat care', 1);
  find(at, 'cat', 2);
  finish(at);
  assert.deepEqual(at.over, { winners: [0], reason: 'Most points', scores: [2, 1, 0] });
  const { end } = at.view(1) as View;
  const cat = end!.lists[1]!.find((one) => one.word === 'cat')!;
  assert.deepEqual([cat.also, cat.struck], [[0, 2], true]);
  assert.equal(end!.lists[1]!.at(-1), end!.lists[1]!.find((one) => one.struck), 'struck words come last');
});

test('kind: every word counts', () => {
  const at = on({ shared: true });
  find(at, 'cat cats', 0);
  find(at, 'cat', 1);
  finish(at);
  assert.deepEqual(at.over?.scores, [2, 1]);
  assert.ok((at.view(0) as View).end!.lists.flat().every((one) => !one.struck));
});

test('gold: double through one, three times through two, by the best way there is', () => {
  const at = on({ gold: true }, { gold: [0, 2] });
  find(at, 'cat care ten');
  assert.deepEqual(at.state.words[0]!.map((one) => one.points), [3, 2, 2]);
  const grid = 'c a t  a x x  x x x'.split(/\s+/);
  assert.equal(wordsOf(grid, [], 3).get('cat'), 1);
  const two = 't a t  a c a  x a t'.split(/\s+/);
  assert.equal(wordsOf(two, [8], 3).get('cat'), 2, 'one way to it ends on gold');
  assert.equal(trace(two, 3, 'cat', { gold: [8] })!.at(-1), 8, 'and that way is shown');
  const drawn = start<State, any>(game, { gold: true, size: 5 }, { seed: 3 });
  assert.equal(drawn.state.gold.length, 3);
});

test('all level, or nothing that counts: a draw. Some level: they share it', () => {
  const level = on();
  find(level, 'cat', 0);
  find(level, 'ten', 1);
  finish(level);
  assert.deepEqual(level.over, { winners: [], reason: 'Level on points', scores: [1, 1] });
  const none = on();
  find(none, 'cat', 0);
  find(none, 'cat', 1);
  finish(none);
  assert.deepEqual(none.over, { winners: [], reason: 'Nobody has a word that counts', scores: [0, 0] });
  const two = on({}, { seats: 3 });
  find(two, 'cat', 0);
  find(two, 'ten', 2);
  finish(two);
  assert.deepEqual(two.over?.winners, [0, 2]);
});

test('alone: the goal is met, or not', () => {
  const at = on({}, { seats: 1 });
  at.state.goal = 2;
  find(at, 'cat');
  finish(at);
  assert.deepEqual(at.over, { winners: [], reason: '1 point, and the goal was 2', scores: [1] });
  const won = on({}, { seats: 1 });
  won.state.goal = 2;
  find(won, 'cat ten');
  finish(won);
  assert.deepEqual(won.over?.winners, [0]);
});

test('the grid is face down until you start, and nobody plays before', () => {
  const at = start<State, any>(game, {}, { seats: 2 });
  assert.equal((at.view(0) as View).grid, null);
  assert.match(at.refused({ word: 'cat' }, 0), /Start/);
  assert.match(at.refused({ done: true }, 0), /Start/);
  at.play({ start: true }, 0);
  assert.ok((at.view(0) as View).grid);
  assert.equal((at.view(1) as View).grid, null);
  assert.equal((at.view(null) as View).grid, null, 'someone watching could tell');
  at.play({ start: true }, 1);
  assert.ok((at.view(null) as View).grid);
  assert.ok((start(game, { time: 0 }).view(0) as View).grid, 'without a time there is nothing to wait for');
});

test('time runs for each from their own start', () => {
  const at = start<State, any>(game, { time: 60 }, { seats: 3 });
  /** The timer goes off as it is due: a late one would mean a pause. */
  const wait = (ms: number) => {
    const until = at.now + ms;
    while (at.wakes && at.wakes <= until) at.wait(at.wakes - at.now);
    return at.wait(until - at.now);
  };
  at.play({ start: true }, 0);
  wait(20_000).play({ start: true }, 1);
  for (const [seat, left] of [40_000, 60_000].entries()) assert.equal(at.wakes + (at.view(seat) as View).after - at.now, left);
  wait(40_000);
  assert.deepEqual(at.state.done, [true, false, false]);
  assert.deepEqual(at.turn, [1, 2]);
  wait(19_999);
  assert.equal(at.state.done[1], false);
  wait(1);
  assert.equal(at.state.done[1], true);
  // The last one starts long after the others are done.
  wait(500_000).play({ start: true }, 2);
  wait(59_999);
  assert.equal(at.over, null);
  wait(1);
  assert.ok(at.over);
});

test('a pause takes no time from anyone', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, bots: 1, options: { time: 60 } }).must(1, 'move', { move: { start: true } });
  while (!table.view(1).game.begun[1]) table.tick();
  const { wakes, game: { after } } = table.view(1);
  assert.ok(after === 0 && wakes > table.now);
  table.must(1, 'pause');
  table.now += 600_000;
  table.must(1, 'resume');
  assert.equal(table.view(1).wakes, wakes + 600_000);
  while (!table.view(1).game.done[0]) table.tick();
  assert.equal(table.now, wakes + 600_000);
  while (table.view(1).phase !== 'over') table.tick();
  assert.ok(table.now - wakes - 600_000 < 700_000);
});

test('a pause before you start gives you no more time, nor the next player on one device', () => {
  /** How long the seat that starts now has, and how long the page says it has. */
  const given = (table: TestTable, seat: number) => {
    table.must(1, 'move', { move: { start: true } });
    const from = table.now;
    const { wakes, game: { after } } = table.view(1);
    while (!table.view(1).game.done[seat]) assert.ok(table.tick());
    return [table.now - from, wakes + after - from];
  };
  const rest = (table: TestTable) => {
    table.must(1, 'pause');
    table.now += 600_000;
    return table.must(1, 'resume');
  };
  // The computer player starts first, and the pause comes before you do.
  const table = new TestTable(game).must(1, 'open', { seats: 2, bots: 1, options: { time: 60 } });
  while (!table.view(1).game.begun[1]) table.tick();
  assert.deepEqual(given(rest(table), 0), [60_000, 60_000]);
  assert.ok(table.view(1).game.counts[1] >= 2, 'the computer player had its time too');

  const same = new TestTable(game).must(1, 'open', { seats: 2, same: true, options: { time: 60 } }).must(1, 'move', { move: { start: true } });
  rest(same).must(1, 'move', { move: { done: true } });
  same.now += 5000;
  assert.deepEqual(given(same, 1), [60_000, 60_000]);
});

test('one device: the players take turns, each with the whole time', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 2, same: true, options: { time: 60 } });
  assert.equal(table.view(1).seat, 0);
  table.must(1, 'move', { move: { start: true } });
  const from = table.now;
  while (!table.view(1).game.done[0]) table.tick();
  assert.equal(table.now - from, 60_000);
  const view = table.view(1);
  assert.deepEqual([view.seat, view.phase, view.game.grid], [1, 'play', null]);
  table.must(1, 'move', { move: { start: true } });
  table.tick();
  assert.equal(table.view(1).phase, 'over');
});

test('others see how many words you have, never which', () => {
  const at = on();
  find(at, 'cat cats', 0);
  for (const seat of [1, null]) assert.ok(!/cat|"points"/.test(JSON.stringify(at.view(seat))));
  assert.deepEqual((at.view(1) as View).counts, [2, 0]);
  assert.ok(at.notes.filter((note) => note.kind === 'score').every((note) => note.only?.join() === '0'));
  assert.equal(game.say(at.state, 0, { word: 'cat' }), '');
});

test('having found every word, you have finished', () => {
  const grid = 'c a t  z z z  z z z'.split(/\s+/);
  const at = on({}, { grid: [...'catzzzzzzzzzzzzz'] });
  find(at, [...wordsOf(at.state.grid, [], 3).keys()].join(' '), 0);
  assert.deepEqual(at.state.done, [true, false]);
  assert.equal(grid.length, 9);
});

test('at the end the best words that nobody found are shown, and where they lie', () => {
  const at = on();
  find(at, 'cat ten');
  finish(at);
  const { end } = at.view(null) as View;
  assert.equal(end!.all, wordsOf(GRID, [], 3).size);
  assert.ok(end!.missed.length >= 10);
  assert.ok(end!.missed.every((one) => !['cat', 'ten'].includes(one.word) && one.path.map((cell) => GRID[cell]).join('') === one.word));
});

test('a missed word is always a common one, so fit for children, and there are enough of them', () => {
  for (const size of [4, 5, 6]) for (const shortest of [3, 4]) for (let seed = 1; seed <= 40; seed++) {
    const at = start<State, any>(game, { size, shortest, time: 0 }, { seats: 1, seed });
    at.play({ done: true }, 0);
    const { missed } = (at.view(0) as View).end!;
    assert.deepEqual(missed.filter((one) => !commonness(one.word)), [], at.state.grid.join(' '));
    assert.ok(missed.length >= 15, `${at.state.grid.join(' ')}: ${missed.length}`);
  }
});

test('every grid has many words that everyone knows', () => {
  for (const [size, shortest, least] of [[4, 3, 45], [4, 4, 22], [5, 4, 55], [6, 4, 100]] as const) {
    for (let seed = 1; seed <= 12; seed++) {
      const { state } = start<State, any>(game, { size, shortest }, { seed });
      const known = [...wordsOf(state.grid, [], shortest).keys()].filter((word) => [1, 2].includes(commonness(word)));
      assert.equal(state.grid.length, size * size);
      assert.ok(known.length >= least, `${state.grid.join(' ')}: ${known.length}`);
    }
  }
});

test('a harder computer player finds more, and waits for nobody', () => {
  const scores = [1, 2, 3].map((level) => {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const table = new TestTable(game).must(1, 'open', { seats: 2, bots: level }).must(1, 'move', { move: { start: true } });
      const from = table.now;
      while (table.view(1).phase === 'play') table.tick();
      assert.ok(table.now - from < 183_000);
      sum += table.view(1).result!.scores![1]!;
    }
    return sum / 4;
  });
  assert.ok(scores[0]! > 3 && scores[1]! > scores[0]! + 3 && scores[2]! > scores[1]! + 5, scores.join(', '));
  const table = new TestTable(game).must(1, 'open', { seats: 2, bots: 2 }).must(1, 'move', { move: { start: true } });
  table.tick();
  table.must(1, 'move', { move: { done: true } });
  const from = table.now;
  while (table.view(1).phase === 'play') table.tick();
  assert.ok(table.now - from < 20_000, 'it does not use up its time once you have finished');
});

test('the puzzle of the day is one grid for everyone', () => {
  const grids = [1, 2].map((who) => new TestTable(game).must(who, 'open', { day: '2026-12-25' }).must(who, 'move', { move: { start: true } }).view(who).game.grid);
  assert.deepEqual(grids[0], grids[1]);
});
