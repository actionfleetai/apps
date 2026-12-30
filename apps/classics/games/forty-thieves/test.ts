import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACE, cardOf, CLUBS, defaults, HEARTS, KING, rank, rngOver, seeded, SPADES, suit, type Card, type Values } from '../../kit/rules/index.ts';
import type { Board } from '../../kit/engines/patience/building.ts';
import { HOME, STOCK, WASTE, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { knownFor } from './deals.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const board = (options: Partial<Options> = {}, seed = 1): Board => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));
const steps = (on: Board): Step[] => rules.kind.steps(on);
const lengths = (on: Board): number[] => on.columns.map((column) => column.length);
/** The board with other cards in its first columns, and nothing in the rest, the stock and the waste. */
const lay = (on: Board, ...columns: Card[][]): Board => ({ ...on, columns: on.columns.map((_, c) => columns[c] ?? []), closed: on.closed.map(() => 0), stock: [], waste: [] });
const has = (on: Board, from: number, to: number, n = 1): boolean => steps(on).some((step) => step.from === from && step.to === to && step.n === n);

testGame(game, import.meta.url, { longest: 9000, games: FULL ? 12 : 4 });

test('the deal: ten columns of four open cards, 64 in the stock, two whole packs', () => {
  const on = board();
  assert.deepEqual(lengths(on), Array(10).fill(4));
  assert.ok(on.closed.every((n) => n === 0));
  assert.equal(on.stock.length, 64);
  assert.equal(on.home.length, 8);
  assert.equal(new Set(on.pack).size, 104);
  for (let kind = 0; kind < 52; kind++) assert.equal(on.pack.filter((card) => (card & 63) === kind).length, 2);
});

test('build down in one suit, and only there; any card goes into an empty column', () => {
  const on = lay(board(), [cardOf(HEARTS, 6)], [cardOf(HEARTS, 5)], [cardOf(SPADES, 5)], [cardOf(HEARTS, 7)], [cardOf(HEARTS, 4, 1), cardOf(CLUBS, 9)]);
  assert.ok(has(on, 1, 0), 'the six on the seven');
  assert.ok(!has(on, 2, 0), 'not in another suit');
  assert.ok(!has(on, 0, 1), 'not up');
  assert.ok(!has(on, 3, 1), 'not two apart');
  assert.ok(has(on, 4, 5), 'a ten into an empty column');
  const king = lay(board(), [cardOf(HEARTS, KING)], [cardOf(HEARTS, ACE)]);
  assert.ok(!has(king, 0, 1), 'a king goes on nothing');
});

test('with Red and black, colours take turns', () => {
  const on = lay(board({ build: 'colours' }), [cardOf(HEARTS, 6)], [cardOf(SPADES, 5)], [cardOf(HEARTS, 5)]);
  assert.ok(has(on, 1, 0));
  assert.ok(!has(on, 2, 0));
});

test('one card at a time, or in Josephine as many as lie in order', () => {
  const run = [cardOf(HEARTS, 9), cardOf(SPADES, 5), cardOf(SPADES, 4), cardOf(SPADES, 3)];
  for (const move of ['one', 'run'] as const) {
    const on = lay(board({ move }), run, [cardOf(SPADES, 6)]);
    assert.equal(has(on, 0, 1, 3), move === 'run');
    assert.equal(has(on, 0, 2, 2), move === 'run', 'part of a run, into an empty column');
    assert.ok(!has(on, 0, 2, 4), 'the red card is not of the run');
    assert.ok(has(on, 0, 2, 1));
  }
});

test('foundations go up in suit from the ace, two for each suit, and keep what they have', () => {
  const on = lay(board({ auto: 'off' }), [cardOf(HEARTS, 1), cardOf(HEARTS, ACE)], [cardOf(HEARTS, ACE, 1)], [cardOf(SPADES, 1)]);
  assert.ok(has(on, 0, HOME + 2) && has(on, 1, HOME + 2));
  assert.ok(!steps(on).some((step) => step.from === 2 && step.to >= HOME && step.to < WASTE), 'no two before its ace');
  const one = rules.kind.after(on, { from: 0, to: HOME + 2, n: 1 });
  assert.ok(has(one, 0, HOME + 2), 'the two on its ace');
  assert.ok(has(one, 1, HOME + 6), 'the other ace on the other foundation');
  assert.ok(!steps(one).some((step) => step.from >= HOME && step.from < WASTE), 'nothing comes back');
});

test('the stock is gone through once, or twice, one card at a time', () => {
  for (const passes of [1, 2]) {
    const at = start(game, { passes }, { seats: 1 });
    let drawn = 0, over = 0;
    for (;;) {
      const draw = (at.moves() as Step[]).find((step) => step.from === STOCK || step.to === STOCK);
      if (!draw) break;
      if (draw.to === STOCK) over++;
      else {
        assert.equal(draw.n, 1);
        drawn++;
      }
      at.play(draw);
    }
    assert.equal(over, passes - 1);
    // Cards that go home by themselves from the waste are not drawn a second time.
    assert.ok(passes === 1 ? drawn === 64 : drawn > 64 && drawn <= 128);
    at.refused({ from: WASTE, to: STOCK, n: at.state.boards[0]!.waste.length });
  }
});

test('Limited and Lucas: columns of three', () => {
  const limited = board({ columns: 12 });
  assert.deepEqual([lengths(limited), limited.stock.length], [Array(12).fill(3), 68]);
  const lucas = board({ columns: 13, aces: true });
  assert.deepEqual([lengths(lucas), lucas.stock.length], [Array(13).fill(3), 57]);
});

test('aces at home: each on its own foundation, the columns full, no card lost', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const on = board({ aces: true }, seed);
    assert.ok(on.home.every((pile, n) => pile.length === 1 && rank(pile[0]!) === ACE && suit(pile[0]!) === n % 4));
    assert.deepEqual([lengths(on), on.stock.length], [Array(10).fill(4), 56]);
    assert.equal(new Set([...on.stock, ...on.columns.flat(), ...on.home.flat()]).size, 104);
  }
  assert.equal(start(game, { aces: true }, { seats: 1 }).view(0).progress[0]!.done, 8, 'they count');
});

