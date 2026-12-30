import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gridOf, rngOver, seeded, type Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { isBlocked } from '../../kit/words/block.ts';
import { CATEGORIES, QUOTES, wordsIn } from '../../kit/words/index.ts';
import { isUnkind } from './kind.ts';
import { entries, unkind } from './kind.make.ts';
import { colsOf, lay, lettersOf, lineOf, mostWords, readAll, type Directions, type Laid } from './lay.ts';
import { game, type List, type Sweep, type View } from './rules.ts';

testGame(game, import.meta.url, {
  longest: 900,
  // Now and then a sweep that marks nothing; otherwise what a player would find.
  anyMove(view: View, rng) {
    const { letters } = view.board;
    if (rng.chance(1, 5)) return rng.pick([{ from: rng.below(letters.length), to: rng.below(letters.length) }, { from: 0, to: letters.length }, { from: 1.5, to: 3 }, { from: '0', to: 2 }, {}]);
    return game.bot(view, { seat: 0, level: 2, options: {} as never, moves: null, rng });
  },
});

type Trial = ReturnType<typeof begin>;
const begin = (options: Record<string, Value> = {}, seats = 1, seed = 1) => start(game, options, { seats, seed });
/** Where a word lies, by its place among the words that were drawn. */
const sweep = (at: Trial, word: number): Sweep => ({ from: at.state.boards[0]!.lines[word]![0], to: at.state.boards[0]!.lines[word]![1] });
const find = (at: Trial, words: number[], seat = 0) => words.forEach((word) => at.play(sweep(at, word), seat));
const every = (at: Trial) => at.state.boards[0]!.words.map((_: string, n: number) => n);

// ---------- marking words ----------

test('a word is marked from either end, once', () => {
  const at = begin();
  const { from, to } = sweep(at, 0);
  at.play({ from: to, to: from });
  assert.equal((at.view(0) as View).board.found.length, 1);
  assert.match(at.refused({ from, to }), /marked already/);
  assert.match(at.refused({ from: to, to: from }), /marked already/);
  assert.equal((at.view(0) as View).board.found.length, 1);
});

test('what is not on the list is refused, and costs nothing', () => {
  const at = begin();
  const { cols, letters } = at.state.boards[0]!;
  assert.match(at.refused({ from: 0, to: cols + 2 }), /straight line/);
  assert.match(at.refused({ from: 0, to: 0 }), new RegExp(`“${letters[0]!.toUpperCase()}” is not on the list`));
  const { from, to } = sweep(at, 0);
  // All of it but the last letter is not the word.
  const line = lineOf(gridOf(cols, at.state.boards[0]!.rows), from, to)!;
  assert.match(at.refused({ from, to: line.at(-2)! }), /not on the list/);
  for (const junk of [null, 5, 'tiger', [], {}, { from }, { from, to: null }, { from: -1, to }, { from, to: letters.length }, { from: `${from}`, to }]) at.refused(junk as never);
  assert.deepEqual((at.view(0) as View).board.found, []);
});

test('every word found: it is over', () => {
  const at = begin();
  find(at, every(at).slice(1));
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0]);
  find(at, [0]);
  assert.deepEqual(at.over, { winners: [0], reason: 'Every word is found' });
  assert.deepEqual(at.turn, []);
});

// ---------- with others ----------

test('a race: the same grid for all, and the first to find every word wins', () => {
  const at = begin({}, 3);
  assert.equal(new Set(at.state.boards.map((board: Laid) => board.letters)).size, 1);
  find(at, [0, 1], 1);
  // What one has found, nobody else sees or hears: only how much.
  assert.deepEqual((at.view(0) as View).board.found, []);
  assert.deepEqual((at.view(0) as View).progress.map((one) => one.done), [0, 2, 0]);
  assert.ok(at.notes.every((note) => note.only?.join() === '1'));
  assert.equal(game.say(at.state, 1, sweep(at, 2)), '', 'everyone reads the list of moves');
  find(at, [0], 0);
  find(at, every(at).slice(2), 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'First to find every word' });
  const seen = (at.view(0) as View).board;
  assert.equal(seen.missed.length, seen.clues.length - 1, 'now the others see where the rest was');
});

