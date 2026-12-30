import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copy, defaults, isRefusal, rngOver, seeded, type PuzzleView, type Rng } from '../../kit/rules/index.ts';
import { start, testGame } from '../../kit/test/harness.ts';
import { chances, COVERED, FLAG, gives, HIT, nearOf, scatter, sureField, told, type Shape } from './logic.ts';
import { game, type Action, type Board, type Sheet } from './rules.ts';

type Look = PuzzleView<Sheet>;
const pick = (cells: number[], rng: Rng, fits: (cell: number) => boolean): number => rng.pick(cells.flatMap((cell, at) => (fits(cell) ? [at] : [])).concat(rng.below(cells.length)));
testGame(game, import.meta.url, {
  anyMove({ board: { cells } }: Look, rng: Rng): Action {
    const kind = rng.below(8);
    if (kind === 0) return { do: 'flag', at: pick(cells, rng, (cell) => cell === COVERED || cell === FLAG) };
    if (kind === 1) return { do: 'chord', at: pick(cells, rng, (cell) => cell > 0) };
    if (kind === 2 && cells.includes(FLAG)) return { do: 'flag', at: cells.indexOf(FLAG) };
    return { do: 'open', at: pick(cells, rng, (cell) => cell === COVERED) };
  },
});

const luck = (n: number) => rngOver(seeded(n, 1, 2, 3));
const all = { ...defaults(game.options) };
const FLAT: Shape = { cols: 9, rows: 9, hex: false, wrap: false };

/** A board drawn by hand: `*` is a mine, and nothing is open yet. */
function board(drawn: string[], more: Partial<Board> = {}): ReturnType<typeof start> & { board: Board } {
  const mines = [...drawn.join('')].map((sign) => Number(sign === '*'));
  const table = start(game, all, { seats: 1 }) as any;
  const count = mines.reduce((sum, one) => sum + one, 0);
  table.state.boards[0] = { cols: drawn[0]!.length, rows: drawn.length, hex: false, wrap: false, count, lives: 1, sure: false, mines, cells: mines.map(() => COVERED), ...more };
  return Object.defineProperty(table, 'board', { get: () => table.state.boards[0] });
}
const act = (table: { state: any; ctx(): any }, move: unknown, seat = 0) => game.play(table.state, seat, move as Action, table.ctx());
const refused = (said: unknown, how: string) => assert.equal(isRefusal(said) && said.refuse, how);

test('the first square opens an area, wherever it is, on every kind of field', () => {
  for (const field of ['small', 'tall', 'middle', 'large']) {
    for (const [shape, wrap] of [['square', false], ['square', true], ['hex', false], ['hex', true]] as const) {
      const options = { ...all, field, shape, wrap } as never;
      if (game.check!(options)) continue;
      for (let seed = 1; seed <= 12; seed++) {
        const table = start(game, options, { seats: 1, seed }) as any;
        const { cells } = table.state.boards[0];
        const at = [0, cells.length - 1, luck(seed).below(cells.length)][seed % 3]!;
        assert.equal(act(table, { do: 'open', at }), undefined);
        const now: Board = table.state.boards[0];
        assert.equal(now.cells[at], 0);
        assert.ok(now.cells.filter((cell) => cell >= 0).length > nearOf(now)[at]!.length);
        assert.equal(now.mines.filter(Boolean).length, now.count);
      }
    }
  }
});

test('squares touch eight others and hexagons six, fewer at an edge unless it goes round', () => {
  const size = (shape: Shape) => new Set(nearOf(shape).map((near) => near.length));
  assert.deepEqual([...size(FLAT)].sort(), [3, 5, 8]);
  assert.deepEqual([...size({ ...FLAT, wrap: true })], [8]);
  assert.deepEqual([...size({ ...FLAT, rows: 16, hex: true, wrap: true })], [6]);
  for (const shape of [FLAT, { ...FLAT, wrap: true }, { ...FLAT, hex: true }, { ...FLAT, rows: 16, hex: true, wrap: true }]) {
    const near = nearOf(shape);
    near.forEach((list, cell) => {
      assert.equal(new Set(list).size, list.length);
      for (const one of list) assert.ok(near[one]!.includes(cell), 'touching goes both ways');
    });
  }
  assert.deepEqual([...nearOf({ ...FLAT, wrap: true })[0]!].sort((a, b) => a - b), [1, 8, 9, 10, 17, 72, 73, 80]);
  assert.match(game.check!({ ...all, shape: 'hex', wrap: true })!, /even number of rows/);
});

test('numbers count the mines around, and an area opens up to its numbers', () => {
  const table = board(['....', '....', '...*']);
  act(table, { do: 'open', at: 0 });
  assert.deepEqual(table.board.cells, [0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, COVERED]);
  assert.deepEqual(table.over, { winners: [0], reason: 'Solved' });
});

