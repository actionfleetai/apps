import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rng } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { CLUES, shortDictionary } from '../../kit/words/index.ts';
import { SLY } from './clues.ts';
import { slotsOf, type Slot } from './grid.ts';
import { GRIDS } from './grids.ts';
import { game, type Action, type Board, type View } from './rules.ts';

/** Mostly good letters, so that a random game ends, and now and then anything at all. */
function anyMove(view: View, rng: Rng, seat: number): unknown {
  const at = rng.below(view.board.cells.length);
  if (rng.chance(1, 5)) return rng.pick<unknown>([{ do: 'set', at, letter: rng.pick([...'aeinrst']) }, { do: 'clear', at }, { do: 'check' }, { do: 'tell', at }, { do: 'set', at, letter: '#' }, {}]);
  return game.bot(view, { seat, level: 2, options: {} as never, moves: null, rng });
}
testGame(game, import.meta.url, { anyMove, longest: 700 });

// ---------- the grids and the clues ----------

const wordIn = (grid: string, slot: Slot) => slot.cells.map((at) => grid[at]).join('');
const grids = Object.entries(GRIDS).flatMap(([size, text]) => text.split(' ').map((grid) => ({ size: Number(size), grid, slots: slotsOf(grid, Number(size)) })));

test('words are numbered as in any crossword', () => {
  const slots = slotsOf('ab#cdefg#', 3);
  assert.deepEqual(slots.map(({ number, down, cells }) => `${number}${down ? 'd' : 'a'} ${cells.join('')}`), ['1a 01', '3a 345', '4a 67', '1d 036', '2d 147']);
});

test('every grid is whole: each square is in a word across and one down, and each word has a clue', () => {
  assert.ok(grids.length >= 150, `${grids.length} grids`);
  assert.equal(new Set(grids.map((one) => one.grid)).size, grids.length);
  for (const { size, grid, slots } of grids) {
    assert.equal(grid.length, size * size);
    for (let at = 0; at < grid.length; at++) assert.equal(slots.filter((slot) => slot.cells.includes(at)).length, grid[at] === '#' ? 0 : 2, grid);
    assert.equal([...grid].reverse().map((one) => one === '#').join(), [...grid].map((one) => one === '#').join(), `${grid} is not the same turned half round`);
    const words = slots.map((slot) => wordIn(grid, slot));
    assert.equal(new Set(words).size, words.length, grid);
    for (const word of words) {
      assert.ok(word.length >= 3 && shortDictionary().isWord(word), word);
      assert.equal(CLUES[word]?.length, 2, word);
    }
  }
});

test('no clue gives away a word of its grid', () => {
  for (const { grid, slots } of grids) {
    const words = slots.map((slot) => wordIn(grid, slot));
    for (const word of words) {
      for (const clue of [...CLUES[word]!, SLY[word] ?? '']) {
        const said = clue.toLowerCase().split(/[^a-z]+/);
        for (const other of words) assert.ok(!said.includes(other), `${other} is in the clue for ${word}: ${clue}`);
      }
    }
  }
});

test('clues with a twist are short, and each points to one word', () => {
  const all = Object.values(CLUES).flat();
  const plain = (clue: string) => clue.toLowerCase().replace(/[^a-z0-9_]+/g, ' ').trim();
  const said = new Set(all.map(plain));
  for (const [word, clue] of Object.entries(SLY)) {
    assert.ok(CLUES[word], `${word} is not in the list`);
    assert.ok(clue.length >= 3 && clue.length <= 50, `${word}: ${clue}`);
    assert.match(clue, /^[ -~]+$/);
    assert.ok(!said.has(plain(clue)), `${word}: ${clue} is there already`);
    said.add(plain(clue));
    assert.ok(!plain(clue).split(' ').some((one) => one === word || one === `${word}s` || one === `${word}ed` || one === `${word}ing`), `${word}: ${clue}`);
  }
});

// ---------- playing ----------

