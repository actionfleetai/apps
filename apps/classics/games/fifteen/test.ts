import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { game, goalOf, mayTap, slid, sliding, type Action, type Board, type Goal } from './rules.ts';
import { distance, solve } from './solver.ts';

// A random player hardly ever gets home: those games go on until the moves run out.
testGame(game, import.meta.url, { longest: 14_000, games: FULL ? 8 : 1 });

type Trial = ReturnType<typeof start<any, Action>>;
const SIZES = ['3x3', '3x4', '4x4', '5x5'];
const ORDERS: Goal[] = ['rows', 'spiral', 'first'];
const board = (at: Trial, seat = 0): Board => at.state.boards[seat];
/** The same tray, with the tiles laid as a test needs them. */
const lay = (at: Trial, cells: number[], seat = 0): Trial => {
  board(at, seat).cells = [...cells];
  return at;
};
const best = (at: Trial, seat = 0, level: 1 | 2 | 3 = 3): Action => game.bot(at.view(seat), { seat, level, options: at.options as never, moves: at.moves(seat), rng: at.ctx().rng })!;
const finish = (at: Trial, seat = 0, level: 1 | 2 | 3 = 3): void => {
  while (at.turn.includes(seat)) at.play(best(at, seat, level), seat);
};

/** Counts swaps by looking at every pair, and the way of the gap: it knows nothing of how rules.ts mixes. */
function solvable({ cols, cells, goal }: Board): boolean {
  let pairs = 0;
  // Read the goal's cells along the row there and back the next, so that no slide changes the order oddly.
  const snake = (cell: number) => Math.floor(cell / cols) * cols + (Math.floor(cell / cols) % 2 ? cols - 1 - (cell % cols) : cell % cols);
  const order = cells.map((tile, cell) => [snake(cell), tile] as const).sort((a, b) => a[0] - b[0]).filter(([, tile]) => tile).map(([, tile]) => snake(goal.indexOf(tile)));
  for (let a = 0; a < order.length; a++) for (let b = a + 1; b < order.length; b++) if (order[a]! > order[b]!) pairs++;
  return pairs % 2 === 0;
}

// ---------- the tray ----------

test('the three orders', () => {
  assert.deepEqual(goalOf(3, 3, 'rows'), [1, 2, 3, 4, 5, 6, 7, 8, 0]);
  assert.deepEqual(goalOf(3, 3, 'first'), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(goalOf(3, 3, 'spiral'), [1, 2, 3, 8, 0, 4, 7, 6, 5]);
  assert.deepEqual(goalOf(4, 4, 'spiral'), [1, 2, 3, 4, 12, 13, 14, 5, 11, 0, 15, 6, 10, 9, 8, 7]);
  assert.deepEqual(goalOf(3, 4, 'spiral'), [1, 2, 3, 10, 11, 4, 9, 0, 5, 8, 7, 6]);
});

test('every start is mixed, can be solved, and has the same tiles', () => {
  for (const size of SIZES) {
    for (const goal of ORDERS) {
      for (const mix of ['short', 'long', 'full']) {
        for (let seed = 1; seed <= (FULL ? 60 : 12); seed++) {
          const one = board(start(game, { size, goal, mix }, { seats: 1, seed }));
          const where = `${size} ${goal} ${mix} ${seed}`;
          assert.deepEqual([...one.cells].sort((a, b) => a - b), [...one.goal].sort((a, b) => a - b), where);
          assert.ok(solvable(one), where);
          const far = distance(one);
          if (mix === 'short') assert.ok(far >= 4 && far <= one.cells.length, `${where}: ${far}`);
          if (mix === 'full') assert.ok(far >= one.cells.length, `${where}: ${far}`);
        }
      }
    }
  }
});

test('two tiles changed over can not be solved, and the count of pairs knows', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  lay(at, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0]);
  assert.equal(solvable(board(at)), false);
  lay(at, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
  assert.equal(solvable(board(at)), true);
});

// ---------- sliding ----------

test('a tile beside the gap slides into it, and a line slides as one', () => {
  const tray = { cols: 4, cells: [1, 2, 3, 4, 5, 0, 7, 8, 9, 10, 11, 12, 13, 14, 15, 6] };
  assert.deepEqual(sliding(tray, 7), [6, 7]);
  assert.deepEqual(slid(tray, 7), [1, 2, 3, 4, 5, 7, 8, 0, 9, 10, 11, 12, 13, 14, 15, 6]);
  assert.deepEqual(slid(tray, 13), [1, 2, 3, 4, 5, 10, 7, 8, 9, 14, 11, 12, 13, 0, 15, 6]);
  assert.deepEqual(sliding(tray, 1), [1]);
  assert.deepEqual(sliding(tray, 4), [4]);
  assert.deepEqual(sliding(tray, 5), []);
  assert.deepEqual(sliding(tray, 8), [], 'the end of the row before is not in line');
  assert.deepEqual(sliding(tray, 10), []);
});

