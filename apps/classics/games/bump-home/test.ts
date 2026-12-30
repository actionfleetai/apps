import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sent, Went } from '../../kit/engines/race/track.ts';
import { rngOver, seeded } from '../../kit/rules/random.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { BACK_MS, homeAt, middleOf, plan, SHAPES, SLIDE_MS, slideOf, waitingAt, yardOf } from './board.ts';
import { game, type Move, type State } from './rules.ts';
import { bumpNews, stuck, whyNot } from './words.ts';

// A die decides so much in a short race that a few games prove nothing: many are played below.
testGame(game, import.meta.url, { longest: 3000, beats: null });

type Options = Record<string, number | string | boolean>;
/** A game with the pieces where the test wants them, and this number to play. */
function set(steps: number[][], roll: number, options: Options = {}, more: Partial<State> = {}) {
  const at = start(game, { pieces: steps[0]!.length, ...options }, { seats: steps.length });
  Object.assign(at.state, { steps: steps.map((one) => [...one]), left: [roll], rolling: false, ...more });
  return at;
}
const by = (moves: Move[]) => moves.map((move) => (move.pass ? 'pass' : `${move.piece}+${move.by}>${move.to}`));
/** Home on the ring of 20: 20 cells, a lane of two, and in. */
const HOME = 23;
const LONG = 32;

test('the board: once round, two or three cells up the lane, and nothing on top of anything', () => {
  for (const [ring, lane, home] of [[20, 2, HOME], [28, 3, LONG]] as const) {
    const shape = SHAPES[ring]!;
    const all = Array.from({ length: ring + 4 * lane }, (_, place) => middleOf(ring, place));
    for (const [n, [x, y]] of all.entries()) {
      assert.ok(Math.min(x, y, shape.size - x, shape.size - y) > 0.5, `${ring}: place ${n} is on the board`);
      for (const [a, b] of all.slice(0, n)) assert.ok(Math.hypot(a - x, b - y) > 0.95, `${ring}: place ${n} is free of the others`);
      for (const corner of [0, 1, 2, 3]) assert.ok(Math.hypot(yardOf(ring, corner)[0] - x, yardOf(ring, corner)[1] - y) > shape.yard + 0.45, `${ring}: place ${n} is out of the yards`);
    }
    for (const seats of [2, 3, 4]) {
      const course = plan(start(game, { ring }, { seats }).state.o, seats);
      for (const path of course.paths) {
        assert.equal(path.length + 1, home);
        assert.equal(new Set(path.slice(0, ring)).size, ring);
        assert.equal((path[ring - 1]! + 1) % ring, path[0]);
      }
    }
    // Your own corner is at the bottom left, and a turn of one quarter puts corner 3 there.
    assert.deepEqual(middleOf(ring, (3 * ring) / 4, 1).map(Math.round), middleOf(ring, 0).map(Math.round));
    assert.ok(waitingAt(ring, 0, 0, 3)[0] < waitingAt(ring, 0, 2, 3)[0] && homeAt(ring, 0, 0, 1)[1] > shape.size / 2);
  }
});

test('what brings a piece out: a one or a six, only a six, or anything', () => {
  const can = (out: string, roll: number) => by(set([[0, 0], [0, 0]], roll, { out }).moves());
  assert.deepEqual([1, 2, 5, 6].map((roll) => can('ones', roll)), [['0+1>1'], ['pass'], ['pass'], ['0+6>1']]);
  assert.deepEqual([1, 6].map((roll) => can('six', roll)), [['pass'], ['0+6>1']]);
  assert.deepEqual([2, 5].map((roll) => can('any', roll)), [['0+2>1'], ['0+5>1']]);
  // A piece on the start has to go on first; the other may use the roll.
  assert.deepEqual(by(set([[1, 0], [0, 0]], 6).moves()), ['0+6>7']);
  assert.deepEqual(by(set([[4, 0], [0, 0]], 1).moves()), ['0+1>5', '1+1>1']);
});

