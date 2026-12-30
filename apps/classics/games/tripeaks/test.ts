import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, defaults, HEARTS, isJoker, KING, rngOver, seeded, SPADES, type Card, type Values } from '../../kit/rules/index.ts';
import { free, type Board } from '../../kit/engines/patience/clearing.ts';
import { STOCK, WASTE, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const board = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...(defaults(rules.options) as Options), ...options }, rngOver(seeded(seed, 1, 1, 1)));
const DRAW: Step = { from: STOCK, to: WASTE, n: 1 };
const play = (from: number): Step => ({ from, to: WASTE, n: 1 });
const h = (n: number) => cardOf(HEARTS, n - 1), s = (n: number) => cardOf(SPADES, n - 1);
const JOKER = 52;

/** A table on which only these places still hold a card, and everyone knows which. */
function left(options: Partial<Options>, cards: Record<number, Card>, on: Card, stock: Card[] = [], seats = 1): Trial<any, any> {
  const at = start(game, options, { seats });
  const one = at.state.boards[0] as Board;
  Object.assign(one, { cards: one.cards.map((_, place) => cards[place] ?? null), waste: [on], stock });
  return at;
}
const last = (at: Trial<any, any>) => at.state.boards[0] as Board;

testGame(game, import.meta.url, { longest: 240, beats: null });

test('the deal: 18 cards face down under a row of ten, one on the waste, 23 in the stock', () => {
  const on = board();
  assert.deepEqual([on.cards.length, on.waste.length, on.stock.length], [28, 1, 23]);
  assert.equal(on.how.places.filter(({ closed }) => closed).length, 18);
  assert.deepEqual(on.cards.flatMap((_, place) => (free(on, place) ? [place] : [])), [18, 19, 20, 21, 22, 23, 24, 25, 26, 27]);
  // Every card of the row of nine lies under two, and so do the two that hold up a top.
  assert.ok(on.how.places.slice(0, 18).every(({ by }) => by.length === 2));
});

test('the layouts: how many cards, tops, free at the start, and in the stock', () => {
  const facts = (['peaks', 'great', 'towers', 'garden', 'hills'] as const).map((layout) => {
    const on = board({ layout });
    const { places } = on.how;
    return [places.length, places.filter((one, n) => one.by.length && !places.some(({ by }) => by.includes(n))).length, places.filter((_, n) => free(on, n)).length, on.stock.length, new Set(on.pack).size];
  });
  assert.deepEqual(facts, [[28, 3, 10, 23, 52], [23, 1, 8, 28, 52], [23, 2, 7, 28, 52], [28, 7, 7, 23, 52], [16, 3, 7, 16, 33]]);
  assert.ok(board({ layout: 'garden' }).how.places.every(({ closed }) => !closed));
});

test('one up or one down, whatever the suit, and only when nothing lies on it', () => {
  const at = left({}, { 9: h(5), 18: s(7), 19: h(9), 20: h(2) }, s(6));
  at.refused(play(9));
  at.refused(play(19));
  at.refused(play(3));
  at.play(play(18));
  at.refused(play(9));
  assert.equal(last(at).waste.at(-1), s(7));
});

test('ace and king join, unless they do not', () => {
  for (const wrap of [true, false]) {
    for (const [card, on] of [[KING + 1, 1], [1, KING + 1]] as const) {
      const at = left({ wrap }, { 18: h(card), 19: h(6) }, s(on), [s(4)]);
      if (wrap) at.play(play(18));
      else at.refused(play(18));
    }
  }
});

test('a joker goes on any card, and any card goes on a joker', () => {
  assert.equal(board({ jokers: 2 }).pack.filter(isJoker).length, 2);
  assert.equal(board({ jokers: 1 }).stock.length, 24);
  const at = left({ jokers: 2, wrap: false }, { 18: JOKER, 19: h(9), 20: h(3) }, s(KING + 1));
  at.refused(play(19));
  at.play(play(18));
  at.play(play(19));
  at.refused(play(20));
});

test('the jokers asked for are always dealt, also where part of the pack stays in the box', () => {
  for (const jokers of [1, 2] as const) {
    for (let seed = 1; seed <= 40; seed++) {
      const on = board({ layout: 'hills', jokers }, seed);
      assert.deepEqual([[...on.cards, ...on.stock, ...on.waste].filter((card) => isJoker(card!)).length, on.pack.length], [jokers, 33], `seed ${seed}`);
    }
  }
});

