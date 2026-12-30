import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { BANK } from './bank.ts';
import { bit, LEVELS, make, openIn, shapeOf, solve, stir, type Clues, type Extra, type Level, type Shape } from './logic.ts';
import { game, type Action, type Sheet, type Why } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const at = rng.below(board.cells.length);
  const digit = 1 + rng.below(board.size);
  if (rng.chance(1, 5)) return rng.pick<Action>([{ do: 'set', at, digit }, { do: 'note', at, digit }, { do: 'clear', at }, { do: 'notes' }, { do: 'check' }, { do: 'back' }]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 700, think: 250 });

// ---------- the puzzles ----------

/** The second solver: it knows nothing of logic.ts and only counts answers, up to two, by trying every digit. */
function answers(givens: readonly number[], size: number, wide: number, high: number, extra: Extra): number {
  const cells = [...givens];
  const mates = cells.map((_, a) =>
    cells.flatMap((_, b) => {
      if (a === b) return [];
      const [r, c, s, d] = [Math.floor(a / size), a % size, Math.floor(b / size), b % size];
      const box = Math.floor(r / high) === Math.floor(s / high) && Math.floor(c / wide) === Math.floor(d / wide);
      const diagonal = extra === 'diagonals' && ((r === c && s === d) || (r + c === size - 1 && s + d === size - 1));
      const inside = (n: number) => n % 4 !== 0;
      const window = extra === 'windows' && [r, c, s, d].every(inside) && Math.floor(r / 4) === Math.floor(s / 4) && Math.floor(c / 4) === Math.floor(d / 4);
      return r === s || c === d || box || diagonal || window ? [b] : [];
    }),
  );
  const count = (limit: number): number => {
    let best = -1;
    let few: number[] = [];
    for (let at = 0; at < cells.length; at++) {
      if (cells[at]) continue;
      const taken = new Set(mates[at]!.map((one) => cells[one]));
      const free = Array.from({ length: size }, (_, d) => d + 1).filter((digit) => !taken.has(digit));
      if (best < 0 || free.length < few.length) [best, few] = [at, free];
      if (!free.length) return 0;
    }
    if (best < 0) return 1;
    let sum = 0;
    for (const digit of few) {
      cells[best] = digit;
      sum += count(limit - sum);
      if (sum >= limit) break;
    }
    cells[best] = 0;
    return sum;
  };
  return count(2);
}
const KINDS: [number, Extra, Level[]][] = [
  [9, 'none', ['easy', 'medium', 'hard', 'expert']], [9, 'diagonals', ['easy', 'medium', 'hard', 'expert']], [9, 'windows', ['easy', 'medium', 'hard']],
  [6, 'none', ['easy', 'medium']], [6, 'diagonals', ['easy', 'medium']], [4, 'none', ['easy']], [4, 'diagonals', ['easy']],
];

test('every puzzle has exactly one answer, by a second solver, and takes just the reasoning its level says', () => {
  for (const [size, extra, levels] of KINDS) {
    const shape = shapeOf(size, extra);
    for (const level of levels) {
      for (const clues of ['even', 'any'] as Clues[]) {
        for (let seed = 0; seed < (FULL ? 40 : 5); seed++) {
          const where = `${size} ${extra} ${level} ${clues} ${seed}`;
          const made = make(size, extra, level, clues, luck(seed, size, level.length));
          assert.equal(answers(made.givens, size, size === 4 ? 2 : 3, size === 9 ? 3 : 2, extra), 1, where);
          assert.equal(made.level, level, where);
          const most = LEVELS.indexOf(level) + 1;
          assert.equal(solve(shape, made.givens, most).hard, most, where);
          if (most > 1) assert.equal(solve(shape, made.givens, most - 1).hard, 0, `${where} gives way to less`);
          assert.deepEqual(solve(shape, made.givens).cells, made.answer, where);
          for (const { cells } of shape.areas) assert.equal(new Set(cells.map((at) => made.answer[at])).size, size, where);
          if (clues === 'even') made.givens.forEach((digit, at) => assert.equal(!digit, !made.givens[size * size - 1 - at], where));
        }
      }
    }
  }
});

