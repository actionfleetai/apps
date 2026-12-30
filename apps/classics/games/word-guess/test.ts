import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { answerWords, commonWords, shortDictionary } from '../../kit/words/index.ts';
import { game, marksOf, type Seen, type View } from './rules.ts';

testGame(game, import.meta.url, {
  longest: 400,
  anyMove(view: View, rng) {
    const { letters, strict } = view.board;
    if (rng.chance(1, 8)) return rng.pick([{ word: 'qqqqq' }, { word: '' }, { word: 'toolongbyfar' }, { word: 5 }, {}]);
    // Strict takes few words, so there the easy player picks one.
    return strict ? game.bot(view, { seat: 0, level: 1, options: {} as never, moves: null, rng }) : { word: rng.pick(commonWords(letters)) };
  },
});

/** A game whose hidden words are known. */
function hiding(answers: string[], options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, { letters: answers[0]!.length, boards: answers.length, ...options }, { seats });
  for (const board of at.state.boards) board.answers = [...answers];
  return at;
}
const guess = (at: ReturnType<typeof hiding>, words: string, seat = 0) => words.split(' ').forEach((word) => at.play({ word }, seat));
/** `=` in place, `o` elsewhere, `.` not in it. */
const signs = (word: string, answer: string) => marksOf(word, answer).map((mark) => '.o='[mark]).join('');

test('marks: in place, elsewhere, not in it', () => {
  assert.equal(signs('crane', 'crane'), '=====');
  assert.equal(signs('stare', 'crane'), '..=o=');
  assert.equal(signs('moist', 'crane'), '.....');
});

test('marks: a letter is marked as often as the word has it, those in place first', () => {
  assert.equal(signs('geese', 'these'), '..===', 'the first E is one too many');
  assert.equal(signs('speed', 'erase'), 'o.oo.', 'both Es are elsewhere');
  assert.equal(signs('eerie', 'crane'), '..o.=', 'the E in place takes the only E');
  assert.equal(signs('allow', 'local'), 'oooo.', 'both Ls are elsewhere');
  assert.equal(signs('sissy', 'basis'), 'oo=..', 'three Ss: one in place, one elsewhere, one too many');
  assert.equal(signs('llama', 'small'), 'oo=o.');
});

test('found: the game is won, and the score is the guesses', () => {
  const at = hiding(['crane']);
  guess(at, 'stare crane');
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved with 2 guesses', scores: [2] });
  assert.deepEqual(at.turn, []);
});

test('six guesses, and it is lost: only then is the word told', () => {
  const at = hiding(['crane']);
  guess(at, 'about moist pound');
  assert.ok(!JSON.stringify(at.view(0)).includes('crane'));
  guess(at, 'light fluff jumpy');
  assert.deepEqual(at.over, { winners: [], reason: 'Out of guesses: the word was crane' });
  assert.equal(at.view(0).board.boards[0].answer, 'crane');
});

test('the last guess still wins', () => {
  const at = hiding(['crane'], { guesses: 5 });
  guess(at, 'about moist pound light crane');
  assert.deepEqual(at.over?.winners, [0]);
});

test('a word that is refused costs nothing', () => {
  const at = hiding(['crane']);
  assert.match(at.refused({ word: 'cranes' }), /5 letters/);
  assert.match(at.refused({ word: 'can' }), /5 letters/);
  assert.match(at.refused({ word: 'crbne' }), /not in the word list/);
  for (const junk of [null, 'crane', 7, [], {}, { word: null }, { word: 5 }, { word: ['c', 'r', 'a', 'n', 'e'] }]) at.refused(junk as never);
  at.play({ word: 'STARE' });
  assert.match(at.refused({ word: 'stare' }), /already/);
  assert.deepEqual(at.view(0).board.words, ['stare']);
});

test('strict: letters in place stay, and letters found are used', () => {
  const at = hiding(['crane'], { strict: true });
  guess(at, 'brown'); // R in place, N elsewhere
  assert.match(at.refused({ word: 'stand' }), /second letter must be R/);
  assert.match(at.refused({ word: 'grape' }), /must have N/);
  guess(at, 'drink');
  // It is not asked to leave out what is not in the word.
  guess(at, 'prank');
  assert.match(at.refused({ word: 'brain' }), /fourth letter must be N/);
  guess(at, 'crane');
  assert.deepEqual(at.over?.winners, [0]);
  const twice = hiding(['geese'], { strict: true });
  guess(twice, 'eerie');
  assert.match(twice.refused({ word: 'those' }), /second letter must be E/);
  assert.match(twice.refused({ word: 'sedge' }), /must have E three times/);
  assert.match(game.check!({ ...at.options, boards: 2 } as never)!, /one word/);
});

test('two words: each guess goes on both, until one is found', () => {
  const at = hiding(['crane', 'moist']);
  assert.equal(at.view(0).board.tries, 7);
  guess(at, 'stare crane');
  let { board } = at.view(0) as View;
  assert.equal(at.over, null);
  assert.equal(board.boards[0]!.found, 2);
  guess(at, 'pound');
  ({ board } = at.view(0) as View);
  assert.equal(board.boards[0]!.marks.length, 2, 'nothing more on the one that was found');
  assert.equal(board.boards[1]!.marks.length, 3);
  guess(at, 'moist');
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved with 4 guesses', scores: [4] });
});

