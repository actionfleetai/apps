import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, defaults, KING, rngOver, seeded, type Card, type Value, type Values } from '../../kit/rules/index.ts';
import type { Board } from '../../kit/engines/patience/building.ts';
import { HOME, STOCK, WASTE, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const RUSSIAN = { build: 'suit' }, ALASKA = { build: 'suit', both: true }, AUSTRALIAN = { layout: 'stock', build: 'suit' }, SCORPION = { layout: 'scorpion', build: 'suit' };
const dealt = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));

/** "7h" is the seven of hearts, "0" is ten. */
const cards = (names: string): Card[] => (names ? names.split(' ').map((name) => cardOf('cdhs'.indexOf(name[1]!), 'A234567890JQK'.indexOf(name[0]!))) : []);
/** A table for one with these columns. The foundations have so many of clubs, diamonds, hearts and spades. */
function laid(options: Record<string, Value>, columns: string[], { home = [0, 0, 0, 0], ...more }: { home?: number[] } & Partial<Omit<Board, 'home'>> = {}) {
  const at = start(game, options, { seats: 1 });
  Object.assign(at.state.boards[0]!, {
    columns: columns.map(cards), closed: columns.map(() => 0), stock: [], home: home.map((count, suit) => Array.from({ length: count }, (_, rank) => cardOf(suit, rank))), best: 0, been: [], ...more,
  });
  return at;
}
const step = (from: number, to: number, n = 1): Step => ({ from, to, n });
type At = ReturnType<typeof laid>;
const can = (at: At, ...one: Parameters<typeof step>) => (at.moves() as Step[]).some((move) => JSON.stringify(move) === JSON.stringify(step(...one)));
const columnsOf = (at: At) => (at.state.boards[0] as Board).columns;

// Whoever plays at random goes round and round before it ends: longer games, so fewer of them.
testGame(game, import.meta.url, { longest: 9000, games: FULL ? 8 : 4, skip: { open: 'nothing is hidden in it, and the test of what is hidden wants something to be' } });

test('Open: nothing is hidden, and it goes on to an end, at random and by the computer player', () => {
  const at = start(game, { open: true, winnable: true }, { seats: 1 });
  assert.ok(!JSON.stringify(at.view(0)).includes('-'));
  const luck = rngOver(seeded(2, 2, 2, 2));
  for (let n = 0; !at.over; n++) {
    assert.ok(n < 9000, 'it goes on for ever');
    at.play(luck.pick(at.moves()));
  }
  const played = start(game, { open: true, winnable: true }, { seats: 1, seed: 4 });
  for (let n = 0; n < 400 && !played.over; n++) played.play(game.bot(played.view(0) as never, { seat: 0, level: 3, options: played.options as never, moves: played.moves(), rng: played.ctx().rng })!);
  assert.deepEqual(played.over?.winners, [0], 'whoever follows the hints wins');
});

