import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { game, type Cleared, type Piece, type Tray } from './rules.ts';
import { bitsOf, FORMS, fullAreas, placesFor, sweep, TURNS } from './shapes.ts';

testGame(game, import.meta.url);

const piece = (form: string, turn = 0, n = 900): Piece => ({ n, form, turn });
/** A game for one with this board, '#' for what is taken, and these shapes. */
function at(rows: string[], offer: (Piece | null)[], options = {}) {
  const one = start(game, { size: rows.length, ...options }, { seats: 1 });
  const tray = one.state.boards[0] as Tray;
  tray.cells = [...rows.join('')].map((sign) => (sign === '#' ? 800 : 0));
  tray.laid = [{ ...piece('dot', 0, 800), at: 0 }];
  tray.offer = offer;
  return { one, tray: () => one.state.boards[0] as Tray, cleared: () => one.notes.filter(({ kind }) => kind === 'score').at(-1)?.data as Cleared };
}
const empty = (size: number) => Array<string>(size).fill('.'.repeat(size));

test('the set: one to five squares, in one piece, no two the same', () => {
  const seen = new Set<string>();
  for (const [form, ways] of Object.entries(TURNS)) {
    for (const { squares, bits, wide, high } of ways) {
      assert.ok(squares.length >= 1 && squares.length <= 5, form);
      assert.equal(bits.length, high);
      assert.ok(bits.every((row) => row > 0 && row < 1 << wide));
      const joined = [squares[0]!];
      for (const [x, y] of joined) for (const one of squares) if (!joined.includes(one) && Math.abs(one[0] - x) + Math.abs(one[1] - y) === 1) joined.push(one);
      assert.equal(joined.length, squares.length, `${form} is in one piece`);
      assert.ok(!seen.has(bits.join()), `${form} is there twice`);
      seen.add(bits.join());
    }
  }
  assert.equal(TURNS.dot!.length, 1);
  assert.equal(TURNS.bar5!.length, 2);
  assert.equal(TURNS.hook!.length, 4);
  assert.equal(TURNS.cross!.length, 1);
  assert.ok(Object.values(FORMS).every(({ often }) => often > 0));
});

test('a shape goes where it has room, and nowhere else', () => {
  const { one, tray } = at(['#.......', ...empty(8).slice(1)], [piece('pair'), piece('dot'), null]);
  one.refused({ slot: 0, at: 0 });
  one.refused({ slot: 0, at: 7 });
  one.refused({ slot: 0, at: -1 });
  one.refused({ slot: 2, at: 10 });
  one.refused({ slot: 3, at: 10 });
  one.refused({ slot: 0, at: 1, turn: 1 });
  one.play({ slot: 0, at: 1 });
  assert.equal(tray().score, 2);
  assert.deepEqual(tray().cells.slice(0, 4), [800, 900, 900, 0]);
  assert.deepEqual(tray().offer.map((each) => each?.form), [undefined, 'dot', undefined], 'no new shapes until all three are placed');
  one.play({ slot: 1, at: 20 });
  assert.equal(tray().offer.filter(Boolean).length, 3);
});

test('the corner of a shape may be empty, and hang over what is taken', () => {
  const { one, tray } = at(['#.......', ...empty(8).slice(1)], [piece('crook'), null, null]);
  one.play({ slot: 0, at: 0 });
  assert.equal(tray().cells[0], 800);
  assert.equal(tray().cells[2], 900);
});

test('a row clears, and what stood above stays where it is', () => {
  const { one, tray, cleared } = at(['#.......', '######..', ...empty(8).slice(2)], [piece('pair'), piece('dot', 0, 901), null]);
  one.play({ slot: 0, at: 14 });
  assert.equal(tray().score, 2 + 10);
  assert.equal(cleared().points, 12);
  assert.equal(cleared().cells[14], 900, 'the board as it was, for the page');
  assert.deepEqual(tray().cells.flatMap((cell, n) => (cell ? [n] : [])), [0]);
  assert.deepEqual(tray().laid.map(({ n }) => n), [800], 'a shape that is gone is forgotten');
});

