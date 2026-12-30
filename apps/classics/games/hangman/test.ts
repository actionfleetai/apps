import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { CATEGORIES, dictionary, wordsIn } from '../../kit/words/index.ts';
import { game, type View } from './rules.ts';

const WORDS = ['tiger', 'puzzle', 'cat', 'crocodile', 'rhythm', 'eau', 'qqqqq', 'at', ''];
testGame(game, import.meta.url, {
  longest: 400,
  anyMove: (_, rng) => (rng.chance(1, 8) ? rng.pick([{ letter: 'e' }, { word: 5 }, {}]) : { word: rng.pick(WORDS) }),
});

/** A game whose hidden word is known. */
function hiding(word: string, options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, options, { seats });
  for (const board of at.state.boards) board.word = word;
  return at;
}
type At = ReturnType<typeof hiding>;
const guess = (at: At, letters: string, seat = 0) => [...letters].forEach((letter) => at.play({ letter }, seat));
const boardOf = (at: At, seat: number | null = 0) => (at.view(seat) as View).board!;
const shown = (at: At, seat = 0) => boardOf(at, seat).letters.map((letter) => letter ?? '_').join('');

test('a letter goes in every place where it belongs, and costs nothing', () => {
  const at = hiding('banana');
  assert.equal(shown(at), '______');
  guess(at, 'a');
  assert.equal(shown(at), '_a_a_a');
  assert.equal(boardOf(at).missed, 0);
  assert.equal(boardOf(at).last, 'a');
});

test('a letter that is not in the word is a miss', () => {
  const at = hiding('banana');
  guess(at, 'xna');
  assert.equal(shown(at), '_anana');
  assert.deepEqual([boardOf(at).missed, boardOf(at).wrong, boardOf(at).right], [1, 'x', 'na']);
  assert.deepEqual(at.notes.map((note) => note.kind), ['wrong', 'place', 'place']);
});

test('the last letter wins, and the misses that are left are the score', () => {
  const at = hiding('banana');
  guess(at, 'xzban');
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved', scores: [6] });
  assert.deepEqual(at.turn, []);
  const close = hiding('banana', { misses: 6 });
  guess(close, 'xzqwvban');
  assert.deepEqual(close.over?.scores, [1]);
});

test('the last miss loses, and only then is the word told', () => {
  for (const misses of [6, 8, 10]) {
    const at = hiding('banana', { misses });
    const wrong = 'cdefghijkl'.slice(0, misses);
    guess(at, wrong.slice(0, -1));
    assert.equal(at.over, null);
    assert.ok(!JSON.stringify(at.view(0)).includes('banana'));
    guess(at, wrong.at(-1)!);
    assert.deepEqual(at.over, { winners: [], reason: 'Out of misses: the word was banana', scores: [0] });
    assert.equal(boardOf(at).word, 'banana');
  }
});

test('a letter is guessed once, and only a letter counts', () => {
  const at = hiding('banana');
  assert.equal(at.moves().length, 26);
  guess(at, 'ax');
  assert.match(at.refused({ letter: 'a' }), /A is known already/);
  assert.match(at.refused({ letter: 'x' }), /known already/);
  for (const junk of [null, 'b', {}, { letter: 'B' }, { letter: 'ba' }, { letter: '' }, { letter: 3 }, { letter: ['b'] }, { word: 'banana' }]) at.refused(junk as never);
  assert.equal(at.moves().length, 24);
});

test('vowels given: they are in their places, the others are known to be missing, and none is a miss', () => {
  const at = hiding('banana', { given: 'vowels' });
  assert.equal(shown(at), '_a_a_a');
  assert.deepEqual([boardOf(at).right, boardOf(at).wrong, boardOf(at).missed], ['a', 'eiou', 0]);
  assert.match(at.refused({ letter: 'e' }), /known/);
  assert.equal(at.moves().length, 21);
});

test('first and last given: wherever else they are, too', () => {
  const at = start(game, { given: 'ends', play: 'words' });
  at.play({ word: 'stress' }, 0).play({ word: 'eleven' }, 1);
  assert.equal(shown(at, 0), 'e_e_en');
  assert.equal(shown(at, 1), 's___ss');
});

test('the category is shown, or not', () => {
  assert.equal(boardOf(start(game, { category: 'animals' }, { seats: 1 })).clue, 'Animals');
  assert.equal(boardOf(start(game, { category: 'animals', clue: false }, { seats: 1 })).clue, '');
  for (let seed = 1; seed <= 30; seed++) {
    const { word, clue } = start(game, {}, { seats: 1, seed }).state.boards[0]!;
    assert.ok(wordsIn(CATEGORIES.find((one) => one.name === clue)!).includes(word), `${word} is not in ${clue}`);
  }
});

