import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rng } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, type Move, type View } from './rules.ts';
import { arrange, cellsOf, fits, FLEETS, sureWater, type Known, type Ship } from './sea.ts';

/** Any arrangement, or any shots at squares that are still open. */
const anyMove = (view: View, rng: Rng, seat: number): Move => {
  if (!view.shots) return { ships: arrange(FLEETS[view.o.fleet], view.o, rng.below) };
  const open = view.seas[1 - seat]!.known.flatMap((known, cell) => (known ? [] : [cell]));
  return { fire: rng.shuffle(open).slice(0, view.shots) };
};
testGame(game, import.meta.url, { anyMove, longest: 320 });

/** Each ship in a row of its own, from the left: 10, 20, 30 … */
const rows = (fleet: readonly number[], size: number, every = 1): Ship[] => fleet.map((length, n) => ({ at: n * every * size, size: length, down: false }));
const placed = (options = {}, size = 10, fleet: readonly number[] = FLEETS.classic, every = 1) => start(game, options).play({ ships: rows(fleet, size, every) }, 1).play({ ships: rows(fleet, size, every) }, 0);

test('both lay out their fleets at once, in any order', () => {
  const at = start(game);
  assert.deepEqual(at.turn, [0, 1]);
  assert.equal(at.view(0).shots, 0);
  at.play({ ships: rows(FLEETS.classic, 10) }, 1);
  assert.deepEqual(at.turn, [0]);
  at.play({ ships: rows(FLEETS.classic, 10) }, 0);
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.moves().length, 100);
});

test('a fleet must be whole, on the sea and not on itself', () => {
  const at = start(game);
  const good = rows(FLEETS.classic, 10);
  at.refused({ ships: good.slice(1) }, 0);
  at.refused({ ships: [...good.slice(0, 4), { at: 40, size: 3, down: false }] }, 0);
  assert.match(at.refused({ ships: [{ at: 6, size: 5, down: false }, ...good.slice(1)] }, 0), /edge/);
  assert.match(at.refused({ ships: [{ at: 60, size: 5, down: true }, ...good.slice(1)] }, 0), /edge/);
  assert.match(at.refused({ ships: [{ at: 10, size: 5, down: false }, ...good.slice(1)] }, 0), /one square/);
  at.refused({ ships: good.map((ship) => ({ ...ship, at: -1 })) }, 0);
  at.refused({ ships: null as never }, 0);
  at.refused({ fire: [0] }, 0);
  // In any order it is the same fleet.
  at.play({ ships: [...good].reverse() }, 0);
  assert.deepEqual(at.state.seas[0]!.ships.map((ship) => ship.size), [5, 4, 3, 3, 2]);
});

test('ships that may not touch keep a square apart, corners too', () => {
  const at = start(game, { touch: false });
  assert.match(at.refused({ ships: rows(FLEETS.classic, 10) }, 0), /corner/);
  const corner = rows(FLEETS.classic, 10, 2);
  corner[1] = { at: 15, size: 4, down: false };
  assert.match(at.refused({ ships: corner }, 0), /corner/);
  at.play({ ships: rows(FLEETS.classic, 10, 2) }, 0);
});

test('an arrangement by chance is always legal', () => {
  let n = 0;
  for (const fleet of Object.values(FLEETS)) {
    for (const size of [8, 10, 12]) {
      for (const touch of [true, false]) {
        const ships = arrange(fleet, { size, touch }, (most) => (n = (n * 1103 + 12345) % 1000003) % most);
        assert.ok(ships.every((ship, k) => fits(ship, ships.filter((_, other) => other !== k), { size, touch })));
        assert.deepEqual(ships.map((ship) => ship.size), [...fleet]);
      }
    }
  }
});

test('one shot a turn, whether it hits or not; no square twice', () => {
  const at = placed();
  at.play({ fire: [0] });
  assert.deepEqual(at.turn, [1]);
  at.play({ fire: [99] });
  assert.deepEqual(at.turn, [0]);
  assert.match(at.refused({ fire: [0] }), /already/);
  at.refused({ fire: [100] });
  at.refused({ fire: [1, 2] });
  at.refused({ fire: [] });
  at.refused({ ships: rows(FLEETS.classic, 10) });
  assert.deepEqual(at.notes.slice(-2).map((note) => note.kind), ['thud', 'splash']);
});

test('again after a hit: the turn ends with a miss', () => {
  const at = placed({ shots: 'again' });
  at.play({ fire: [0] }).play({ fire: [1] });
  assert.deepEqual(at.turn, [0]);
  at.play({ fire: [9] });
  assert.deepEqual(at.turn, [1]);
});

test('a salvo has a shot for each ship afloat, all at once', () => {
  const at = placed({ shots: 'salvo' });
  assert.equal(at.view(0).shots, 5);
  assert.equal(game.moves(at.state, 0), null);
  at.refused({ fire: [40] });
  at.refused({ fire: [40, 41, 42, 42, 43] });
  // Two hits sink the smallest ship: the other side has four shots left.
  at.play({ fire: [40, 41, 55, 56, 57] });
  assert.equal(at.view(1).shots, 4);
  assert.equal(game.say(at.state, 1, { fire: [40, 41, 90, 91] }), '4 shots, 2 hits, 1 sunk');
  at.play({ fire: [90, 91, 92, 93] });
  assert.equal(at.view(0).shots, 5);
});

test('a salvo is never larger than what is left of the sea', () => {
  const at = placed({ shots: 'salvo', size: 8 }, 8);
  // Every square but three has been fired at, and one of those three hides a ship.
  at.state.seas[1]!.fired = Array.from({ length: 64 }, (_, cell) => cell).filter((cell) => ![0, 62, 63].includes(cell));
  assert.equal(at.view(0).shots, 3);
  at.play({ fire: [0, 62, 63] });
  assert.deepEqual(at.over?.winners, [0]);
});