test('a row and a column at once: 30, the shared square counted for both', () => {
  const { one, tray } = at(['.#######', '#.......', '#.......', '#.......', '#...#...', '#.......', '#.......', '#.......'], [piece('dot'), null, null]);
  one.play({ slot: 0, at: 0 });
  assert.equal(tray().score, 1 + 30);
  assert.equal(tray().cells.filter(Boolean).length, 1);
});

test('clears one after another are a run; a shape that clears nothing ends it', () => {
  const { one, tray } = at(['#######.', '#######.', '#######.', '#.......', ...empty(8).slice(4)], [piece('dot', 0, 901), piece('dot', 0, 902), piece('dot', 0, 903)]);
  one.play({ slot: 0, at: 7 }).play({ slot: 1, at: 15 });
  assert.equal(tray().run, 2);
  assert.equal(tray().score, 2 + 10 + 20);
  one.play({ slot: 2, at: 40 });
  assert.equal(tray().run, 0);
});

test('a bare board is 50 more', () => {
  const { one, tray, cleared } = at(['#######.', ...empty(8).slice(1)], [piece('dot'), null, null]);
  one.play({ slot: 0, at: 7 });
  assert.equal(tray().score, 1 + 10 + 50);
  assert.equal(cleared().bare, true);
});

test('3 × 3 squares clear on 9 × 9 if they count, and only then', () => {
  const rows = ['##.......', '###......', '###.....#', ...empty(9).slice(3)];
  const squares = at(rows, [piece('dot'), null, null], { squares: true });
  squares.one.play({ slot: 0, at: 2 });
  assert.equal(squares.tray().score, 1 + 10);
  assert.equal(squares.tray().cells.filter(Boolean).length, 1);
  const lines = at(rows, [piece('dot'), null, null]);
  lines.one.play({ slot: 0, at: 2 });
  assert.equal(lines.tray().score, 1);
  assert.throws(() => start(game, { size: 8, squares: true }));
});

test('sweep and fullAreas agree', () => {
  const rng = rngOver(seeded(1, 2, 3, 4));
  let some = 0;
  for (let k = 0; k < 400; k++) {
    const size = rng.pick([8, 9, 10]);
    const cells = Array.from({ length: size * size }, () => (rng.chance(9, 10) ? 1 : 0));
    const board = bitsOf(cells, size);
    const areas = fullAreas(board, size === 9);
    some += areas.length;
    for (const cell of areas.flat()) cells[cell] = 0;
    assert.equal(sweep(board, size === 9), areas.length);
    assert.deepEqual(board, bitsOf(cells, size));
  }
  assert.ok(some > 100);
});

test('it ends when no shape on offer has room, though others would', () => {
  const rows = ['.#.#.#.#', '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#', '#.#.#..#'];
  const { one, tray } = at(rows, [piece('pair'), piece('bar5'), piece('square')]);
  assert.deepEqual(one.moves(), [{ slot: 0, at: 61 }]);
  one.play({ slot: 0, at: 61 });
  assert.equal(one.over?.reason, 'No room left, after 1 shape');
  assert.deepEqual(one.over?.winners, []);
  assert.deepEqual(one.over?.scores, [tray().score]);
  assert.ok(placesFor(bitsOf(tray().cells, 8), TURNS.dot![0]!).length > 0);
});

test('a clear makes room for a shape that had none', () => {
  const rows = ['#######.', ...Array<string>(7).fill('#.#.#.#.')];
  const { one } = at(rows, [piece('dot'), piece('bar5'), null]);
  assert.equal(one.moves().filter(({ slot }) => slot === 1).length, 0);
  one.play({ slot: 0, at: 7 });
  assert.equal(one.over, null);
  assert.ok(one.moves().every(({ slot }) => slot === 1) && one.moves().length > 0);
});

