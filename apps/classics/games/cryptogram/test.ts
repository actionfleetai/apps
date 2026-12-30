import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rng, Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { QUOTES } from '../../kit/words/index.ts';
import { ENGLISH, nameOf } from './code.ts';
import { arrange, wordsOf } from './fit.ts';
import { game, recognise, sayings, type Move, type Seen } from './rules.ts';

type View = { board: Seen };
const ask = (level: 1 | 2 | 3, rng: Rng, seat = 0) => ({ seat, level, options: {} as never, moves: null, rng });

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove(view: View, rng: Rng, seat: number): unknown {
  if (rng.chance(1, 4)) return rng.pick<unknown>([{ code: rng.below(26), letter: rng.pick([...ENGLISH]) }, { code: rng.below(26), letter: '' }, { code: 1 }, { code: 'a', letter: 'b' }, { code: 3, letter: 'EE' }]);
  return game.bot(view as never, ask(2, rng, seat));
}
testGame(game, import.meta.url, { anyMove, longest: 900, think: 100 });

const TEXT = 'Do as you would be done by.';
/** A table with a text of our own, in which A is written as B, B as C, and so on. */
function writing(text = TEXT, options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, { given: 0, ...options }, { seats });
  for (const board of at.state.boards) {
    board.cells = [...text.toLowerCase()].map((sign) => (/[a-z]/.test(sign) ? codeOf(sign) : sign));
    board.answer = Array.from({ length: 26 }, (_, code) => (board.cells.includes(code) ? letterOf(code) : ''));
    board.found = Array(26).fill('');
    board.given = [];
    board.quote = { text, by: 'Proverb' };
  }
  return at;
}
const codeOf = (letter: string) => (letter.charCodeAt(0) - 96) % 26;
const letterOf = (code: number) => String.fromCharCode(97 + ((code + 25) % 26));
const is = (letter: string, wrote = letter): Move => ({ code: codeOf(letter), letter: wrote });
const kinds = (at: ReturnType<typeof writing>) => at.notes.map((note) => note.kind);

test('the code: every letter has one of its own, never itself, and all else is left as it is', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const at = start(game, {}, { seats: 1, seed });
    const { cells, answer, quote } = at.state.boards[0]!;
    assert.equal(cells.map((one) => (typeof one === 'number' ? answer[one] : one)).join(''), quote.text.toLowerCase());
    const used = answer.filter(Boolean);
    assert.equal(new Set(used).size, used.length);
    answer.forEach((letter, code) => assert.notEqual(letter, String.fromCharCode(97 + code)));
  }
});

test('letters given: as many as asked for, right, and they stay', () => {
  for (const given of [0, 2, 4]) {
    const at = start(game, { given }, { seats: 1, seed: 9 });
    const { board } = at.view(0);
    assert.equal(board.given.length, given);
    assert.equal(board.found.filter(Boolean).length, given);
    for (const code of board.given) {
      assert.equal(board.found[code], at.state.boards[0]!.answer[code]);
      at.refused({ code, letter: '' });
      at.refused({ code, letter: board.found[code] === 'q' ? 'z' : 'q' });
    }
  }
});

test('length: short, long or any', () => {
  assert.equal(sayings('any').length, QUOTES.length);
  assert.ok(sayings('short').length > 60 && sayings('short').every(({ text }) => text.length <= 55));
  assert.ok(sayings('long').length > 60 && sayings('long').every(({ text }) => text.length >= 65));
});

test('a letter goes in all its places, and the last one solves it', () => {
  const at = writing();
  for (const letter of 'doasyuwlben') at.play(is(letter));
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  assert.equal(at.view(0).board.quote!.by, 'Proverb');
});

test('whose words they are, and the answer, are told at the end only', () => {
  const at = writing();
  for (const letter of 'doasyuwlbe') at.play(is(letter));
  assert.equal(at.view(0).board.quote, null);
  assert.equal(at.view(0).board.answer, null);
  assert.ok(!JSON.stringify(at.view(0)).includes('Proverb'));
});