test('every category has words of every length, and all of them fit', () => {
  for (const [length, least, most] of [['any', 5, 14], ['short', 3, 5], ['medium', 6, 7], ['long', 8, 14]] as const) {
    for (const { id } of CATEGORIES) {
      for (let seed = 1; seed <= 5; seed++) {
        const { word } = start(game, { category: id, length }, { seats: 1, seed }).state.boards[0]!;
        assert.ok(word.length >= least && word.length <= most, `${word} for ${length}`);
      }
      assert.ok(wordsIn(CATEGORIES.find((one) => one.id === id)!).filter((word) => word.length >= least && word.length <= most).length >= 7, `${id}, ${length}`);
    }
  }
});

test('a race: one word for all, and nobody reads or hears what another does', () => {
  const at = start(game, {}, { seats: 3 });
  assert.equal(new Set(at.state.boards.map((board) => board.word)).size, 1);
  const race = hiding('tiger', {}, 3);
  guess(race, 'tx', 1);
  const seen = race.view(0) as View;
  assert.equal(shown(race, 0), '_____');
  assert.deepEqual(seen.progress[1], { found: 1, of: 5, left: 7, done: false });
  assert.deepEqual(boardOf(race, null).letters, [], 'whoever watches could pass it on');
  assert.ok(race.notes.every((note) => note.only?.join() === '1'));
  assert.equal(game.say(race.state, 1, { letter: 't' }), '');
});

test('a race: the fewest misses win, once everyone has finished', () => {
  const at = hiding('tiger', {}, 3);
  guess(at, 'xtiger', 1);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 2]);
  assert.equal(boardOf(at, 1).word, null, 'not before everyone has finished');
  guess(at, 'tiger', 0);
  guess(at, 'abcdfhjk', 2);
  assert.deepEqual(at.over, { winners: [0], reason: 'Most misses left: the word was tiger', scores: [8, 7, 0] });
});

test('a race: who is level shares the win, for on one device nobody can be sooner; and nobody may win', () => {
  const at = hiding('tiger', {}, 3);
  guess(at, 'xtiger', 1);
  guess(at, 'xytiger', 2);
  guess(at, 'ztiger', 0);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Most misses left: the word was tiger', scores: [7, 7, 6] });
  const none = hiding('tiger', {}, 2);
  for (const seat of [0, 1]) guess(none, 'abcdfhjk', seat);
  assert.deepEqual(none.over, { winners: [], reason: 'Out of misses: the word was tiger', scores: [0, 0] });
});

test('together: one board, everyone guesses, and all win or none', () => {
  const at = hiding('tiger', { play: 'together', misses: 6 }, 3);
  guess(at, 't', 0);
  guess(at, 'x', 2);
  assert.equal(shown(at, 1), 't____');
  assert.match(at.refused({ letter: 'x' }, 1), /known/);
  assert.deepEqual([game.say(at.state, 1, { letter: 'i' }), game.say(at.state, 1, { letter: 'z' })], ['I', 'Z ✕']);
  assert.deepEqual(at.turn, [0, 1, 2]);
  guess(at, 'iger', 1);
  assert.deepEqual(at.over, { winners: [0, 1, 2], reason: 'Solved with 5 misses left', scores: [5, 5, 5] });
  const lost = hiding('tiger', { play: 'together', misses: 6 }, 2);
  guess(lost, 'abcdfh', 1);
  assert.deepEqual(lost.over?.winners, []);
  assert.deepEqual([game.apart!(at.state), game.apart!(lost.state)], [false, true], 'only a lost board is told as one that nobody solved');
});

test('your words: each gives the other a word, and nobody guesses before both have', () => {
  const at = start(game, { play: 'words' });
  assert.deepEqual(at.turn, [0, 1]);
  assert.match(at.refused({ letter: 'e' }, 0), /Give the other player a word/);
  at.play({ word: 'Tiger' }, 0);
  assert.deepEqual(at.turn, [1]);
  assert.equal((at.view(0) as View).mine?.word, 'tiger');
  assert.ok(!JSON.stringify([at.view(1), at.view(null)]).includes('tiger'));
  assert.equal(game.say(at.state, 1, { word: 'puzzle' }), '');
  at.play({ word: 'puzzle' }, 1);
  assert.deepEqual(at.turn, [0, 1]);
  assert.deepEqual([shown(at, 0), shown(at, 1)], ['______', '_____']);
  assert.ok(!JSON.stringify(at.view(0)).includes('puzzle'));
  guess(at, 'px', 0);
  const { mine } = at.view(1) as View;
  assert.deepEqual([mine?.letters.join('-'), mine?.missed], ['p-----', 1], 'whoever gave the word sees how it goes');
});

