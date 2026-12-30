import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { Layout } from './layout.ts';
import { calm, replay } from './replay.ts';
import { game, type Move, type State } from './rules.ts';
import { lasts } from './sow.ts';

testGame(game, import.meta.url, { longest: 1500 });

/** Lays out a position: the seeds in each pit, then in the two stores. */
function lay(options: Record<string, unknown>, counts: number[], turn = 0): Trial<State, Move> {
  const at = start(game, options as never);
  let seed = 0;
  at.state.at = counts.map((many) => Array.from({ length: many }, () => seed++));
  at.state.turn = turn;
  return at;
}
const counts = (at: Trial<State, Move>) => at.state.at.map((seeds) => seeds.length);
const pits = (at: Trial<State, Move>) => at.moves().map((move) => ('pit' in move ? move.pit : 'swap'));

test('kalah: seeds go one by one round the board and into your own store', () => {
  const at = start(game);
  at.play({ pit: 3 });
  assert.deepEqual(counts(at), [4, 4, 4, 0, 5, 5, 5, 4, 4, 4, 4, 4, 1, 0]);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.last!.steps.length, 4);
  assert.deepEqual(at.state.last!.steps.map((step) => step.to), [4, 5, 12, 6]);
});

test('kalah: a last seed in the store plays again', () => {
  const at = start(game);
  assert.equal(game.say(at.state, 0, { pit: 2 }), '3+');
  at.play({ pit: 2 });
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.last!.again, true);
  at.refused({ pit: 2 });
  at.refused({ pit: 7 });
});

test('kalah: a last seed in an empty pit of your own takes it and those across', () => {
  const at = lay({}, [1, 0, 0, 0, 0, 3, 2, 2, 2, 2, 5, 1, 0, 0]);
  assert.equal(game.say(at.state, 0, { pit: 0 }), '1 ×6');
  at.play({ pit: 0 });
  assert.deepEqual(counts(at), [0, 0, 0, 0, 0, 3, 2, 2, 2, 2, 0, 1, 6, 0]);
  assert.equal(at.state.last!.took, 6);
});

test('kalah: nothing across, nothing taken; nor on the other side', () => {
  const at = lay({}, [1, 0, 0, 0, 0, 3, 0, 2, 2, 2, 0, 1, 0, 0]);
  at.play({ pit: 0 });
  assert.equal(counts(at)[1], 1);
  assert.equal(at.state.last!.took, 0);
  const far = lay({}, [2, 0, 0, 0, 0, 2, 0, 2, 2, 2, 0, 1, 0, 0]);
  far.play({ pit: 5 });
  assert.equal(far.state.last!.took, 0);
  assert.equal(counts(far)[6], 1);
});

test('kalah: captures can be off', () => {
  const at = lay({ capture: false }, [1, 0, 0, 0, 0, 3, 2, 2, 2, 2, 5, 1, 0, 0]);
  at.play({ pit: 0 });
  assert.equal(counts(at)[10], 5);
  assert.equal(counts(at)[1], 1);
});

test('kalah: thirteen seeds go all the way round, past the other store, and take', () => {
  const at = lay({}, [0, 0, 13, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0]);
  at.play({ pit: 2 });
  // One in every pit, one in the own store, none in the other's; the last falls where the first was lifted.
  assert.deepEqual(counts(at), [1, 1, 0, 1, 1, 1, 2, 2, 2, 0, 2, 2, 4, 0]);
});

test('kalah: it ends when a side is empty, and what is left goes to its owner', () => {
  const at = lay({}, [0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 3, 10, 12]);
  at.play({ pit: 5 });
  assert.deepEqual(at.over, { winners: [1], reason: 'One side has no seeds left', scores: [11, 17] });
  assert.equal(at.state.last!.again, false);
  assert.equal(at.state.at.flat().length, 28);
});

test('kalah: it also ends when a capture empties the other side', () => {
  const at = lay({}, [1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 5, 0, 10, 10]);
  at.play({ pit: 0 });
  assert.deepEqual(at.over, { winners: [0], reason: 'One side has no seeds left', scores: [19, 10] });
});

