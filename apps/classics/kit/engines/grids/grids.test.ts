import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start } from '../../test/harness.ts';
import { rngOver, seeded, type Rng } from '../../rules/index.ts';
import { across, answers, because, bit, count, digitsOf, fieldOf, fill, gives, HARD, LEVEL, lines, notesIn, numberGame, openIn, placeName, remember, single, solve, step, thin, until, WALL, type Action, type Hard, type Law, type Level } from './rules.ts';

const luck = (seed: number): Rng => rngOver(seeded(seed, 2, 3, 4));

// ---------- the example of README.md: sums on a 4 × 4 ----------

interface Cage {
  cells: number[];
  sum: number;
}
const cage = ({ cells, sum }: Cage): Law => ({
  rule: 'cage', hard: 1, cells,
  narrow: ([a, b]) => {
    const fits = (one: number, other: number) => digitsOf(one).reduce((bits, digit) => (sum > digit && other & bit(sum - digit) ? bits | bit(digit) : bits), 0);
    return [fits(a!, b!), fits(b!, a!)];
  },
});
const fieldFor = (cages: Cage[]) => fieldOf(4, 16, lines(4), cages.map(cage));
const game = numberGame({
  options: { level: LEVEL },
  make({ level }, rng) {
    const answer = fill(fieldFor([]), Array(16).fill(0), rng);
    const cages = [0, 2, 4, 6, 8, 10, 12, 14].map((at) => ({ cells: [at, at + 1], sum: answer[at]! + answer[at + 1]! }));
    const holds = (left: number[]) => gives(fieldFor(cages), answer.map((digit, at) => (left.includes(at) ? digit : 0)), HARD[level]);
    const left = thin(rng.shuffle(answer.map((_, at) => at)), holds);
    return { cols: 4, puzzle: cages, givens: answer.map((digit, at) => (left.includes(at) ? digit : 0)), answer };
  },
  field: fieldFor,
});
const hint = (at: ReturnType<typeof start<any, Action>>) => game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { do: 'set' | 'clear' }>;
/** An empty cell, its digit, and one that is wrong there. */
function gap(at: ReturnType<typeof start<any, Action>>) {
  const { cells, answer } = at.state.boards[0];
  const cell = cells.indexOf(0);
  return { at: cell, right: answer[cell], bad: (answer[cell] % 4) + 1 };
}

// ---------- the reasoning ----------

test('bits', () => {
  assert.deepEqual(digitsOf(0b1000101), [1, 3, 7]);
  assert.equal(count(0b1000101), 3);
  assert.deepEqual([single(0), single(4), single(6)], [false, true, false]);
});

test('across finds just what trying every way finds', () => {
  const rng = luck(3);
  for (let round = 0; round < 300; round++) {
    const open = Array.from({ length: 2 + rng.below(4) }, () => 1 + rng.below(63));
    const [sum, seen] = [5 + rng.below(12), 1 + rng.below(3)];
    const brute = (good: (line: number[]) => boolean) => {
      const kept = open.map(() => 0);
      const go = (line: number[]): void => {
        if (line.length === open.length) {
          if (good(line)) line.forEach((digit, k) => (kept[k]! |= bit(digit)));
        } else for (const digit of digitsOf(open[line.length]!)) if (!line.includes(digit)) go([...line, digit]);
      };
      go([]);
      return kept;
    };
    const total = (used: number) => digitsOf(used).reduce((all, digit) => all + digit, 0);
    assert.deepEqual(across(open, (used) => total(used) === sum), brute((line) => line.reduce((a, b) => a + b) === sum));
    assert.deepEqual(across(open, (_, n) => n === seen, (n, used, digit) => n + (1 << (digit - 1) > used ? 1 : 0)), brute((line) => line.filter((high, k) => line.slice(0, k).every((one) => one < high)).length === seen));
    // -1 stops a way: here, each digit is higher than the one before.
    assert.deepEqual(across(open, () => true, (last, _, digit) => (digit > last ? digit : -1)), brute((line) => line.every((digit, k) => !k || digit > line[k - 1]!)));
  }
});

test('full boards are full, and right', () => {
  for (const size of [3, 5, 7, 9]) {
    const cells = fill(fieldOf(size, size * size, lines(size), []), Array(size * size).fill(0), luck(size));
    for (const area of lines(size)) assert.equal(new Set(area.cells.map((at) => cells[at])).size, size);
  }
});

