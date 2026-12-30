import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type FloodView, type Move, type State } from './rules.ts';
import { patchesOf, shortest } from './solve.ts';

testGame(game, import.meta.url, { longest: 400 });

/** Lays colours from the top left, `rest` everywhere else and `last` in the far corner; the areas are found anew. */
function lay(at: Trial<State, Move>, rows: string[], rest = 1, last = rest): void {
  const { size } = at.state.o;
  for (const board of at.state.boards) {
    board.cells = board.cells.map((_, cell) => Number(rows[Math.floor(cell / size)]?.[cell % size] ?? (cell === size * size - 1 ? last : rest)));
    const { of } = patchesOf(board.cells, size);
    board.owner = board.cells.map((_, cell) => board.homes.findIndex((home) => of[home] === of[cell]) + 1);
  }
}
const own = (at: Trial<State, Move>, area = 1, board = 0) => at.state.boards[board].owner.flatMap((one, cell) => (one === area ? [cell] : []));
const hard = (at: Trial<State, Move>, seat = at.turn[0]) => game.bot(at.view(seat), { seat, level: 3, options: at.options as never, moves: at.moves(seat), rng: at.ctx().rng })!;

test('the area takes the colour, and every touching tile of it joins, round corners too', () => {
  const at = start(game, { size: 8 }, { seats: 1 });
  lay(at, ['1122', '3324', '4324', '4422'], 5);
  assert.deepEqual(own(at), [0, 1]);
  assert.deepEqual(at.view(0).gains.slice(0, 3), [0, 6, 3]);
  at.play({ colour: 2 });
  assert.deepEqual(own(at), [0, 1, 2, 3, 10, 18, 26, 27]);
  assert.ok(own(at).every((cell) => at.state.boards[0].cells[cell] === 2));
  assert.equal(at.state.boards[0].cells[11], 4, 'a neighbour of another colour stays');
});

test('tiles that touch only by a corner do not join', () => {
  const at = start(game, { size: 8 }, { seats: 1 });
  lay(at, ['13', '32'], 4);
  at.play({ colour: 3 });
  assert.deepEqual(own(at), [0, 1, 8]);
});

test('alone, only a colour that touches the area can be chosen', () => {
  const at = start(game, { size: 8 }, { seats: 1 });
  lay(at, ['12', '23'], 4);
  assert.deepEqual(at.moves(), [{ colour: 2 }]);
  assert.match(at.refused({ colour: 1 }), /does not touch/);
  assert.match(at.refused({ colour: 3 }), /does not touch/);
  at.refused({ colour: 7 });
  at.refused({ start: 4 });
});

test('it is won when the board is one colour, and says how many moves the computer needed', () => {
  const at = start(game, { size: 8, spare: 'tight' }, { seats: 1 });
  while (!at.over) at.play(hard(at));
  assert.deepEqual(at.over!.winners, [0]);
  assert.deepEqual(at.over!.scores, [at.state.boards[0].moves]);
  assert.match(at.over!.reason, /^As few as the computer: \d+ moves$|^The computer needed \d+\. (Filled|Beaten) with \d+ moves$/);
  assert.equal(new Set(at.state.boards[0].cells).size, 1);
  assert.equal(at.view(0).par, at.state.par);
});

test('it is lost when the moves run out', () => {
  const at = start(game, { size: 8, spare: 'tight' }, { seats: 1 });
  assert.equal(at.view(0).par, 0, 'not told while it is on');
  at.state.boards[0].moves = at.state.limit - 1;
  at.play(at.moves()[0]);
  assert.deepEqual(at.over, { winners: [], reason: `Out of moves. The computer needed ${at.state.par}` });
  assert.deepEqual(at.turn, []);
});

test('the last move allowed still wins', () => {
  const at = start(game, { size: 8 }, { seats: 1 });
  lay(at, ['1'], 2);
  at.state.boards[0].moves = at.state.limit - 1;
  at.play({ colour: 2 });
  assert.deepEqual(at.over!.winners, [0]);
});