test('as many seeds each is a draw', () => {
  const at = lay({}, [0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0, 11, 10]);
  at.play({ pit: 5 });
  assert.deepEqual(at.over, { winners: [], reason: 'One side has no seeds left', scores: [12, 12] });
});

test('oware: no seed falls in a store, and twelve miss the pit they came from', () => {
  const at = lay({ game: 'oware' }, [0, 0, 12, 0, 0, 0, 4, 4, 4, 4, 4, 4, 0, 0]);
  at.play({ pit: 2 });
  assert.deepEqual(counts(at), [1, 1, 0, 2, 1, 1, 5, 5, 5, 5, 5, 5, 0, 0]);
});

test('oware: twos and threes are taken, going back without a gap', () => {
  const at = lay({ game: 'oware' }, [0, 0, 0, 0, 0, 5, 3, 1, 4, 2, 1, 6, 0, 0]);
  at.play({ pit: 5 });
  // 4, 2, 5, 3, 2: the last two are taken, and the 2 behind the 5 is safe.
  assert.deepEqual(counts(at), [0, 0, 0, 0, 0, 0, 4, 2, 5, 0, 0, 6, 5, 0]);
  assert.equal(at.state.last!.took, 5);
});

test('oware: seeds on your own side are never taken', () => {
  const at = lay({ game: 'oware' }, [1, 1, 0, 0, 0, 3, 4, 4, 0, 0, 0, 0, 0, 0]);
  at.play({ pit: 0 });
  assert.deepEqual(counts(at).slice(0, 2), [0, 2]);
});

test('oware: a grand slam takes nothing, or all if the table says so', () => {
  const board = [1, 0, 0, 0, 0, 2, 1, 2, 0, 0, 0, 0, 0, 0];
  const none = lay({ game: 'oware' }, board);
  none.play({ pit: 5 });
  assert.deepEqual(counts(none).slice(6), [2, 3, 0, 0, 0, 0, 0, 0]);
  const all = lay({ game: 'oware', slam: 'take' }, [...board.slice(0, 12), 5, 5]);
  all.play({ pit: 5 });
  assert.deepEqual(all.over, { winners: [0], reason: 'One side has no seeds left', scores: [11, 5] });
});

test('oware: an empty side must be given seeds', () => {
  const at = lay({ game: 'oware' }, [1, 0, 0, 3, 0, 1, 0, 0, 0, 0, 0, 0, 20, 20]);
  assert.deepEqual(pits(at), [3, 5]);
  assert.match(at.refused({ pit: 0 }), /give/);
});

test('oware: if it cannot be given any, the rest is yours', () => {
  const at = lay({ game: 'oware' }, [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 20, 22], 1);
  // The only seed crosses over; then the first player has seeds and cannot reach.
  at.play({ pit: 11 });
  assert.deepEqual(at.over, { winners: [0], reason: 'The other side cannot be given seeds', scores: [23, 22] });
});

test('oware: more than half the seeds wins at once', () => {
  const at = lay({ game: 'oware' }, [1, 0, 0, 0, 0, 1, 1, 4, 4, 0, 0, 0, 23, 14]);
  at.play({ pit: 5 });
  assert.deepEqual(at.over, { winners: [0], reason: 'More than half the seeds taken', scores: [25, 14] });
});

test('oware: the same position again ends it, each with the seeds on their side', () => {
  const at = lay({ game: 'oware' }, [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 23, 23]);
  while (!at.over) at.play(at.moves()[0]!);
  assert.equal(at.over.reason, 'The same position came again');
  assert.deepEqual(at.over.scores, [24, 24]);
});

test('oware: a hundred moves without a capture end it', () => {
  const at = start(game, { game: 'oware' });
  at.state.seen = Array(100).fill('');
  at.play({ pit: 0 });
  assert.equal(at.over!.reason, 'No capture in 100 moves');
});

test('oware needs its captures', () => {
  assert.ok(game.check!({ game: 'oware', pits: 6, seeds: 4, capture: false, slam: 'none', again: 'yes', swap: false }));
});