test('what gives way to reasoning has one answer, and counting finds no less than there are', () => {
  const plain = fieldOf(4, 16, lines(4), []);
  assert.equal(answers(plain, Array(16).fill(0), 1000), 576);
  assert.equal(answers(plain, [1, 1, ...Array(14).fill(0)]), 0);
  assert.equal(solve(plain, [1, 1, ...Array(14).fill(0)]), null);
  for (let seed = 0; seed < 30; seed++) {
    const { boards: [board] } = start<any, Action>(game, { level: 'hard' }, { seats: 1, seed: seed + 1 }).state;
    assert.equal(answers(fieldFor(board.puzzle), board.givens), 1);
    assert.deepEqual(solve(fieldFor(board.puzzle), board.givens)!.cells, board.answer);
  }
});

test('a full board that a clue forbids is no answer', () => {
  const answer = [1, 2, 3, 4, 2, 1, 4, 3, 3, 4, 1, 2, 4, 3, 2, 1];
  assert.equal(solve(fieldFor([{ cells: [0, 1], sum: 3 }]), answer)!.left.length, 0);
  assert.equal(solve(fieldFor([{ cells: [0, 1], sum: 4 }]), answer), null);
});

test('pairs and triples: seen, and no sooner than they are allowed', () => {
  // Two cells of a row hold 1 and 2 between them, so the third cell cannot.
  const only = (at: number, bits: number): Law => ({ rule: 'only', hard: 1, cells: [at], narrow: ([open]) => [open! & bits] });
  const field = fieldOf(4, 4, [{ kind: 'row', cells: [0, 1, 2, 3] }], [only(0, 0b11), only(1, 0b11), only(2, 0b111)]);
  assert.equal(step(field, [0, 0, 0, 0], 1)?.digit, 4);
  const found = step(field, [0, 0, 0, 4])!;
  assert.deepEqual([found.at, found.digit, found.hard], [2, 3, 1], 'the only place for 3');
  const half = fieldOf(9, 3, [{ kind: 'run', cells: [0, 1, 2] }], [only(0, 0b11), only(1, 0b11), only(2, 0b111)]);
  assert.equal(step(half, [0, 0, 0], 1), null);
  assert.deepEqual(step(half, [0, 0, 0]), { at: 2, digit: 3, kind: 'cell', area: [], rule: 'pair', by: [0, 1], hard: 2 });
  assert.equal(solve(half, [0, 0, 0])!.left.length, 2);
  const three = fieldOf(9, 4, [{ kind: 'run', cells: [0, 1, 2, 3] }], [only(0, 0b11), only(1, 0b110), only(2, 0b101), only(3, 0b1111)]);
  assert.equal(step(three, [0, 0, 0, 0], 2), null);
  assert.deepEqual([step(three, [0, 0, 0, 0])!.rule, step(three, [0, 0, 0, 0])!.digit], ['triple', 4]);
});

test('walls hold nothing and stay out of it', () => {
  const field = fieldOf(2, 4, [{ kind: 'row', cells: [0, 1] }], []);
  assert.deepEqual(openIn(field, [1, 0, WALL, WALL]), [1, 2, 0, 0]);
  assert.deepEqual(solve(field, [1, 0, WALL, WALL]), { cells: [1, 2, WALL, WALL], left: [], hard: 1 });
});