test('Rank and File: the last card of each column is open, and the next turns up when it goes', () => {
  const on = board({ build: 'colours', move: 'run', closed: true });
  assert.deepEqual(on.closed, Array(10).fill(3));
  assert.deepEqual(board({ columns: 12, closed: true }).closed, Array(12).fill(2));
  const clear: Board = { ...on, columns: on.columns.map((column, c) => (c === 9 ? [] : column)), closed: on.closed.map((n, c) => (c === 9 ? 0 : n)) };
  const next = rules.kind.after(clear, { from: 0, to: 9, n: 1 });
  assert.deepEqual([next.closed[0], next.columns[0]!.length], [2, 3]);
  const seen = start(game, { closed: true }, { seats: 1 }).view(0) as { board: Board };
  assert.equal(seen.board.pack.filter((card) => card >= 0).length, 10, 'nobody is told what lies closed');
});

test('it is won when the last card is home, with 104 for a score', () => {
  const at = start(game, {}, { seats: 1 });
  const on = at.state.boards[0]!;
  const full = [0, 1, 2, 3, 0, 1, 2, 3].map((kind, n) => Array.from({ length: 13 }, (_, k) => cardOf(kind, k, n >> 2)));
  const last = full[7]!.pop()!;
  Object.assign(on, lay(on, [last]), { home: full });
  assert.equal(at.over, null);
  at.play({ from: 0, to: HOME + 7, n: 1 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved', scores: [104] });
});

test('stuck: it can be given up then, not before, and the score is what is home', () => {
  const at = start(game, {}, { seats: 1 });
  at.refused({ give: true });
  const on = at.state.boards[0]!;
  // One pack is home but for its kings and queens, which lie the wrong way round.
  const home = [0, 1, 2, 3].map((kind) => Array.from({ length: 11 }, (_, k) => cardOf(kind, k)));
  const wrong = [0, 1, 2, 3].map((kind) => [cardOf(kind, KING), cardOf(kind, 9, 1)]);
  Object.assign(on, lay(on, ...wrong, ...wrong.map((_, k) => [cardOf(k, KING, 1)]), [cardOf(0, 7, 1)], [cardOf(1, 7, 1)]), { home: [...home, [], [], [], []], best: 104 * 3 });
  assert.ok(!(at.moves() as Step[]).some((step) => 'from' in step), 'no card can move');
  at.play({ give: true });
  assert.deepEqual(at.over, { winners: [], reason: 'No moves left', scores: [44] });
});

test('a race on one deal: whoever brings the most home wins, or whoever is first to finish', () => {
  const at = start(game, {}, { seats: 2 });
  const [one, two] = at.state.boards as [Board, Board];
  assert.deepEqual(one.pack, two.pack);
  one.home[0] = [cardOf(CLUBS, ACE)];
  at.state.out = [0, 1];
  assert.deepEqual([at.over?.winners, at.over?.scores], [[0], [1, 0]]);
  at.state.out = [0];
  at.state.done = [1];
  assert.deepEqual([at.over?.winners, at.over?.reason], [[1], 'Every card is home']);
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  // With looser rules there are more ways to go wrong than a search has time for: the way of the strict ones is still open.
  const ways: Partial<Options>[] = [
    {}, { move: 'run' }, { passes: 2 }, { aces: true }, { columns: 12 }, { columns: 13, aces: true }, { build: 'colours' }, { build: 'colours', aces: true, move: 'run' }, { build: 'colours', move: 'run', closed: true },
  ];
  for (const some of ways) {
    for (let seed = 1; seed <= (FULL ? 8 : 1); seed++) {
      const at = start(game, { ...some, winnable: true }, { seats: 1, seed });
      const strict = start(game, { ...some, passes: 1, move: some.closed ? 'run' : 'one', winnable: true }, { seats: 1, seed }).state.boards[0]!;
      assert.deepEqual(at.state.boards[0]!.pack, strict.pack);
      const said = solve(rules.kind, strict, 200_000);
      assert.ok(said.won, `${JSON.stringify(some)}, seed ${seed}`);
      for (const step of said.path) if (!at.over) at.play(step);
      assert.deepEqual([at.over?.winners, at.over?.scores], [[0], [104]]);
    }
  }
  assert.match(game.check!({ ...defaults(game.options), closed: true, winnable: true })!, /Can be won/);
});

test('the puzzle of the day has deals enough not to come round every month', () => {
  const bits = [...knownFor(usual)!].reduce((sum, four) => sum + [...parseInt(four, 16).toString(2)].filter((bit) => bit === '1').length, 0);
  assert.ok(bits >= 100, `${bits} deals, each in eight arrangements of the suits`);
});

test('the better the level, the more cards home', () => {
  const home = (level: number) => {
    let sum = 0;
    for (let seed = 1; seed <= (FULL ? 6 : 3); seed++) {
      const at = start(game, { move: 'run' }, { seats: 1, seed });
      for (let n = 0; n < 400 && !at.over; n++) at.play(game.bot(at.view(0) as never, { seat: 0, level: level as 1, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
      sum += at.view(0).progress[0]!.done;
    }
    return sum;
  };
  const [easy, hard] = [home(1), home(3)];
  assert.ok(hard > easy, `${hard} against ${easy}`);
});

test('a table for one: take back to the first card, and nothing told of the stock', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1 }).ok);
  const first = JSON.stringify(table.view(1).game);
  const { board: seen } = table.view(1).game as { board: Board };
  assert.equal(seen.pack.filter((card) => card < 0).length, 64);
  let made = 0;
  while (made < 40 && table.view(1).phase === 'play' && table.send(1, 'move', { move: table.view(1).moves![0] }).ok) made++;
  assert.ok(made > 20);
  for (; made; made--) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), first);
});