test('the die: a six keeps the turn, and a roll that nothing can use passes it', () => {
  const seen = new Set<number>();
  for (let seed = 1; seen.size < 6; seed++) {
    const at = start(game, {}, { seats: 2, seed });
    assert.match(at.refused({ piece: 0, by: 6, to: 1 }), /Roll first/);
    at.play({ roll: true });
    const face = at.state.faces[0]!;
    seen.add(face);
    if (face === 1 || face === 6) {
      at.play(at.moves()[0]!);
      assert.deepEqual([at.state.steps[0], at.turn[0], at.state.rolling], [[1, 0], face === 6 ? 0 : 1, true]);
    } else {
      assert.deepEqual([at.turn[0], at.state.rolling], [1, true]);
      assert.ok(at.notes.some((note) => note.kind === 'pass'));
    }
  }
});

test('a bump sends a rival to its yard, and no cell of the ring is safe', () => {
  // With two playing, seat 1 starts 10 cells on: its step 5 is step 15 of seat 0.
  const at = set([[12, 0], [5, 0]], 3).play({ piece: 0, by: 3, to: 15 });
  assert.deepEqual([at.state.steps, at.turn[0], at.state.took], [[[15, 0], [0, 0]], 1, [1, 0]]);
  assert.deepEqual(at.notes.find((note) => note.kind === 'capture')!.data as Sent, { seat: 1, piece: 0, from: 5, to: 0 });
  // Not on its own start either; nor when the hitter comes out of the yard.
  assert.deepEqual(set([[8, 0], [1, 0]], 3).play({ piece: 0, by: 3, to: 11 }).state.steps[1], [0, 0]);
  assert.deepEqual(set([[0, 0], [11, 4]], 1).play({ piece: 0, by: 1, to: 1 }).state.steps, [[1, 0], [0, 4]]);
});

test('your own piece is in the way, but can be passed', () => {
  assert.deepEqual(by(set([[4, 7], [0, 0]], 3).moves()), ['1+3>10']);
  assert.deepEqual(by(set([[4, 7], [0, 0]], 5).moves()), ['0+5>9', '1+5>12']);
  assert.match(set([[4, 7], [0, 0]], 3).refused({ piece: 0, by: 3, to: 7 }), /cannot go/);
});

test('a lane is its owner’s: nobody else comes there', () => {
  const places = plan(start(game, {}, { seats: 4 }).state.o, 4).paths.map((path) => path.slice(20));
  assert.equal(new Set(places.flat()).size, 8);
  // Seat 1 goes on round, past the cell where seat 0 turns in.
  assert.deepEqual(by(set([[21, 0], [10, 0]], 2, {}, { turn: 1 }).moves()), ['0+2>12']);
  assert.deepEqual(set([[21, 0], [10, 0]], 2, {}, { turn: 1 }).play({ piece: 0, by: 2, to: 12 }).state.steps[0], [21, 0]);
});

test('home by the exact roll, or by any that is enough', () => {
  assert.deepEqual(by(set([[21, HOME], [0, 0]], 3).moves()), ['pass']);
  assert.deepEqual(by(set([[21, HOME], [0, 0]], 2).moves()), [`0+2>${HOME}`]);
  assert.deepEqual(by(set([[21, HOME], [0, 0]], 5, { exact: false }).moves()), [`0+5>${HOME}`]);
  assert.deepEqual(by(set([[21, 22], [0, 0]], 1).moves()), [`1+1>${HOME}`]);
});

test('the last piece home wins, on either ring and with one piece or three', () => {
  const at = set([[20, HOME], [22, 4]], 3).play({ piece: 0, by: 3, to: HOME });
  assert.deepEqual(at.over, { winners: [0], reason: 'All pieces home', scores: [2, 0] });
  assert.deepEqual(set([[22], [20]], 1).play({ piece: 0, by: 1, to: HOME }).over?.winners, [0]);
  const long = set([[LONG, 30, LONG], [1, 0, 0], [LONG, LONG, 5]], 2, { ring: 28 }).play({ piece: 1, by: 2, to: LONG });
  assert.deepEqual(long.over?.scores, [3, 0, 2]);
  assert.equal(set([[20, 5], [0, 0]], 3).play({ piece: 0, by: 3, to: HOME }).over, null);
});