test('the moves allowed follow the option', () => {
  const limit = (spare: string) => start(game, { spare }, { seats: 1 }).state;
  const { par } = limit('fair');
  assert.equal(limit('tight').limit, par + 1);
  assert.ok(limit('fair').limit > par + 1 && limit('plenty').limit > limit('fair').limit);
  assert.equal(limit('open').limit, 0);
});

test('without a limit it goes on until it is full', () => {
  const at = start(game, { size: 10, colours: 4, spare: 'open' }, { seats: 1 });
  while (!at.over) at.play(at.moves()[0]);
  assert.deepEqual(at.over!.winners, [0]);
});

test('the number of moves the computer needs is right on boards whose answer is known', () => {
  // Stripes: each needs a move of its own.
  const stripes = patchesOf(Array.from({ length: 64 }, (_, cell) => 1 + (cell % 8) % 3), 8);
  assert.equal(shortest(stripes, 0, 24).moves, 7);
  // From the middle of the stripes both sides go at once, where the colours allow.
  const mirror = patchesOf(Array.from({ length: 49 }, (_, cell) => 1 + Math.abs((cell % 7) - 3)), 7);
  assert.equal(shortest(mirror, mirror.of[3], 24).moves, 3);
  // Every way there is, on small boards.
  for (let seed = 1; seed < 12; seed++) {
    const rng = rngOver(seeded(seed, 1, 1, 1));
    const map = patchesOf(Array.from({ length: 16 }, () => 1 + rng.below(4)), 4);
    let ring = [new Set([0])];
    let least = 0;
    for (; !ring.some((area) => area.size === map.size.length); least++) {
      ring = ring.flatMap((area) => [1, 2, 3, 4].map((colour) => new Set([...area, ...[...area].flatMap((patch) => map.near[patch].filter((one) => map.colour[one] === colour))])));
      ring = [...new Map(ring.map((area) => [[...area].sort((a, b) => a - b).join(), area])).values()];
    }
    assert.equal(shortest(map, 0, 24).moves, least);
  }
});

test('the start: a corner, the middle, or a tile of your own, which costs no move', () => {
  assert.deepEqual(start(game, {}, { seats: 1 }).state.boards[0].homes, [0]);
  assert.deepEqual(start(game, { start: 'middle' }, { seats: 1 }).state.boards[0].homes, [78]);
  const at = start(game, { start: 'pick' }, { seats: 1 });
  assert.equal(at.moves().length, 144);
  at.refused({ colour: 1 });
  at.refused({ start: 144 });
  at.play({ start: 40 });
  assert.equal(at.state.boards[0].moves, 0);
  assert.ok(own(at).includes(40));
  at.refused({ start: 41 });
  while (!at.over) at.play(hard(at));
  assert.deepEqual(at.over!.winners, [0]);
});

test('a race: the same board for all, everyone plays at once, the fewest moves win', () => {
  const at = start(game, { size: 8 }, { seats: 3 });
  assert.deepEqual(at.state.boards[0], at.state.boards[2]);
  assert.deepEqual(at.turn, [0, 1, 2]);
  at.play(at.moves(2)[0], 2);
  assert.equal(at.state.boards[0].moves, 0, 'each has a board of their own');
  assert.equal(at.view(1).board.moves, 0);
  assert.equal(at.view(1).all[2].moves, 1);
  // The first to finish is not the winner: seat 1 does it in fewer.
  at.state.boards[0].moves = 3;
  while (at.turn.includes(0)) at.play(hard(at, 0), 0);
  assert.deepEqual(at.turn, [1, 2]);
  while (at.turn.includes(1)) at.play(hard(at, 1), 1);
  while (at.turn.length) at.play(at.moves()[0]);
  const { winners, scores } = at.over!;
  assert.deepEqual(winners, [1]);
  assert.equal(scores![0], scores![1] + 3);
});

test('a race: whoever can no longer do better is out, and equals win together', () => {
  const at = start(game, { size: 8 }, { seats: 3 });
  at.state.boards[2].moves = at.state.limit - 1;
  for (const seat of [0, 1]) while (at.turn.includes(seat)) at.play(hard(at, seat), seat);
  assert.deepEqual(at.state.out, [2]);
  assert.deepEqual(at.over!.winners, [0, 1]);
  assert.match(at.over!.reason, /nobody else could do as well$/);
});