test('given up at the table: where the words were shows once it is over, and never before', () => {
  for (const seats of [1, 2]) {
    const table = new TestTable(game);
    assert.ok(table.send(1, 'open', { seats, options: { words: 15, saying: true } }).ok);
    if (seats > 1) assert.ok(table.send(2, 'sit').ok);
    const boards = () => [1, 2, 3].map((who) => (table.view(who).game as View).board);
    for (const { missed, saying } of boards()) assert.deepEqual([missed, saying], [[], null]);
    assert.ok(table.send(1, 'resign').ok);
    for (const { missed, saying, clues } of boards()) assert.ok(missed.length === clues.length && saying);
  }
});

test('claim: a word belongs to who marks it first, and the most words win', () => {
  const at = begin({ way: 'claim', words: 10 }, 3);
  find(at, [0, 1, 2, 3, 4], 2);
  assert.match(at.refused(sweep(at, 0), 1), /marked already/);
  find(at, [5, 6, 7], 0);
  assert.equal(game.say(at.state, 1, sweep(at, 8)), at.state.boards[0]!.words[8]!.toUpperCase());
  find(at, [8], 1);
  assert.equal(at.over, null, 'it goes on to the last word');
  find(at, [9], 1);
  assert.deepEqual(at.over, { winners: [2], reason: '5 of 10 words', scores: [3, 2, 5] });
  assert.deepEqual((at.view(1) as View).board.found.map((one) => one.seat), [2, 2, 2, 2, 2, 0, 0, 0, 1, 1]);
});

test('claim: level at the top is shared, and all level is a draw', () => {
  const three = begin({ way: 'claim', words: 10 }, 3);
  find(three, [0, 1, 2, 3], 0);
  find(three, [4, 5, 6, 7], 1);
  find(three, [8, 9], 2);
  assert.deepEqual(three.over, { winners: [0, 1], reason: '4 words each', scores: [4, 4, 2] });
  const two = begin({ way: 'claim', words: 10 }, 2);
  find(two, [0, 1, 2, 3, 4], 0);
  find(two, [5, 6, 7, 8, 9], 1);
  assert.deepEqual(two.over, { winners: [], reason: 'Everyone found as many words', scores: [5, 5] });
});

test('claim takes two or more; the others one', () => {
  assert.deepEqual((game.seats as (o: unknown) => unknown)({ way: 'claim' }), [2, 4]);
  assert.deepEqual((game.seats as (o: unknown) => unknown)({ way: 'race' }), [1, 4]);
});

test('together: one grid, and all have done it', () => {
  const at = begin({ way: 'together' }, 2);
  const [first, ...rest] = every(at);
  find(at, [first!], 0);
  assert.equal((at.view(1) as View).board.found.length, 1);
  find(at, rest, 1);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Every word is found' });
});

// ---------- the list ----------

test('a hidden list tells no more than it says', () => {
  for (const list of ['first', 'lengths'] as List[]) {
    const at = begin({ list, words: 10 });
    const { words } = at.state.boards[0]!;
    const shown = () => JSON.stringify({ ...(at.view(0) as View).board, letters: '' });
    for (const word of words) assert.ok(!shown().includes(word), `${list} shows ${word}`);
    const { clues, missed } = (at.view(0) as View).board;
    assert.deepEqual(missed, []);
    assert.deepEqual(clues.map((one) => one.length).sort(), words.map((word: string) => word.length).sort());
    assert.deepEqual(clues.map((one) => one.first).sort(), words.map((word: string) => (list === 'first' ? word[0]! : '')).sort());
    assert.equal(game.moves(at.state, 0), null, 'the moves would show where the words are');
    find(at, [3]);
    const seen = (at.view(0) as View).board;
    assert.equal(seen.clues[seen.found[0]!.clue]!.word, words[3], 'a word that is found is shown');
    find(at, every(at).filter((n: number) => n !== 3));
    assert.ok((at.view(0) as View).board.clues.every((one) => one.word));
  }
});