test('relay: a last seed among others lifts them and goes on', () => {
  const at = lay({ game: 'relay' }, [2, 0, 1, 0, 0, 1, 0, 3, 0, 0, 6, 0, 0, 0]);
  at.play({ pit: 0 });
  // Two to pits 2 and 3; two lifted there, to 4 and 5: that one is empty, so it ends there, and takes the three across.
  assert.deepEqual(counts(at), [0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 6, 0, 4, 0]);
  assert.equal(at.state.last!.took, 4);
  assert.equal(at.state.last!.drops, 4);
});

test('relay: it goes on from the other side too, and stops at an empty pit there', () => {
  const at = lay({ game: 'relay' }, [1, 0, 0, 0, 0, 2, 1, 0, 0, 5, 0, 0, 0, 0]);
  at.play({ pit: 5 });
  assert.deepEqual(counts(at), [1, 0, 0, 0, 0, 0, 0, 1, 1, 5, 0, 0, 1, 0]);
  assert.deepEqual(at.turn, [1]);
});

test('relay: a last seed in the store plays again', () => {
  const at = lay({ game: 'relay' }, [1, 0, 0, 0, 0, 1, 0, 0, 0, 5, 0, 0, 0, 0]);
  at.play({ pit: 5 });
  assert.deepEqual(at.turn, [0]);
});

test('go again: not in the first turn, or never', () => {
  const later = start(game, { again: 'later' });
  assert.equal(game.say(later.state, 0, { pit: 2 }), '3');
  later.play({ pit: 2 });
  assert.deepEqual(later.turn, [1]);
  later.play({ pit: 8 });
  assert.deepEqual(later.turn, [1]);
  const never = start(game, { again: 'no' });
  never.play({ pit: 2 }).play({ pit: 8 });
  assert.deepEqual(never.turn, [0]);
});

test('swap: once, after the first turn, and the board turns round', () => {
  const at = start(game, { swap: true });
  assert.ok(!pits(at).includes('swap'));
  at.refused({ swap: true });
  at.play({ pit: 2 }).play({ pit: 0 });
  assert.ok(pits(at).includes('swap'));
  const before = counts(at);
  at.play({ swap: true });
  assert.deepEqual(counts(at), [...before.slice(6, 12), ...before.slice(0, 6), before[13], before[12]]);
  assert.deepEqual(at.turn, [0]);
  at.play({ pit: 0 });
  assert.ok(!pits(at).includes('swap'));
  at.refused({ swap: true });
});

test('swap: not once the second player has sown, nor without the option', () => {
  const at = start(game, { swap: true });
  // Four seeds from the third pit reach the store, and the second player goes on.
  at.play({ pit: 5 }).play({ pit: 7 });
  assert.deepEqual(at.turn, [1]);
  assert.ok(!pits(at).includes('swap'));
  start(game).play({ pit: 5 }).refused({ swap: true });
});

test('the seeds are the same ones all through', () => {
  const at = start(game, { game: 'relay', seeds: 6 });
  while (!at.over) at.play(at.moves()[0]!);
  assert.deepEqual(at.state.at.flat().sort((a, b) => a - b), Array.from({ length: 72 }, (_, k) => k));
});

test('what is shown: every seed gets where it lies, in the time the computer player waits', () => {
  const tables: Record<string, string | number>[] = [{}, { seeds: 6 }, { game: 'oware' }, { game: 'relay', seeds: 5 }];
  for (const options of tables) {
    const at = start(game, options);
    while (!at.over) {
      const before = JSON.parse(JSON.stringify(at.state.at)) as number[][];
      at.play(at.ctx().rng.pick(at.moves()));
      const { last } = at.state;
      const plan = replay(before, at.state);
      assert.equal(plan.ends, lasts(last!.drops, last!.lifts, last!.steps.length - last!.drops));
      assert.ok(plan.sounds.length > 0, 'it followed the turn, and did not only slide');
      assert.deepEqual(plan.counts.at(-1)!.counts, counts(at));
      for (const [seed, hops] of plan.hops) {
        const [place, n] = hops.at(-1)!.to;
        assert.equal(at.state.at[place]![n], seed);
        hops.slice(1).forEach((hop, k) => assert.ok(hop.at >= hops[k]!.at + hops[k]!.ms, 'no seed is in two places'));
      }
    }
  }
});