test('turning: any way round, each listed once, and the end waits for all of them', () => {
  const { one, tray } = at(empty(8), [piece('bar3'), piece('square'), null], { turning: true });
  assert.deepEqual([...new Set(one.moves().map(({ slot, turn }) => `${slot}${turn}`))], ['00', '01', '10']);
  one.refused({ slot: 0, at: 0 });
  one.refused({ slot: 0, at: 0, turn: 2 });
  one.play({ slot: 0, at: 0, turn: 1 });
  assert.deepEqual([0, 8, 16].map((cell) => tray().cells[cell]), [900, 900, 900]);
  // Three free squares stand above each other, and no three lie side by side.
  const upright = ['.#######', '.#######', '.######.', '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#', '#.#.#.#.'];
  const lying = (options: object) => at(upright, [piece('dot'), piece('bar3'), null], options).one;
  assert.equal(lying({}).play({ slot: 0, at: 25 }).over?.reason, 'No room left, after 1 shape');
  const free = lying({ turning: true }).play({ slot: 0, at: 25, turn: 0 });
  assert.equal(free.over, null);
  assert.deepEqual(free.moves(), [{ slot: 1, at: 0, turn: 1 }]);
});

test('one at a time: the next is in sight and comes on offer', () => {
  const one = start(game, { offer: 1, fit: 'any' }, { seats: 1 });
  const tray = () => one.state.boards[0] as Tray;
  const { next } = tray();
  assert.equal(tray().offer.length, 1);
  one.play(one.moves()[0]!);
  assert.deepEqual(tray().offer, [next]);
  assert.equal(tray().next?.n, 3);
  assert.throws(() => start(game, { offer: 1, fit: 'one' }));
});

test('new shapes: what is promised is kept, on boards that are nearly full too', () => {
  for (const fit of ['one', 'all'] as const) {
    for (let seed = 1; seed <= 30; seed++) {
      const one = start(game, { fit }, { seats: 1, seed });
      const tray = () => one.state.boards[0] as Tray;
      const luck = rngOver(seeded(seed, 5, 5, 5));
      while (!one.over) {
        one.play(luck.pick(one.moves()));
        if (tray().offer.every(Boolean)) assert.equal(one.over, null, `seed ${seed}: three new ones, and none fits`);
      }
    }
  }
});

test('a race: the same shapes come to all, whatever their boards', () => {
  const one = start(game, { fit: 'any' }, { seats: 2, seed: 4 });
  const [a, b] = one.state.boards as Tray[];
  const seen: string[][] = [[], []];
  for (let k = 0; k < 12; k++) {
    for (const seat of [0, 1]) {
      const moves = one.moves(seat);
      if (!moves.length) continue;
      const tray = one.state.boards[seat] as Tray;
      if (tray.offer.every(Boolean)) seen[seat]!.push(JSON.stringify(tray.offer));
      const slot = tray.offer.findIndex((each, n) => each && moves.some((move) => move.slot === n));
      const own = moves.filter((move) => move.slot === slot);
      one.play(own[seat ? own.length - 1 : 0]!, seat);
    }
  }
  assert.ok(seen[0]!.length >= 3);
  assert.deepEqual(seen[0], seen[1]);
  assert.notDeepEqual(a!.cells, b!.cells);
  assert.ok(one.notes.filter(({ kind }) => kind === 'place').every(({ only }) => only?.length === 1), 'nobody hears the board of another');
});

