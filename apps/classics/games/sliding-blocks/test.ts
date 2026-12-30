import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import type { Boards } from '../../kit/rules/index.ts';
import { GREAT, LEVELS } from './levels.ts';
import { game, LIMIT, type Board, type Move } from './rules.ts';
import { MOST, read, Search, solve } from './yard.ts';

testGame(game, import.meta.url, { games: FULL ? 12 : 2, longest: 4 * LIMIT + 100 });

type Trial = ReturnType<typeof start<Boards<Board>, Move>>;
const begin = (options = {}, how = {}): Trial => start<Boards<Board>, Move>(game, options, { seats: 1, ...how });
/** A yard of our own instead of the one that was made. */
const yardOf = (text: string, along: boolean, seats = 1): Trial => {
  const one = begin({ kind: along ? 'harbour' : 'block' }, { seats });
  const { yard, at } = read(text, along);
  for (const board of one.state.boards) Object.assign(board, { yard, at: [...at], start: [...at], least: solve(yard, at)!.length });
  return one;
};
const places = (one: Trial, piece: number) => one.moves().flatMap((move) => ('piece' in move && move.piece === piece ? [move.to] : [])).sort((a, b) => a - b);

test('every level is sound, can be done, and in no fewer moves than it says', () => {
  const texts = new Set<string>();
  for (const [kind, grades] of Object.entries(LEVELS)) {
    for (const levels of Object.values(grades)) {
      assert.equal(levels.length, 24);
      let before = 0;
      for (const [least, text] of levels) {
        const { yard, at } = read(text, kind === 'harbour');
        texts.add(text);
        assert.ok(least >= before, 'each is as hard as the one before, or harder');
        before = least;
        assert.deepEqual([yard.cols, yard.rows, yard.gate], kind === 'harbour' ? [6, 7, 2] : [4, 5, 13]);
        assert.deepEqual(yard.sizes[0], kind === 'harbour' ? [1, 2] : [2, 2]);
        // Its pieces are whole, and cover what is drawn.
        assert.equal(yard.sizes.reduce((sum, [w, h]) => sum + w * h, 0), [...text].filter((one) => /[A-Z]/.test(one)).length);
        assert.equal(solve(yard, at)?.length, least, text);
        // The search never gives up, wherever a player gets to.
        if (FULL) assert.ok(new Search(yard, MOST).run([at], true), text);
      }
    }
  }
  assert.equal(texts.size, 144, 'no level comes twice');
});

test('the Great Klotski takes 81 moves', () => {
  const one = begin({ kind: 'block', level: 'great' });
  assert.equal(one.state.boards[0]!.least, 81);
  const { yard, at } = read(GREAT[1], false);
  const steps = solve(yard, at)!;
  assert.equal(steps.length, 81);
  for (const step of steps) one.play(step);
  assert.deepEqual(one.over, { winners: [0], reason: '81 moves (the fewest there are)', scores: [81] });
});

test('in the harbour a piece keeps to its line, and nothing goes through another', () => {
  const one = yardOf('....../....../BB..../..A..C/..A..C/....../......', true);
  assert.deepEqual(places(one, 1), [13, 14, 15, 16], 'it lies: left and right');
  assert.deepEqual(places(one, 2), [5, 11, 17, 29, 35], 'it stands: up and down');
  assert.deepEqual(places(one, 0), [2, 8, 14, 26, 32], 'the lane ahead is free');
  one.play({ piece: 1, to: 13 });
  assert.deepEqual(places(one, 0), [26, 32], 'and now it is not');
  one.refused({ piece: 0, to: 2 });
  one.refused({ piece: 0, to: 21 });
  one.refused({ piece: 1, to: 13 });
  one.refused({ piece: 9, to: 13 });
  one.refused({ piece: -1, to: 13 });
  one.refused({ again: false } as never);
});

test('a big block level: round a corner is one move', () => {
  const one = yardOf('AABB/AACC/DDEE/FGH./IJK.', false);
  // The small one goes over one and up or down one.
  const small = one.state.boards[0]!.at.indexOf(14);
  assert.deepEqual(places(one, small), [15, 19]);
  // '9' is a place in a list, too: the piece would be counted as another one.
  for (const piece of [String(small), [small], 'length']) one.refused({ piece, to: 19 } as never);
  one.play({ piece: small, to: 19 });
  assert.equal(one.view(0).board.moves, 1);
  assert.equal(game.say(one.state, 0, { piece: small, to: 14 }), '1 × 1 left 1, up 1');
});

test('the same piece on, or back, is the same move', () => {
  const one = yardOf('....../....../BB..../..A..C/..A..C/....../......', true);
  const moves = () => one.view(0).board.moves;
  one.play({ piece: 1, to: 13 }).play({ piece: 1, to: 16 });
  assert.equal(moves(), 1, 'on');
  one.play({ piece: 1, to: 12 });
  assert.equal(moves(), 0, 'back');
  one.play({ piece: 2, to: 5 }).play({ piece: 1, to: 13 });
  assert.equal(moves(), 2);
  one.play({ piece: 1, to: 12 }).play({ piece: 2, to: 11 });
  assert.equal(moves(), 1, 'the move before goes on, too');
});

test('start again: everything back, and no moves', () => {
  const one = begin();
  one.refused({ again: true });
  const before = JSON.stringify(one.state.boards[0]!.at);
  one.play(one.moves()[0]!).play({ again: true });
  assert.equal(JSON.stringify(one.state.boards[0]!.at), before);
  assert.equal(one.view(0).board.moves, 0);
  one.refused({ again: true });
});

