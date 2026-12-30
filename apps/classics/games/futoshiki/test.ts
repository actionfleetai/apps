import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { digitsOf, notesIn, openIn, solve, type Hard } from '../../kit/engines/grids/rules.ts';
import { fieldFor, make, sight, type Kind, type Made } from './make.ts';
import { game, type Action, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good moves, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const at = rng.below(board.cells.length);
  const digit = 1 + rng.below(board.top);
  if (rng.chance(1, 5)) return rng.pick<Action>([{ do: 'set', at, digit }, { do: 'note', at, digit }, { do: 'clear', at }, { do: 'notes' }, { do: 'check' }, { do: 'back' }]);
  return game.bot({ board } as never, { seat, level: 2, options: {} as never, moves: null, rng })!;
}
testGame(game, import.meta.url, { anyMove, longest: 700, think: 250 });

/** The second solver: it knows nothing of the engine and only counts answers, up to two. It keeps every way to fill each line, and tries. */
function answers({ puzzle: { size, signs, edges }, givens }: Pick<Made, 'puzzle' | 'givens'>): number {
  type Line = { cells: number[]; ways: number[][] };
  const digits = Array.from({ length: size }, (_, n) => n + 1);
  const orders = (left: number[]): number[][] => (left.length ? left.flatMap((digit) => orders(left.filter((one) => one !== digit)).map((rest) => [digit, ...rest])) : [[]]);
  const all = orders(digits);
  const seen = (way: number[]) => way.filter((high, k) => way.slice(0, k).every((one) => one < high)).length;
  // From the left and from the top; what is seen from the other end is the same line backwards.
  const lines = [...digits.map((n) => [size * 3 + n - 1, size + n - 1]), ...digits.map((n) => [n - 1, size * 2 + n - 1])].map(([near, far]): Line => {
    const cells = sight(size, near!);
    const inside = signs.filter((pair) => pair.every((at) => cells.includes(at))).map((pair) => pair.map((at) => cells.indexOf(at)));
    return { cells, ways: all.filter((way) => (!edges[near!] || seen(way) === edges[near!]) && (!edges[far!] || seen([...way].reverse()) === edges[far!]) && inside.every(([less, more]) => way[less!]! < way[more!]!) && way.every((digit, k) => !givens[cells[k]!] || givens[cells[k]!] === digit)) };
  });
  const go = (now: Line[]): number => {
    // What no way of one line puts in a cell, no way of the other can.
    for (let before = -1, left = 0; before !== left; ) {
      before = left;
      const can = givens.map(() => (1 << size) - 1);
      for (const { cells, ways } of now) cells.forEach((at, k) => (can[at]! &= ways.reduce((bits, way) => bits | (1 << (way[k]! - 1)), 0)));
      now = now.map(({ cells, ways }) => ({ cells, ways: ways.filter((way) => way.every((digit, k) => can[cells[k]!]! & (1 << (digit - 1)))) }));
      left = now.reduce((sum, { ways }) => sum + ways.length, 0);
    }
    if (now.some(({ ways }) => !ways.length)) return 0;
    const open = now.filter(({ ways }) => ways.length > 1).sort((a, b) => a.ways.length - b.ways.length)[0];
    if (!open) return 1;
    let sum = 0;
    for (const way of open.ways) if (sum < 2) sum += go(now.map((line) => (line === open ? { ...line, ways: [way] } : line)));
    return sum;
  };
  return Math.min(2, go(lines));
}

test('the second solver counts right', () => {
  const none = { givens: Array(9).fill(0), puzzle: { size: 3, signs: [] as [number, number][], edges: [] as number[] } };
  assert.equal(answers(none), 2);
  assert.equal(answers({ ...none, givens: [1, 1, 0, 0, 0, 0, 0, 0, 0] }), 0);
  assert.equal(answers({ ...none, puzzle: { size: 3, signs: [[0, 1], [1, 2], [0, 3], [3, 6]], edges: [] } }), 1);
  // Three towers seen from the left in the first row, and from the top in the first column.
  assert.equal(answers({ ...none, puzzle: { size: 3, signs: [], edges: [3, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0] } }), 1);
});

test('every puzzle has exactly one answer, by a second solver, takes the reasoning its level says, and is made in time', () => {
  for (const kind of ['signs', 'towers'] as Kind[]) {
    for (const size of [4, 5, 6, 7]) {
      for (const hard of (size === 4 ? [1, 2] : [1, 2, 3]) as Hard[]) {
        const rounds = FULL ? 60 : 6;
        let just = 0, sum = 0, slowest = 0;
        for (let seed = 0; seed < rounds; seed++) {
          const where = `${kind} ${size} ${hard} ${seed}`;
          const from = process.cpuUsage().user;
          const made = make(size, kind, hard, luck(seed, size, hard));
          const ms = (process.cpuUsage().user - from) / 1000;
          sum += ms;
          slowest = Math.max(slowest, ms);
          const field = fieldFor(made.puzzle);
          assert.equal(answers(made), 1, where);
          const solved = solve(field, made.givens, hard)!;
          assert.deepEqual(solved.cells, made.answer, where);
          if (solved.hard === hard) just++;
          assert.equal(made.puzzle.signs.length > 0, kind === 'signs', where);
          assert.equal(made.puzzle.edges.some(Boolean), kind === 'towers', where);
        }
        if (FULL) console.log(`${kind} ${size} ${hard}: ${Math.round(sum / rounds)} ms, at most ${Math.round(slowest)}, ${just} of ${rounds} just as hard`);
        assert.ok(just >= rounds * 0.8, `${kind} ${size} ${hard}: only ${just} of ${rounds} are as hard as asked`);
        assert.ok(sum / rounds < 125, `${kind} ${size} ${hard} takes ${Math.round(sum / rounds)} ms`);
      }
    }
  }
});