test('every tile that slides counts as a move', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  lay(at, board(at).goal);
  board(at).cells = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 15, 14];
  at.play({ at: 15 });
  assert.equal(board(at).moves, 3);
  assert.deepEqual(at.over, null);
  at.play({ at: 12 });
  assert.equal(board(at).moves, 6, 'and back again too');
  assert.deepEqual(at.notes.map((note) => note.kind), ['slide', 'slide']);
});

test('one tile at a time, if you like it so', () => {
  const at = start<any, Action>(game, { slide: 'one' }, { seats: 1 });
  lay(at, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 15, 14]);
  assert.deepEqual(at.moves(), [{ at: 8 }, { at: 13 }]);
  assert.match(at.refused({ at: 14 }), /beside the gap/);
  for (let seed = 1; seed < 6; seed++) {
    const one = start<any, Action>(game, { slide: 'one', mix: 'short' }, { seats: 1, seed });
    finish(one);
    assert.equal(board(one).moves, board(one).taps);
  }
});

test('what can not slide is refused', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  lay(at, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 15, 14]);
  assert.match(at.refused({ at: 5 }), /in line/);
  at.refused({ at: 12 });
  for (const bad of [-1, 16, 1.5, '3', null, undefined]) at.refused({ at: bad } as never);
  assert.equal(at.moves().length, 6);
  assert.ok(at.moves().every((move) => mayTap(board(at), move.at)));
});

// ---------- the ways it ends ----------

test('solved when all are home, in each order', () => {
  for (const goal of ORDERS) {
    const at = start<any, Action>(game, { goal }, { seats: 1 });
    const { goal: home } = board(at);
    const gap = home.indexOf(0);
    const beside = gap ? gap - 1 : 1;
    const cells = [...home];
    [cells[gap], cells[beside]] = [cells[beside]!, 0];
    lay(at, cells).play({ at: gap });
    assert.deepEqual(at.over, { winners: [0], reason: 'Solved with 1 move', scores: [1] });
    assert.deepEqual(at.turn, []);
  }
});

test('it is given up after very many moves', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  board(at).moves = board(at).most - 1;
  lay(at, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 15, 14]).play({ at: 8 });
  assert.deepEqual(at.over, { winners: [], reason: 'Not solved after 2000 moves' });
});

test('a race: the same start, own trays, and the first home wins', () => {
  const at = start<any, Action>(game, { size: '3x3' }, { seats: 3 });
  assert.deepEqual(board(at, 0), board(at, 2));
  at.play(at.moves(1)[0]!, 1);
  assert.notDeepEqual(board(at, 0).cells, board(at, 1).cells);
  assert.deepEqual(at.notes.at(-1)!.only, [1]);
  assert.equal(game.say(at.state, 1, at.moves(1)[0]!), '', 'the others are not told');
  finish(at, 1);
  assert.deepEqual(at.over!.winners, [1]);
  assert.equal(at.over!.reason, `First home, with ${board(at, 1).moves} moves`);
});

test('fewest moves: it goes on while someone can still do better', () => {
  const near = [1, 2, 3, 4, 5, 6, 0, 7, 8];
  const far = [1, 2, 3, 0, 4, 6, 7, 5, 8];
  const race = () => {
    const at = start<any, Action>(game, { size: '3x3', win: 'fewest' }, { seats: 2 });
    return lay(lay(at, far, 0), near, 1);
  };
  const beaten = race().play({ at: 8 }, 1);
  assert.equal(board(beaten, 1).moves, 2);
  assert.equal(beaten.over, null);
  beaten.play({ at: 0 }, 0);
  assert.equal(beaten.over, null, 'one move against two');
  beaten.play({ at: 3 }, 0);
  assert.deepEqual(beaten.over, { winners: [1], reason: 'Fewest moves: 2' });

  const level = race();
  board(level, 1).moves = 1;
  level.play({ at: 8 }, 1).play({ at: 4 }).play({ at: 7 }).play({ at: 8 });
  assert.deepEqual(level.over, { winners: [0, 1], reason: 'Fewest moves: 3', scores: [3, 3] });

  const better = race();
  board(better, 1).moves = 5;
  better.play({ at: 8 }, 1).play({ at: 4 }).play({ at: 7 }).play({ at: 8 });
  assert.deepEqual(better.over!.winners, [0]);
});

test('when the first home needed more moves than someone has made, those over are out at once', () => {
  const at = start<any, Action>(game, { size: '3x3', win: 'fewest' }, { seats: 3 });
  board(at, 0).moves = 40;
  board(at, 2).moves = 4;
  lay(at, [1, 2, 3, 4, 5, 6, 7, 0, 8], 1).play({ at: 8 }, 1);
  assert.deepEqual(at.state.out, [0, 2]);
  assert.deepEqual(at.over!.winners, [1]);
});

