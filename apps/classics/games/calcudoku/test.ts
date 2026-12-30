import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { digitsOf, notesIn, openIn, solve, type Hard } from '../../kit/engines/grids/rules.ts';
import { resultOf, setsOf, signFor, signsOf, type Cage, type Clues, type Sign } from './cages.ts';
import { fieldFor, make, type Signs } from './make.ts';
import { game, type Action, type Sheet } from './rules.ts';
import { folds, outline, tints } from './shapes.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const at = rng.below(board.cells.length);
  const digit = 1 + rng.below(board.top);
  if (rng.chance(1, 5)) return rng.pick<Action>([{ do: 'set', at, digit }, { do: 'note', at, digit }, { do: 'clear', at }, { do: 'notes' }, { do: 'check' }, { do: 'back' }]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 900, think: 250 });

/** The second solver: it knows nothing of the engine, writes digits cage by cage and counts answers, up to two. */
function answers({ size, cages }: Clues): number {
  const rows: number[] = Array(size).fill(0), cols: number[] = Array(size).fill(0);
  const makes = (digits: number[], { result, sign }: Cage): boolean => {
    const sum = digits.reduce((a, b) => a + b, 0), product = digits.reduce((a, b) => a * b, 1);
    const [a, b] = [Math.max(...digits), Math.min(...digits)];
    const two = digits.length === 2;
    if (digits.length === 1) return digits[0] === result;
    return ((!sign || sign === '+') && sum === result) || ((!sign || sign === '×') && product === result) || (two && (!sign || sign === '−') && a - b === result) || (two && (!sign || sign === '÷') && a === b * result);
  };
  /** Every way to fill a cage beside what stands. */
  const ways = (cage: Cage): number[][] => {
    const all: number[][] = [];
    const go = (digits: number[]): void => {
      if (digits.length === cage.cells.length) return void (makes(digits, cage) && all.push(digits));
      const at = cage.cells[digits.length]!;
      const [row, col] = [Math.floor(at / size), at % size];
      for (let digit = 1; digit <= size; digit++) {
        const bit = 1 << digit;
        if ((rows[row]! | cols[col]!) & bit) continue;
        rows[row]! |= bit;
        cols[col]! |= bit;
        go([...digits, digit]);
        rows[row]! ^= bit;
        cols[col]! ^= bit;
      }
    };
    go([]);
    return all;
  };
  const place = (cage: Cage, digits: number[]) => cage.cells.forEach((at, k) => {
    rows[Math.floor(at / size)]! ^= 1 << digits[k]!;
    cols[at % size]! ^= 1 << digits[k]!;
  });
  const count = (left: Cage[]): number => {
    if (!left.length) return 1;
    // The cage with the fewest ways first.
    let best: { cage: Cage; ways: number[][] } | null = null;
    for (const cage of left) {
      const now = ways(cage);
      if (!best || now.length < best.ways.length) best = { cage, ways: now };
      if (now.length < 2) break;
    }
    let sum = 0;
    for (const way of best!.ways) {
      place(best!.cage, way);
      sum += count(left.filter((one) => one !== best!.cage));
      place(best!.cage, way);
      if (sum > 1) break;
    }
    return Math.min(2, sum);
  };
  return count(cages);
}
const cage = (cells: number[], result: number, sign: Sign | null = null): Cage => ({ cells, result, sign });

test('the second solver counts right', () => {
  assert.equal(answers({ size: 2, cages: [cage([0, 1], 3, '+'), cage([2, 3], 3, '+')] }), 2);
  assert.equal(answers({ size: 2, cages: [cage([0], 1), cage([1, 2, 3], 5, '+')] }), 1);
  assert.equal(answers({ size: 2, cages: [cage([0, 1], 4, '+'), cage([2, 3], 3, '+')] }), 0);
});

