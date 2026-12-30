import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { div, rngOver, seeded, type Rng } from '../../kit/rules/index.ts';
import { armsOf, besides, flow, make, solve, turned, turnsTo, type Shape } from './logic.ts';
import { game, type Action, type Board, type Sheet } from './rules.ts';

const luck = (...seed: number[]): Rng => rngOver(seeded(seed[0] ?? 1, seed[1] ?? 2, seed[2] ?? 3, 4));

/** Mostly good turns, so that a random game ends, and now and then anything at all. */
function anyMove({ board }: { board: Sheet }, rng: Rng, seat: number): Action {
  const at = rng.below(board.pieces.length);
  if (rng.chance(1, 6)) return { do: 'lock', at };
  if (rng.chance(1, 4)) return { do: 'turn', at, by: 1 + rng.below(3) };
  return right(board, rng, seat);
}
const right = (board: Sheet, rng: Rng, seat = 0): Action => game.bot({ board } as never, { seat, level: 3, options: {} as never, moves: null, rng })!;
testGame(game, import.meta.url, { anyMove, longest: 1500 });

// ---------- the puzzles ----------

/** The second solver: it knows nothing of reasoning, and counts answers up to two by laying the pieces row by row. */
function answers(pieces: readonly number[], shape: Shape): number {
  const { cols, rows, wrap } = shape;
  const laid: number[] = [];
  const whole = () => {
    const seen = new Set([0]);
    for (const cell of seen) besides(shape).slice(cell * 4, cell * 4 + 4).forEach((next, way) => laid[cell]! & (1 << way) && seen.add(next));
    return seen.size === pieces.length;
  };
  const count = (cell: number): number => {
    if (cell === pieces.length) return whole() ? 1 : 0;
    const [col, row] = [cell % cols, div(cell, cols)];
    let sum = 0;
    for (const arms of new Set([0, 1, 2, 3].map((by) => turned(pieces[cell]!, by)))) {
      const [up, over, down, before] = [arms & 1, (arms >> 1) & 1, (arms >> 2) & 1, arms >> 3];
      if (up !== (row ? (laid[cell - cols]! >> 2) & 1 : wrap ? up : 0)) continue;
      if (before !== (col ? (laid[cell - 1]! >> 1) & 1 : wrap ? before : 0)) continue;
      if (col === cols - 1 && over !== (wrap ? (col ? laid[cell - col]! >> 3 : before) : 0)) continue;
      if (row === rows - 1 && down !== (wrap ? laid[col]! & 1 : 0)) continue;
      laid[cell] = arms;
      sum += count(cell + 1);
      if (sum > 1) return sum;
    }
    laid.length = cell;
    return sum;
  };
  return count(0);
}
const SHAPES: Shape[] = [[5, 5], [7, 7], [7, 10], [9, 9], [9, 12]].flatMap(([cols, rows]) => [false, true].map((wrap) => ({ cols: cols!, rows: rows!, wrap })));
const middle = ({ cols, rows }: Shape) => div(rows, 2) * cols + div(cols, 2);

test('every puzzle joins every piece, without a loose end or a ring, and reasoning alone finds it', () => {
  for (const shape of SHAPES) {
    for (let seed = 0; seed < (FULL ? 60 : 12); seed++) {
      const where = `${JSON.stringify(shape)} ${seed}`;
      const answer = make(shape, middle(shape), luck(seed, shape.cols, shape.rows));
      const beside = besides(shape);
      assert.ok(flow(answer, beside, middle(shape)).every((far) => far >= 0), where);
      assert.equal(answer.reduce((sum, arms) => sum + armsOf(arms), 0), 2 * (answer.length - 1), `${where}: a ring or a loose end`);
      answer.forEach((arms, cell) => [0, 1, 2, 3].forEach((way) => {
        if (!(arms & (1 << way))) return;
        const next = beside[cell * 4 + way]!;
        assert.ok(next >= 0 && answer[next]! & (1 << ((way + 2) % 4)), `${where}: loose end at ${cell}`);
      }));
      const mixed = answer.map((arms, cell) => turned(arms, cell * 7 + seed));
      assert.deepEqual(solve(mixed, beside), { answer, open: [] }, where);
    }
  }
});

