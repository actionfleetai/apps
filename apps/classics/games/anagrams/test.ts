import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { answerWords, commonness, shortDictionary, wordsFrom } from '../../kit/words/index.ts';
import { fitWords, TYPE } from './paper.ts';
import { add, EMPTY, pressesButton, takeOut, tileFor, tilesOf, type Row } from './row.ts';
import { game, JUMBLES, type Move, type View } from './rules.ts';

/** Words the letters on a player's table make. */
const makes = ({ board }: View): string[] => (board.letters ? wordsFrom(board.letters, shortDictionary(), board.shortest) : []);

testGame(game, import.meta.url, {
  longest: 700,
  anyMove(view: View, rng): Move {
    if (rng.chance(1, 8)) return rng.pick([{ word: 'qqqqq' }, { word: '' }, { word: 5 }, {}, { help: false }, { word: 'toolongbyfar' }] as unknown as Move[]);
    if (rng.chance(1, 9)) return { help: true };
    if (rng.chance(1, 9)) return { pass: true };
    if (rng.chance(1, 120)) return { done: true };
    const have = view.board.slots.flatMap(({ got, word }) => (got ? [word] : []));
    const left = makes(view).filter((word) => !have.includes(word) && !view.board.bonus.includes(word));
    return left.length ? { word: rng.pick(left) } : { done: true };
  },
});

/** The letters of "stained", with four words to find. */
const WORDS = ['ant', 'tide', 'stand', 'stained'];
function finding(options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, { time: 0, ...options }, { seats });
  for (const board of at.state.boards) if (board.mode === 'find') Object.assign(board, { letters: 'nsdtiae', words: [...WORDS], helps: [0, 0, 0, 0] });
  return at;
}
function untangling(answers: string[], options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, { time: 0, mode: 'untangle', letters: 5, ...options }, { seats });
  answers.forEach((answer, n) => at.state.boards.forEach((board) => board.mode === 'untangle' && (board.jumbles[n] = { answer, letters: [...answer].reverse().join('') })));
  return at;
}
const say = (at: { play(move: Move, seat?: number): unknown }, words: string, seat = 0) => words.split(' ').forEach((word) => at.play({ word }, seat));
const seen = (at: { view(seat: number | null): View }, seat: number | null = 0) => at.view(seat).board;

test('points: one a letter, twice for all the letters, half for a rarer word', () => {
  const at = finding();
  say(at, 'ant');
  assert.equal(seen(at).points, 3);
  say(at, 'stained');
  assert.equal(seen(at).points, 3 + 14);
  say(at, 'tide');
  assert.equal(seen(at).points, 21);
  say(at, 'inset');
  assert.equal(seen(at).points, 23, 'five letters, halved and rounded down');
  assert.deepEqual(seen(at).bonus, ['inset']);
  say(at, 'sainted');
  assert.equal(seen(at).points, 30, 'all the letters, but it has no place: half of fourteen');
  assert.equal(at.over, null, 'one word is left to find');
});

test('each letter can be used once, and only words count', () => {
  const at = finding();
  assert.match(at.refused({ word: 'at' }), /3 letters/);
  assert.match(at.refused({ word: 'tint' }), /does not fit/);
  assert.match(at.refused({ word: 'send' + 's' }), /does not fit/);
  assert.match(at.refused({ word: 'tnia' }), /not in the word list/);
  at.play({ word: 'ANT' });
  assert.match(at.refused({ word: 'ant' }), /already/);
  assert.match(at.refused({ pass: true }), /not a move/);
  for (const junk of [null, 'ant', 7, [], {}, { word: null }, { word: ['a', 'n', 't'] }, { help: 1 }, { done: 'yes' }]) at.refused(junk as never);
  assert.equal(seen(at).points, 3);
});

test('every word found: it is won at once', () => {
  const at = finding();
  say(at, 'stand tide stained ant');
  assert.deepEqual(at.over, { winners: [0], reason: 'Every word found', scores: [26] });
  assert.deepEqual(at.turn, []);
});