test('a race where new shapes are promised to fit: a board without room gets others, and the next offer is the same again', () => {
  const one = start(game, { fit: 'all' }, { seats: 2, seed: 4 });
  const boards = () => one.state.boards as Tray[];
  // Only squares standing apart are free on the first board; the other stays as good as empty.
  boards()[0]!.cells = Array.from({ length: 64 }, (_, cell) => ((cell + ((cell / 8) | 0)) % 2 ? 0 : 800));
  boards().forEach((tray) => (tray.offer = [piece('dot'), null, null]));
  one.play({ slot: 0, at: 1 }, 0).play({ slot: 0, at: 1 }, 1);
  assert.notDeepEqual(boards()[0]!.offer, boards()[1]!.offer);
  boards()[0]!.cells = [...boards()[1]!.cells];
  boards().forEach((tray) => (tray.offer = [piece('dot'), null, null]));
  one.play({ slot: 0, at: 20 }, 0).play({ slot: 0, at: 20 }, 1);
  assert.deepEqual(boards()[0]!.offer, boards()[1]!.offer);
});

test('a race is over once the last one playing is ahead; equal points share it', () => {
  const race = (scores: number[], out: number[]) => game.over({ ...start(game, {}, { seats: 2 }).state, boards: scores.map((score) => ({ ...(start(game).state.boards[0] as Tray), score })), out });
  assert.equal(race([50, 40], []), null);
  assert.equal(race([50, 40], [0]), null);
  assert.equal(race([50, 50], [0]), null, 'the other can still get ahead');
  assert.deepEqual(race([50, 51], [0]), { winners: [1], reason: 'Most points', scores: [50, 51] });
  assert.deepEqual(race([50, 40], [0, 1]), { winners: [0], reason: 'Most points', scores: [50, 40] });
  assert.deepEqual(race([50, 50], [1, 0])?.winners, [0, 1]);
});

test('in a race the computer players hurry once someone waits for them', () => {
  const race = start(game, {}, { seats: 2 }).state;
  assert.ok(game.pace!(race, 1, 1) > 2000);
  assert.ok(game.pace!({ ...race, out: [0] }, 1, 1) < 700);
});

test('the last shape out of the box wins', () => {
  const one = start(game, { box: 40 }, { seats: 1, seed: 3 });
  const luck = rngOver(seeded(1, 1, 1, 1));
  while (!one.over) one.play(game.bot(one.view(0), { seat: 0, level: 3, options: one.options as never, moves: null, rng: luck })!);
  assert.equal(one.over.reason, 'Every shape is placed');
  assert.deepEqual(one.over.winners, [0]);
  const tray = one.state.boards[0] as Tray;
  assert.equal(tray.placed, 40);
  assert.equal(tray.dealt, 40);
});

test('each level scores more than the one below, on the same shapes', () => {
  const points = (level: 1 | 2 | 3, seed: number, set: object): number => {
    const one = start(game, { box: 100, ...set }, { seats: 1, seed });
    const luck = rngOver(seeded(seed, 2, 3, 4));
    while (!one.over) one.play(game.bot(one.view(0), { seat: 0, level, options: one.options as never, moves: null, rng: luck })!);
    return (one.state.boards[0] as Tray).score;
  };
  const sets = [{}, { size: 9, squares: true }, { turning: true, fit: 'any' }, { offer: 1, fit: 'any' }, { size: 10 }, { fit: 'all', largest: 4 }];
  const won = [0, 0];
  for (const set of sets) {
    for (let seed = 1; seed <= 4; seed++) {
      const [easy, medium, hard] = ([1, 2, 3] as const).map((level) => points(level, seed, set));
      won[0]! += Number(medium! > easy!);
      won[1]! += Number(hard! > medium!);
    }
  }
  assert.ok(won.every((times) => times >= 18), `of 24 games Medium won ${won[0]} against Easy, and Hard ${won[1]} against Medium`);
});

test('a table: take back alone, one try on the day’s puzzle', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 1, options: {} });
  const before = table.view(1).game;
  table.must(1, 'move', { move: table.view(1).moves![0] });
  table.must(1, 'undo');
  assert.deepEqual(table.view(1).game, before);
  const day = new TestTable(game);
  day.must(1, 'open', { seats: 1, day: new Date(day.now).toISOString().slice(0, 10), options: { box: 40 } });
  day.must(1, 'move', { move: day.view(1).moves![0] });
  assert.equal(day.view(1).may.undo, false);
});