test('there is exactly one answer, by a second solver', () => {
  // Without an edge to begin at, laying pieces row by row takes for ever on the larger boards.
  for (const shape of SHAPES.filter(({ cols, wrap }) => cols < 9 && (!wrap || cols === 5))) {
    for (let seed = 0; seed < (FULL ? 20 : 4); seed++) assert.equal(answers(make(shape, middle(shape), luck(seed, 77)), shape), 1, `${JSON.stringify(shape)} ${seed}`);
  }
});

test('the second solver counts right, and the first leaves open what is open', () => {
  const count = (pieces: number[], cols: number, rows: number) => answers(pieces, { cols, rows, wrap: false });
  const left = (pieces: number[], cols: number, rows: number) => solve(pieces, besides({ cols, rows, wrap: false })).open.length;
  // Four ends only make pairs. A windmill of four sails can run either way.
  assert.equal(count([1, 1, 1, 1], 2, 2), 0);
  assert.equal(count([1, 3, 1, 3], 2, 2), 1);
  assert.equal(left([1, 3, 1, 3], 2, 2), 0);
  const windmill = [2, 12, 4, 6, 15, 9, 1, 3, 8];
  assert.equal(count(windmill, 3, 3), 2);
  assert.equal(left(windmill, 3, 3), 8);
});

test('a puzzle is made in time', () => {
  for (const shape of SHAPES) {
    const from = process.cpuUsage().user;
    const rounds = FULL ? 80 : 20;
    for (let seed = 0; seed < rounds; seed++) make(shape, middle(shape), luck(seed, 31));
    const each = (process.cpuUsage().user - from) / 1000 / rounds;
    assert.ok(each < 60, `${JSON.stringify(shape)} takes ${Math.round(each)} ms`);
  }
});

test('pieces turn to the right', () => {
  assert.deepEqual([1, 2, 4, 8].map((arms) => turned(arms)), [2, 4, 8, 1]);
  assert.equal(turned(11, 2), 14);
  assert.equal(turnsTo(1, 8), 3);
  assert.equal(turnsTo(5, 10), 1);
  assert.equal(turnsTo(5, 5), 0);
});

// ---------- playing ----------

type Trial = ReturnType<typeof start<any, Action>>;
const mine = (at: Trial, seat = 0): Board => at.state.boards[at.state.shared ? 0 : seat];
const finish = (at: Trial, seat = 0) => {
  while (!at.over && at.turn.includes(seat)) at.play(right(at.view(seat).board, at.ctx().rng), seat);
};
/** A piece that can turn and is, or is not, right. */
const piece = (at: Trial, good: boolean, seat = 0): number => {
  const board = mine(at, seat);
  const { answer } = solve(board.pieces, besides(board));
  return board.pieces.findIndex((arms, cell) => !board.fixed[cell] && !board.locked[cell] && armsOf(arms) < 4 && (arms === answer[cell]) === good);
};

test('a tap turns a quarter to the right, and is counted', () => {
  const at = start(game, {}, { seats: 1 });
  const cell = piece(at, false);
  const was = mine(at).pieces[cell]!;
  at.play({ do: 'turn', at: cell });
  assert.equal(mine(at).pieces[cell], turned(was));
  at.play({ do: 'turn', at: cell, by: 3 });
  assert.equal(mine(at).pieces[cell], was);
  assert.equal(mine(at).turns, 4);
});

test('it is solved when the water is everywhere, with every size', () => {
  for (const size of ['5x5', '7x7', '7x10', '9x9', '9x12']) {
    for (const wrap of [false, true]) {
      const at = start(game, { size, wrap }, { seats: 1 });
      const { least } = mine(at);
      assert.equal(at.view(0).board.least, null);
      finish(at);
      assert.deepEqual(at.over, { winners: [0], reason: `Solved with ${least} turns`, scores: [least] });
      assert.equal(at.view(0).board.least, least);
      assert.ok(at.notes.some((note) => note.kind === 'splash'));
      assert.deepEqual(at.view(0).progress[0], { done: mine(at).pieces.length, of: mine(at).pieces.length, score: null });
    }
  }
});