test('the second solver counts right', () => {
  const none = Array<number>(16).fill(0);
  assert.equal(answers(none, 4, 2, 2, 'none'), 2);
  assert.equal(answers([1, 1, ...none.slice(2)], 4, 2, 2, 'none'), 0);
});

test('each kept board has one answer and takes just its reasoning, however it is stirred', () => {
  for (const [name, boards] of Object.entries(BANK)) {
    const [extra, level, pattern] = name.split(' ') as [Extra, Level, Clues?];
    const shape = shapeOf(9, extra);
    const most = LEVELS.indexOf(level) + 1;
    assert.equal(new Set(boards).size, boards!.length, name);
    for (const [n, text] of boards!.entries()) {
      const givens = [...text].map((one) => Number(one) || 0);
      assert.equal(answers(givens, 9, 3, 3, extra), 1, text);
      for (const clues of pattern ? [pattern] : (['even', 'any'] as Clues[])) {
        const other = stir(givens, extra, clues, luck(n, 7));
        assert.notDeepEqual(other, givens);
        assert.equal(other.filter(Boolean).length, givens.filter(Boolean).length);
        assert.equal(solve(shape, other).hard, most, text);
        assert.equal(solve(shape, other, most - 1).hard, 0, text);
      }
    }
  }
});

test('a puzzle is made in time', () => {
  for (const [size, extra, levels] of KINDS) {
    for (const level of levels) {
      for (let seed = 0; seed < (FULL ? 200 : 20); seed++) {
        // The processor's time: other work on this machine does not count.
        const from = process.cpuUsage().user;
        make(size, extra, level, 'even', luck(seed, 31));
        const took = (process.cpuUsage().user - from) / 1000;
        // A host that has just started, or a phone, takes several times as long.
        assert.ok(took < 80, `${size} ${extra} ${level} ${seed} takes ${Math.round(took)} ms`);
      }
    }
  }
});

test('the same seed makes the same puzzle', () => {
  for (const level of LEVELS) assert.deepEqual(make(9, 'none', level, 'even', luck(5)), make(9, 'none', level, 'even', luck(5)));
});

test('small boards and windows go only as far as they can', () => {
  const said = (options: object) => game.check!({ size: 9, level: 'medium', mistakes: 'show', extra: 'none', clues: 'even', way: 'race', ...options } as never);
  assert.equal(said({}), null);
  assert.ok(said({ size: 4 }));
  assert.equal(said({ size: 4, level: 'easy' }), null);
  assert.ok(said({ size: 6, level: 'hard' }));
  assert.ok(said({ size: 6, extra: 'windows' }));
  assert.ok(said({ extra: 'windows', level: 'expert' }));
  assert.equal(said({ extra: 'diagonals', level: 'expert' }), null);
});

// ---------- playing ----------

/** An empty cell, its digit, and one that is wrong there. */
function gap(at: ReturnType<typeof start<any, Action>>, n = 0): { at: number; right: number; bad: number } {
  const { cells, answer, size } = at.state.boards[0];
  const cell = cells.flatMap((digit: number, k: number) => (digit ? [] : [k]))[n]!;
  return { at: cell, right: answer[cell], bad: (answer[cell] % size) + 1 };
}
const finish = (at: ReturnType<typeof start<any, Action>>, seat = 0) => {
  while (!at.over && at.turn.includes(seat)) at.play(game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!, seat);
};

test('it is solved when every cell is right', () => {
  for (const options of [{}, { level: 'expert', mistakes: 'ask' }, { extra: 'windows' }, { size: 6 }] as Record<string, string | number>[]) {
    const at = start(game, options, { seats: 1 });
    finish(at);
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
    assert.deepEqual(at.view(0).board.answer, at.view(0).board.cells);
  }
});