test('because names one clue that is enough, or two, or what else it takes', () => {
  const only = (rule: string, cells: number[], ...bits: number[]): Law => ({ rule, hard: 1, cells, narrow: (open) => open.map((one, k) => one & bits[k]!) });
  const told = (field: ReturnType<typeof fieldOf>, cells: number[]) => {
    const { area: _, ...why } = because(field, cells, step(field, cells)!);
    return why;
  };
  const run = [{ kind: 'run', cells: [0, 1, 2] }];
  assert.deepEqual(told(fieldOf(9, 3, run, [only('a', [1], 0b11), only('b', [0], 0b100)]), [0, 0, 0]), { kind: 'cell', rule: 'b', by: [0] });
  assert.deepEqual(told(fieldOf(9, 3, run, [only('a', [0, 1], 0b11, 0b11), only('b', [0, 2], 0b110, 0b11)]), [0, 0, 0]), { kind: 'cell', rule: 'a', by: [0, 1], also: { rule: 'b', by: [0, 2] } });
  // Two laws of one clue, and one of them speaks of a cell outside it.
  assert.deepEqual(told(fieldOf(9, 3, run, [only('a', [0, 1], 0b11, 0b11), { ...only('b', [0, 1, 2], 0b110, 0b11, 0b11), own: [0, 1] }]), [0, 0, 0]), { kind: 'cell', rule: 'b', by: [0, 1, 2] });
  // The second cell is less than the first, which its own clue leaves 1 or 2.
  const less: Law = { rule: 'less', hard: 1, cells: [0, 1], narrow: ([more, few]) => [more! & ~1, few! & ((1 << (31 - Math.clz32(more!))) - 1)] };
  assert.deepEqual(told(fieldOf(9, 2, [], [only('a', [0], 0b11), less]), [0, 0]), { kind: 'cell', rule: 'a', by: [0], also: { rule: 'less', by: [0, 1] } });
  assert.deepEqual(told(fieldOf(9, 2, [], [only('a', [0], 0b11), less]), [2, 0]), { kind: 'cell', rule: 'less', by: [0, 1] });
  // Two cells that hold 1 and 2 between them shut a third, once their own clues are seen: at a glance, as notes are, or not.
  const shut: Law = { rule: 'shut', hard: 1, cells: [0, 1, 2], narrow: ([a, b, c]) => [a!, b!, count(a! | b!) === 2 ? c! & ~(a! | b!) : c!] };
  const three = (hard: Hard) => fieldOf(9, 3, [], [only('a', [0], 0b11), { ...only('b', [1], 0b11), hard }, only('c', [2], 0b111), shut]);
  assert.deepEqual(told(three(1), [0, 0, 0]), { kind: 'cell', rule: 'shut', by: [0, 1, 2], after: 'notes' });
  assert.deepEqual(told(three(2), [0, 0, 0]), { kind: 'cell', rule: 'shut', by: [0, 1, 2], after: 'steps' });
  // In an area where each digit has its place: the clue that shuts the other cells.
  const full = fieldOf(3, 3, [{ kind: 'row', cells: [0, 1, 2] }], [only('a', [0], 0b110), only('b', [1], 0b110)]);
  assert.deepEqual(because(full, [0, 0, 0], step(full, [0, 0, 0])!), { kind: 'row', area: [0, 1, 2], rule: 'a', by: [0], also: { rule: 'b', by: [1] } });
});

test('a place in words counts cells, not the walls before them', () => {
  assert.equal(placeName([WALL, WALL, WALL, WALL, 0, 0, WALL, WALL, 0], 3, 8), 'row 2, column 2');
  assert.equal(placeName([0, WALL, 0, 0], 2, 3), 'row 2, column 2');
});

// ---------- making ----------

test('thin takes away all that is not needed, in order', () => {
  assert.deepEqual(thin([1, 2, 3, 4, 5], (left) => left.reduce((a, b) => a + b, 0) >= 9), [4, 5]);
  assert.deepEqual(thin([1, 2, 3, 4, 5], () => true, 2), [4, 5]);
});
test('until takes the first good one, or the best there was', () => {
  let n = 0;
  assert.equal(until(9, () => (++n % 2 ? null : n), (one) => (one === 4 ? 0 : 1)), 4);
  n = 0;
  assert.equal(until(5, () => ++n, (one) => Math.abs(one - 3) + 1), 3);
  assert.throws(() => until(1, () => null, () => 0));
});
test('what is kept for taking back does not grow for ever', () => {
  const past: number[][] = [];
  for (let n = 0; n < 2000; n++) remember(past, [n, 0, 0]);
  assert.equal(past.length, 300);
  assert.equal(past.at(-1)![0], 1999);
});

// ---------- playing ----------

test('it is solved when every cell is right, and hints lead there', () => {
  for (const level of ['easy', 'medium', 'hard'] as Level[]) {
    const at = start<any, Action>(game, { level, mistakes: 'ask' }, { seats: 1, seed: 7 });
    const one = gap(at);
    at.play({ do: 'set', at: one.at, digit: one.bad });
    assert.deepEqual([hint(at).do, hint(at).at, hint(at).why?.kind], ['clear', one.at, 'wrong']);
    while (at.turn.length) {
      const { why } = hint(at);
      assert.equal(!!why!.rule, why!.by.length > 0);
      assert.ok(why!.rule || !(why!.also || why!.after), 'what is seen without a clue needs no more');
      at.play(hint(at));
    }
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
    assert.deepEqual(at.view(0).board.answer, at.view(0).board.cells);
  }
});