test('every puzzle has exactly one answer, by a second solver, takes the reasoning its level says, and is made in time', () => {
  for (const signs of ['plus', 'minus', 'all', 'hidden'] as Signs[]) {
    for (const size of [3, 4, 5, 6, 7, 8]) {
      for (const hard of (size === 3 ? [1] : size === 4 ? [1, 2] : [1, 2, 3]) as Hard[]) {
        const rounds = FULL ? 40 : 4;
        let just = 0, sum = 0, slowest = 0;
        for (let seed = 0; seed < rounds; seed++) {
          const where = `${size} ${signs} ${hard} ${seed}`;
          const from = process.cpuUsage().user;
          const { puzzle, givens, answer } = make(size, signs, hard, luck(seed, size, hard));
          const ms = (process.cpuUsage().user - from) / 1000;
          sum += ms;
          slowest = Math.max(slowest, ms);
          assert.deepEqual(puzzle.cages.flatMap((one) => one.cells).sort((a, b) => a - b), answer.map((_, at) => at), `${where}: every cell is in one cage`);
          for (const one of puzzle.cages) {
            const digits = one.cells.map((at) => answer[at]!);
            assert.deepEqual(one.cells, [...one.cells].sort((a, b) => a - b), where);
            assert.ok(one.cells.length <= 4 && one.result <= 999, where);
            assert.ok(signFor(one, digits), `${where}: ${JSON.stringify(one)} is ${digits}`);
            assert.equal(one.sign === null, one.cells.length === 1 || signs === 'hidden', where);
            if (one.sign && signs !== 'all') assert.ok(one.sign === '+' || (signs === 'minus' && one.sign === '−'), where);
          }
          if (size < 8 || FULL) assert.equal(answers(puzzle), 1, where);
          const solved = solve(fieldFor(puzzle), givens, hard)!;
          assert.deepEqual(solved.cells, answer, where);
          if (solved.hard === hard) just++;
        }
        if (FULL) console.log(`${size} ${signs} ${hard}: ${Math.round(sum / rounds)} ms, at most ${Math.round(slowest)}, ${just} of ${rounds} just as hard`);
        assert.ok(just >= rounds * (size === 8 ? 0.5 : 0.75), `${size} ${signs} ${hard}: only ${just} of ${rounds} are as hard as asked`);
        assert.ok(sum / rounds < 250, `${size} ${signs} ${hard} takes ${Math.round(sum / rounds)} ms`);
      }
    }
  }
});

test('the same seed makes the same puzzle', () => assert.deepEqual(make(6, 'all', 2, luck(5)), make(6, 'all', 2, luck(5))));

test('what digits come to: the larger first, and only whole results', () => {
  assert.deepEqual((['+', '−', '×', '÷'] as Sign[]).map((sign) => [resultOf(sign, [2, 6]), resultOf(sign, [6, 2])]), [[8, 8], [4, 4], [12, 12], [3, 3]]);
  assert.equal(resultOf('÷', [4, 6]), 0);
  assert.equal(resultOf('×', [2, 3, 4]), 24);
  assert.equal(signFor(cage([0, 1], 4), [2, 6]), '−');
  assert.equal(signFor(cage([0, 1], 5), [2, 6]), null);
});

test('without a sign: any of four for two cells, plus or times for more', () => {
  assert.deepEqual(signsOf(cage([0, 1], 2)), ['+', '−', '×', '÷']);
  assert.deepEqual(signsOf(cage([0, 1, 2], 6)), ['+', '×']);
  assert.deepEqual(signsOf(cage([0, 1], 2, '÷')), ['÷']);
});

test('a digit may come twice in a cage, but not in one row or column', () => {
  // On a 4 × 4: a corner of three cells, and three in a row.
  assert.deepEqual(setsOf(4, cage([0, 1, 4], 4, '+'), '+'), ['112']);
  assert.deepEqual(setsOf(4, cage([0, 1, 2], 4, '+'), '+'), []);
  assert.deepEqual(setsOf(4, cage([0, 1, 4], 12, '×'), '×'), ['134', '223']);
  assert.deepEqual(setsOf(4, cage([0, 1, 2], 12, '×'), '×'), ['134']);
  assert.deepEqual(setsOf(6, cage([0, 1], 2, '÷'), '÷'), ['12', '24', '36']);
  assert.deepEqual(setsOf(6, cage([0, 1], 4, '−'), '−'), ['15', '26']);
});

/** What each kind of reasoning leaves of a wide open board, in the cells of the first law of that name. */
const left = (clues: Clues, rule: string, hard: Hard, cells: number[] = Array(clues.size ** 2).fill(0)) => {
  const field = fieldFor(clues);
  const law = field.laws.find((one) => one.rule === rule && one.hard === hard)!;
  const open = openIn(field, cells);
  return Object.fromEntries(law.narrow(law.cells.map((at) => open[at]!)).map((bits, k) => [law.cells[k]!, bits]));
};

test('what a cage says by itself', () => {
  assert.deepEqual(left({ size: 4, cages: [cage([5], 3)] }, 'one', 1), { 5: 0b0100 });
  assert.deepEqual(left({ size: 4, cages: [cage([0, 1], 7, '+')] }, 'cage', 1), { 0: 0b1100, 1: 0b1100 });
  assert.deepEqual(left({ size: 4, cages: [cage([0, 1, 2], 6, '+')] }, 'cage', 1), { 0: 0b0111, 1: 0b0111, 2: 0b0111 });
  // With 3 in the first cell, 1 and 2 are left for the others; at a glance that is seen as well.
  assert.deepEqual(left({ size: 4, cages: [cage([0, 1, 2], 6, '+')] }, 'cage', 1, [3, ...Array(15).fill(0)]), { 0: 0b0100, 1: 0b0011, 2: 0b0011 });
  // A full cage that does not make its result has nothing left.
  assert.deepEqual(left({ size: 4, cages: [cage([0, 1], 7, '+')] }, 'cage', 1, [1, 2, ...Array(14).fill(0)]), { 0: 0, 1: 0 });
});