test('the answer stays hidden while it is on', () => {
  const at = start(game, {}, { seats: 2 });
  for (const seat of [0, 1, null]) {
    assert.equal(at.view(seat).board.answer, null);
    assert.equal(JSON.stringify(at.view(seat)).includes(JSON.stringify(at.state.boards[0].answer)), false);
  }
});

test('the answer is for nobody while others still race, and for everyone after that', () => {
  const at = start(game, { mistakes: 'three' }, { seats: 3 });
  for (let n = 0; n < 3; n++) at.play({ do: 'set', at: gap(at).at, digit: n + 1 === gap(at).right ? 4 : n + 1 }, 0);
  assert.deepEqual(at.turn, [1, 2]);
  for (const seat of [0, 1, 2, null]) assert.equal(at.view(seat).board.answer, null);
  finish(at, 1);
  for (const seat of [0, 1, 2, null]) assert.deepEqual(at.view(seat).board.answer, at.state.boards[0].answer);
});

test('once it is over, a mistake shows without asking', () => {
  const at = start(game, { size: 4, level: 'easy', mistakes: 'ask' }, { seats: 2 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.bad }, 0);
  assert.deepEqual(at.view(0).board.wrong, []);
  finish(at, 1);
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
});

test('clues stay, cells and digits must exist', () => {
  const at = start(game, { size: 4, level: 'easy' }, { seats: 1 });
  const given = at.state.boards[0].givens.findIndex(Boolean);
  at.refused({ do: 'set', at: given, digit: 1 });
  at.refused({ do: 'clear', at: given });
  at.refused({ do: 'note', at: given, digit: 1 });
  const { at: cell } = gap(at);
  for (const digit of [0, 5, 1.5, '1', null]) at.refused({ do: 'set', at: cell, digit } as never);
  for (const one of [-1, 16, 0.5, '0', undefined]) at.refused({ do: 'set', at: one, digit: 1 } as never);
  at.refused({ do: 'jump', at: cell, digit: 1 } as never);
  at.refused({ do: 'clear', at: cell });
  at.refused({ do: 'back' });
});

test('shown at once: a wrong digit is marked and may be replaced, a right one stays', () => {
  const at = start(game, {}, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.bad });
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  assert.equal(at.view(0).progress[0].done, 0);
  at.refused({ do: 'set', at: one.at, digit: one.bad });
  at.refused({ do: 'check' });
  at.play({ do: 'set', at: one.at, digit: one.right });
  assert.deepEqual(at.view(0).board.wrong, []);
  assert.equal(at.view(0).progress[0].done, 1);
  at.refused({ do: 'set', at: one.at, digit: one.bad });
  at.refused({ do: 'clear', at: one.at });
  for (let n = 0; n < 5; n++) at.play({ do: 'set', at: gap(at).at, digit: gap(at).bad });
  assert.equal(at.over, null);
});

test('when asked: nothing is told before Check, not by the progress either', () => {
  const at = start(game, { mistakes: 'ask' }, { seats: 1 });
  const [one, two] = [gap(at, 0), gap(at, 1)];
  at.play({ do: 'set', at: one.at, digit: one.bad }).play({ do: 'set', at: two.at, digit: two.right });
  assert.deepEqual(at.view(0).board.wrong, []);
  assert.equal(at.view(0).progress[0].done, 2);
  at.play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
  at.play({ do: 'clear', at: one.at });
  assert.deepEqual(at.view(0).board.wrong, []);
  at.play({ do: 'check' });
  assert.equal(at.notes.at(-1)!.kind, 'right');
  // A full board with a mistake in it is not solved.
  while (gapsLeft(at) > 1) at.play({ do: 'set', at: gap(at).at, digit: gap(at).right });
  const last = gap(at);
  at.play({ do: 'set', at: last.at, digit: last.bad });
  assert.equal(at.over, null);
  at.play({ do: 'set', at: last.at, digit: last.right });
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
});
const gapsLeft = (at: ReturnType<typeof start<any, Action>>): number => at.state.boards[0].cells.filter((digit: number) => !digit).length;