test('touching a mine ends it, and only then is every mine shown', () => {
  const table = board(['*..', '..*']);
  act(table, { do: 'open', at: 1 });
  assert.equal(table.over, null);
  assert.equal((table.view(0) as Look).board.mines, null);
  act(table, { do: 'open', at: 0 });
  assert.equal(table.board.cells[0], HIT);
  assert.deepEqual(table.over, { winners: [], reason: 'Touched a mine' });
  assert.deepEqual((table.view(0) as Look).board.mines, [1, 0, 0, 0, 0, 1]);
});

test('three lives: the third mine is the last, and a mine that was touched counts as found', () => {
  const table = board(['*.*', '...', '*.*'], { lives: 3 });
  act(table, { do: 'open', at: 0 });
  act(table, { do: 'open', at: 2 });
  assert.equal(table.over, null);
  assert.equal((table.view(0) as Look).board.left, 2);
  act(table, { do: 'open', at: 1 });
  assert.equal(act(table, { do: 'chord', at: 1 }), undefined);
  assert.deepEqual(table.board.cells, [HIT, 2, HIT, 2, 4, 2, COVERED, COVERED, COVERED]);
  act(table, { do: 'open', at: 8 });
  assert.equal(table.over!.reason, 'Touched a mine');
});

test('a flag keeps a square shut, comes off again, and may be wrong', () => {
  const table = board(['....', '....', '...*']);
  act(table, { do: 'flag', at: 5 });
  refused(act(table, { do: 'open', at: 5 }), 'flag');
  act(table, { do: 'open', at: 0 });
  assert.equal(table.board.cells[5], FLAG);
  assert.equal(table.over, null, 'a flag on a safe square is not an open square');
  refused(act(table, { do: 'flag', at: 0 }), 'open');
  act(table, { do: 'flag', at: 5 });
  assert.equal(table.board.cells[5], COVERED);
  act(table, { do: 'open', at: 5 });
  assert.equal(table.over!.reason, 'Solved');
});

test('a number opens all around it once it has its flags, and a wrong flag costs', () => {
  const table = board(['*...', '....', '...*']);
  act(table, { do: 'open', at: 5 });
  refused(act(table, { do: 'chord', at: 5 }), 'flags');
  refused(act(table, { do: 'chord', at: 0 }), 'number');
  const wrong = copy(table.state);
  act(table, { do: 'flag', at: 0 });
  act(table, { do: 'chord', at: 5 });
  assert.deepEqual(table.board.cells, [FLAG, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, COVERED]);
  refused(act(table, { do: 'chord', at: 5 }), 'done');
  assert.equal(table.over!.reason, 'Solved');
  table.state = wrong;
  act(table, { do: 'flag', at: 1 });
  act(table, { do: 'chord', at: 5 });
  assert.equal(table.over!.reason, 'Touched a mine');
});

test('a number that is not ready says what is missing, and a mine that was touched needs no flag', () => {
  const table = board(['*..', '*.*', '...'], { lives: 3 });
  const says = (text: RegExp) => assert.match((act(table, { do: 'chord', at: 4 }) as { message: string }).message, text);
  act(table, { do: 'open', at: 0 });
  act(table, { do: 'open', at: 4 });
  assert.equal(table.board.cells[4], 3);
  says(/2 more flags/);
  act(table, { do: 'flag', at: 3 });
  says(/1 more flag /);
  act(table, { do: 'flag', at: 5 });
  act(table, { do: 'flag', at: 1 });
  says(/too many flags/);
  act(table, { do: 'flag', at: 1 });
  act(table, { do: 'chord', at: 4 });
  assert.deepEqual(table.over, { winners: [0], reason: 'Solved' });
});

test('without guessing: whoever sees only the numbers, one or two at a time, opens it all', () => {
  for (const [cols, rows, count] of [[9, 9, 10], [10, 16, 25], [16, 16, 40], [30, 16, 99]] as const) {
    for (const hex of [false, true]) {
      const near = nearOf({ cols, rows, hex, wrap: false });
      for (let seed = 1; seed <= 5; seed++) {
        const first = luck(seed).below(near.length);
        const mines = sureField(near, count, first, luck(seed));
        assert.equal(mines.filter(Boolean).length, count);
        assert.ok(!mines[first] && near[first]!.every((cell) => !mines[cell]));
        assert.ok(gives(near, mines, first));
        const cells = near.map(() => COVERED);
        const open = (at: number): void => {
          assert.ok(!mines[at], 'it reasoned its way into a mine');
          if (cells[at] !== COVERED) return;
          cells[at] = near[at]!.filter((one) => mines[one]).length;
          if (!cells[at]) near[at]!.forEach(open);
        };
        open(first);
        for (let more = true; more; ) {
          more = false;
          const { told: all } = told(near, cells, count, 2);
          for (const { at, mine } of all) {
            assert.equal(mine, mines[at] === 1);
            if (!mine && cells[at] === COVERED) {
              open(at);
              more = true;
            }
          }
        }
        assert.equal(cells.filter((cell) => cell >= 0).length, near.length - count);
      }
    }
  }
});