test('a digit that a cage needs in a line is nowhere else in it', () => {
  // 7+ is 3 and 4.
  assert.deepEqual(left({ size: 4, cages: [cage([0, 1], 7, '+')] }, 'holds', 2), { 0: 15, 1: 15, 2: 0b0011, 3: 0b0011 });
});

test('the cages of one line are weighed together', () => {
  // 1 to 5 make 15: beside 5+ and 7+ only 3 is left.
  const clues = { size: 5, cages: [cage([0, 1], 5, '+'), cage([2, 3], 7, '+')] };
  assert.deepEqual(left(clues, 'line', 3)[4], 0b00100);
  // 5+ is not 2 and 3 then, and 7+ is 2 and 5.
  assert.deepEqual([left(clues, 'line', 3)[0], left(clues, 'line', 3)[2]], [0b01001, 0b10010]);
});

test('no reasoning ever loses the answer', () => {
  for (const signs of ['plus', 'minus', 'all', 'hidden'] as Signs[]) {
    for (let seed = 0; seed < 12; seed++) {
      const rng = luck(seed, 9);
      const { puzzle, answer } = make(5, signs, 3, rng);
      const field = fieldFor(puzzle);
      const cells = answer.map((digit) => (rng.chance(1, 3) ? digit : 0));
      const open = openIn(field, cells);
      for (const law of field.laws) law.narrow(law.cells.map((at) => open[at]!)).forEach((bits, k) => {
        const at = law.cells[k]!;
        assert.ok(bits & (1 << (answer[at]! - 1)), `${law.rule} loses the answer`);
        assert.equal(bits & ~open[at]!, 0, `${law.rule} gives a digit back`);
      });
    }
  }
});

test('hints lead to the end, whatever the signs', () => {
  const rules = new Set<string>();
  for (const signs of ['plus', 'minus', 'all', 'hidden']) {
    const at = start<any, Action>(game, { size: 7, level: 'hard', signs }, { seats: 1 });
    while (at.turn.length) {
      const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!;
      if ('why' in hint && hint.why?.rule) rules.add(hint.why.rule);
      at.play(hint);
    }
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
  }
  for (const rule of ['one', 'cage', 'ways', 'holds', 'line']) assert.ok(rules.has(rule), [...rules].join());
});

test('a board whose signs are hidden does not show them, and three mistakes end the game', () => {
  const at = start<any, Action>(game, { signs: 'hidden', mistakes: 'three' }, { seats: 1 });
  assert.ok(at.view(0).board.puzzle.cages.every((one: Cage) => one.sign === null));
  assert.equal(at.view(0).board.answer, null);
  const { answer } = at.state.boards[0];
  for (const cell of [0, 1, 2]) at.play({ do: 'set', at: cell, digit: (answer[cell] % 5) + 1 });
  assert.deepEqual(at.over, { winners: [], reason: 'Three mistakes' });
});

test('small boards are not hard', () => {
  const said = (options: object) => game.check!({ size: 5, signs: 'all', level: 'medium', mistakes: 'show', way: 'race', ...options } as never);
  assert.ok(said({ size: 3 }));
  assert.ok(said({ size: 4, level: 'hard' }));
  assert.deepEqual([said({ size: 3, level: 'easy' }), said({ size: 4 }), said({ size: 8, level: 'hard' })], [null, null, null]);
});

test('cages are drawn whole, and no two of one colour side by side', () => {
  assert.equal(outline(cage([0], 1), 3, 0.1, 0), 'M0.100 0.100Q0.100 0.100 0.100 0.100L0.900 0.100Q0.900 0.100 0.900 0.100L0.900 0.900Q0.900 0.900 0.900 0.900L0.100 0.900Q0.100 0.900 0.100 0.900Z');
  // A corner of three cells has six corners, and two lines inside.
  assert.equal(outline(cage([0, 1, 3], 1), 3, 0.1, 0.05).match(/Q/g)!.length, 6);
  assert.equal(folds(cage([0, 1, 3], 1), 3, 0).match(/M/g)!.length, 2);
  for (const size of [3, 5, 8]) for (let seed = 0; seed < 20; seed++) {
    const { puzzle } = make(size, 'all', 1, luck(seed, size));
    const tint = tints(puzzle);
    const home = (at: number) => puzzle.cages.findIndex((one) => one.cells.includes(at));
    for (let at = 0; at < size * size; at++) for (const next of [(at + 1) % size ? at + 1 : at, at + size < size * size ? at + size : at]) {
      assert.ok(tint[home(at)]! >= 0 && tint[home(at)]! < 4);
      if (home(at) !== home(next)) assert.notEqual(tint[home(at)], tint[home(next)]);
    }
  }
});