test('your words: only a word from the list, of the right length, that leaves something to guess', () => {
  const at = start(game, { play: 'words' });
  assert.match(at.refused({ word: 'at' }), /3 to 14 letters/);
  assert.match(at.refused({ word: 'tigre' + 'xx' }), /not in the word list/);
  assert.match(at.refused({ word: '' }), /letters/);
  for (const junk of [{ word: null }, { word: 7 }, { word: ['tiger'] }, {}]) at.refused(junk as never);
  assert.match(start(game, { play: 'words', length: 'long' }).refused({ word: 'tiger' }), /8 to 14 letters/);
  const vowels = start(game, { play: 'words', given: 'vowels' });
  assert.deepEqual((vowels.view(0) as View).span, [3, 14]);
  assert.match(vowels.refused({ word: 'eau' }), /Every letter/);
  assert.deepEqual(vowels.turn, [0, 1]);
  assert.match(game.check!({ ...at.options, category: 'animals' } as never)!, /anything/);
});

test('your words: each way it can end', () => {
  const played = (first: string, second: string) => {
    const at = start(game, { play: 'words' });
    at.play({ word: 'puzzle' }, 0).play({ word: 'tiger' }, 1);
    guess(at, first, 0);
    guess(at, second, 1);
    return at.over;
  };
  assert.deepEqual(played('tiger', 'xpuzle'), { winners: [0], reason: 'Most misses left', scores: [8, 7] });
  assert.deepEqual(played('abcdfhjk', 'xpuzle'), { winners: [1], reason: 'Only one word was found', scores: [0, 7] });
  assert.deepEqual(played('xtiger', 'xpuzle'), { winners: [0, 1], reason: 'Both had 7 misses left', scores: [7, 7] });
  assert.deepEqual(played('abcdfhjk', 'abcdfghi'), { winners: [], reason: 'Neither word was found', scores: [0, 0] });
});

test('your words: the computer player gives words that are taken', () => {
  for (const length of ['any', 'short', 'medium', 'long']) {
    for (const level of [1, 2, 3] as const) {
      const at = start(game, { play: 'words', length }, { seed: level });
      const move = game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!;
      assert.ok('word' in move && dictionary().isWord(move.word));
      at.play(move, 0);
    }
  }
});

test('a harder computer player misses less', () => {
  const average = ([1, 2, 3] as const).map((level) => {
    let left = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const at = start(game, {}, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      left += at.over.scores![0]!;
    }
    return left / 40;
  });
  assert.ok(average[0]! + 0.7 < average[1]! && average[1]! + 0.7 < average[2]!, average.join(', '));
});

test('on one device each gives a word, and then guesses to the end', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, same: true, options: { play: 'words' } }).ok);
  assert.ok(table.send(1, 'move', { move: { word: 'tiger' } }).ok);
  assert.equal(table.view(1).seat, 1);
  assert.ok(!JSON.stringify(table.view(1).game).includes('tiger'));
  assert.ok(table.send(1, 'move', { move: { word: 'puzzle' } }).ok);
  assert.equal(table.view(1).seat, 0);
  for (const letter of 'puzle') assert.ok(table.send(1, 'move', { move: { letter } }).ok);
  assert.equal(table.view(1).seat, 1);
  for (const letter of 'xtiger') assert.ok(table.send(1, 'move', { move: { letter } }).ok);
  assert.deepEqual(table.view(1).result, { winners: [0], reason: 'Most misses left', scores: [8, 7] });
});

test('whoever gives up is told the word', () => {
  for (const [options, seats] of [[{}, 1], [{}, 2], [{ play: 'together' }, 2]] as const) {
    const table = new TestTable(game);
    assert.ok(table.send(1, 'open', { seats, options, bots: 1 }).ok);
    assert.equal((table.view(1).game as View).board!.word, null);
    assert.ok(table.send(1, 'resign').ok);
    assert.match((table.view(1).game as View).board!.word ?? '', /^[a-z]+$/);
  }
});

test('together: when one of two gives up, the other has not won', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 2, options: { play: 'together' }, bots: 1 }).ok);
  assert.ok(table.send(1, 'resign').ok);
  assert.deepEqual(table.view(1).result!.winners, []);
});

test('the puzzle of the day is the same for everyone, and stands', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25' }).ok);
    assert.ok(table.send(who, 'move', { move: { letter: 'e' } }).ok);
    const view = table.view(who);
    assert.equal(view.may.undo, false);
    assert.equal((view.game as View).board!.word, null);
    return (view.game as View).board;
  };
  assert.deepEqual(day(1), day(2));
});
