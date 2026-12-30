import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Value } from '../../kit/rules/index.ts';
import { carried, colsOf, draw, options, ROWS, squareAt, type Layout, type O } from './board.ts';
import { game, rollsFrom, type Extra, type Move, type State } from './rules.ts';

// In the classic there is nothing to choose, so skill is tested below where there is.
testGame(game, import.meta.url, { longest: 5000, beats: null });

const PLAIN: Partial<Extra> = { ladders: [[4, 25], [20, 41]], snakes: [[17, 6], [98, 60]] };
/** A game with the pieces where the test wants them on a small, known board, and these numbers to play. */
function set(steps: number[][], left: number[], asked: Record<string, Value> = {}, more: Partial<State> = {}) {
  const at = start(game, { auto: 'none', ...asked }, { seats: steps.length });
  Object.assign(at.state, { steps, left, rolling: !left.length, faces: left.length ? left : at.state.faces, ...more });
  Object.assign(at.state.x, PLAIN);
  return at;
}
const by = (moves: Move[]) => moves.map((move) => (move.pass ? 'pass' : `${move.piece}+${move.by}>${move.to}`));
/** Rolls until the dice show what the test needs. */
function rolled(want: (faces: number[]) => boolean, steps: number[][], asked: Record<string, Value>) {
  for (let seed = 1; seed < 2000; seed++) {
    const at = start(game, asked, { seats: steps.length, seed });
    Object.assign(at.state, { steps: steps.map((one) => [...one]) });
    Object.assign(at.state.x, PLAIN);
    at.play({ roll: true });
    if (want(at.state.faces)) return at;
  }
  assert.fail('the dice never showed it');
}

test('the way winds up the board, one square at a time, and the last is at the top left', () => {
  for (const size of [100, 50]) {
    const all = Array.from({ length: size }, (_, k) => squareAt(size, k + 1));
    assert.equal(new Set(all.map(String)).size, size);
    for (let k = 1; k < size; k++) assert.equal(Math.abs(all[k]![0] - all[k - 1]![0]) + Math.abs(all[k]![1] - all[k - 1]![1]), 1, `${k} leads to ${k + 1}`);
    assert.deepEqual([all[0], all[size - 1]], [[0, ROWS - 1], [0, 0]]);
    assert.ok(all.every(([col, row]) => col < colsOf(size) && row < ROWS));
  }
});

test('a roll counts the piece onto the board, and it goes by itself when there is no choice', () => {
  const at = rolled(([n]) => n === 3, [[0], [0]], {});
  assert.deepEqual([at.state.steps, at.turn[0], at.moves()], [[[3], [0]], 1, [{ roll: true }]]);
  assert.match(at.refused({ piece: 0, by: 3, to: 6 }), /Roll first/);
});

test('ladders lift, snakes let down, only where a piece stops, and never twice', () => {
  const up = set([[1], [0]], [3]).play({ piece: 0, by: 3, to: 25 });
  assert.deepEqual([up.state.steps[0], up.state.x.rode, up.notes.at(-1)], [[25], true, { kind: 'climb', data: { seat: 0 } }]);
  const down = set([[14], [0]], [3]).play({ piece: 0, by: 3, to: 6 });
  assert.deepEqual([down.state.steps[0], down.notes.at(-1)!.kind], [[6], 'slip']);
  assert.deepEqual(by(set([[1], [0]], [4]).moves()), ['0+4>5']);
  assert.equal(set([[1], [0]], [4]).play({ piece: 0, by: 4, to: 5 }).state.x.rode, false);
  // The top of a ladder or a tail is the start of nothing.
  assert.equal(carried({ ladders: [[4, 17]], snakes: [[17, 6]] }, 4), 17);
});

test('a six rolls again; any other number does not, nor does a six when that is off', () => {
  assert.equal(rolled(([n]) => n === 6, [[1], [0]], {}).turn[0], 0);
  assert.equal(rolled(([n]) => n === 5, [[1], [0]], {}).turn[0], 1);
  assert.equal(rolled(([n]) => n === 6, [[1], [0]], { six: false }).turn[0], 1);
});

test('two dice to choose from: one is played, and only a six that is chosen rolls again', () => {
  const at = set([[1], [0]], [3, 6], { dice: 'choose' });
  assert.deepEqual(by(at.moves()), ['0+3>25', '0+6>7']);
  at.refused({ piece: 0, by: 9, to: 10 });
  assert.equal(at.play({ piece: 0, by: 3, to: 25 }).turn[0], 1);
  const six = set([[1], [0]], [3, 6], { dice: 'choose' }).play({ piece: 0, by: 6, to: 7 });
  assert.deepEqual([six.turn[0], six.moves()], [0, [{ roll: true }]]);
  assert.equal(set([[1], [0]], [3, 6], { dice: 'choose', six: false }).play({ piece: 0, by: 6, to: 7 }).turn[0], 1);
  // The same number twice is no choice.
  assert.equal(rolled(([a, b]) => a === 5 && b === 5, [[1], [0]], { dice: 'choose' }).state.steps[0]![0], 6);
  // A six that is more than enough is still a six.
  assert.equal(set([[97, 5], [0, 0]], [2, 6], { dice: 'choose', pieces: 2, finish: 'over' }).play({ piece: 0, by: 6, to: 100 }).turn[0], 0);
  // Where both are enough there is one way home, by the greater: a three may not pass for a six.
  const home = set([[97, 5], [0, 0]], [3, 6], { dice: 'choose', pieces: 2, finish: 'over' });
  assert.deepEqual(by(home.moves()), ['1+3>8', '0+6>100', '1+6>11']);
});