test('sunk ships are told, or only hits', () => {
  for (const sunk of [true, false]) {
    const at = placed({ sunk });
    at.play({ fire: [40] }).play({ fire: [99] });
    assert.equal(game.say(at.state, 0, { fire: [41] }), sunk ? 'B5 sunk' : 'B5 hit');
    at.play({ fire: [41] });
    const sea = (at.view(0) as View).seas[1]!;
    assert.deepEqual(sea.ships, sunk ? [{ at: 40, size: 2, down: false, sunk: true }] : []);
    assert.equal(sea.known[40], sunk ? 3 : 2);
    assert.deepEqual(sea.afloat, sunk ? [5, 4, 3, 3] : null);
    assert.equal(at.notes.at(-1)!.kind, sunk ? 'sink' : 'thud');
    // Whoever owns the ship knows.
    assert.equal((at.view(1) as View).seas[1]!.known[40], 3);
  }
});

test('nothing of a fleet is seen before it sinks', () => {
  // The same shots with the same answers, at two fleets that differ elsewhere.
  const other = rows(FLEETS.classic, 10);
  other[0] = { at: 95, size: 5, down: false };
  const views = [rows(FLEETS.classic, 10), other].map((ships) => {
    const at = start(game, { sunk: false }).play({ ships: rows(FLEETS.classic, 10) }, 0);
    const before = JSON.stringify([at.view(0), at.view(null)]);
    at.play({ ships }, 1).play({ fire: [40] }).play({ fire: [99] }).play({ fire: [41] }).play({ fire: [98] }).play({ fire: [55] });
    return before + JSON.stringify([at.view(0), at.view(null), at.notes.filter((note) => note.kind !== 'place')]);
  });
  assert.equal(views[0], views[1]);
});

test('it ends when the last ship sinks, and everything is shown', () => {
  const at = placed({ shots: 'again', sunk: false });
  const cells = rows(FLEETS.classic, 10).flatMap((ship) => cellsOf(ship, 10));
  for (const cell of cells) {
    assert.equal(at.over, null);
    at.play({ fire: [cell] });
  }
  assert.deepEqual(at.over, { winners: [0], reason: 'The whole fleet sunk with 17 shots' });
  assert.equal((at.view(0) as View).seas[1]!.ships.length, 5);
  assert.equal((at.view(1) as View).seas[0]!.ships.length, 5);
});

test('whoever fires second can win too', () => {
  const at = placed({ size: 8, fleet: 'small' }, 8, FLEETS.small);
  const cells = rows(FLEETS.small, 8).flatMap((ship) => cellsOf(ship, 8));
  cells.forEach((cell, n) => at.play({ fire: [63 - n] }).play({ fire: [cell] }));
  assert.deepEqual(at.over?.winners, [1]);
});

test('the better the computer player, the fewer shots it needs', () => {
  const need = [1, 2, 3].map((level) => {
    let shots = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const at = start(game, { shots: 'again' }, { seed });
      const { rng } = at.ctx();
      const bot = (seat: number) => game.bot(at.view(seat), { seat, level: level as 1 | 2 | 3, options: at.options as never, moves: null, rng })!;
      at.play(bot(1), 1).play(bot(0), 0);
      // Only the first side's own shots are counted: it always has the turn.
      while (!at.over) {
        at.state.turn = 0;
        at.play(bot(0), 0);
        shots++;
      }
    }
    return shots / 12;
  });
  assert.ok(need[0]! > need[1]! + 5 && need[1]! > need[2]! + 5 && need[2]! < 50, `shots needed: ${need.map(Math.round)}`);
});

test('where ships may not touch, the corners of a hit are water', () => {
  const known = Array<Known>(64).fill(0);
  known[9] = 2;
  assert.deepEqual(sureWater(known, { size: 8, touch: false }).sort((a, b) => a - b), [0, 2, 16, 18]);
  known[9] = 3;
  assert.equal(sureWater(known, { size: 8, touch: false }).length, 8);
  assert.deepEqual(sureWater(known, { size: 8, touch: true }), []);
});

test('a computer player does not fire along the sides of a line of hits when it cannot hear of a ship sunk', () => {
  for (const [touch, level] of [[true, 2], [false, 2], [true, 3], [false, 3]] as const) {
    // The ship of two lies at the left edge, and the shot past its end missed.
    const at = placed({ touch, sunk: false, shots: 'again' }, 10, FLEETS.classic, 2);
    at.state.seas[1]!.fired = [80, 81, 82];
    const { rng } = at.ctx();
    let beside = 0;
    for (let n = 0; n < 200; n++) {
      const { fire } = game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng }) as { fire: number[] };
      if ([70, 71, 90, 91].includes(fire[0]!)) beside++;
    }
    assert.ok(beside < 30, `level ${level}: ${beside} of 200 beside it`);
  }
});

test('a table: both lay out, fire by the clock, and one runs out of time', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).must(2, 'sit');
  const ships = rows(FLEETS.classic, 10);
  assert.ok(table.view(1).yourTurn && table.view(2).yourTurn);
  table.must(2, 'move', { move: { ships }, n: 0 }).must(1, 'move', { move: { ships }, n: 1 });
  assert.deepEqual(table.view(1).turn, [0]);
  table.must(1, 'move', { move: { fire: [0] } });
  assert.equal(table.view(2).log.at(-1)!.text, 'A1 hit');
  assert.equal(table.send(1, 'undo').ok, false);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result!.winners, [0]);
});