test('the computer player: better is better', () => {
  const duel = (level: 1 | 2 | 3, other: 1 | 2 | 3, options = {}) => {
    let points = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const at = start(game, options, { seed });
      const strong = seed % 2;
      while (!at.over) at.play(game.bot(at.state, { seat: at.turn[0]!, level: at.turn[0] === strong ? level : other, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      points += at.over.winners.length ? (at.over.winners[0] === strong ? 2 : 0) : 1;
    }
    return points;
  };
  assert.ok(duel(2, 1) >= 8, 'medium beats easy');
  assert.ok(duel(3, 2) >= 8, 'hard beats medium');
  assert.ok(duel(3, 2, { game: 'oware' }) >= 8, 'hard beats medium at oware');
  assert.ok(duel(3, 2, { pits: 9, seeds: 3 }) >= 8, 'hard beats medium on the long board');
});

test('the computer player: hard does not play the same game every time', () => {
  const line = (seed: number) => {
    const at = start(game, {}, { seed });
    const moves: Move[] = [];
    while (!at.over) {
      moves.push(game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      at.play(moves.at(-1)!);
    }
    return JSON.stringify(moves);
  };
  assert.ok(new Set([1, 2, 3, 4].map(line)).size > 1, 'beaten once, it would be beaten for ever');
});

test('a table: take back, clock, and the time running out', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { clock: { base: 60_000, plus: 1000 } }).must(2, 'sit');
  table.now += 2000;
  table.must(1, 'move', { move: { pit: 2 } });
  assert.equal(table.view(1).yourTurn, true);
  assert.equal(table.view(1).left[0], 58_000, 'the turn is not over, so nothing is added');
  table.must(1, 'move', { move: { pit: 0 } });
  assert.equal(table.view(1).left[0], 59_000);
  table.must(1, 'undo').must(2, 'undo');
  assert.equal(table.view(1).n, 1);
  table.tick();
  assert.deepEqual(table.view(1).result!.winners, [1]);
});

test('what is shown: without motion a turn is still heard, and a change of sides is over before the computer answers', () => {
  const at = lay({ swap: true }, [1, 0, 0, 0, 0, 3, 2, 2, 2, 2, 5, 1, 0, 0]);
  let before = JSON.parse(JSON.stringify(at.state.at)) as number[][];
  at.play({ pit: 0 });
  const quiet = calm(replay(before, at.state));
  assert.deepEqual([quiet.ends, quiet.hops.size, quiet.sounds.map(({ kind }) => kind)], [0, 0, ['stone', 'capture']]);
  before = JSON.parse(JSON.stringify(at.state.at)) as number[][];
  at.play({ swap: true });
  const swap = replay(before, at.state);
  assert.equal(swap.hops.size, at.state.at.flat().length);
  assert.ok(swap.ends <= game.pace!(at.state, 0, 3));
});

test('a tap on a pit or its number is for that pit alone, and on the board', () => {
  for (const upright of [false, true]) for (const side of [0, 1]) for (const pits of [4, 6, 7, 9]) {
    const layout = new Layout(pits, side, upright);
    const boxes = Array.from({ length: 2 * pits + 2 }, (_, place) => layout.reach(place).box);
    const inside = ([x, y]: readonly [number, number], [left, top, w, h]: readonly number[]) => x > left! && x < left! + w! && y > top! && y < top! + h!;
    for (let place = 0; place < boxes.length; place++) {
      const [x, y, w, h] = boxes[place]!;
      assert.ok(x >= 0 && y >= 0 && x + w <= layout.size[0] + 1e-9 && y + h <= layout.size[1] + 1e-9);
      const points = place < 2 * pits ? [layout.middle(place), layout.count(place)] : [layout.middle(place)];
      for (const point of points) assert.deepEqual(boxes.flatMap((box, n) => (inside(point, box) ? [n] : [])), [place]);
    }
  }
});