test('enough: won from the flag on, lost before it, and the missed words show', () => {
  const at = finding();
  assert.deepEqual([seen(at).most, seen(at).goal], [26, 11]);
  assert.ok(seen(at).slots.every(({ word }) => word === null));
  say(at, 'ant tide');
  at.play({ done: true });
  assert.deepEqual(at.over, { winners: [], reason: 'Finished: 2 of 4 words', scores: [7] });
  assert.deepEqual(seen(at).slots.map(({ word, got }) => `${word}${got ? '' : '?'}`), ['ant', 'tide', 'stand?', 'stained?']);
  const more = finding();
  say(more, 'ant tide stand');
  more.play({ done: true });
  assert.deepEqual(more.over, { winners: [0], reason: 'Goal reached, with 3 of 4 words', scores: [12] });
});

test('the clock ends it', () => {
  const at = finding({ time: 60 });
  say(at, 'ant');
  at.wait(59_000);
  assert.equal(at.over, null);
  at.wait(1000);
  assert.deepEqual(at.over, { winners: [], reason: 'Time is up: 1 of 4 words', scores: [3] });
  const good = finding({ time: 120 });
  say(good, 'stained');
  good.wait(120_000);
  assert.deepEqual(good.over?.winners, [0]);
  assert.equal(finding().wakes, 0, 'no clock, no timer');
});

test('a letter goes to the shortest word that is missing, and costs a point', () => {
  const at = finding();
  at.play({ help: true }).play({ help: true });
  assert.deepEqual(seen(at).slots.map(({ given }) => given), ['an', '', '', '']);
  at.play({ help: true });
  assert.equal(seen(at).slots[1]!.given, 't', 'the last letter is never given');
  say(at, 'ant tide');
  assert.equal(seen(at).points, 1 + 3);
  for (let n = 0; n < 4 + 6; n++) at.play({ help: true });
  assert.match(at.refused({ help: true }), /all the letters it can get/);
  say(at, 'stained');
  assert.equal(seen(at).points, 4 + 2, 'all the letters count twice, helped or not');
});

test('untangle: all letters, one after another, any word they make', () => {
  const at = untangling(['smile', 'bread']);
  assert.equal(seen(at).letters, 'elims');
  assert.match(at.refused({ word: 'mile' }), /all the letters/);
  assert.match(at.refused({ word: 'bread' }), /does not fit/);
  assert.match(at.refused({ word: 'eslim' }), /not in the word list/);
  assert.match(at.refused({ done: true }), /not a move/);
  say(at, 'slime');
  assert.equal(seen(at).slots[0]!.word, 'slime');
  assert.equal(seen(at).points, 5);
  assert.deepEqual([seen(at).now, seen(at).letters], [1, 'daerb']);
  for (let n = 0; n < 4; n++) at.play({ help: true });
  assert.equal(seen(at).slots[1]!.given, 'brea');
  assert.match(at.refused({ help: true }), /last letter/);
  say(at, 'bread');
  assert.equal(seen(at).points, 6);
});

test('untangle: passed words come back, and ten of ten wins', () => {
  const at = untangling(['smile', 'bread']);
  at.play({ pass: true });
  assert.deepEqual([seen(at).now, seen(at).passed], [1, [0]]);
  say(at, 'bread');
  while (!at.over && seen(at).now !== 0) {
    const board = at.state.boards[0]!;
    if (board.mode === 'untangle') say(at, board.jumbles[board.queue[0]!]!.answer);
  }
  assert.match(at.refused({ pass: true }), /last one/);
  say(at, 'smile');
  assert.deepEqual(at.over, { winners: [0], reason: 'All ten untangled', scores: [50] });
});

test('untangle against the clock: nine of ten is not enough', () => {
  const at = untangling(['smile'], { time: 60 });
  say(at, 'smile');
  at.wait(60_000);
  assert.deepEqual(at.over, { winners: [], reason: 'Time is up: 1 of 10 words', scores: [5] });
  assert.ok(seen(at).slots.every(({ word }) => word !== null));
});