test('it ends: out with more moves than the fewest', () => {
  const one = yardOf('....../....../BB..../..A..C/..A..C/....../......', true);
  one.play({ piece: 1, to: 13 }).play({ piece: 2, to: 5 }).play({ piece: 1, to: 12 });
  assert.equal(one.over, null);
  one.play({ piece: 0, to: 2 });
  assert.deepEqual(one.over, { winners: [0], reason: '4 moves (3 over the fewest)', scores: [4] });
  assert.ok(one.notes.some((note) => note.kind === 'score'));
});

test('it ends: after very many slides nobody gets out', () => {
  const one = begin({ kind: 'block', level: 'great' });
  const [there] = one.moves() as Extract<Move, { piece: number }>[];
  const back = { piece: there!.piece, to: one.state.boards[0]!.at[there!.piece]! };
  for (let n = 0; n < LIMIT; n++) {
    assert.equal(one.view(0).board.rest, LIMIT - n, 'a player can see it coming');
    one.play(n % 2 ? back : there!);
  }
  assert.deepEqual(one.over, { winners: [], reason: `Still inside after ${LIMIT} slides` });
});

test('a race: the same level for all, and the first one out wins', () => {
  const one = begin({}, { seats: 3 });
  assert.deepEqual(one.state.boards[0], one.state.boards[2]);
  one.play(one.moves(1)[0]!, 1);
  assert.equal(one.view(0).progress[1].score, 1);
  assert.deepEqual(one.notes.at(-1)!.only, [1], 'the others do not hear it');
  assert.equal(game.say(one.state, 0, one.moves(0)[0]!), '');
  while (!one.over) one.play(game.bot(one.view(2), { seat: 2, level: 3, options: one.options as never, moves: one.moves(2), rng: one.ctx().rng })!, 2);
  const { least } = one.state.boards[2]!;
  assert.deepEqual(one.over, { winners: [2], reason: `First out, with ${least} moves` });
});

test('a race ends when nobody can get out any more', () => {
  const one = begin({}, { seats: 2 });
  for (const seat of [0, 1]) one.state.boards[seat]!.slides = LIMIT - 1;
  one.play(one.moves(0)[0]!, 0);
  assert.equal(one.over, null);
  assert.deepEqual(one.turn, [1]);
  one.play(one.moves(1)[0]!, 1);
  assert.deepEqual(one.over, { winners: [], reason: `Still inside after ${LIMIT} slides` });
});

test('together: one yard, and everyone gets out', () => {
  const one = begin({ way: 'together' }, { seats: 2 });
  for (let seat = 0; !one.over; seat = 1 - seat) one.play(game.bot(one.view(seat), { seat, level: 3, options: one.options as never, moves: one.moves(seat), rng: one.ctx().rng })!, seat);
  assert.deepEqual(one.over.winners, [0, 1]);
});

test('levels: by number, any, and today’s', () => {
  assert.equal(begin({ level: 'hard', number: 7 }).view(0).board.name, 'Hard 7');
  assert.ok(new Set(Array.from({ length: 12 }, (_, seed) => begin({}, { seed: seed + 1 }).view(0).board.name)).size > 5);
  assert.ok(game.check!({ kind: 'harbour', level: 'great', number: 0, way: 'race' }));
  assert.ok(game.check!({ kind: 'block', level: 'day', number: 3, way: 'race' }));
  // Monday 4 January 2027, and the days after it.
  const monday = Date.UTC(2027, 0, 4);
  const on = (day: number, seed = 1) => {
    const ctx = { ...begin({}, { seed }).ctx(), now: monday + day * 86_400_000 + 3600_000 };
    return game.setup({ kind: 'harbour', level: 'day', number: 0, way: 'race' }, 1, ctx).boards[0]!;
  };
  assert.deepEqual([0, 1, 2, 4, 5, 6, 7].map((day) => on(day).name.slice(9)), ['easy', 'easy', 'medium', 'medium', 'hard', 'hard', 'easy']);
  assert.deepEqual(on(3, 1), on(3, 9), 'the same for everyone');
  assert.equal(new Set(Array.from({ length: 70 }, (_, day) => JSON.stringify(on(day)))).size, 20 + 24 + 20, 'in ten weeks an easy or a hard one never comes twice');
});

test('a hint is the first of the fewest moves, and says how many are left', () => {
  const one = begin({ level: 'medium', number: 5 });
  const { least } = one.state.boards[0]!;
  for (let left = least; left > 0; left--) {
    const tip = game.bot(one.view(0), { seat: 0, level: 3, options: one.options as never, moves: one.moves(), rng: one.ctx().rng })!;
    assert.equal('left' in tip && tip.left, left);
    one.play(tip);
  }
  assert.equal(one.over?.reason, `${least} moves (the fewest there are)`);
});

test('a table: take back when alone, moves stand in a race', () => {
  const alone = new TestTable(game).must(1, 'open', { seats: 1 });
  alone.must(1, 'move', { move: alone.view(1).moves![0] }).must(1, 'undo');
  assert.equal((alone.view(1).game as { board: { moves: number } }).board.moves, 0);
  const race = new TestTable(game).must(1, 'open', { seats: 2 }).must(2, 'sit');
  race.must(1, 'move', { move: race.view(1).moves![0] });
  assert.equal(race.send(1, 'undo').ok, false);
});
