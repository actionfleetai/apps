import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, defaults, HEARTS, KING, rank, rngOver, seeded, SPADES, type Result, type Values } from '../../kit/rules/index.ts';
import { HOME, STOCK, WASTE, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const board = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));

// Whoever plays at random goes round and round before it ends: longer games, so fewer of them.
testGame(game, import.meta.url, { longest: 9000, games: FULL ? 8 : 4 });

test('the deal: 28 cards in seven columns, one open on each, 24 in the stock', () => {
  const on = board();
  assert.deepEqual(on.columns.map((column) => column.length), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(on.closed, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(on.stock.length, 24);
  assert.equal(new Set(on.pack).size, 52);
});

test('the layouts: Yukon deals every card, Double has two packs', () => {
  const yukon = board({ layout: 'yukon' });
  assert.deepEqual(yukon.columns.map((column) => column.length), [1, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual([yukon.stock.length, ...yukon.columns.map((column, c) => column.length - yukon.closed[c]!)], [0, 1, 5, 5, 5, 5, 5, 5]);
  const double = board({ layout: 'double' });
  assert.deepEqual([double.columns.length, double.home.length, double.stock.length], [9, 8, 59]);
  assert.ok(board({ open: true }).closed.every((n) => n === 0));
});

test('empty columns are for kings, unless any card may go there', () => {
  for (const empty of ['king', 'any'] as const) {
    const on = board({ empty });
    // The first column goes: its card is put with the stock.
    on.stock = [...on.stock, ...on.columns[0]!];
    on.columns[0] = [];
    const into = rules.kind.steps(on).filter((step) => step.to === 0 && step.from < 100).map((step) => rank(on.columns[step.from]!.at(-step.n)!));
    if (empty === 'king') assert.ok(into.every((one) => one === KING));
    else assert.equal(into.length, 6);
  }
});

test('three at a time: once, or three times through, and then no more', () => {
  for (const passes of [1, 3] as const) {
    const at = start(game, { draw: 3, passes }, { seats: 1 });
    let over = 0;
    for (let n = 0; n < 60; n++) {
      const draw = (at.moves() as Step[]).find((step) => step.from === STOCK || step.to === STOCK);
      if (!draw) break;
      if (draw.to === STOCK) over++;
      else assert.equal(draw.n, 3);
      at.play(draw);
    }
    assert.equal(over, passes - 1);
    assert.equal(at.state.boards[0]!.waste.length, 24);
  }
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  const ways: Partial<Options>[] = [{}, { draw: 3 }, { layout: 'yukon' }, { layout: 'double' }, { draw: 1, passes: 1 }, { draw: 3, passes: 3 }];
  for (const some of ways) {
    for (let seed = 1; seed <= (FULL ? 12 : 2); seed++) {
      const options = { ...some, winnable: true };
      const at = start(game, options, { seats: 1, seed });
      const said = solve(rules.kind, at.state.boards[0]!, 60_000);
      assert.ok(said.won, `${JSON.stringify(some)}, seed ${seed}`);
      for (const step of said.path) if (!at.over) at.play(step);
      assert.deepEqual(at.over?.winners, [0]);
      assert.deepEqual(at.over?.scores, [some.layout === 'double' ? 104 : 52]);
    }
  }
});

test('a table for one: take back without limit, a hint, and nothing told of closed cards', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1 }).ok);
  const first = JSON.stringify(table.view(1).game);
  const { board: seen } = table.view(1).game as { board: ReturnType<typeof board> };
  assert.equal(seen.pack.filter((card) => card < 0).length, 45, 'only the seven open cards are known');
  let made = 0;
  for (; made < 40; made++) {
    const view = table.view(1);
    const hint = game.bot(view.game as never, { seat: 0, level: 3, options: view.options as never, moves: view.moves as never, rng: rngOver(seeded(1, 2, 3, 4)) });
    if (!hint || !table.send(1, 'move', { move: hint }).ok) break;
  }
  assert.ok(made > 20);
  for (; made; made--) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), first);
});

test('the waste is not turned over while there is a stock', () => {
  const at = start(game, {}, { seats: 1 });
  at.play({ from: STOCK, to: WASTE, n: 1 });
  at.refused({ from: WASTE, to: STOCK, n: 1 });
  at.refused({ from: STOCK, to: WASTE, n: 2 });
  at.refused({ give: true });
});

test('a hint for Thoughtful: it looks through the stock first, and then knows the way', () => {
  const options = { ...usual, draw: 3, open: true, winnable: true };
  const at = start(game, options, { seats: 1, seed: 2 });
  const rng = rngOver(seeded(1, 1, 1, 1));
  for (let n = 0; n < 300 && !at.over; n++) {
    const step = game.bot(game.view!(at.state, 0) as never, { seat: 0, level: 3, options, moves: at.moves() as never, rng });
    if (n < 8) assert.deepEqual(step, { from: STOCK, to: WASTE, n: 3 });
    at.play(step!);
  }
  assert.deepEqual(at.over?.winners, [0]);
});