test('three and out: the third mistake ends it, and taking one back does not make up for it', () => {
  const at = start(game, { mistakes: 'three' }, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.bad }).play({ do: 'back' });
  assert.equal(at.view(0).board.cells[one.at], 0);
  assert.equal(at.view(0).board.slips, 1);
  at.play({ do: 'set', at: one.at, digit: one.bad });
  assert.equal(at.over, null);
  const two = gap(at);
  at.play({ do: 'set', at: two.at, digit: two.bad });
  assert.deepEqual(at.over, { winners: [], reason: 'Three mistakes' });
  assert.ok(at.view(0).board.answer);
});

test('notes: written, cleared by the digit, brought back with it', () => {
  const at = start(game, {}, { seats: 1 });
  const board = () => at.state.boards[0];
  at.play({ do: 'notes' });
  assert.deepEqual(board().notes, openIn(shapeOf(9, 'none'), board().cells));
  at.refused({ do: 'notes' });
  const before = [...board().notes];
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.right });
  assert.deepEqual(board().notes, openIn(shapeOf(9, 'none'), board().cells));
  at.refused({ do: 'note', at: one.at, digit: 1 });
  at.play({ do: 'back' });
  assert.deepEqual(board().notes, before);
  at.play({ do: 'note', at: one.at, digit: one.right });
  assert.equal(board().notes[one.at], before[one.at]! & ~(1 << (one.right - 1)));
  at.play({ do: 'clear', at: one.at });
  assert.equal(board().notes[one.at], 0);
  at.play({ do: 'back' }).play({ do: 'back' }).play({ do: 'back' });
  assert.ok(board().notes.every((bits: number) => !bits));
  at.refused({ do: 'back' });
});

test('a digit known to be wrong rules out no notes', () => {
  const at = start(game, {}, { seats: 1 });
  const { at: cell, right } = gap(at);
  const board = () => at.state.boards[0];
  const others = () => board().notes.map((bits: number, k: number) => (k === cell ? 0 : bits));
  at.play({ do: 'notes' });
  const before = others();
  const bad = 1 + [...Array(9).keys()].find((d) => d + 1 !== right && board().notes[cell] & (1 << d))!;
  at.play({ do: 'set', at: cell, digit: bad });
  assert.deepEqual(others(), before);
  at.refused({ do: 'notes' });
  // Nobody knows yet when they have to ask: there it clears them, and once they have asked it does not.
  const quiet = start(game, { mistakes: 'ask' }, { seats: 1 });
  quiet.play({ do: 'notes' }).play({ do: 'set', at: cell, digit: bad });
  assert.notDeepEqual(quiet.state.boards[0].notes.filter((_: number, k: number) => k !== cell), before.filter((_: number, k: number) => k !== cell));
  quiet.play({ do: 'check' }).play({ do: 'notes' });
  assert.deepEqual(quiet.state.boards[0].notes.filter((_: number, k: number) => k !== cell), before.filter((_: number, k: number) => k !== cell));
});

test('what is kept for taking back does not grow for ever', () => {
  const at = start(game, {}, { seats: 1 });
  for (let n = 0; n < 60; n++) at.play({ do: 'notes' }).play({ do: 'clear', at: gap(at).at });
  for (let n = 0; n < 400; n++) at.play({ do: 'note', at: gap(at).at, digit: 1 + (n % 9) });
  assert.ok(JSON.stringify(at.state.boards[0].past).length < 6000);
});

test('a finished row is told', () => {
  const at = start(game, { size: 4, level: 'easy' }, { seats: 1 });
  finish(at);
  assert.equal(at.notes.filter((note) => note.kind === 'score').length > 3, true);
});