test('only what can be written is taken', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  const board = at.state.boards[0];
  const given = board.givens.findIndex(Boolean);
  if (given >= 0) for (const what of ['set', 'clear', 'note'] as const) at.refused({ do: what, at: given, digit: 1 });
  const { at: cell } = gap(at);
  for (const digit of [0, 5, 1.5, '1', null]) at.refused({ do: 'set', at: cell, digit } as never);
  for (const one of [-1, 16, 0.5, '0', undefined]) at.refused({ do: 'set', at: one, digit: 1 } as never);
  at.refused({ do: 'jump', at: cell, digit: 1 } as never);
  at.refused({ do: 'clear', at: cell });
  at.refused({ do: 'back' });
  assert.equal(at.view(0).board.answer, null);
  const now = at.state.boards[0];
  now.givens[cell] = now.cells[cell] = now.answer[cell] = WALL;
  at.refused({ do: 'set', at: cell, digit: 1 });
});

test('shown at once: a wrong digit is marked and may be replaced, a right one stays', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.bad });
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
  assert.equal(at.notes.at(-1)!.kind, 'wrong');
  at.refused({ do: 'check' });
  at.play({ do: 'set', at: one.at, digit: one.right });
  assert.deepEqual(at.view(0).board.wrong, []);
  at.refused({ do: 'set', at: one.at, digit: one.bad });
  at.refused({ do: 'clear', at: one.at });
});

test('when asked: nothing is told before Check, not by the progress either', () => {
  const at = start<any, Action>(game, { mistakes: 'ask' }, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.bad });
  assert.deepEqual([at.view(0).board.wrong, at.view(0).progress[0].done], [[], 1]);
  at.play({ do: 'check' });
  assert.deepEqual(at.view(0).board.wrong, [one.at]);
  at.play({ do: 'clear', at: one.at }).play({ do: 'check' });
  assert.equal(at.notes.at(-1)!.kind, 'right');
});

test('three and out: taking one back does not make up for it', () => {
  const at = start<any, Action>(game, { mistakes: 'three' }, { seats: 1 });
  const one = gap(at);
  for (let n = 0; n < 2; n++) at.play({ do: 'set', at: one.at, digit: one.bad }).play({ do: 'back' });
  assert.equal(at.over, null);
  at.play({ do: 'set', at: one.at, digit: one.bad });
  assert.deepEqual(at.over, { winners: [], reason: 'Three mistakes' });
  assert.ok(at.view(0).board.answer);
});

test('three and out in a race: nobody sees the answer while someone still plays', () => {
  const at = start<any, Action>(game, { mistakes: 'three' }, { seats: 2 });
  const one = gap(at);
  const goOut = (seat: number) => {
    for (let n = 0; n < 2; n++) at.play({ do: 'set', at: one.at, digit: one.bad }, seat).play({ do: 'back' }, seat);
    at.play({ do: 'set', at: one.at, digit: one.bad }, seat);
  };
  goOut(0);
  assert.deepEqual([at.over, at.turn], [null, [1]]);
  for (const seat of [0, 1, null]) assert.equal(at.view(seat).board.answer, null);
  goOut(1);
  assert.deepEqual(at.over, { winners: [], reason: 'Three mistakes' });
  for (const seat of [0, 1, null]) assert.ok(at.view(seat).board.answer);
});

test('notes: what digits and single clues leave; cleared by a digit, brought back with it', () => {
  const at = start<any, Action>(game, {}, { seats: 1, seed: 2 });
  const board = () => at.state.boards[0];
  at.play({ do: 'notes' });
  assert.deepEqual(board().notes, notesIn(fieldFor(board().puzzle), board().cells));
  board().notes.forEach((bits: number, cell: number) => assert.ok(board().cells[cell] || bits & bit(board().answer[cell])));
  at.refused({ do: 'notes' });
  const before = [...board().notes];
  const one = gap(at);
  at.play({ do: 'set', at: one.at, digit: one.right });
  for (const peer of fieldFor([]).peers[one.at]!) assert.equal(board().notes[peer] & bit(one.right), 0);
  at.refused({ do: 'note', at: one.at, digit: 1 });
  at.play({ do: 'back' });
  assert.deepEqual(board().notes, before);
  at.play({ do: 'note', at: one.at, digit: one.right });
  assert.equal(board().notes[one.at], before[one.at]! & ~bit(one.right));
});