test('the computer player reads a hidden list right to its end', () => {
  for (const { id } of CATEGORIES) {
    const at = begin({ list: 'lengths', words: 10, category: id, directions: 'all' }, 1, 7);
    while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!);
  }
});

test('an easy computer player sees what runs across first', () => {
  const at = begin({ directions: 'all' });
  const { cols } = at.state.boards[0]!;
  const steps: number[] = [];
  while (!at.over) {
    const move = game.bot(at.view(0), { seat: 0, level: 1, options: at.options as never, moves: null, rng: at.ctx().rng })!;
    const [a, b] = lineOf(gridOf(cols, 12), move.from, move.to)!;
    steps.push(b! - a!);
    at.play(move);
  }
  const across = steps.filter((one) => one === 1).length, down = steps.filter((one) => one === cols).length;
  assert.ok(across && down);
  assert.deepEqual(steps.slice(0, across + down), [...Array(across).fill(1), ...Array(down).fill(cols)]);
});

test('harder computer players are quicker, and slower as the list runs out', () => {
  const at = begin({}, 2);
  const [easy, medium, hard] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level));
  assert.ok(easy! > medium! && medium! > hard! && hard! > 1500, `${easy} ${medium} ${hard}`);
  assert.ok(easy! < 30_000);
});

// ---------- the grid ----------

/** Many grids of every kind that the options allow. */
function* grids(saying: boolean): Generator<{ laid: Laid; directions: Directions; said: string }> {
  let seed = 0;
  for (const size of [8, 10, 12, 14]) for (const words of [6, 8, 10, 12, 15, 18]) for (const directions of ['straight', 'slant', 'all'] as const) {
    if (game.check!({ size, words, saying } as never)) continue;
    for (let k = 0; k < 4; k++) {
      const category = CATEGORIES[++seed % CATEGORIES.length]!.id;
      yield { laid: lay({ size, words, directions, category, saying }, rngOver(seeded(seed, 1, 2, 3))), directions, said: `${size}, ${words} words, ${directions}, ${category}` };
    }
  }
}

test('every listed word is in the grid once, and nothing else that fits the subject', () => {
  for (const { laid, directions, said } of grids(false)) {
    const grid = gridOf(laid.cols, laid.rows);
    assert.equal(laid.letters.length, grid.size);
    assert.match(laid.letters, /^[a-z]+$/);
    assert.equal(new Set(laid.words).size, laid.words.length);
    const lines = laid.lines.map(([from, to]) => lineOf(grid, from, to)!);
    for (const [n, line] of lines.entries()) {
      assert.equal(line.map((cell) => laid.letters[cell]).join(''), laid.words[n], said);
      const [across, down] = [grid.col(line[1]!) - grid.col(line[0]!), grid.row(line[1]!) - grid.row(line[0]!)];
      if (directions !== 'all') assert.ok(across > 0 || (across === 0 && down > 0), `${said}: ${laid.words[n]} runs backwards`);
      if (directions === 'straight') assert.ok(!across || !down, `${said}: ${laid.words[n]} slants`);
    }
    for (const { word, cells } of readAll(grid, laid.letters, wordsIn(CATEGORIES.find((one) => one.id === laid.category)!))) {
      const own = lines.findIndex((line) => cells.every((cell) => line.includes(cell)));
      assert.ok(own >= 0, `${said}: “${word}” is there by accident`);
      if (laid.words.includes(word)) assert.equal(laid.words[own], word, `${said}: “${word}” is there twice`);
    }
  }
});

test('nothing in a grid reads as a word that children should not meet', () => {
  for (const entry of entries()) assert.ok(isUnkind(entry), 'kind.ts is out of date: node games/word-search/kind.make.ts');
  const list = unkind();
  assert.ok(list.length > 1000 && list.some(isBlocked));
  for (const saying of [false, true]) for (const { laid, said } of grids(saying)) {
    const grid = gridOf(laid.cols, laid.rows);
    const lines = laid.lines.map(([from, to]) => lineOf(grid, from, to)!);
    for (const { word, cells } of readAll(grid, laid.letters, list)) {
      // Inside a listed word, read as it is meant to be: that is how it is spelt.
      assert.ok(lines.some((line, n) => laid.words[n]!.includes(word) && cells.every((cell) => line.includes(cell))), `${said}: ${word}`);
    }
  }
});