test('two dice added: one move, and a double rolls again', () => {
  const double = rolled(([a, b]) => a === 4 && b === 4, [[1], [0]], { dice: 'sum' });
  assert.deepEqual([double.state.steps[0], double.turn[0]], [[9], 0]);
  const plain = rolled(([a, b]) => a === 2 && b === 6, [[1], [0]], { dice: 'sum' });
  assert.deepEqual([plain.state.steps[0], plain.turn[0]], [[9], 1]);
  assert.match(String(game.check!({ ...plain.options, finish: 'exact' } as never)), /last square but one/);
});

test('the last square: bounce back, stay, or any number that is enough', () => {
  assert.deepEqual(by(set([[97], [0]], [3]).moves()), ['0+3>100']);
  const back = set([[97], [0]], [4]).play({ piece: 0, by: 4, to: 99 });
  assert.deepEqual([(back.notes[0]!.data as { trail: number[] }).trail, back.over], [[98, 99, 100, 99], null]);
  // There may be a snake on the way back, where it stops.
  assert.deepEqual(by(set([[97], [0]], [5]).moves()), ['0+5>60']);
  assert.deepEqual(by(set([[97], [0]], [4], { finish: 'exact' }).moves()), ['pass']);
  assert.equal(set([[97], [0]], [4], { finish: 'exact' }).play({ pass: true }).turn[0], 1);
  assert.deepEqual(by(set([[97], [0]], [4], { finish: 'over' }).moves()), ['0+4>100']);
});

test('the first one home wins at once', () => {
  assert.deepEqual(set([[97], [96], [5]], [3]).play({ piece: 0, by: 3, to: 100 }).over, { winners: [0], reason: 'First to 100' });
  assert.equal(set([[47], [0]], [3], { size: 50 }).play({ piece: 0, by: 3, to: 50 }).over!.reason, 'First to 50');
});

test('two pieces each: one of them moves, and both have to get home', () => {
  const at = set([[97, 30], [0, 0]], [3], { pieces: 2 });
  assert.deepEqual(by(at.moves()), ['0+3>100', '1+3>33']);
  at.play({ piece: 0, by: 3, to: 100 });
  assert.equal(at.over, null);
  const last = set([[100, 95], [0, 0]], [5], { pieces: 2 });
  assert.deepEqual(by(last.moves()), ['1+5>100']);
  assert.deepEqual(last.play({ piece: 1, by: 5, to: 100 }).over, { winners: [0], reason: 'Both pieces on 100' });
});

test('bumping sends a rival back to the start, also at the end of a ladder; without it pieces share', () => {
  const at = set([[10], [12]], [2], { bump: true }).play({ piece: 0, by: 2, to: 12 });
  assert.deepEqual(at.state.steps, [[12], [0]]);
  assert.deepEqual(set([[1], [25]], [3], { bump: true }).play({ piece: 0, by: 3, to: 25 }).state.steps, [[25], [0]]);
  assert.deepEqual(set([[10], [12]], [2]).play({ piece: 0, by: 2, to: 12 }).state.steps, [[12], [12]]);
  assert.deepEqual(set([[10, 12], [0, 0]], [2], { bump: true, pieces: 2 }).play({ piece: 0, by: 2, to: 12 }).state.steps[0], [12, 12]);
});

test('alone: as few rolls as you can', () => {
  const at = set([[97]], [3], {}, { rolls: 21 }).play({ piece: 0, by: 3, to: 100 });
  assert.deepEqual(at.over, { winners: [0], reason: 'On 100', scores: [21] });
});

test('it always ends', () => {
  assert.deepEqual(set([[12], [40]], [2], {}, { count: 3999 }).play({ piece: 0, by: 2, to: 14 }).over, { winners: [1], reason: 'Furthest after 4000 moves' });
  assert.deepEqual(set([[12]], [2], {}, { count: 3999 }).play({ piece: 0, by: 2, to: 14 }).over, { winners: [], reason: 'Not home after 4000 moves', scores: [0] });
});