test('the chances are those of counting every way to lay the mines', () => {
  const shape = { cols: 5, rows: 4, hex: false, wrap: false };
  const near = nearOf(shape);
  for (let seed = 1; seed <= 12; seed++) {
    const mines = scatter(near, 4, 7, luck(seed));
    const cells = near.map((list, at) => (at === 7 || at === 6 || (!mines[at] && at % 4 === 1) ? list.filter((one) => mines[one]).length : COVERED));
    const free = cells.flatMap((cell, at) => (cell < 0 ? [at] : []));
    const times = near.map(() => 0);
    let ways = 0;
    for (let bits = 0; bits < 1 << free.length; bits++) {
      const laid = free.filter((_, n) => bits & (1 << n));
      if (laid.length !== 4 || !cells.every((cell, at) => cell < 0 || near[at]!.filter((one) => laid.includes(one)).length === cell)) continue;
      ways++;
      for (const at of laid) times[at]!++;
    }
    const { risk } = chances(near, cells, 4, cells.map(() => 0));
    for (const at of free) assert.ok(Math.abs(risk.get(at)! - times[at]! / ways) < 1e-9, `square ${at}`);
  }
});

test('a hint is never wrong, says why, and asks for a flag before it builds on one', () => {
  const said = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const table = start(game, { ...all, field: 'middle', sure: true } as never, { seats: 1, seed }) as any;
    act(table, { do: 'open', at: 100 });
    // A flag that is wrong, to be found out.
    act(table, { do: 'flag', at: table.state.boards[0].cells.findIndex((cell: number, at: number) => cell === COVERED && !table.state.boards[0].mines[at]) });
    for (let n = 0; n < 600 && !table.over; n++) {
      const hint = game.bot(copy(table.view(0)), { seat: 0, level: 3, options: all, moves: null, rng: luck(1) }) as Exclude<Action, { do: 'chord' }>;
      const now: Board = table.state.boards[0];
      assert.equal(now.mines[hint.at] === 1, hint.do === 'flag' && now.cells[hint.at] === COVERED);
      assert.ok(hint.why && hint.why.kind !== 'chance');
      said.add(hint.why.kind);
      assert.equal(act(table, hint), undefined);
    }
    assert.equal(table.over?.reason, 'Solved');
  }
  assert.ok(['one', 'two', 'flag'].every((kind) => said.has(kind)), [...said].join(' '));
});

test('who plays better clears more fields', () => {
  const cleared = ([1, 2, 3] as const).map((level) => {
    let won = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const table = start(game, { ...all, field: 'large' } as never, { seats: 1, seed }) as any;
      const mind = luck(seed);
      while (!table.over) act(table, game.bot(copy(table.view(0)), { seat: 0, level, options: all, moves: null, rng: mind }));
      won += table.over.winners.length;
    }
    return won;
  });
  assert.ok(cleared[0]! < cleared[1]! && cleared[1]! < cleared[2]! && cleared[2]! >= 10, cleared.join(', '));
});

test('a race: the same area is open for everyone, one out does not stop the other, and the mines stay hidden until then', () => {
  const table = start(game, all, { seats: 2 }) as any;
  const [a, b]: Board[] = table.state.boards;
  assert.deepEqual(a, b);
  assert.ok(a!.cells.some((cell) => cell === 0));
  act(table, { do: 'open', at: a!.mines.indexOf(1) }, 0);
  assert.equal(table.over, null);
  assert.deepEqual(table.turn, [1]);
  assert.equal((table.view(0) as Look).board.mines, null);
  for (let at = 0; at < 81; at++) if (table.state.boards[1].cells[at] === COVERED && !b!.mines[at]) act(table, { do: 'open', at }, 1);
  assert.deepEqual(table.over, { winners: [1], reason: 'Solved' });
  assert.ok((table.view(0) as Look).board.mines);
});

test('together: one field, one set of lives, and everyone wins it', () => {
  const table = start(game, { ...all, way: 'together' } as never, { seats: 3 }) as any;
  assert.equal(table.state.boards.length, 1);
  act(table, { do: 'open', at: 40 }, 1);
  const { mines } = table.state.boards[0] as Board;
  for (let at = 0; at < 81; at++) if (table.state.boards[0].cells[at] === COVERED && !mines[at]) act(table, { do: 'open', at }, at % 3);
  assert.deepEqual(table.over, { winners: [0, 1, 2], reason: 'Solved' });
});

test('the day’s field needs no guess and is open at the start, the same for all', () => {
  const options = { ...all, ...game.daily!.options } as never;
  const one = start(game, options, { seats: 1, seed: 7 }) as any;
  const { cells, mines, count, cols, rows, hex, wrap }: Board = one.state.boards[0];
  const first = cells.indexOf(0);
  assert.ok(first >= 0);
  assert.ok(gives(nearOf({ cols, rows, hex, wrap }), mines, first));
  assert.equal(mines.filter(Boolean).length, count);
  assert.deepEqual((start(game, options, { seats: 1, seed: 7 }) as any).state, one.state);
});