test('a race: the same letters for all, and nobody reads what another finds', () => {
  const at = finding({}, 3);
  say(at, 'ant stand', 0);
  assert.deepEqual((at.view(1) as View).progress.map(({ done, score }) => [done, score]), [[2, 8], [0, 0], [0, 0]]);
  for (const seat of [1, 2, null]) assert.ok(!/ant|stand/.test(JSON.stringify(at.view(seat))));
  assert.ok(at.notes.every((note) => note.only?.length === 1));
  assert.equal(game.say(at.state, 0, { word: 'ant' }), '', 'everyone reads the list of moves');
  const fresh = start(game, {}, { seats: 6 });
  assert.equal(new Set(fresh.state.boards.map((board) => JSON.stringify(board))).size, 1);
});

test('a race: most points win, and all have to be done', () => {
  const at = finding({}, 3);
  say(at, 'stained', 1);
  at.play({ done: true }, 1);
  assert.deepEqual([at.over, at.turn], [null, [0, 2]]);
  say(at, 'ant', 0);
  at.play({ done: true }, 0).play({ done: true }, 2);
  assert.deepEqual(at.over, { winners: [1], reason: 'Most points', scores: [3, 14, 0] });
  assert.deepEqual((at.view(2) as View).everyone, [['ant'], ['stained'], []]);
});

test('a race: every word found ends it for all, and rarer words may still win it', () => {
  const at = finding({ time: 120 }, 2);
  for (const board of at.state.boards) if (board.mode === 'find') Object.assign(board, { words: ['ant'], helps: [0] });
  say(at, 'stained', 1);
  say(at, 'ant', 0);
  assert.deepEqual(at.over, { winners: [1], reason: 'Most points', scores: [3, 7] });
});

test('a race: level, the sooner wins; with nothing found, nobody', () => {
  const at = finding({ time: 60 }, 2);
  say(at, 'ant', 1);
  at.wait(5000);
  say(at, 'ant', 0);
  at.wait(55_000);
  assert.deepEqual(at.over, { winners: [1], reason: 'As many points, and sooner', scores: [3, 3] });
  const none = finding({ time: 60 }, 2).wait(60_000);
  assert.deepEqual(none.over, { winners: [], reason: 'Nobody found a word', scores: [0, 0] });
});

test('a race to untangle without a clock: one more minute once someone is done', () => {
  const at = untangling([], {}, 2);
  const board = at.state.boards[0]!;
  assert.ok(board.mode === 'untangle');
  assert.equal(at.wakes, 0);
  at.play({ help: true }, 1);
  say(at, board.jumbles.map(({ answer }) => answer).join(' '), 1);
  assert.deepEqual([at.over, at.turn, at.wakes - at.now, (at.view(0) as View).hurry], [null, [0], 60_000, true]);
  at.wait(60_000);
  assert.deepEqual(at.over, { winners: [1], reason: 'Most points', scores: [0, 49] });
});

test('a race to untangle ends as soon as nobody can do better', () => {
  const at = untangling([], { time: 120 }, 2);
  const board = at.state.boards[0]!;
  assert.ok(board.mode === 'untangle');
  const answers = board.jumbles.map(({ answer }) => answer);
  at.play({ help: true }, 1);
  say(at, answers.join(' '), 1);
  assert.equal(at.over, null, 'the other can still get 50');
  at.play({ help: true }, 0);
  assert.deepEqual(at.over, { winners: [1], reason: 'Most points', scores: [0, 49] }, 'level at best, and later');
});

test('together: one paper, and enough is enough when all say so', () => {
  const at = finding({ way: 'together' }, 2);
  say(at, 'ant', 0);
  say(at, 'stained', 1);
  assert.match(at.refused({ word: 'ant' }, 1), /already/);
  at.play({ done: true }, 0);
  assert.match(at.refused({ done: true }, 0), /others/, 'not over yet');
  assert.deepEqual(game.bot(at.view(1), { seat: 1, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }), { done: true }, 'a computer player agrees');
  assert.equal(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }), null, 'and says it once');
  at.play({ done: true }, 1);
  assert.deepEqual(at.over?.winners, [0, 1]);
  assert.equal(game.say(at.state, 0, { word: 'Ant' }), 'ant');
});