test('nor does a listed word with the letters beside it', () => {
  const list = unkind();
  // Each of these once put a letter or two next to a harmless word, and so spelt another.
  for (const [seed, size, directions, words, category, saying] of [
    [3354, 10, 'straight', 10, 'vegetables', false], [4815, 14, 'all', 18, 'land', false], [5895, 14, 'all', 8, 'fruit', false],
    [5526, 12, 'straight', 15, 'party', false], [4993, 12, 'all', 10, 'notes', true], [1412, 12, 'slant', 12, 'stage', true],
  ] as const) {
    const { state } = begin({ size, directions, words, category, saying }, 1, seed);
    const { cols, rows, letters, lines } = state.boards[0]!;
    const own = lines.map(([from, to]: [number, number]) => lineOf(gridOf(cols, rows), from, to)!);
    for (const { cells } of readAll(gridOf(cols, rows), letters, list)) assert.ok(own.some((line: number[]) => cells.every((cell) => line.includes(cell))), `seed ${seed}, ${category}`);
  }
});

test('a saying: the letters left over spell it, and it is told at the end', () => {
  for (const { laid, said } of grids(true)) {
    const used = new Set(laid.lines.flatMap(([from, to]) => lineOf(gridOf(laid.cols, laid.rows), from, to)!));
    assert.ok(laid.saying >= 0, `${said}: none was found that fits`);
    assert.equal([...laid.letters].filter((_, cell) => !used.has(cell)).join(''), lettersOf(QUOTES[laid.saying]!.text), said);
  }
  const at = begin({ saying: true, words: 15 });
  find(at, every(at).slice(1));
  assert.equal((at.view(0) as View).board.saying, null);
  find(at, [0]);
  assert.equal((at.view(0) as View).board.saying!.text, QUOTES[at.state.boards[0]!.saying]!.text);
  for (const size of [8, 14]) assert.match(game.check!({ size, words: 6, saying: true } as never)!, /8 × 10 or 10 × 12/);
  assert.match(game.check!({ size: 12, words: 6, saying: true } as never)!, /eight words or more/);
});

test('backwards words come up often enough, and words cross', () => {
  let back = 0, words = 0, shared = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const laid = lay({ size: 12, words: 12, directions: 'all', category: 'any', saying: false }, rngOver(seeded(seed, 4, 5, 6)));
    const grid = gridOf(laid.cols, laid.rows);
    const cells = laid.lines.flatMap(([from, to]) => lineOf(grid, from, to)!);
    shared += cells.length - new Set(cells).size;
    words += laid.words.length;
    back += laid.lines.filter(([from, to]) => grid.col(to) < grid.col(from) || (grid.col(to) === grid.col(from) && to < from)).length;
  }
  assert.ok(back * 4 > words, `${back} of ${words} run backwards`);
  assert.ok(shared > 40, `${shared} letters shared`);
});

test('a grid holds only so many words', () => {
  assert.deepEqual([8, 10, 12, 14].map(mostWords), [6, 10, 15, 21]);
  assert.equal(colsOf(14), 12);
  assert.equal(game.check!({ size: 12, words: 15 } as never), null);
  assert.match(game.check!({ size: 10, words: 12 } as never)!, /8 × 10 grid holds 10/);
});

test('the puzzle of the day is the same for everyone', () => {
  const day = (who: number, date: string) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: date }).ok);
    const view = table.view(who);
    assert.equal(view.may.undo, false);
    assert.ok(!JSON.stringify(view).includes('"lines"'), 'nobody is told where the words are');
    return (view.game as View).board.letters;
  };
  assert.equal(day(1, '2026-12-25'), day(2, '2026-12-25'));
  assert.notEqual(day(1, '2026-12-25'), day(1, '2026-12-26'));
});