test('wrong letters shown: told at once, may be changed, and a right one stays', () => {
  const at = writing();
  at.play(is('d', 'q'));
  assert.deepEqual(at.view(0).board.wrong, [codeOf('d')]);
  assert.ok(kinds(at).includes('wrong'));
  at.play(is('d'));
  assert.deepEqual(at.view(0).board.wrong, []);
  at.refused(is('d', 'x'));
  at.refused(is('d', ''));
  assert.match(at.refused(is('o', 'd')), /^D is in its place already: it is E/);
});

test('wrong letters not shown: nothing tells, even when every letter is in', () => {
  const at = writing(TEXT, { shown: false });
  for (const letter of 'doasyuwl') at.play(is(letter));
  at.play(is('b', 'n'));
  at.play(is('n', 'b'));
  at.play(is('e'));
  const { board, progress } = at.view(0);
  assert.deepEqual(board.wrong, []);
  assert.deepEqual([progress[0]!.done, progress[0]!.of], [11, 11]);
  assert.equal(at.over, null);
  assert.ok(!kinds(at).some((kind) => kind === 'wrong' || kind === 'score'));
  at.play(is('b'));
  at.play(is('n'));
  assert.ok(at.over);
});

test('a letter used again moves', () => {
  const at = writing(TEXT, { shown: false });
  at.play(is('d', 'e'));
  at.play(is('o', 'e'));
  const { found } = at.view(0).board;
  assert.equal(found[codeOf('d')], '');
  assert.equal(found[codeOf('o')], 'e');
});

test('clearing a place, and what cannot be written', () => {
  const at = writing(TEXT, { shown: false });
  at.refused(is('d', ''));
  at.play(is('d', 'k'));
  at.refused(is('d', 'k'));
  at.play(is('d', ''));
  assert.equal(at.view(0).board.found[codeOf('d')], '');
  for (const letter of ['1', 'E', 'ab', 'é', ' ']) at.refused(is('d', letter));
  assert.match(at.refused(is('z', 'e')), /not in the text/);
});

test('a whole word is noted, with an apostrophe as part of it', () => {
  const at = writing("It's so.");
  at.play(is('t'));
  at.play(is('i'));
  assert.ok(!kinds(at).includes('score'));
  at.play(is('s'));
  assert.deepEqual(at.notes.find((note) => note.kind === 'score')!.data, { cells: [0, 1, 3] });
});

test('a race: the first to read it wins, and nobody sees the letters of another', () => {
  const at = writing(TEXT, {}, 2);
  at.play(is('d'), 1);
  assert.ok(at.view(0).board.found.every((letter: string) => !letter));
  assert.ok(at.view(null).board.found.every((letter: string) => !letter));
  assert.equal(at.view(0).progress[1]!.done, 1);
  for (const letter of 'oasyuwlben') at.play(is(letter), 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
  assert.equal(at.view(0).board.answer![codeOf('d')], 'd', 'whoever did not solve it sees what it was');
});

test('given up at the table: the answer shows to all once it is over, and never before', () => {
  for (const seats of [1, 2, 3]) {
    const table = new TestTable(game);
    assert.ok(table.send(1, 'open', { seats }).ok);
    for (let who = 2; who <= seats; who++) assert.ok(table.send(who, 'sit').ok);
    const answers = () => [1, 2, 3, 4].map((who) => (table.view(who).game as View).board.answer);
    assert.deepEqual(answers(), [null, null, null, null]);
    assert.ok(table.send(1, 'resign').ok);
    // Of three, the other two play on.
    if (seats === 3) assert.deepEqual(answers(), [null, null, null, null]);
    else for (const answer of answers()) assert.ok(answer?.some((letter) => letter));
  }
});

test('together: one sheet, and all have solved it', () => {
  const at = writing(TEXT, { way: 'together' }, 2);
  [...'doasyuwlben'].forEach((letter, n) => at.play(is(letter), n % 2));
  assert.deepEqual(at.over!.winners, [0, 1]);
});

test('numbers: the same code, written from 1 to 26', () => {
  const at = writing(TEXT, { code: 'numbers' });
  assert.equal(at.view(0).board.kind, 'numbers');
  assert.equal(game.say(at.state, 0, is('d')), '5 is D');
});

test('no two sayings have the same shape, so a hint is always right', () => {
  for (const { text } of QUOTES) {
    const cells = [...text.toLowerCase()].map((sign) => (/[a-z]/.test(sign) ? codeOf(sign) : sign));
    assert.equal(cells.map((one) => (typeof one === 'number' ? recognise(cells)![one] : one)).join(''), text.toLowerCase());
  }
});

test('a hint mends a wrong letter first, and solves it to the end', () => {
  const at = start(game, { given: 0, shown: false }, { seats: 1, seed: 4 });
  const code = at.state.boards[0]!.cells.find((one) => typeof one === 'number') as number;
  const truth = at.state.boards[0]!.answer[code]!;
  at.play({ code, letter: truth === 'q' ? 'z' : 'q' });
  assert.deepEqual(game.bot(at.view(0), ask(3, at.ctx().rng)), { code, letter: truth });
  while (!at.over) at.play(game.bot(at.view(0), ask(3, at.ctx().rng))!);
});

test('a computer player never guesses that a letter stands for itself', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const at = start(game, { shown: false }, { seats: 1, seed });
    while (!at.over) {
      const move = game.bot(at.view(0), ask(1, at.ctx().rng))!;
      assert.notEqual(move.letter.toUpperCase(), nameOf('letters', move.code), `seed ${seed}`);
      at.play(move);
    }
  }
});