test('the same seed makes the same puzzle', () => assert.deepEqual(make(6, 'signs', 2, luck(5)), make(6, 'signs', 2, luck(5))));

test('lines as they are seen from the edges', () => {
  assert.deepEqual([0, 3, 6, 9].map((edge) => sight(3, edge)), [[0, 3, 6], [2, 1, 0], [6, 3, 0], [0, 1, 2]]);
});

test('a sign and a number at the edge rule digits out', () => {
  const open = (field: ReturnType<typeof fieldFor>) => field.laws.map((law) => law.narrow(law.cells.map(() => 0b1111)));
  // Between the two, the lesser is not 4 and the greater is not 1.
  assert.deepEqual(open(fieldFor({ size: 4, signs: [[1, 0]], edges: [] }))[0], [0b0111, 0b1110]);
  // Four seen: 1 2 3 4. One seen: 4 comes first.
  const edge = (clue: number) => open(fieldFor({ size: 4, signs: [], edges: [clue, ...Array(15).fill(0)] }));
  assert.deepEqual(edge(4)[1], [1, 2, 4, 8]);
  assert.equal(edge(1)[0]![0], 8);
});

test('a 4 × 4 is not hard', () => {
  const said = (options: object) => game.check!({ size: 5, kind: 'signs', level: 'medium', mistakes: 'show', way: 'race', ...options } as never);
  assert.ok(said({ size: 4, level: 'hard' }));
  assert.equal(said({ size: 4 }), null);
  assert.equal(said({ level: 'hard' }), null);
});

test('hints lead to the end, for signs and for towers', () => {
  for (const kind of ['signs', 'towers']) {
    const at = start<any, Action>(game, { size: 6, level: 'hard', kind }, { seats: 1 });
    const rules = new Set<string>();
    while (at.turn.length) {
      const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!;
      if ('why' in hint && hint.why?.rule) rules.add(hint.why.rule);
      at.play(hint);
    }
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved' });
    assert.ok(rules.has(kind === 'signs' ? 'sign' : 'towers'), [...rules].join());
  }
});

test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => new TestTable(game).must(who, 'open', { day: '2026-12-25', options: game.daily!.options }).view(who).game.board);
  assert.deepEqual(boards[0], boards[1]);
});

test('the words of every hint are true of the board as it stands', () => {
  const seen = { one: 0, two: 0, notes: 0, steps: 0 };
  for (const kind of ['signs', 'towers']) for (const [size, level] of [[4, 'easy'], [5, 'medium'], [6, 'hard'], [7, 'hard']] as const) for (let seed = 1; seed <= (FULL ? 40 : 5); seed++) {
    const at = start<any, Action>(game, { kind, size, level }, { seats: 1, seed });
    const { puzzle } = at.state.boards[0] as Made;
    const field = fieldFor(puzzle);
    /** What a marked clue leaves in each of its cells, by trying every way to fill them from these digits. */
    const leaves = ({ rule, by }: { rule: string | null; by: number[] }, open: number[]): Map<number, Set<number>> => {
      const signs = puzzle.signs.filter((pair) => pair.every((cell) => by.includes(cell))).map((pair) => pair.map((cell) => by.indexOf(cell)));
      const edge = puzzle.edges.findIndex((clue, n) => clue > 0 && sight(size, n).join() === by.join());
      assert.ok(rule === 'sign' ? signs.length === 1 && by.length === 2 : rule === 'line' ? signs.length : (rule === 'rise' || rule === 'towers') && edge >= 0, `${rule} is a clue that is there`);
      const right = (line: number[]) => (kind === 'signs' ? signs.every(([less, more]) => line[less!]! < line[more!]!) : line.filter((high, k) => line.slice(0, k).every((one) => one < high)).length === puzzle.edges[edge]);
      const left = new Map(by.map((cell) => [cell, new Set<number>()]));
      const fill = (line: number[]): void => {
        if (line.length < by.length) for (const digit of digitsOf(open[by[line.length]!]!)) line.includes(digit) || fill([...line, digit]);
        else if (right(line)) line.forEach((digit, k) => left.get(by[k]!)!.add(digit));
      };
      fill([]);
      return left;
    };
    while (at.turn.length) {
      const { cells } = at.view(0).board;
      const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }) as Extract<Action, { do: 'set' }>;
      const why = hint.why!;
      const open = openIn(field, cells);
      const where = `${kind} ${size} ${seed}: ${JSON.stringify(hint)}`;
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