test('the deal: all 52 cards, one open in the first column and five in each other', () => {
  const on = dealt();
  assert.deepEqual(on.columns.map((column) => column.length), [1, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(on.closed, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual([on.stock.length, new Set(on.columns.flat()).size, on.home.length], [0, 52, 4]);
  assert.ok(dealt({ open: true }).closed.every((n) => n === 0));
});

test('the other deals: four open cards to a column and 24 to draw, or seven to a column and three to come', () => {
  const stock = dealt(AUSTRALIAN as Partial<Options>), scorpion = dealt(SCORPION as Partial<Options>);
  assert.deepEqual([stock.columns.map((column) => column.length), stock.closed.some(Boolean), stock.stock.length], [Array(7).fill(4), false, 24]);
  assert.deepEqual([scorpion.columns.map((column) => column.length), scorpion.closed, scorpion.stock.length], [Array(7).fill(7), [3, 3, 3, 3, 0, 0, 0], 3]);
});

test('any open card moves with all that lies on it, in order or not', () => {
  const at = laid({}, ['Kd 8h 2c Qs', '9s', '9d'], { closed: [1, 0, 0] });
  assert.ok(can(at, 0, 1, 3));
  assert.ok(!can(at, 0, 2, 3), 'not red on red');
  at.refused(step(0, 1, 4));
  at.refused(step(0, 1, 2));
  at.play(step(0, 1, 3));
  assert.deepEqual(columnsOf(at), [cards('Kd'), cards('9s 8h 2c Qs'), cards('9d')]);
  assert.equal(at.state.boards[0]!.closed[0], 0, 'the card under it is turned up');
});

test('a card face down does not move, and nobody is told what it is', () => {
  const at = laid({}, ['8h Qs', '9s'], { closed: [1, 0] });
  at.refused(step(0, 1, 2));
  const seen = (at.view(0) as { board: Board }).board;
  assert.ok(seen.columns[0]![0]! < 0);
});

test('Russian: only on the next of its own suit', () => {
  const at = laid(RUSSIAN, ['7h Kc', '8h', '8s', '8d']);
  assert.deepEqual([1, 2, 3].map((to) => can(at, 0, to, 2)), [true, false, false]);
  assert.ok(!can(at, 1, 0), 'and only downwards');
});

test('Alaska: up or down in its suit, and not round from king to ace', () => {
  const at = laid(ALASKA, ['6h', '7h', '5h', '5d', 'Ks', 'As']);
  assert.ok(can(at, 0, 1) && can(at, 0, 2) && can(at, 1, 0) && can(at, 2, 0));
  assert.ok(!can(at, 0, 3) && !can(at, 1, 2), 'neither another suit nor two apart');
  assert.ok(!can(at, 5, 4) && !can(at, 4, 5));
});

test('Australian: the top of the waste plays, and the stock is gone through once', () => {
  const at = laid(AUSTRALIAN, ['8h', '0c'], { stock: cards('2c 7h') });
  at.refused(step(WASTE, STOCK, 1));
  at.play(step(STOCK, WASTE));
  at.play(step(WASTE, 0));
  assert.deepEqual(columnsOf(at)[0], cards('8h 7h'));
  at.play(step(STOCK, WASTE));
  at.refused(step(WASTE, STOCK, 1));
  const twice = laid({ ...AUSTRALIAN, passes: 2 }, ['8h', '0c'], { waste: cards('2c') });
  twice.play(step(WASTE, STOCK, 1));
  twice.play(step(STOCK, WASTE));
  twice.refused(step(WASTE, STOCK, 1));
});

test('empty columns are for kings and all that lies on them, unless any card may go there', () => {
  const at = laid({}, ['3c Kd 2s', '9h Jc', '']);
  assert.ok(can(at, 0, 2, 2) && !can(at, 1, 2) && !can(at, 1, 2, 2));
  assert.ok(can(laid({ empty: 'any' }, ['3c Kd 2s', '9h Jc', '']), 1, 2));
  assert.ok(!can(laid({}, ['Kd 2s', '']), 0, 1, 2), 'a king already at the top has nowhere better to be');
});

test('home from the ace up, one card at a time, and back again if that is allowed', () => {
  const at = laid({}, ['Kc 2h', 'Ah', '3s'], {});
  at.refused(step(0, HOME + 2));
  at.play(step(1, HOME + 2));
  at.play(step(0, HOME + 2));
  assert.equal(at.state.boards[0]!.home[2]!.length, 2);
  assert.ok(can(at, HOME + 2, 2));
  assert.ok(!can(laid({ back: false }, ['Kc', '3s'], { home: [0, 0, 2, 0] }), HOME + 2, 1));
});

test('Scorpion: three cards for the first three columns, and a whole suit goes home', () => {
  const run = 'Kh Qh Jh 0h 9h 8h 7h 6h 5h 4h 3h 2h';
  const at = laid(SCORPION, [`3c ${run}`, '5d', '8s', 'Ah', ''], { closed: [1, 0, 0, 0, 0], stock: cards('6s 7c Ks') });
  assert.ok(can(at, STOCK, 0, 3), 'an empty column does not keep them back');
  at.play(step(STOCK, 0, 3));
  assert.deepEqual(columnsOf(at).map((column) => column.length), [14, 2, 2, 1, 0]);
  at.play(step(0, 4)).play(step(3, 0));
  assert.deepEqual(columnsOf(at), [cards('3c'), cards('5d 7c'), cards('8s 6s'), [], cards('Ks')]);
  assert.deepEqual([at.state.boards[0]!.home[0]!.length, at.state.boards[0]!.closed[0]], [13, 0]);
  assert.ok(!can(at, HOME, 0), 'and stays there');
});

test('options that do not go together are refused', () => {
  assert.match(game.check!({ ...defaults(game.options), layout: 'scorpion' })!, /one suit/);
  assert.match(game.check!({ ...defaults(game.options), ...ALASKA, layout: 'scorpion' })!, /one suit/);
  assert.equal(game.check!({ ...defaults(game.options), ...SCORPION, winnable: true }), null);
});

test('the last cards go home by themselves, and it is won', () => {
  const at = laid({}, ['Kc', 'Kd', 'Kh Ks Qs'], { home: [12, 12, 12, 11] });
  at.play(step(2, HOME + 3));
  assert.deepEqual(at.over, { winners: [0], reason: 'Solved', scores: [52] });
});

test('when safe: a card stays while another could still be laid on it, whatever lies on that', () => {
  const after = (options: Record<string, Value>, columns: string[], home: number[]) => {
    const at = laid({ auto: 'safe', ...options }, [...columns, '9c 8h', options.build ? '9h' : '9s'], { home });
    at.play(step(columns.length, columns.length + 1));
    return at.state.boards[0]!.home.map((pile) => pile.length);
  };
  // The red ace is under a king, and both could go on the black two.
  assert.deepEqual(after({}, ['2s', 'Ah Kc'], [0, 1, 0, 1]), [0, 1, 0, 1]);
  assert.deepEqual(after({}, ['2s', 'Kc 0c'], [0, 1, 1, 1]), [0, 1, 1, 2]);
  assert.deepEqual(after(RUSSIAN, ['2s'], [0, 0, 0, 1]), [0, 0, 0, 2]);
  // Going up as well, the six and what is on it want the five.
  assert.deepEqual(after(ALASKA, ['5h', '6h Kc'], [0, 0, 4, 0]), [0, 0, 4, 0]);
});

test('when nothing more can come of it the player may give up, and what is home counts', () => {
  const at = laid({}, ['9s', '9c', '5d 0c'], { home: [0, 0, 3, 0] });
  assert.ok((at.moves() as object[]).some((move) => 'give' in move));
  at.play({ give: true });
  assert.deepEqual(at.over, { winners: [], reason: 'No moves left', scores: [3] });
  laid({}, ['8h', '9s', 'Ah']).refused({ give: true });
});

test('a race: the first to bring every card home wins', () => {
  const at = start(game, { way: 'race', winnable: true, open: true }, { seats: 2, seed: 3 });
  const { won, path } = solve(rules.kind, at.state.boards[1]!, 60_000);
  assert.ok(won);
  for (const one of path) if (!at.over) at.play(one, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Every card is home', scores: [0, 52] });
});

test('the harder the computer player, the more it brings home', () => {
  /** Cards home at each level, over the same deals. */
  const home = (options: Record<string, Value>, deals: number) => ([1, 2, 3] as const).map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= deals; seed++) {
      const at = start(game, options, { seats: 1, seed });
      const rng = rngOver(seeded(seed, level, 3, 4));
      while (!at.over) at.play(game.bot(at.view(0) as never, { seat: 0, level, options: at.options as never, moves: at.moves(), rng })!);
      sum += at.over.scores![0]!;
    }
    return sum;
  });
  for (const [options, deals] of [[{}, 120], [ALASKA, 120], ...(FULL ? [[AUSTRALIAN, 20] as const] : [])] as const) {
    const [easy, medium, hard] = home(options, deals);
    assert.ok(easy! < medium! && medium! < hard!, `${JSON.stringify(options)}: ${easy}, ${medium}, ${hard}`);
  }
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  const ways: Record<string, Value>[] = [{}, RUSSIAN, ALASKA, AUSTRALIAN, SCORPION, { open: true }, { layout: 'stock' }, { both: true }];
  for (const some of ways) {
    for (let seed = 1; seed <= (FULL ? 12 : 2); seed++) {
      const at = start(game, { ...some, winnable: true }, { seats: 1, seed });
      const { won, path } = solve(rules.kind, at.state.boards[0]!, 60_000);
      assert.ok(won, `${JSON.stringify(some)}, seed ${seed}`);
      for (const one of path) if (!at.over) at.play(one);
      assert.deepEqual([at.over?.winners, at.over?.scores], [[0], [52]]);
    }
  }
});

test('a table for one: take back to the first card, and a hint that can be played', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1 }).ok);
  const first = JSON.stringify(table.view(1).game);
  const { board } = table.view(1).game as { board: Board };
  assert.equal(board.pack.filter((card) => card < 0).length, 21, 'the cards face down are not known');
  let made = 0;
  for (; made < 30 && table.view(1).phase === 'play'; made++) {
    const view = table.view(1);
    const hint = game.bot(view.game as never, { seat: 0, level: 3, options: view.options as never, moves: view.moves as never, rng: rngOver(seeded(1, 2, 3, 4)) });
    if (!hint || 'give' in (hint as object) || !table.send(1, 'move', { move: hint }).ok) break;
  }
  assert.ok(made > 8);
  for (; made; made--) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), first);
});