test('a race that all finish level says so', () => {
  const at = start(game, { size: 8 }, { seats: 2 });
  while (!at.over) at.play(hard(at));
  assert.deepEqual(at.over.winners, [0, 1]);
  assert.match(at.over.reason, /^Everyone filled it in \d+ moves$/);
});

test('a race nobody finishes has no winner', () => {
  const at = start(game, { size: 8 }, { seats: 2 });
  for (const board of at.state.boards) board.moves = at.state.limit - 1;
  at.play(at.moves(0)[0], 0);
  assert.deepEqual(at.turn, [1]);
  at.play(at.moves(1)[0], 1);
  assert.deepEqual(at.over!.winners, []);
});

test('a duel: opposite corners, one tile each, in different colours', () => {
  for (let seed = 1; seed < 30; seed++) {
    const at = start(game, { goal: 'duel', size: 8, colours: 4 }, { seed });
    assert.deepEqual([own(at, 1), own(at, 2)], [[0], [63]]);
    assert.notEqual(at.state.boards[0].cells[0], at.state.boards[0].cells[63]);
  }
  assert.ok(game.check!({ ...start(game).options, goal: 'duel', start: 'pick' } as never));
});

test('a duel: neither colour in use can be chosen, and any other can, even for no tile', () => {
  const at = start(game, { goal: 'duel', size: 8 });
  lay(at, ['12', '2'], 3, 4);
  assert.deepEqual(at.moves(), [{ colour: 2 }, { colour: 3 }, { colour: 5 }, { colour: 6 }]);
  assert.match(at.refused({ colour: 1 }), /cannot be chosen/);
  assert.match(at.refused({ colour: 4 }), /cannot be chosen/);
  at.play({ colour: 5 });
  assert.deepEqual(own(at), [0]);
  assert.deepEqual(at.turn, [1]);
  at.play({ colour: 3 });
  assert.equal(own(at, 2).length, 61);
  assert.deepEqual(at.over, { winners: [1], reason: 'More than half of the board: 61 tiles to 1' });
});

test('a duel: an area never takes tiles from the other', () => {
  const at = start(game, { goal: 'duel', size: 8 });
  lay(at, [...Array(4).fill('11122222'), ...Array(4).fill('11155222')]);
  at.play({ colour: 5 });
  assert.equal(own(at).length, 32);
  assert.equal(own(at, 2).length, 32);
});

test('a duel: half each is a draw, and turns that win nothing end it', () => {
  const even = start(game, { goal: 'duel', size: 8 });
  lay(even, Array(8).fill('11112222'));
  assert.deepEqual(even.over, { winners: [], reason: 'The board is full: 32 tiles to 32' });

  const at = start(game, { goal: 'duel', size: 8, colours: 4 });
  // Each area is walled in by the third colour, and both only ever choose the fourth or their first.
  lay(at, ['11'], 3, 2);
  for (let n = 0; n < 8; n++) {
    assert.equal(at.over, null);
    at.play({ colour: at.moves().map((move) => (move as { colour: number }).colour).find((colour) => colour !== 3)! });
  }
  assert.deepEqual(at.over, { winners: [0], reason: 'No tile won in 8 turns: 2 tiles to 1' });
});