/** Every empty cell's notes hold its answer, so a player may trust them. */
function trusty(at: ReturnType<typeof start<any, Action>>) {
  const { notes, cells } = at.view(0).board;
  const { answer } = at.state.boards[0];
  cells.forEach((digit: number, cell: number) => assert.ok(digit ? !notes[cell] : notes[cell] & bit(answer[cell]), `cell ${cell}: ${digitsOf(notes[cell])}, not ${answer[cell]}`));
}

test('a digit shown to be wrong costs no true note, however it goes', () => {
  for (const mistakes of ['show', 'three']) for (let seed = 1; seed <= 12; seed++) {
    const at = start<any, Action>(game, { mistakes }, { seats: 1, seed });
    const one = gap(at);
    at.play({ do: 'notes' });
    const before = at.view(0).board.notes;
    at.play({ do: 'set', at: one.at, digit: one.bad });
    trusty(at);
    at.play({ do: 'clear', at: one.at });
    assert.deepEqual(at.view(0).board.notes, before);
    at.play({ do: 'set', at: one.at, digit: one.bad }).play({ do: 'back' });
    assert.deepEqual(at.view(0).board.notes, before);
    if (mistakes === 'show') at.play({ do: 'set', at: one.at, digit: one.bad });
    at.play({ do: 'set', at: one.at, digit: one.right });
    trusty(at);
    for (const peer of fieldFor([]).peers[one.at]!) assert.equal(at.view(0).board.notes[peer] & bit(one.right), 0);
  }
});

test('all notes: a digit known to be wrong rules nothing out, and its own cell has notes once it goes', () => {
  for (const mistakes of ['show', 'three', 'ask']) for (let seed = 1; seed <= 12; seed++) {
    const at = start<any, Action>(game, { mistakes }, { seats: 1, seed });
    const one = gap(at);
    at.play({ do: 'set', at: one.at, digit: one.bad });
    if (mistakes === 'ask') at.play({ do: 'check' });
    at.play({ do: 'notes' });
    assert.deepEqual(at.view(0).board.wrong, [one.at], 'it is still marked');
    trusty(at);
    at.refused({ do: 'notes' });
    at.play({ do: 'back' });
    assert.deepEqual(at.view(0).board.wrong, [one.at]);
    at.play({ do: 'notes' }).play({ do: 'clear', at: one.at });
    trusty(at);
    at.play({ do: 'clear', at: one.at });
    assert.equal(at.view(0).board.notes[one.at], 0, 'a second time clears the notes');
  }
});

test('when asked: a digit nobody has checked rules notes out like any other', () => {
  const at = start<any, Action>(game, { mistakes: 'ask' }, { seats: 1 });
  const one = gap(at);
  at.play({ do: 'notes' }).play({ do: 'set', at: one.at, digit: one.bad });
  for (const peer of fieldFor([]).peers[one.at]!) assert.equal(at.view(0).board.notes[peer] & bit(one.bad), 0);
});

test('a race: own boards, own business; together: one board, and everyone wins', () => {
  const race = start<any, Action>(game, {}, { seats: 2 });
  const one = gap(race);
  race.play({ do: 'set', at: one.at, digit: one.right }, 1);
  assert.deepEqual(race.notes.map((note) => note.only), race.notes.map(() => [1]));
  assert.equal(race.view(0).board.cells[one.at], 0);
  assert.equal(game.say(race.state, 1, { do: 'set', at: one.at, digit: 1 }), '');
  const both = start<any, Action>(game, { way: 'together' }, { seats: 2 });
  assert.equal(game.say(both.state, 1, { do: 'set', at: 5, digit: 3 }), 'row 2, column 2 is 3');
  const alone = start<any, Action>(game, { way: 'together' }, { seats: 1 });
  assert.equal(game.say(alone.state, 0, { do: 'set', at: 5, digit: 3 }), '');
  while (both.turn.length) both.play(hint(both), both.turn.at(-1)!);
  assert.deepEqual(both.over, { winners: [0, 1], reason: 'Solved' });
});

test('computer players take their time, by level', () => {
  const at = start<any, Action>(game, {}, { seats: 2 });
  const [slow, middling, quick] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level)) as [number, number, number];
  assert.ok(slow > middling && middling > quick && quick > 1500 && slow < 60_000, `${slow} ${middling} ${quick}`);
});