test('four words: nine guesses, and three found is not enough', () => {
  const at = hiding(['crane', 'moist', 'light', 'pound']);
  assert.equal(at.view(0).board.tries, 9);
  guess(at, 'crane moist light about fluff jumpy sword trick');
  assert.equal(at.over, null);
  guess(at, 'plant');
  assert.deepEqual(at.over, { winners: [], reason: 'Out of guesses: the words were crane, moist, light and pound' });
});

test('a race: the same word for all, and nobody reads what another does', () => {
  const at = start(game, {}, { seats: 3 });
  assert.equal(new Set(at.state.boards.map((board) => board.answers.join())).size, 1);
  // The marks of the others would tell of the word, so with another word this has to look the same.
  const [race, other] = ['crane', 'trade'].map((word) => {
    const one = hiding([word], {}, 3);
    guess(one, 'stare', 0);
    guess(one, 'moist', 1);
    return one;
  });
  const seen = race!.view(2) as View;
  assert.deepEqual(seen.guesses, [1, 1, 0]);
  for (const seat of [2, null]) assert.deepEqual(race!.view(seat), other!.view(seat));
  assert.deepEqual((race!.view(1) as View).board.words, ['moist']);
  assert.ok(!JSON.stringify(race!.view(1)).includes('stare'));
  assert.ok(race!.notes.every((note) => note.only?.length === 1), 'nobody hears it either');
  assert.equal(game.say(race!.state, 2, { word: 'stare' }), '', 'everyone reads the list of moves');
});

test('a race for two words: the others see how many are found, not which', () => {
  const at = hiding(['crane', 'moist'], {}, 2);
  guess(at, 'moist', 0);
  const seen = at.view(1) as View;
  assert.deepEqual(seen.progress.map(({ done }) => done), [1, 0]);
  assert.ok(!/moist/.test(JSON.stringify([seen, at.view(null)])));
  assert.deepEqual([seen.guesses, seen.everyone], [[1, 0], []]);
});

test('a race: the fewest guesses win, once everyone has finished', () => {
  const at = hiding(['crane'], {}, 3);
  guess(at, 'stare crane', 1);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 2]);
  guess(at, 'crane', 0);
  guess(at, 'about moist pound light fluff jumpy', 2);
  assert.deepEqual(at.over, { winners: [0], reason: 'Fewest guesses: the word was crane', scores: [1, 2, 7] });
  assert.deepEqual((at.view(2) as View).everyone.map((one: Seen) => one.words.length), [1, 2, 6]);
  assert.equal((at.view(2) as View).everyone[1]!.words[0], 'stare', 'once it is over all is shown');
});

test('a race: level on guesses, the first to finish wins; and nobody may', () => {
  const at = hiding(['crane'], {}, 2);
  guess(at, 'stare crane', 1);
  guess(at, 'moist crane', 0);
  assert.deepEqual(at.over, { winners: [1], reason: 'First to solve it with 2 guesses: the word was crane', scores: [2, 2] });
  const none = hiding(['crane'], {}, 2);
  for (const seat of [0, 1]) guess(none, 'about moist pound light fluff jumpy', seat);
  assert.deepEqual(none.over, { winners: [], reason: 'Nobody solved it: the word was crane', scores: [7, 7] });
});

test('together: one board, everyone guesses, and all win or none', () => {
  const at = hiding(['crane'], { way: 'together' }, 2);
  guess(at, 'stare', 0);
  assert.deepEqual((at.view(1) as View).board.words, ['stare']);
  assert.match(at.refused({ word: 'stare' }, 1), /already/);
  assert.equal(game.say(at.state, 1, { word: 'Crane' }), 'crane');
  guess(at, 'crane', 1);
  assert.deepEqual(at.over?.winners, [0, 1]);
});

test('every hidden word can be played, and has the right length', () => {
  for (const letters of [4, 5, 6, 7]) {
    const words = answerWords(letters);
    assert.ok(words.length > 500, `${words.length} words of ${letters}`);
    for (const word of words) assert.ok(word.length === letters && shortDictionary().isWord(word), word);
  }
  const at = start(game, { boards: 4 });
  assert.equal(new Set(at.state.boards[0]!.answers).size, 4);
});

test('the hard computer player spends its last guess on a word that can be right', () => {
  // Might, night, right, fight, sight and light are left, so a word that parts them would tell more.
  for (let seed = 1; seed <= 10; seed++) {
    const at = start(game, { guesses: 5 }, { seats: 1, seed });
    at.state.boards[0]!.answers = ['light'];
    guess(at, 'eight thigh geese teeth');
    const { word } = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!;
    assert.deepEqual(marksOf('eight', word), [0, 2, 2, 2, 2], word);
  }
});

test('the puzzle of the day is the same for everyone, and tells nothing', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25' }).ok);
    assert.ok(table.send(who, 'move', { move: { word: 'stare' } }).ok);
    const view = table.view(who);
    assert.equal(view.may.undo, false);
    assert.equal((view.game as View).board.boards[0]!.answer, null);
    return (view.game as View).board.boards[0]!.marks;
  };
  assert.deepEqual(day(1), day(2));
});

test('a harder computer player needs fewer guesses', () => {
  const average = ([1, 2, 3] as const).map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const at = start(game, {}, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      sum += at.over.scores?.[0] ?? 7;
    }
    return sum / 25;
  });
  assert.ok(average[0]! > average[1]! + 0.4 && average[1]! > average[2]! + 0.4, average.join(', '));
});