test('a race that never ends is stopped, and whoever is furthest wins', () => {
  const at = set([[10, 3], [9, 3]], 2, {}, { count: 3999 }).play({ piece: 0, by: 2, to: 12 });
  assert.deepEqual([at.over?.winners, at.over?.reason], [[0], 'Furthest after 4000 moves']);
});

test('a bump rolls again only when that is on', () => {
  for (const again of [false, true]) {
    const at = set([[12, 0], [5, 0]], 3, { again }).play({ piece: 0, by: 3, to: 15 });
    assert.deepEqual([at.turn[0], at.moves()], [again ? 0 : 1, [{ roll: true }]]);
  }
});

test('slides: from the cell after a start, for everyone, bumping only at the foot', () => {
  // The first slide of seat 0 begins on step 2, and on the ring of 20 is 3 long.
  const at = set([[1, 0], [0, 0]], 1, { slides: true });
  assert.deepEqual(by(at.moves()), ['0+1>5']);
  at.play({ piece: 0, by: 1, to: 5 });
  assert.deepEqual(at.notes.find((note) => note.kind === 'move')!.data as Went, { seat: 0, piece: 0, from: 1, trail: [2], carried: 5 });
  assert.deepEqual(by(set([[1, 0], [0, 0]], 1).moves()), ['0+1>2']);
  assert.deepEqual(by(set([[1, 0], [0, 0]], 2, { slides: true }).moves()), ['0+2>3']);
  // Seat 1 stands at the foot of the slide by its own start, and at its middle.
  const foot = set([[9, 0], [5, 3]], 3, { slides: true }).play({ piece: 0, by: 3, to: 15 });
  assert.deepEqual(foot.state.steps[1], [0, 3]);
  // The last slide leads to the cell where its lane begins, and no further.
  assert.deepEqual(by(set([[16, 0], [0, 0]], 1, { slides: true }).moves()), ['0+1>20', '1+1>1']);
  assert.deepEqual(by(set([[1, 5], [0, 0]], 1, { slides: true }).moves()), ['1+1>6']);
  assert.equal(slideOf(28), 4);
  assert.deepEqual(by(set([[1, 0], [0, 0]], 1, { slides: true, ring: 28 }).moves()), ['0+1>6']);
});

test('swaps: a bumped piece goes to where the other came from, if it had been there', () => {
  const swap = { bump: 'swap' };
  assert.deepEqual(set([[12, 0], [5, 0]], 3, swap).play({ piece: 0, by: 3, to: 15 }).state.steps, [[15, 0], [2, 0]]);
  // Behind its own start: it never came that way, so back to the yard.
  assert.deepEqual(set([[9, 0], [2, 0]], 3, swap).play({ piece: 0, by: 3, to: 12 }).state.steps, [[12, 0], [0, 0]]);
  // From the yard there is no cell to swap with.
  assert.deepEqual(set([[0, 0], [11, 4]], 6, swap).play({ piece: 0, by: 6, to: 1 }).state.steps, [[1, 0], [0, 4]]);
});

