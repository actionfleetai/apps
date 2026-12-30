// What is true of every patience: played at random, by the search and by the
// computer players, with the values of the whole family.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRefusal, rngOver, seeded, type Card } from '../../rules/index.ts';
import { BUILDING } from './building.ts';
import { CLEARING } from './clearing.ts';
import { isHome, type Ground, type Kind } from './kind.ts';
import { cardsOf, hide, numbered, puzzleOf } from './patience.ts';
import { BUILDS, CLEARS } from './samples.ts';
import { solve } from './search.ts';

const all: [name: string, kind: Kind<any, any>, how: any][] = [
  ...Object.entries(BUILDS).map(([name, how]) => [name, BUILDING, how] as [string, Kind<any, any>, any]),
  ...Object.entries(CLEARS).map(([name, how]) => [name, CLEARING, how] as [string, Kind<any, any>, any]),
];
/** Every card on the table, wherever it lies. */
const cardsIn = (board: any): Card[] => [...board.stock, ...board.waste, board.drawn ?? null, ...board.cells, ...(board.cards ?? []), ...(board.columns ?? []).flat(), ...board.home.flat()].filter((card) => card !== null);
const sorted = (cards: Card[]) => [...cards].sort((a, b) => a - b);

for (const [name, kind, how] of all) {
  const puzzle = puzzleOf({ kind, options: {}, how: () => how });
  const make = (seed: number) => {
    const rng = rngOver(seeded(seed, 1, 2, 3));
    const ctx = { rng, now: 0, note() {}, wake() {} };
    return { rng, ctx, board: puzzle.make({}, rng, ctx) as Ground };
  };

  test(`${name}: at random, no card is lost and it ends`, () => {
    for (let seed = 0; seed < 4; seed++) {
      const { rng, ctx, board } = make(seed);
      let best = 0;
      for (let n = 0; !puzzle.state(board); n++) {
        assert.ok(n < 6000, 'it goes on for ever');
        const moves = puzzle.actions(board)!;
        assert.ok(moves.length, 'neither over nor a move left');
        const move = rng.pick(moves);
        const before = JSON.stringify(board);
        if (!('give' in move)) assert.ok(kind.say(board, kind.after(board, move) && move));
        assert.equal(JSON.stringify(board), before, 'after() changed the board it was given');
        assert.equal(isRefusal(puzzle.act(board, move, ctx, 0)), false);
        assert.ok(board.best >= best);
        best = board.best;
        if (n % 7 === 0) assert.deepEqual(sorted(cardsIn(board)), sorted(board.pack));
      }
    }
  });

  test(`${name}: what lies face down is not told`, () => {
    const { board } = make(5);
    const seen: any = hide(kind, board);
    const closed = cardsIn(seen).filter((card) => card < 0);
    const { stock, waste, cells, cards, columns, home } = seen;
    const told = JSON.stringify({ stock, waste, cells, cards, columns, home, pack: seen.pack });
    for (const id of closed) {
      assert.equal(seen.pack[~id], -1);
      assert.ok(!new RegExp(`[\\[,]${board.pack[~id]}[\\],]`).test(told), 'a card face down is in the view');
    }
    assert.ok(closed.length >= board.stock.length);
  });

  test(`${name}: what the search finds can be played`, () => {
    let far = 0;
    for (let n = 0; n < 6; n++) {
      let board = kind.lay(how, numbered(how, n));
      const from = kind.gain(board);
      const { path, won } = solve(kind, board, 2500);
      for (const step of path) {
        assert.ok(kind.steps(board).some((one) => one.from === step.from && one.to === step.to && one.n === step.n), JSON.stringify(step));
        board = kind.after(board, step);
      }
      assert.equal(kind.won(board), won);
      if (kind.gain(board) > from) far++;
    }
    assert.ok(far >= 4, `nothing comes of it in ${6 - far} of 6 deals`);
  });

  test(`${name}: the computer player goes on to an end`, () => {
    const { rng, ctx, board } = make(7);
    let slowest = 0;
    for (let n = 0; !puzzle.state(board); n++) {
      assert.ok(n < 3000);
      const moves = puzzle.actions(board)!;
      const from = process.cpuUsage().user;
      const move = puzzle.next(puzzle.view(board, false), { seat: 0, level: n % 9 === 0 ? 3 : 2, options: {}, moves, rng } as never)!;
      slowest = Math.max(slowest, (process.cpuUsage().user - from) / 1000);
      assert.ok(moves.some((one) => JSON.stringify(one) === JSON.stringify(move)), JSON.stringify(move));
      puzzle.act(board, move, ctx, 0);
    }
    assert.ok(slowest < 400, `it thought for ${Math.round(slowest)} ms`);
  });
}

test('no name of a place means two things', () => {
  for (const how of Object.values(BUILDS)) assert.ok(how.columns.length < 100 && how.cells < 100 && how.decks * 4 < 100);
  assert.ok(isHome(200) && !isHome(300));
});