/** How many of `games` duels each level won, each board played from both sides. */
function contest(weak: 1 | 2, strong: 2 | 3, games: number): [number, number] {
  const wins: [number, number] = [0, 0];
  for (let n = 0; n < games; n++) {
    const at = start(game, { goal: 'duel', size: 10 }, { seed: 1 + (n >> 1) });
    while (!at.over) {
      const seat = at.turn[0];
      const level = seat === n % 2 ? strong : weak;
      at.play(game.bot(at.view(seat), { seat, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    }
    for (const seat of at.over.winners) wins[Number(seat === n % 2)]++;
  }
  return wins;
}
test('a duel: each level clearly beats the one below, whoever begins', () => {
  for (const [weak, strong] of [[1, 2], [2, 3]] as const) {
    const [lost, won] = contest(weak, strong, 40);
    assert.ok(won >= lost * 2, `level ${strong} won ${won} and lost ${lost} against level ${weak}`);
  }
});

test('a race against the computer: the better the level, the fewer moves', () => {
  const moves = [1, 2, 3].map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const at = start(game, { spare: 'open' }, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level: level as 1, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      sum += at.state.boards[0].moves;
    }
    return sum;
  });
  // On average a move and more between them, or a race of two levels is only ever even.
  assert.ok(moves[0] >= moves[1] + 8 && moves[1] >= moves[2] + 8, moves.join(' '));
});

test('a race: nobody can read a rival’s colours, so nobody can copy them', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, options: { size: 8, start: 'pick' } }).must(2, 'sit');
  table.must(1, 'move', { move: { start: 27 } });
  for (let n = 0; n < 3; n++) table.must(1, 'move', { move: table.view(1).moves![0] });
  const { log, last, game: seen } = table.view(2);
  assert.deepEqual(log, []);
  assert.deepEqual(last!.notes, []);
  const { all, board } = seen as FloodView;
  assert.equal(all[0].colour, 0);
  assert.equal(all[0].tiles % 8, 0, 'whole rows only: the exact number would tell the colour');
  assert.equal(all[0].moves, 3);
  assert.deepEqual(board.homes, []);
  const own = (table.view(1).game as FloodView).all[0];
  assert.ok(own.colour > 0 && own.tiles > 0);
});

test('a move that is a start and a colour at once is refused', () => {
  const at = start(game, { size: 8 }, { seats: 1 });
  at.refused({ ...at.moves()[0], start: 5 } as Move);
});

test('a duel says when it is about to end for want of tiles won', () => {
  const at = start(game, { goal: 'duel', size: 8, colours: 4 });
  assert.equal(at.view(0).dullLeft, 8);
  lay(at, ['11'], 3, 2);
  at.play({ colour: 4 });
  assert.equal(at.view(0).dullLeft, 7);
  at.play({ colour: 3 });
  assert.equal(at.view(0).dullLeft, 8, 'a tile won starts the count again');
});

test('the day’s board is the same for everyone, and its moves stand', () => {
  const [one, two] = [new TestTable(game), new TestTable(game)];
  for (const table of [one, two]) table.must(1, 'open', { seats: 1, day: '2026-12-25' });
  assert.deepEqual(one.view(1).game, two.view(1).game);
  one.must(1, 'move', { move: one.view(1).moves![0] });
  assert.equal(one.view(1).log.length, 1);
  assert.equal(one.send(1, 'undo').ok, false);
});

test('taking back: alone it is free, a race against the computer leaves the others where they are', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, bots: 3 });
  const from = (table.view(1).game as FloodView).board;
  table.must(1, 'move', { move: table.view(1).moves![0] });
  while ((table.view(1).game as FloodView).all[1].moves < 2) table.tick();
  table.must(1, 'undo');
  const { board, all } = table.view(1).game as FloodView;
  assert.deepEqual(board, from);
  assert.equal(all[1].moves, 2);
});

test('taking back: not in a race with others, and in a duel only if the other agrees', () => {
  const race = new TestTable(game).must(1, 'open', { seats: 2 }).must(2, 'sit');
  race.must(1, 'move', { move: race.view(1).moves![0] });
  assert.equal(race.send(1, 'undo').ok, false);
  const duel = new TestTable(game).must(1, 'open', { options: { goal: 'duel' } }).must(2, 'sit');
  duel.must(1, 'move', { move: duel.view(1).moves![0] }).must(1, 'undo');
  assert.equal(duel.view(1).n, 1);
  duel.must(2, 'undo');
  assert.equal(duel.view(1).n, 0);
});

test('one device: the first plays the race to the end, then the next', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, same: true, options: { size: 8 } });
  while (table.view(1).seat === 0) table.must(1, 'move', { move: table.view(1).moves![0] });
  assert.equal(table.view(1).seat, 1);
  assert.equal((table.view(1).game as { board: { moves: number } }).board.moves, 0);
});