test('every round has a word of all letters, enough words, and no more than fit', () => {
  for (const [letters, shortest] of [[5, 3], [6, 3], [7, 3], [8, 4]] as const) {
    for (let seed = 1; seed <= 40; seed++) {
      const [board] = start(game, { letters }, { seats: 1, seed }).state.boards;
      assert.ok(board?.mode === 'find');
      const { words } = board;
      assert.ok(words.length >= 6 && words.length <= 26, `${words.length} words`);
      assert.equal(words.at(-1)!.length, letters);
      assert.equal(words[0]!.length >= shortest, true);
      assert.ok(!shortDictionary().isWord(board.letters), `${board.letters} is a word already`);
      assert.ok(words.every((word) => commonness(word) === 1 || commonness(word) === 2));
      const jumbled = start(game, { letters, mode: 'untangle' }, { seats: 1, seed }).state.boards[0]!;
      assert.ok(jumbled.mode === 'untangle' && new Set(jumbled.jumbles.map(({ answer }) => answer)).size === JUMBLES);
      for (const one of jumbled.jumbles) assert.ok(answerWords(letters).includes(one.answer) && !shortDictionary().isWord(one.letters), one.letters);
    }
  }
});

test('a word with two spellings has one place, and the other is a bonus', () => {
  let seen = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const [board] = start(game, {}, { seats: 1, seed }).state.boards;
    assert.ok(board?.mode === 'find');
    for (const [stays, goes] of [['center', 'centre'], ['meter', 'metre'], ['color', 'colour'], ['liter', 'litre'], ['labor', 'labour']] as const) {
      if (board.words.includes(stays)) seen++;
      assert.ok(!board.words.includes(goes) || !board.words.includes(stays), goes);
    }
    // These only look like a second spelling.
    if (['f', 'o', 'u', 'r'].every((letter) => board.letters.includes(letter))) assert.ok(board.words.includes('four') && board.words.includes('for'));
  }
  assert.ok(seen > 0);
});

test('the puzzle of the day is the same for everyone', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    table.must(who, 'open', { day: '2026-12-25' });
    assert.equal(table.view(who).may.undo, false);
    return (table.view(who).game as View).board;
  };
  assert.deepEqual(day(1), day(2));
});

test('a pause stops the clock', () => {
  const table = new TestTable(game).must(1, 'open', { bots: 2, seats: 2 });
  table.now += 50_000;
  table.must(1, 'pause');
  table.now += 600_000;
  table.must(1, 'resume');
  const { wakes } = table.view(1);
  assert.equal(wakes - table.now, 70_000);
});

test('the last minute of a race to untangle: a computer player does not hurry', () => {
  const at = untangling([], {}, 2);
  const board = at.state.boards[0]!;
  assert.ok(board.mode === 'untangle');
  const before = game.pace!(at.state, 0, 1);
  say(at, board.jumbles.map(({ answer }) => answer).join(' '), 1);
  assert.equal(game.pace!(at.state, 0, 1), before);
});

test('without a clock, only a hard computer player finds every word', () => {
  for (const [level, least, most] of [[1, 0.2, 0.34], [2, 0.6, 0.76], [3, 1, 1]] as const) {
    for (let seed = 1; seed <= 12; seed++) {
      const at = start(game, { time: 0 }, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      const { done, of } = (at.view(0) as View).progress[0]!;
      assert.ok(done / of >= least && done / of <= most, `level ${level}: ${done} of ${of}`);
    }
  }
});

test('a harder computer player finds more in two minutes', () => {
  const average = ([1, 2, 3] as const).map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const at = start(game, {}, { seats: 1, seed });
      for (let left = 120_000; !at.over; ) {
        left -= game.pace!(at.state, 0, level);
        if (left < 0) break;
        at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      }
      sum += seen(at).points;
    }
    return sum / 12;
  });
  assert.ok(average[0]! * 1.3 < average[1]! && average[1]! * 1.3 < average[2]!, average.join(', '));
});

/** The space for the words on a phone of 360 × 640, as measured in a browser, by the number of players. Eight tiles are smaller, and leave more. */
const SMALL = [[2, 308, 147, 159], [4, 308, 151, 163], [6, 308, 111, 115]] as const;