type Trial = ReturnType<typeof start<any, Action>>;
const boardOf = (at: Trial, seat = 0): Board => at.state.boards[at.state.shared ? 0 : seat];
/** The n-th empty square, its letter, and one that is wrong there. */
function gap(at: Trial, n = 0, seat = 0): { at: number; right: string; bad: string } {
  const { cells, answer } = boardOf(at, seat);
  const square = [...cells].flatMap((one, k) => (one === '.' ? [k] : []))[n]!;
  return { at: square, right: answer[square]!, bad: answer[square] === 'x' ? 'q' : 'x' };
}
const right = (at: Trial, n = 0, seat = 0) => ({ do: 'set' as const, at: gap(at, n, seat).at, letter: gap(at, n, seat).right });
const wrong = (at: Trial, n = 0, seat = 0) => ({ do: 'set' as const, at: gap(at, n, seat).at, letter: gap(at, n, seat).bad });
const gaps = (at: Trial, seat = 0) => boardOf(at, seat).cells.split('.').length - 1;
const finish = (at: Trial, seat = 0) => {
  while (!at.over && gaps(at, seat)) at.play(right(at, 0, seat), seat);
};

test('it is solved when every letter is right', () => {
  for (const options of [{}, { size: 6 }, { size: 7, check: 'show' }, { check: 'none', help: false }, { start: true }] as Record<string, string | number | boolean>[]) {
    const at = start(game, options, { seats: 1 });
    finish(at);
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
    assert.equal(at.view(0).board.answer, at.view(0).board.cells);
  }
});

test('the answer stays hidden while it is on', () => {
  for (const check of ['show', 'ask', 'none']) {
    const at = start(game, { check }, { seats: 2 });
    at.play(wrong(at), 0);
    for (const seat of [0, 1, null]) {
      const seen = at.view(seat);
      assert.equal(seen.board.answer, null);
      assert.ok(!JSON.stringify(seen).includes(boardOf(at).answer));
    }
    assert.deepEqual(at.view(0).board.wrong, check === 'show' ? [0].map(() => [...boardOf(at).cells].indexOf(gap(at).bad)) : []);
  }
});

test('a move of the wrong shape is refused', () => {
  const at = start(game, { size: 6 }, { seats: 1 });
  const black = boardOf(at).answer.indexOf('#');
  at.refused({ do: 'set', at: black, letter: 'a' });
  const { at: square } = gap(at);
  for (const letter of ['A', '', 'ab', '#', '.', 5, null, ['a']]) at.refused({ do: 'set', at: square, letter } as never);
  for (const one of [-1, 36, 0.5, '0', undefined]) at.refused({ do: 'set', at: one, letter: 'a' } as never);
  at.refused({ do: 'jump', at: square, letter: 'a' } as never);
  at.refused({ do: 'clear', at: square });
});

test('a letter can be written over and rubbed out, and the same one twice is no move', () => {
  const at = start(game, {}, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, letter: one.bad });
  at.refused({ do: 'set', at: one.at, letter: one.bad });
  at.play({ do: 'set', at: one.at, letter: one.right }).play({ do: 'clear', at: one.at });
  assert.equal(at.view(0).board.cells[one.at], '.');
  assert.equal(at.view(0).board.by[one.at], -1);
});

test('shown at once: a wrong letter is struck out, a right one stays', () => {
  const at = start(game, { check: 'show' }, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, letter: one.bad });
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
  assert.equal(at.view(0).progress[0]!.done, 0);
  at.play({ do: 'set', at: one.at, letter: one.right });
  assert.deepEqual(at.view(0).board.wrong, []);
  at.refused({ do: 'set', at: one.at, letter: one.bad });
  at.refused({ do: 'clear', at: one.at });
  at.refused({ do: 'check' });
});

test('shown at once: a word is told when its last letter is in', () => {
  const at = start(game, { check: 'show' }, { seats: 1 });
  const { answer, size } = boardOf(at);
  const [first] = slotsOf(answer, size);
  for (const [n, square] of first!.cells.entries()) {
    assert.equal(at.notes.filter((note) => note.kind === 'score').length, 0, `after ${n}`);
    at.play({ do: 'set', at: square, letter: answer[square]! });
  }
  assert.deepEqual(at.notes.filter((note) => note.kind === 'score').map((note) => (note.data as { cells: number[] }).cells), [first!.cells]);
});