test('a harder computer player needs less time', () => {
  const times = ([1, 2, 3] as const).map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const at = start(game, { shown: false }, { seats: 1, seed });
      while (!at.over) {
        sum += game.pace!(at.state, 0, level);
        at.play(game.bot(at.view(0), ask(level, at.ctx().rng))!);
      }
    }
    return sum / 20_000;
  });
  assert.ok(times[0]! > 1.5 * times[1]! && times[1]! > 1.5 * times[2]!, times.join(', '));
  assert.ok(times[2]! > 60 && times[0]! > 420 && times[0]! < 720, times.join(', '));
});

test('the puzzle of the day: the same for everyone, and nothing tells what is wrong', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
    return (table.view(who).game as View).board;
  };
  assert.deepEqual(day(1), day(2));
  assert.equal(day(1).shown, false);
});

test('every saying fits a phone, and so would one of 160 characters, with no word broken', () => {
  const longest = 'To be, or not to be, that is the question: whether it is nobler in the mind to suffer the slings and arrows of outrageous fortune, or to take arms against a sea.';
  assert.ok(longest.length >= 160);
  const cellsOf = (text: string) => [...text.toLowerCase()].map((sign) => (/[a-z]/.test(sign) ? codeOf(sign) : sign));
  /** Room for the sheet at 390 × 844, at 360 × 640 and beside the players on a wide screen, and the smallest cell there. */
  for (const [width, height, least] of [[374, 490, 20], [344, 320, 14], [900, 540, 36]] as const) {
    for (const text of [longest, ...QUOTES.map((quote) => quote.text)]) {
      const words = wordsOf(cellsOf(text));
      const fit = arrange(words, width, height);
      assert.ok(fit.cell >= least, `${width} × ${height}: cells of ${fit.cell} for “${text}”`);
      assert.ok(fit.width <= width && fit.height <= height && fit.lines.length * fit.row + 2 * fit.edge <= height + 1, text);
      assert.deepEqual(fit.lines.flat(), words);
    }
  }
});

test('arrows go through the places in order, and to the nearest one above and below', () => {
  const cells = [...'on we go'].map((sign) => (sign === ' ' ? sign : codeOf(sign)));
  const fit = arrange(wordsOf(cells), 150, 400);
  assert.deepEqual(fit.lines.map((line) => line.length), [1, 1, 1]);
  assert.deepEqual([fit.beside(1, 1), fit.beside(0, -1), fit.beside(7, 1)], [3, 7, 0]);
  assert.deepEqual([fit.above(0, 1), fit.above(4, 1), fit.above(1, -1)], [3, 7, 7]);
});