test('a race: own boards, own business, and the first to finish wins', () => {
  const at = start(game, { size: 4, level: 'easy' }, { seats: 3 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.right }, 1);
  assert.deepEqual(at.notes.at(-1)!.only, [1]);
  assert.equal(at.view(0).board.cells[one.at], 0);
  assert.deepEqual(at.view(0).progress.map((each: { done: number }) => each.done), [0, 1, 0]);
  assert.equal(game.say(at.state, 1, { do: 'set', at: one.at, digit: one.right }), '');
  finish(at, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Solved' });
});

test('a race with three and out: whoever is out watches, and the last one left has won', () => {
  const at = start(game, { mistakes: 'three' }, { seats: 3 });
  for (const seat of [0, 2]) {
    assert.equal(at.over, null);
    for (let n = 0; n < 3; n++) at.play({ do: 'set', at: gap(at).at, digit: n + 1 === gap(at).right ? 4 : n + 1 }, seat);
    if (!seat) assert.deepEqual(at.turn, [1, 2]);
  }
  assert.deepEqual(at.over, { winners: [1], reason: 'Nobody else is left' });
  assert.deepEqual(at.turn, []);
});

test('three mistakes on a shared board end it for everyone', () => {
  const at = start(game, { mistakes: 'three', way: 'together' }, { seats: 2 });
  for (let n = 0; n < 3; n++) at.play({ do: 'set', at: gap(at).at, digit: n + 1 === gap(at).right ? 4 : n + 1 }, n % 2);
  assert.deepEqual(at.over, { winners: [], reason: 'Three mistakes' });
});

test('together: one board, and everyone wins', () => {
  const at = start(game, { size: 4, level: 'easy', way: 'together' }, { seats: 2 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.right }, 1);
  assert.equal(at.view(0).board.cells[one.at], one.right);
  assert.equal(game.say(at.state, 1, { do: 'set', at: 5, digit: 3 }), 'r2c2 is 3');
  finish(at);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved' });
});

test('together: each takes back their own, and what others wrote over it stays', () => {
  const at = start(game, { way: 'together', mistakes: 'ask' }, { seats: 2 });
  const board = () => at.state.boards[0];
  const [one, two] = [gap(at, 0), gap(at, 1)];
  at.refused({ do: 'back' }, 0);
  at.play({ do: 'set', at: one.at, digit: one.bad }, 0).play({ do: 'set', at: two.at, digit: two.right }, 1);
  assert.deepEqual(at.view(0).board.back, [0, 1]);
  at.play({ do: 'back' }, 0);
  assert.deepEqual([board().cells[one.at], board().cells[two.at]], [0, two.right]);
  assert.deepEqual(at.view(0).board.back, [1]);
  at.refused({ do: 'back' }, 0);
  // Seat 1 writes over what seat 0 wrote: under it there is nothing any more.
  at.play({ do: 'set', at: one.at, digit: one.bad }, 0).play({ do: 'set', at: one.at, digit: one.right }, 1).play({ do: 'back' }, 0);
  assert.equal(board().cells[one.at], one.right);
  at.play({ do: 'back' }, 1);
  assert.equal(board().cells[one.at], 0);
});

test('a hint can always be played, says why, and points at a mistake first', () => {
  for (const level of LEVELS) {
    const at = start(game, { level, mistakes: 'ask' }, { seats: 1, seed: 3 });
    const hint = () => game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { why?: unknown }>;
    const one = gap(at, 7);
    at.play({ do: 'set', at: one.at, digit: one.bad });
    assert.deepEqual([hint().do, hint().at, hint().why?.kind], ['clear', one.at, 'wrong']);
    while (at.turn.length) {
      const { why } = hint();
      assert.ok(why && (why.kind === 'cell' || why.kind === 'wrong' || why.area.length === 9));
      assert.equal(!!why.rule, why.by.length > 0);
      at.play(hint());
    }
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  }
});

/** Whether the marked cells of a hint, with the digits on the board and nothing else, leave what it says they leave. */
function follows({ areas, sees, size }: Shape, open: number[], { kind, area, rule, by }: Why, at: number, digit: number): boolean {
  const left = [...open];
  const strike = (bits: number, where: (cell: number) => boolean) => open.forEach((_, cell) => where(cell) && (left[cell]! &= ~bits));
  const marks = (cells: number[]) => cells.reduce((bits, cell) => bits | open[cell]!, 0);
  const many = (bits: number) => bits.toString(2).replaceAll('0', '').length;
  const [a, b, c, d] = by as [number, number, number, number];
  for (let one = 1; one <= 1 << (size - 1); one <<= 1) {
    /** Some area has this digit's places here and nowhere else. */
    const only = (...cells: number[]) => areas.some((each) => each.cells.every((cell) => cells.includes(cell) === !!(open[cell]! & one)) && cells.every((cell) => each.cells.includes(cell)));
    if (rule === 'locked' && only(...by)) strike(one, (cell) => by.every((other) => sees[other]![cell]));
    if (rule === 'cross' && only(a, b) && only(c, d)) strike(one, (cell) => (sees[a]![cell]! && sees[c]![cell]!) || (sees[b]![cell]! && sees[d]![cell]!));
    if (rule === 'chain' && only(a, b) && only(c, d) && sees[b]![c]) strike(one, (cell) => sees[a]![cell]! && sees[d]![cell]!);
  }
  if (rule === 'wing' && many(marks(by)) === 3 && by.every((cell) => many(open[cell]!) === 2) && sees[a]![b] && sees[a]![c]) strike(open[b]! & open[c]!, (cell) => sees[b]![cell]! && sees[c]![cell]!);
  if (rule === 'pair' || rule === 'triple') {
    for (const { cells } of areas.filter((each) => by.every((cell) => each.cells.includes(cell)))) {
      const rest = cells.filter((cell) => !by.includes(cell));
      const own = marks(by) & ~marks(rest);
      if (many(marks(by)) === by.length) strike(marks(by), (cell) => rest.includes(cell));
      if (many(own) === by.length) strike(~own, (cell) => by.includes(cell));
    }
  }
  return kind === 'cell' ? left[at] === bit(digit) : area.every((cell) => cell === at || !(left[cell]! & bit(digit)));
}

test('what a hint marks is enough to see it, or it says that there is more', () => {
  for (const [options, seeds] of [[{ level: 'hard' }, 12], [{ level: 'expert' }, 12], [{ level: 'hard', extra: 'windows' }, 6], [{ level: 'expert', extra: 'diagonals' }, 6]] as [Record<string, string>, number][]) {
    let shown = 0, more = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const at = start(game, options, { seats: 1, seed });
      const shape = shapeOf(9, at.state.boards[0].extra);
      while (!at.over) {
        const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { do: 'set' }>;
        const why = hint.why!;
        assert.ok(why.more || follows(shape, openIn(shape, at.state.boards[0].cells), why, hint.at, hint.digit), JSON.stringify(hint));
        if (why.more) more++;
        else if (why.rule) shown++;
        at.play(hint);
      }
    }
    assert.ok(more < shown, `${JSON.stringify(options)}: ${more} hints with more to them, ${shown} without`);
  }
});

test('computer players of one level do not move as one', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 4, bots: 2 });
  let apart = 0;
  while (table.view(1).phase !== 'over' && table.tick()) {
    const done = table.view(1).game.progress.slice(1).map((one: { done: number }) => one.done);
    apart = Math.max(apart, Math.max(...done) - Math.min(...done));
  }
  assert.ok(apart > 1, 'side by side all the way');
});

test('computer players take their time, by level', () => {
  const at = start(game, {}, { seats: 2 });
  const [slow, middling, quick] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level)) as [number, number, number];
  assert.ok(slow > middling && middling > quick && quick > 1500 && slow < 60_000, `${slow} ${middling} ${quick}`);
});

test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
    return table.view(who).game.board;
  });
  assert.deepEqual(boards[0], boards[1]);
  assert.equal(boards[0].mistakes, 'three');
});