/** What has to be true of any board. */
function fair(size: number, { ladders, snakes }: Layout, longest: number) {
  const ends = [...ladders, ...snakes].flat();
  assert.equal(new Set(ends).size, ends.length, 'nothing leads on to another, so there is no loop');
  assert.ok(ends.every((square) => square > 1 && square < size));
  const row = (square: number) => squareAt(size, square)[1];
  for (const [foot, top] of ladders) assert.ok(top > foot && row(top) < row(foot));
  for (const [head, tail] of snakes) assert.ok(head > tail && row(head) < row(tail) && (!longest || head - tail <= longest));
  const heads = new Set(snakes.map(([head]) => head));
  assert.ok(![...heads].some((head) => heads.has(head + 1) && heads.has(head + 2)), 'three heads side by side');
}
test('every board is fair: no loops, all things on it, and home can be reached from every square', () => {
  const base = start(game).state.o as O;
  for (const size of [100, 50]) for (const [snakes, count] of Object.entries(size === 100 ? { few: 5, some: 8, many: 13 } : { few: 3, some: 5, many: 8 })) {
    const same = start(game, { size, snakes }).state.x;
    fair(size, same, 0);
    assert.deepEqual([same.ladders.length, same.snakes.length], [size === 100 ? 8 : 5, count]);
    for (const { value: longest } of options.longest.choices as { value: number }[]) for (let seed = 1; seed <= 25; seed++) {
      const one = draw(size, count, longest, rngOver(seeded(seed, longest, 3, 4)));
      fair(size, one, longest);
      assert.equal(one.snakes.length, count);
      assert.equal(one.ladders.length, size === 100 ? 8 : 5);
      for (const [dice, finish] of [['one', 'exact'], ['one', 'bounce'], ['sum', 'bounce'], ['choose', 'over']] as [O['dice'], O['finish']][]) {
        const rolls = rollsFrom({ ...base, size, dice, finish }, one);
        assert.ok(Math.max(...rolls) < 9000, `${dice}, ${finish}: ${Math.max(...rolls)} hundredths of a roll from the worst square`);
      }
    }
  }
});

test('a new board is new, and the same one stays; no snake is longer than was asked', () => {
  const board = (asked: Record<string, Value>, seed: number) => JSON.stringify(start(game, asked, { seed }).state.x);
  assert.notEqual(board({ board: 'new' }, 1), board({ board: 'new' }, 2));
  assert.equal(board({}, 1), board({}, 2));
  // Still as many of them as were asked for, and still the same ones each time.
  for (const [snakes, count] of [['few', 5], ['some', 8], ['many', 13]] as const) for (const longest of [30, 15]) {
    const layout = start(game, { snakes, longest }).state.x;
    fair(100, layout, longest);
    assert.equal(layout.snakes.length, count, `${snakes}, up to ${longest}`);
    assert.equal(board({ snakes, longest }, 1), board({ snakes, longest }, 2));
  }
});

test('the computer takes the ladder and leaves the snake', () => {
  const ask = (at: ReturnType<typeof set>, level: 1 | 2 | 3) => game.bot(at.state, { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  assert.deepEqual(ask(set([[1], [0]], [3, 6], { dice: 'choose', six: false }), 3), { piece: 0, by: 3, to: 25 });
  assert.deepEqual(ask(set([[14], [0]], [1, 3], { dice: 'choose' }), 3), { piece: 0, by: 1, to: 15 });
});

test('choosing well wins, and each level beats the one below', () => {
  // Level 0 plays at random. Hard thinks for long: it plays only before a Version lands.
  const both = { pieces: 2, dice: 'choose', bump: true };
  for (const [asked, good, bad, games, enough] of [[{ dice: 'choose' }, 2, 0, 40, 28], [both, 2, 1, 200, 120], ...(FULL ? [[both, 3, 2, 30, 18]] : [])] as [Record<string, Value>, 1 | 2 | 3, 0 | 1 | 2, number, number][]) {
    let won = 0;
    for (let seed = 1; seed <= games; seed++) {
      const at = start(game, asked, { seats: 2, seed });
      while (!at.over) {
        const moves = at.moves(), { rng } = at.ctx();
        const level = at.turn[0] === seed % 2 ? good : bad;
        at.play(level ? game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves, rng })! : rng.pick(moves));
      }
      if (at.over.winners[0] === seed % 2) won++;
    }
    assert.ok(won >= enough, `${JSON.stringify(asked)}, ${good} against ${bad}: ${won} of ${games}`);
  }
});

test('the puzzle of the day is the same board and the same rolls for everyone', () => {
  const [one, two] = [1, 2].map((who) => new TestTable(game).must(who, 'open', { seats: 1, day: '2027-01-05', options: { board: 'new', dice: 'choose' } }));
  one!.must(1, 'move', { move: { roll: true } });
  two!.must(2, 'move', { move: { roll: true } });
  const [a, b] = [one!.view(1).game as State, two!.view(2).game as State];
  assert.deepEqual([a.x, a.faces], [b.x, b.faces]);
});