test('Yukon: a card moves with all that lies on it, in order or not', () => {
  const on = board({ layout: 'yukon' });
  // A black six under a loose card, and a red seven to take both.
  const [six, seven, loose] = [cardOf(SPADES, 5), cardOf(HEARTS, 6), cardOf(SPADES, 11)];
  on.columns = [[six, loose], [seven], [], [], [], [], []];
  on.closed = on.closed.map(() => 0);
  assert.ok(rules.kind.steps(on).some((step) => step.from === 0 && step.to === 1 && step.n === 2));
  const klondike = { ...on, how: board().how };
  assert.ok(!rules.kind.steps(klondike).some((step) => step.from === 0 && step.to === 1));
});

test('a card comes back from home if the option allows it, and never without', () => {
  for (const back of [true, false]) {
    const on = board({ back });
    on.home[HEARTS] = [0, 1, 2].map((rank) => cardOf(HEARTS, rank));
    on.columns = [[cardOf(SPADES, 3)], [], [], [], [], [], []];
    on.closed = on.closed.map(() => 0);
    assert.equal(rules.kind.steps(on).some((step) => step.from === HOME + HEARTS && step.to === 0), back);
  }
});

test('with every card open the rest goes home by itself, unless that is left to the player', () => {
  for (const auto of ['end', 'off'] as const) {
    const on = board({ auto });
    // Each suit is home up to the ten; the queens lie on the kings, and one jack is still in the way.
    on.home = [0, 1, 2, 3].map((suit) => Array.from({ length: 10 }, (_, rank) => cardOf(suit, rank)));
    on.columns = [0, 1, 2, 3].map((suit) => [cardOf(suit, KING), cardOf(3 - suit, 11), cardOf(suit, 10)]).concat([[], [], []]);
    [on.closed, on.stock] = [on.closed.map(() => 0), []];
    const done = rules.kind.finish!(on, () => {});
    assert.equal(rules.kind.won(done), auto === 'end');
  }
});

test('stuck: whether it is told says nothing of a card that is still face down', () => {
  // One card was taken back from home, so to turn a card up is no more than was reached before.
  const told = [cardOf(SPADES, KING), cardOf(SPADES, 0)].map((closed) => {
    const at = start(game, { passes: 1 }, { seats: 1 });
    const on = at.state.boards[0]!;
    on.columns = [[closed, cardOf(SPADES, 4)], [cardOf(HEARTS, 5)], [], [], [], [], []];
    Object.assign(on, { closed: [1, 0, 0, 0, 0, 0, 0], stock: [], waste: [] });
    on.best = rules.kind.gain(on) + 1;
    return (at.moves() as object[]).some((move) => 'give' in move);
  });
  assert.deepEqual(told, [false, false], 'there is a card to turn up');
});

test('when safe: three at a time, the waste is left to the player, for a card less changes what comes up next', () => {
  for (const draw of [1, 3] as const) {
    const on = board({ draw, auto: 'safe' });
    const ace = cardOf(SPADES, 0);
    on.columns = on.columns.map((column) => column.map(() => cardOf(HEARTS, 6)));
    on.stock = [cardOf(HEARTS, 8), cardOf(HEARTS, 9), cardOf(HEARTS, 10), ace, cardOf(HEARTS, 11), cardOf(HEARTS, 12)].slice(0, 3 + draw);
    const drawn = rules.kind.after(on, { from: STOCK, to: WASTE, n: draw });
    assert.equal(drawn.home[SPADES]!.length, draw === 1 ? 1 : 0);
    // Nothing comes up any more once the stock is through for the last time.
    const last = rules.kind.after({ ...on, stock: on.stock.slice(3), how: { ...on.how, passes: 1 } }, { from: STOCK, to: WASTE, n: draw });
    assert.equal(last.home[SPADES]!.length, 1);
  }
});

test('when safe: a card that would go straight home again does not come back', () => {
  const on = board({ auto: 'safe' });
  on.home = [2, 2, 2, 2].map((count, suit) => Array.from({ length: count }, (_, rank) => cardOf(suit, rank)));
  on.columns = [[cardOf(SPADES, 2)], [], [], [], [], [], []];
  on.closed = on.closed.map(() => 0);
  assert.ok(!rules.kind.steps(on).some((step) => step.from === HOME + HEARTS));
  on.how = { ...on.how, auto: 'end' };
  assert.ok(rules.kind.steps(on).some((step) => step.from === HOME + HEARTS));
});

test('stuck: it is told, and the player may still take back or give up', () => {
  const at = start(game, { passes: 1 }, { seats: 1 });
  const on = at.state.boards[0]!;
  on.columns = [[cardOf(SPADES, 4)], [cardOf(SPADES, 6)], [], [], [], [], []];
  Object.assign(on, { closed: on.closed.map(() => 0), stock: [], waste: [], best: rules.kind.gain({ ...on, stock: [], waste: [], closed: on.closed.map(() => 0) }) });
  assert.ok(!at.over, 'nobody is told it is lost');
  assert.ok((at.moves() as object[]).some((move) => 'give' in move));
  at.play({ give: true });
  const { winners, reason } = at.over as unknown as Result;
  assert.deepEqual([winners, reason], [[], 'No moves left']);
});