test('it begins mostly dry', () => {
  for (let seed = 1; seed < 40; seed++) {
    const { done, of } = start(game, { size: '5x5' }, { seats: 1, seed }).view(0).progress[0];
    assert.ok(done >= 1 && done * 5 <= of);
  }
});

test('a puzzle is made even when chance bolts down a whole wet corner', () => {
  // With these numbers the first choice of bolts joins six pieces to the source, too many for a dry beginning.
  const rng = luck(5162);
  const options = { size: '5x5', wrap: false, fixed: 'many', spare: 'any', goal: 'time', way: 'race' } as const;
  let draws = 0;
  const below = (n: number) => (assert.ok(++draws < 100_000, 'it goes round for ever'), rng.below(n));
  const state = game.setup(options, 1, { ...start(game).ctx(), rng: { ...rng, below } });
  assert.equal(state.boards[0]!.fixed.filter(Boolean).length, 6);
});

test('a locked piece stays until it is unlocked, and locking costs no turn', () => {
  const at = start(game, {}, { seats: 1 });
  const cell = piece(at, true);
  at.play({ do: 'lock', at: cell });
  at.refused({ do: 'turn', at: cell });
  at.play({ do: 'lock', at: cell }).play({ do: 'turn', at: cell });
  assert.equal(mine(at).turns, 1);
  const wrong = piece(at, false);
  at.play({ do: 'lock', at: wrong });
  const hint = right(at.view(0).board, at.ctx().rng);
  assert.equal(hint.at, wrong, 'a hint begins with what was locked wrong');
  at.play(hint);
  assert.ok(mine(at).locked[wrong]);
  const { answer } = solve(mine(at).pieces, besides(mine(at)));
  assert.equal(mine(at).pieces[wrong], answer[wrong]);
});

test('fixed pieces are right and never move', () => {
  for (const [fixed, share] of [['none', 0], ['few', 10], ['many', 4]] as const) {
    const at = start(game, { fixed }, { seats: 1 });
    const board = mine(at);
    const { answer } = solve(board.pieces, besides(board));
    const bolted = board.fixed.flatMap((one, cell) => (one ? [cell] : []));
    assert.equal(bolted.length, share && div(49, share));
    for (const cell of bolted) {
      assert.equal(board.pieces[cell], answer[cell]);
      at.refused({ do: 'turn', at: cell });
      at.refused({ do: 'lock', at: cell });
    }
  }
});

test('only real turns of real pieces', () => {
  const at = start(game, {}, { seats: 1 });
  for (const cell of [-1, 49, 0.5, '0', null, undefined]) at.refused({ do: 'turn', at: cell } as never);
  const cell = piece(at, false);
  for (const by of [0, 4, -1, 1.5, '1']) at.refused({ do: 'turn', at: cell, by } as never);
  at.refused({ do: 'jump', at: cell } as never);
  mine(at).pieces[cell] = 15;
  at.refused({ do: 'turn', at: cell });
});

test('no turn to spare: the least is enough, and one more loses', () => {
  const exact = start(game, { spare: 'none' }, { seats: 1 });
  assert.equal(mine(exact).limit, mine(exact).least);
  finish(exact);
  assert.deepEqual(exact.over?.winners, [0], 'the last turn solves it');

  const at = start(game, { spare: 'some' }, { seats: 1 });
  const { limit, least } = mine(at);
  assert.ok(limit > least);
  const cell = piece(at, false);
  while (mine(at).turns < limit - 1) at.play({ do: 'turn', at: cell });
  at.refused({ do: 'turn', at: cell, by: 2 });
  assert.equal(at.over, null);
  at.play({ do: 'turn', at: cell });
  assert.deepEqual(at.over, { winners: [], reason: 'Out of turns' });
  assert.equal(at.view(0).board.least, least);
});