test('hard bumps when it can, and brings home the piece that wins', () => {
  const plays = (steps: number[][], roll: number) => {
    const at = set(steps, roll);
    return game.bot(at.state, { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
  };
  assert.deepEqual(plays([[12, 3], [5, 0]], 3), { piece: 0, by: 3, to: 15 });
  assert.deepEqual(plays([[HOME, 20], [5, 0]], 3), { piece: 1, by: 3, to: HOME });
});

test('a computer player knows that a swap costs little, and a bump to the yard a lot', () => {
  // The rival is two cells behind the piece on 16. A six takes that one out of reach, or brings the other out.
  const plays = (bump: string) => {
    const at = set([[16, 0], [4, 0]], 6, { bump });
    const asked = Array.from({ length: 12 }, (_, seed) => game.bot(at.state, { seat: 0, level: 2, options: at.options as never, moves: at.moves(), rng: rngOver(seeded(seed, 5, 5, 5)) })!);
    return asked.filter(({ piece }) => piece === 1).length;
  };
  assert.ok(plays('yard') < 3 && plays('swap') > 9);
});

test('over many games a computer player does better than chance', () => {
  let won = 0;
  const rounds = 600;
  for (let k = 0; k < rounds; k++) {
    const at = start(game, {}, { seats: 2, seed: k + 1 });
    const { rng } = at.ctx();
    while (!at.over) {
      const [seat] = at.turn;
      at.play(seat === k % 2 ? game.bot(at.state, { seat: seat!, level: 2, options: at.options as never, moves: at.moves(), rng })! : rng.pick(at.moves()));
    }
    if (at.over.winners[0] === k % 2) won++;
  }
  assert.ok(won > rounds * 0.54, `it won ${won} of ${rounds}`);
});

test('a table: the seat that rolled moves, and alone it can take back', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 2, bots: 2, options: { out: 'any' } });
  table.must(1, 'move', { move: { roll: true } });
  const view = table.view(1);
  assert.equal(view.moves!.length, 1);
  table.must(1, 'move', { move: view.moves![0] });
  table.must(1, 'undo');
  assert.deepEqual((table.view(1).game as State).faces, (view.game as State).faces, 'the same throw lies there again');
});

test('the page says who bumped whom, and why a piece stays where it is', () => {
  const why = (steps: number[][], roll: number, piece: number, options: Options = {}) => {
    const { state } = set(steps, roll, options);
    return whyNot(plan(state.o, state.seats), state, piece);
  };
  assert.equal(why([[4, 0], [0, 0]], 3, 1), 'It takes a one or six to come out');
  assert.equal(why([[4, 0], [0, 0]], 1, 1, { out: 'six' }), 'It takes a six to come out');
  assert.equal(why([[1, 0], [0, 0]], 6, 1), 'Your own piece is on your start');
  assert.equal(why([[22, 4], [0, 0]], 3, 0), 'Too far: home is 1 step away');
  assert.equal(why([[4, 7], [0, 0]], 3, 0), 'Your own piece is there');
  assert.equal(why([[4, 10], [0, 0]], 3, 0, { slides: true }), 'Your own piece is at the foot of that slide');
  assert.equal(why([[HOME, 7], [0, 0]], 3, 0), 'That piece is home');

  const names = ['Ann', 'You', 'Bob'];
  assert.equal(bumpNews(0, [{ seat: 1, piece: 0, from: 5, to: 0 }], names), 'Ann bumped you. ');
  assert.equal(bumpNews(1, [{ seat: 2, piece: 0, from: 5, to: 2 }], names), 'You swapped with Bob. ');
  const { state } = set([[0, HOME], [4, 0]], 3);
  const course = plan(state.o, 2);
  assert.deepEqual([stuck(course, state, 0, true), stuck(course, state, 0, false), stuck(course, state, 1, false)], ['need a one or six', 'needs a one or six', null]);
});

test('a computer player waits until a slide and a bump have been seen', () => {
  const pace = (at: ReturnType<typeof set>) => game.pace!(at.state, 1, 1);
  const plain = pace(set([[10, 0], [2, 0]], 1).play({ piece: 0, by: 1, to: 11 }));
  const slid = pace(set([[11, 0], [2, 0]], 1, { slides: true }).play({ piece: 0, by: 1, to: 15 }));
  const both = pace(set([[11, 0], [5, 0]], 1, { slides: true }).play({ piece: 0, by: 1, to: 15 }));
  assert.deepEqual([slid - plain, both - slid], [SLIDE_MS, BACK_MS]);
});