test('a streak: each card is worth one more, until a draw', () => {
  const at = left({}, { 18: h(7), 19: h(8), 20: s(7), 21: h(3), 22: h(9) }, s(6), [s(2)]);
  for (const from of [18, 19, 20]) at.play(play(from));
  assert.deepEqual([last(at).streak, last(at).points], [3, 6]);
  at.play(DRAW);
  assert.deepEqual([last(at).streak, last(at).points], [0, 6]);
  at.play(play(21));
  assert.deepEqual([last(at).streak, last(at).points], [1, 7]);
});

test('a top brings 15 points, the last one 30, and then it is won', () => {
  const at = left({}, { 0: h(7), 1: h(8) }, s(6));
  at.play(play(0));
  assert.equal(last(at).points, 1 + 15);
  at.play(play(1));
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved', scores: [1 + 15 + 2 + 30] });
});

test('a draw can cost five points, below nothing too', () => {
  const free_ = left({}, { 18: h(9) }, s(6), [s(2), s(3)]);
  free_.play(DRAW);
  assert.equal(last(free_).points, 0);
  const at = left({ cost: 5 }, { 18: h(9) }, s(6), [s(2), s(3)]);
  at.play(DRAW);
  at.play(DRAW);
  assert.equal(last(at).points, -10);
});

test('nothing fits and the stock is empty: finish, with the points so far', () => {
  const at = left({}, { 18: h(7), 19: h(2) }, s(6), [s(10)]);
  at.refused({ give: true });
  at.play(play(18));
  at.refused({ give: true });
  at.play(DRAW);
  at.refused(DRAW);
  assert.deepEqual(at.moves(), [{ give: true }]);
  assert.equal(at.over, null, 'a card can still be taken back');
  at.play({ give: true });
  assert.deepEqual(at.over, { winners: [], reason: 'No moves left', scores: [1] });
});

test('a race: everyone plays to their end, and the most points win', () => {
  const at = start(game, { layout: 'hills' }, { seats: 3, seed: 4 });
  assert.equal(new Set(at.state.boards.map((one) => JSON.stringify((one as Board).pack))).size, 1);
  while (!at.over) {
    const seat = at.turn[0]!;
    at.play(game.bot(at.view(seat), { seat, level: (seat + 1) as 1 | 2 | 3, options: at.options as never, moves: at.moves(seat), rng: at.ctx().rng })!, seat);
  }
  const points = at.state.boards.map((one) => (one as Board).points);
  assert.deepEqual(at.over.scores, points);
  assert.deepEqual(at.over.winners, points.flatMap((one, n) => (one === Math.max(...points) ? [n] : [])));
});

test('together: one board, everyone may play, and all of them win', () => {
  const at = left({ way: 'together' } as never, { 18: h(7), 19: h(8) }, s(6), [], 2);
  assert.deepEqual([at.state.boards.length, at.turn], [1, [0, 1]]);
  at.play(play(18), 1);
  at.play(play(19), 0);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Solved', scores: [3, 3] });
  assert.ok(game.play(at.state, 0, DRAW, at.ctx()), 'nothing more once it is over');
});

test('the better computer player scores more', () => {
  const total = [0, 0, 0];
  for (let seed = 0; seed < (FULL ? 60 : 25); seed++) {
    for (const level of [1, 2, 3] as const) {
      const at = start(game, {}, { seats: 1, seed });
      while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      total[level - 1]! += at.over.scores![0]!;
    }
  }
  assert.ok(total[0]! < total[1]! && total[1]! < total[2]!, total.join(' '));
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  for (const layout of ['peaks', 'great', 'towers', 'garden', 'hills'] as const) {
    for (const jokers of [0, 1, 2] as const) {
      for (const wrap of FULL ? [true, false] : [false]) {
        const at = start(game, { layout, jokers, wrap, winnable: true }, { seats: 1, seed: 3 + jokers });
        const said = solve(rules.kind, last(at), 60_000);
        assert.ok(said.won, `${layout}, ${jokers} jokers`);
        for (const step of said.path) at.play(step);
        assert.deepEqual(at.over?.winners, [0]);
      }
    }
  }
});

test('the puzzle of the day: a deal that can be won, and no move taken back', () => {
  const table = new TestTable(game);
  assert.deepEqual(table.send(1, 'open', { day: '2026-01-01', options: game.daily!.options }), { ok: true });
  assert.equal(table.view(1).options.winnable, true);
  assert.ok(table.send(1, 'move', { move: DRAW }).ok);
  assert.equal(table.send(1, 'undo').ok, false);
});