test('together: one tray, and everyone wins', () => {
  const at = start<any, Action>(game, { size: '3x3', way: 'together' }, { seats: 2 });
  while (!at.over) at.play(best(at), board(at).taps % 2);
  assert.deepEqual(at.over!.winners, [0, 1]);
  assert.equal(at.over!.reason, `Solved with ${board(at).moves} moves`);
});

test('only a tray that is home has a score: the page keeps the lowest as a record', () => {
  const at = start<any, Action>(game, { size: '3x3' }, { seats: 2 });
  finish(at, 1);
  assert.equal(at.over!.scores, undefined, 'seat 0 has made no move, and that is not the best way to do it');
  const both = start<any, Action>(game, { size: '3x3', win: 'fewest' }, { seats: 2 });
  lay(lay(both, [1, 2, 3, 4, 5, 6, 7, 0, 8], 0), [1, 2, 3, 4, 5, 6, 0, 7, 8], 1);
  both.play({ at: 8 }, 1).play({ at: 8 }, 0);
  assert.deepEqual(both.over, { winners: [0], reason: 'Fewest moves: 1', scores: [1, 2] });
});

// ---------- the words ----------

test('a slide in words', () => {
  const at = start<any, Action>(game, {}, { seats: 1 });
  lay(at, [1, 2, 3, 4, 5, 0, 7, 8, 9, 10, 11, 12, 13, 14, 15, 6]);
  assert.equal(game.say(at.state, 0, { at: 7 }), '7 8 left');
  assert.equal(game.say(at.state, 0, { at: 4 }), '5 right');
  assert.equal(game.say(at.state, 0, { at: 1 }), '2 down');
  assert.equal(game.say(at.state, 0, { at: 13 }), '10 14 up');
  board(at).faces = 'picture';
  assert.equal(game.say(at.state, 0, { at: 7 }), '');
});

// ---------- the computer player ----------

test('its way home for a small tray is the shortest there is', () => {
  // Both of the two starts that are 31 moves from home, the furthest there are.
  for (const cells of [[8, 6, 7, 2, 5, 4, 3, 0, 1], [6, 4, 7, 8, 5, 0, 3, 2, 1]]) {
    const { path, aim } = solve({ cols: 3, rows: 3, goal: goalOf(3, 3, 'rows'), cells }, true)!;
    assert.equal(path.length, 31);
    assert.deepEqual(aim, []);
  }
});

test('it gets home from anywhere, never going round in circles, and hard needs the fewest moves', () => {
  for (const size of SIZES) {
    for (const goal of ORDERS) {
      const sums = [0, 0, 0, 0];
      for (let seed = 1; seed <= (FULL ? 60 : 6); seed++) {
        for (const level of [1, 2, 3] as const) {
          const at = start<any, Action>(game, { size, goal }, { seats: 1, seed });
          finish(at, 0, level);
          assert.deepEqual(at.over!.winners, [0], `${size} ${goal} ${level} ${seed}`);
          sums[level] = sums[level]! + board(at).moves;
        }
      }
      assert.ok(sums[1]! > sums[2]! && sums[2]! > sums[3]!, `${size} ${goal}: ${sums}`);
    }
  }
});

test('a hint says what it is for, and each one brings that nearer', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const at = start<any, Action>(game, { size: '5x5' }, { seats: 1, seed });
    let was: Action | null = null;
    let made = 0;
    while (!at.over) {
      const hint = best(at);
      if (was && JSON.stringify(was.aim) === JSON.stringify(hint.aim)) assert.equal(hint.left, was.left! - made);
      for (const tile of hint.aim!) assert.ok(tile > 0 && tile < 25);
      const before = board(at).moves;
      at.play(hint);
      made = board(at).moves - before;
      was = hint;
    }
    assert.equal(was!.left, made);
  }
});

test('computer players take their time, by level', () => {
  const at = start<any, Action>(game, {}, { seats: 2 });
  const [slow, middling, quick] = [1, 2, 3].map((level) => game.pace!(at.state, 1, level)) as [number, number, number];
  assert.ok(slow > middling && middling > quick && quick > 300 && slow < 5000, `${slow} ${middling} ${quick}`);
});

test('the puzzle of the day is the same for everyone', () => {
  const cells = [1, 2].map((who) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: {}, seats: 1 }).ok);
    return table.view(who).game.board.cells;
  });
  assert.deepEqual(cells[0], cells[1]);
});

test('the same luck mixes the same way', () => {
  const luck = () => rngOver(seeded(1, 2, 3, 4));
  const ask = (rng: ReturnType<typeof luck>) => game.setup(start(game, {}, { seats: 1 }).options as never, 1, { rng, now: 0, note() {}, wake() {} });
  assert.deepEqual(ask(luck()), ask(luck()));
});