test('the words can be read on a small phone, whatever letters are drawn', () => {
  for (const letters of [5, 6, 7, 8]) {
    for (let seed = 1; seed <= 150; seed++) {
      const [board] = start(game, { letters }, { seats: 1, seed }).state.boards;
      assert.ok(board?.mode === 'find');
      const lengths = board.words.map(({ length }) => length);
      for (const [seats, wide, least, eight] of SMALL) {
        const high = letters === 8 ? eight : least;
        const { size, lines, line, gap } = fitWords(lengths, wide, high, false);
        assert.ok(size * TYPE >= 11, `${(size * TYPE).toFixed(1)} px for ${lengths.length} words of ${board.letters} with ${seats} players`);
        const columns = Array.from({ length: Math.ceil(lengths.length / lines) }, (_, n) => Math.max(...lengths.slice(n * lines, (n + 1) * lines)));
        assert.ok((columns.reduce((sum, one) => sum + one, 0) + (columns.length - 1) * gap) * size <= wide + 0.01, 'as wide as the paper at most');
        assert.ok(lines * line * size <= high + 0.01, 'and as high');
        assert.ok(line >= 1.119 && (columns.length === 1 || gap >= 0.599), 'words do not touch');
      }
    }
  }
});

test('words with a frame keep their room, and a large paper is not filled with large letters', () => {
  const ten = Array.from({ length: JUMBLES }, () => 8);
  const framed = fitWords(ten, 308, 131, true);
  assert.ok(framed.line >= 1.319 && framed.gap >= 1.099 && framed.size * TYPE >= 11);
  assert.equal(fitWords([3, 3, 4, 5], 2000, 2000, false).size, 38);
  assert.equal(fitWords(ten, 0, 0, false).size, 0, 'before it is measured');
});

/** Types into a row over the letters of "nsdtiae". */
const typed = (row: Row, keys: string, fixed: number[] = []) => [...keys].reduce((now, key) => add(now, tileFor(key, now, fixed, 'nsdtiae', [0, 1, 2, 3, 4, 5, 6]), true), row);
const spelled = (row: Row, fixed: number[] = []) => tilesOf(row, fixed).map((n) => 'nsdtiae'[n]).join('');

test('after a refused word a typed letter begins the next one, and a tap goes on with it', () => {
  const refused: Row = { ...typed(EMPTY, 'ant'), state: 'refused' };
  assert.equal(spelled(refused), 'ant', 'it stays to be seen');
  assert.equal(spelled(typed(refused, 'tan')), 'tan', 'its letters are free again');
  assert.equal(spelled(add(refused, 1, false)), 'ants');
  assert.equal(spelled(typed(add(refused, 1, false), 'i')), 'antsi', 'once mended it is a word being made');
  assert.equal(spelled(typed(takeOut(refused, 3), 'd')), 'and');
  assert.equal(spelled(typed({ tiles: [3, 4], state: 'refused' }, 's', [0]), [0]), 'ns', 'a letter given away stays');
});

test('while a word is on its way the next can be typed, and it cannot be changed', () => {
  const sent: Row = { ...typed(EMPTY, 'ant'), state: 'sent' };
  assert.equal(spelled(typed(sent, 'tide')), 'tide');
  assert.equal(spelled(add(sent, 1, false)), 's');
  assert.equal(takeOut(sent, 3), sent);
});

test('a letter has as many keys as tiles', () => {
  assert.equal(tileFor('A', EMPTY, [], 'nsdtiae', [6, 5, 4, 3, 2, 1, 0]), 5);
  assert.equal(tileFor('a', typed(EMPTY, 'a'), [], 'nsdtiae', [0, 1, 2, 3, 4, 5, 6]), -1);
  assert.equal(tileFor('z', EMPTY, [], 'nsdtiae', [0, 1, 2, 3, 4, 5, 6]), -1);
  assert.equal(tileFor('e', EMPTY, [], 'eve', [2, 1, 0]), 2, 'the first as they lie now');
});

test('Enter sends the word after a click on a button, and presses one that was reached with Tab', () => {
  assert.deepEqual([pressesButton('Enter', false), pressesButton('Enter', true), pressesButton(' ', true), pressesButton('a', true)], [false, true, true, false]);
});