test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => new TestTable(game).must(who, 'open', { day: '2026-12-25', options: game.daily!.options }).view(who).game.board);
  assert.deepEqual(boards[0], boards[1]);
});

test('the words of every hint are true of the board as it stands', () => {
  const seen = { one: 0, two: 0, notes: 0, steps: 0 };
  for (const signs of ['plus', 'minus', 'all', 'hidden'] as Signs[]) for (const [size, level] of [[4, 'easy'], [5, 'medium'], [6, 'hard'], [7, 'hard']] as const) for (let seed = 1; seed <= (FULL ? 25 : 3); seed++) {
    const at = start<any, Action>(game, { signs, size, level }, { seats: 1, seed });
    const puzzle = at.state.boards[0].puzzle as Clues;
    const field = fieldFor(puzzle);
    const inLine = (a: number, b: number) => Math.floor(a / size) === Math.floor(b / size) || a % size === b % size;
    /** What a marked clue leaves in each of its cells, by trying every way to fill its cages from these digits. */
    const leaves = ({ rule, by }: { rule: string | null; by: number[] }, open: number[]): Map<number, Set<number>> => {
      // A cage alone, with the rest of a line, or the cages that lie in a line.
      const cages = rule === 'line' ? puzzle.cages.filter(({ cells }) => cells.length > 1 && cells.every((cell) => by.includes(cell))) : [puzzle.cages.find(({ cells }) => cells.includes(by[0]!))!];
      assert.ok(cages.length && (rule === 'line' || rule === 'holds' || (['one', 'cage', 'ways'].includes(rule!) && cages[0]!.cells.join() === by.join())), `${rule} is a clue that is there`);
      const filled = rule === 'holds' ? cages[0]!.cells : by;
      const ways: number[][] = [];
      const fill = (digits: number[]): void => {
        if (digits.length === filled.length) return void ways.push(digits);
        const cell = filled[digits.length]!;
        for (const digit of digitsOf(open[cell]!)) {
          if (digits.some((one, k) => one === digit && inLine(filled[k]!, cell))) continue;
          const next = [...digits, digit];
          const full = cages.every((one) => one.cells.some((other) => filled.indexOf(other) >= next.length) || !one.cells.includes(cell) || signFor(one, one.cells.map((other) => next[filled.indexOf(other)]!)));
          if (full) fill(next);
        }
      };
      fill([]);
      const left = new Map(filled.map((cell, k) => [cell, new Set(ways.map((way) => way[k]!))]));
      const others = by.filter((cell) => !filled.includes(cell));
      // A digit that every way puts in a line with this cell is not in it.
      for (const cell of others) left.set(cell, new Set(digitsOf(open[cell]!).filter((digit) => !ways.every((way) => way.some((one, k) => one === digit && inLine(filled[k]!, cell))))));
      return left;
    };
    while (at.turn.length) {
      const { cells } = at.view(0).board;
      const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { do: 'set' }>;
      const why = hint.why!;
      const open = openIn(field, cells);
      const where = `${signs} ${size} ${seed}: ${JSON.stringify(hint)}`;
      /** Whether these clues together leave the one digit, or the one place, that the words say. */
      const enough = (clues: { rule: string | null; by: number[] }[], from: number[]): boolean => {
        const told = clues.map((clue) => leaves(clue, from));
        const can = (cell: number) => digitsOf(from[cell]!).filter((digit) => told.every((left) => left.get(cell)?.has(digit) ?? true));
        return why.kind === 'cell' ? can(hint.at).join() === String(hint.digit) : why.area.every((cell) => cell === hint.at || !can(cell).includes(hint.digit));
      };
      if (why.after === 'steps') seen.steps++;
      else if (why.after === 'notes') {
        assert.ok(enough([why], notesIn(field, cells).map((bits, cell) => bits || open[cell]!)), where);
        assert.ok(!enough([why], open), where);
        seen.notes++;
      } else if (why.also) {
        assert.ok(enough([why, why.also], open), where);
        assert.ok(!enough([why], open) && !enough([why.also], open), `one is enough: ${where}`);
        seen.two++;
      } else {
        assert.ok(enough(why.rule ? [why] : [], open), where);
        if (why.rule) seen.one++;
      }
      at.play({ do: 'set', at: hint.at, digit: hint.digit });
    }
  }
  assert.ok(Object.values(seen).every(Boolean), JSON.stringify(seen));
  assert.ok(seen.steps * 6 < seen.one + seen.two + seen.notes, `most name what is enough: ${JSON.stringify(seen)}`);
});