test('when asked: nothing is told before Check, not by the sounds or the progress either', () => {
  const at = start(game, {}, { seats: 1 });
  const [one, two] = [gap(at, 0), gap(at, 1)];
  at.refused({ do: 'check' });
  at.play({ do: 'set', at: one.at, letter: one.bad }).play({ do: 'set', at: two.at, letter: two.right });
  assert.ok(at.notes.every((note) => note.kind !== 'wrong' && note.kind !== 'score'));
  assert.equal(at.view(0).progress[0]!.done, 2);
  assert.deepEqual(at.view(0).board.wrong, []);
  at.play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
  // What is struck out already is not new.
  at.refused({ do: 'check' });
  assert.deepEqual(at.view(0).board.sure, [two.at]);
  at.refused({ do: 'clear', at: two.at });
  at.play({ do: 'set', at: one.at, letter: one.right });
  assert.deepEqual(at.view(0).board.wrong, []);
  at.play({ do: 'check' });
  assert.equal(at.notes.at(-1)!.kind, 'right');
  at.refused({ do: 'check' });
});

test('a full grid with a mistake is not solved, and nothing says where it is', () => {
  const at = start(game, { check: 'none', help: false }, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, letter: one.bad });
  while (gaps(at)) at.play(right(at));
  assert.equal(at.over, null);
  assert.deepEqual(at.view(0).board.wrong, []);
  at.refused({ do: 'check' });
  at.refused({ do: 'tell', at: one.at });
  at.play({ do: 'set', at: one.at, letter: one.right });
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});

test('a letter shown is right, stays, and is told at the end', () => {
  const at = start(game, {}, { seats: 1 });
  const one = gap(at, 3);
  at.play({ do: 'tell', at: one.at });
  assert.equal(at.view(0).board.cells[one.at], one.right);
  assert.deepEqual(at.view(0).board.told, [one.at]);
  at.refused({ do: 'tell', at: one.at });
  at.refused({ do: 'clear', at: one.at });
  finish(at);
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved, with 1 letter shown' });
});

test('letters to start with: as many as the grid is wide, and they are no progress', () => {
  for (const size of [5, 6, 7]) {
    const at = start(game, { size, start: true }, { seats: 1 });
    const { given, cells, answer } = boardOf(at);
    assert.equal(given.length, size);
    for (const square of given) assert.equal(cells[square], answer[square]);
    assert.deepEqual(at.view(0).progress[0], { done: 0, of: gaps(at), score: null });
    at.refused({ do: 'clear', at: given[0]! });
  }
});

test('given up alone: it is lost, and the answer shows', () => {
  const at = start(game, { check: 'none', help: false }, { seats: 1 });
  at.play(wrong(at)).play({ do: 'give' });
  assert.deepEqual(at.over, { winners: [], reason: 'Given up' });
  assert.equal(at.view(0).board.answer, boardOf(at).answer);
  assert.equal(at.view(0).board.wrong.length, 1);
  start(game, {}, { seats: 2 }).refused({ do: 'give' }, 0);
});