test('a race for time: own boards, own business, and the first to finish wins', () => {
  const at = start(game, { size: '5x5' }, { seats: 3 });
  assert.deepEqual(at.state.boards[0], at.state.boards[2]);
  const cell = piece(at, false, 1);
  at.play({ do: 'turn', at: cell }, 1);
  assert.deepEqual(at.notes.at(-1)!.only, [1]);
  assert.equal(at.view(0).board.turns, 0);
  assert.equal(game.say(at.state, 1, { do: 'turn', at: cell }), '');
  finish(at, 1);
  assert.deepEqual(at.over, { winners: [1], reason: `Solved first, with ${mine(at, 1).turns} turns` });
});

test('a race for the fewest turns: everyone finishes, and the fewest win', () => {
  const at = start(game, { size: '5x5', goal: 'turns' }, { seats: 3 });
  const cell = piece(at, false);
  at.play({ do: 'turn', at: cell, by: 3 }, 0).play({ do: 'turn', at: cell }, 0);
  const { least } = mine(at);
  finish(at, 0);
  assert.equal(at.over, null, 'first, and not yet won');
  assert.deepEqual(at.turn, [1, 2]);
  finish(at, 1);
  finish(at, 2);
  assert.deepEqual(at.over, { winners: [1, 2], reason: 'Solved with the fewest turns', scores: [least + 4, least, least] });
});

test('fewest turns with a limit: whoever runs out cannot win', () => {
  const at = start(game, { size: '5x5', goal: 'turns', spare: 'none' }, { seats: 2 });
  /** Turns one piece round and round, until no turn is left. */
  const waste = (one: Trial, seat: number) => {
    const cell = piece(one, false, seat);
    while (one.turn.includes(seat)) one.play({ do: 'turn', at: cell }, seat);
  };
  waste(at, 0);
  assert.deepEqual(at.turn, [1]);
  finish(at, 1);
  assert.deepEqual(at.over?.winners, [1]);

  const none = start(game, { size: '5x5', goal: 'turns', spare: 'none' }, { seats: 2 });
  for (const seat of [0, 1]) waste(none, seat);
  assert.deepEqual([none.over?.winners, none.over?.reason], [[], 'Out of turns']);
});

test('together: one board, and everyone wins', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  const cell = piece(at, false);
  at.play({ do: 'turn', at: cell }, 1);
  assert.deepEqual(at.view(0).board, at.view(1).board);
  assert.equal(game.say(at.state, 1, { do: 'turn', at: 9 }), 'row 2, column 3');
  finish(at);
  assert.deepEqual(at.over, { winners: [0, 1], reason: `Solved with ${mine(at).turns} turns` });
});

test('computer players: the better, the quicker and the fewer turns', () => {
  const played = ([1, 2, 3] as const).map((level) => {
    let [turns, ms] = [0, 0];
    for (let seed = 1; seed < 6; seed++) {
      const at = start(game, {}, { seats: 1, seed });
      while (!at.over) {
        ms += game.pace!(at.state, 0, level);
        at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      }
      turns += mine(at).turns;
    }
    return [turns, ms] as const;
  });
  assert.ok(played[0]![0] > played[1]![0] && played[1]![0] > played[2]![0], JSON.stringify(played));
  assert.ok(played[0]![1] > played[1]![1] && played[1]![1] > played[2]![1], JSON.stringify(played));
  assert.ok(played[2]![1] / 5 > 30_000, 'hard is no machine');
});

test('computer players never lose the game by a careless turn', () => {
  for (const spare of ['some', 'none']) {
    for (const level of [1, 2, 3] as const) {
      for (let seed = 1; seed < 9; seed++) {
        const at = start(game, { size: '5x5', spare }, { seats: 1, seed });
        while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
        assert.deepEqual(at.over.winners, [0], `${spare}, level ${level}, seed ${seed}`);
      }
    }
  }
});

test('the puzzle of the day is the same for everyone, and is about turns', () => {
  const boards = [1, 2].map((who) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
    return table.view(who).game.board;
  });
  assert.deepEqual(boards[0], boards[1]);
  assert.equal(boards[0].goal, 'turns');
});