test('given up at the table: the answer shows to everyone', () => {
  for (const seats of [1, 2]) {
    const table = new TestTable(game);
    assert.ok(table.send(1, 'open', { seats }).ok);
    if (seats > 1) assert.ok(table.send(2, 'sit').ok);
    assert.equal((table.view(1).game as View).board.answer, null);
    assert.ok(table.send(1, 'resign').ok);
    for (const who of [1, 3]) assert.match((table.view(who).game as View).board.answer ?? '', /^[a-z#]{25}$/);
  }
});

test('a race: the same crossword for all, each on their own grid, and the first to finish wins', () => {
  const at = start(game, {}, { seats: 3 });
  assert.equal(new Set(at.state.boards.map((board: Board) => board.answer + board.clues.join())).size, 1);
  at.refused({ do: 'tell', at: gap(at).at }, 1);
  at.play(right(at, 0, 1), 1);
  assert.ok(!at.view(0).board.cells.includes(boardOf(at, 1).cells.replace(/[.#]/g, '')));
  assert.equal(at.view(0).progress[1]!.done, 1);
  assert.equal(at.view(null).board.cells.replace(/[.#]/g, ''), '', 'whoever watches reads no letters');
  finish(at, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
});

test('together: one grid, everyone writes, and it knows who wrote what', () => {
  const at = start(game, { way: 'together' }, { seats: 3 });
  at.play(right(at), 0).play(right(at), 1).play(right(at), 1);
  assert.deepEqual(at.view(2).written, [1, 2, 0]);
  const { hand, by } = at.view(0).board;
  assert.equal(by[hand[1]!], 1);
  // One may correct what another wrote.
  const one = gap(at);
  at.play({ do: 'set', at: one.at, letter: one.bad }, 0).play({ do: 'set', at: one.at, letter: one.right }, 2);
  at.play({ do: 'tell', at: gap(at).at }, 2);
  finish(at, 1);
  assert.deepEqual(at.over?.winners, [0, 1, 2]);
});

test('the clues are as hard as asked, and all are for their words', () => {
  for (const clues of ['easy', 'medium', 'hard']) {
    for (let seed = 1; seed < 12; seed++) {
      const at = start(game, { clues }, { seats: 1, seed });
      const { answer } = boardOf(at);
      for (const { clue, cells } of at.view(0).board.words) {
        const word = cells.map((square: number) => answer[square]).join('');
        assert.ok([...CLUES[word]!, ...(clues === 'hard' && SLY[word] ? [SLY[word]] : [])].includes(clue), `${word}: ${clue}`);
        if (clues === 'hard' && SLY[word]) assert.equal(clue, SLY[word]);
      }
    }
  }
});

test('the computer player solves every way of playing by the clues, and mends mistakes', () => {
  for (const level of [1, 2, 3] as const) {
    const at = start(game, { size: 7, clues: 'hard' }, { seats: 1, seed: level });
    at.play(wrong(at, 5)).play(wrong(at, 9));
    for (let n = 0; n < 120 && !at.over; n++) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
    assert.deepEqual(at.over?.winners, [0]);
  }
});

test('the computer player thinks before each word: easy takes minutes, and each level is quicker', () => {
  const seconds = (level: 1 | 2 | 3, seed: number) => {
    const at = start(game, {}, { seats: 1, seed });
    const { rng } = at.ctx();
    let ms = 0;
    while (!at.over) {
      ms += game.pace!(at.state, 0, level);
      at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng })!);
    }
    return ms / 1000;
  };
  for (let seed = 1; seed <= 20; seed++) {
    const [easy, medium, hard] = [seconds(1, seed), seconds(2, seed), seconds(3, seed)];
    assert.ok(easy > 120 && easy > medium * 1.3 && medium > hard * 1.3, `${easy}, ${medium} and ${hard} seconds`);
    assert.ok(hard > 25, `hard took ${hard} seconds`);
  }
});

test('a letter shown cannot be hidden by taking it back', () => {
  for (const help of [true, false]) {
    const table = new TestTable(game);
    assert.ok(table.send(1, 'open', { seats: 1, options: { help } }).ok);
    const at = (table.view(1).game as View).board.cells.indexOf('.');
    assert.ok(table.send(1, 'move', { move: help ? { do: 'tell', at } : { do: 'set', at, letter: 'q' } }).ok);
    assert.equal(table.send(1, 'undo').ok, !help);
  }
});

test('a table: play, take back, and the puzzle of the day', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1, options: { help: false } }).ok);
  const cells = () => (table.view(1).game as View).board.cells;
  const before = cells();
  const at = before.indexOf('.');
  assert.ok(table.send(1, 'move', { move: { do: 'set', at, letter: 'q' } }).ok);
  assert.notEqual(cells(), before);
  assert.ok(table.send(1, 'undo').ok);
  assert.equal(cells(), before);
  const day = () => {
    const one = new TestTable(game);
    assert.ok(one.send(1, 'open', { seats: 1, day: '2026-12-25', options: game.daily!.options }).ok);
    return JSON.stringify((one.view(1).game as View).board.words);
  };
  assert.equal(day(), day());
});
