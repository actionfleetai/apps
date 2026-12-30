import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, defaults, rngOver, seeded, suit, type Card, type Value, type Values } from '../../kit/rules/index.ts';
import type { Board } from '../../kit/engines/patience/building.ts';
import { HOME, STOCK, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const dealt = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));

/** "7h" is the seven of hearts, "0" is ten. */
const cards = (names: string): Card[] => (names ? names.split(' ').map((name) => cardOf('cdhs'.indexOf(name[1]!), 'A234567890JQK'.indexOf(name[0]!))) : []);
const run = (of: string) => [...'KQJ098765432A'].map((rank) => rank + of).join(' ');
const ROW: Step = { from: STOCK, to: 0, n: 10 };
/** A table for one with these columns, and empty ones up to ten. */
function laid(options: Record<string, Value>, columns: string[], more: Partial<Board> = {}) {
  const at = start(game, options, { seats: 1 });
  const all = Array.from({ length: 10 }, (_, c) => cards(columns[c] ?? ''));
  Object.assign(at.state.boards[0]!, { columns: all, closed: all.map(() => 0), stock: [], best: 0, been: [], ...more });
  return at;
}
type At = ReturnType<typeof laid>;
const on = (at: At) => at.state.boards[0] as Board;
const can = (at: At, step: Step) => (at.moves() as Step[]).some((move) => JSON.stringify(move) === JSON.stringify(step));
const goes = (at: At, from: number, to: number, n = 1) => can(at, { from, to, n });

// Whoever plays at random goes round and round before it ends: longer games, so fewer of them.
testGame(game, import.meta.url, { longest: 9000, games: FULL ? 8 : 3 });

test('the deal: 54 cards in ten columns, one open on each, and five rows in the stock', () => {
  const board = dealt();
  assert.deepEqual(board.columns.map((column) => column.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
  assert.deepEqual(board.closed, [5, 5, 5, 5, 4, 4, 4, 4, 4, 4]);
  assert.deepEqual([board.stock.length, board.home.length, new Set(board.pack).size], [50, 8, 104]);
  assert.ok(dealt({ open: true }).closed.every((n) => n === 0));
});

test('one, two or four suits: always as many cards of each rank', () => {
  for (const suits of [1, 2, 4] as const) {
    const { pack } = dealt({ suits });
    assert.equal(new Set(pack.map(suit)).size, suits);
    for (let rank = 0; rank < 13; rank++) assert.equal(pack.filter((card) => (card & 63) % 13 === rank).length, 8);
  }
});

test('Spiderette: one pack, seven columns of one to seven, and a last row of three', () => {
  const at = start(game, { layout: 'spiderette', suits: 4, gaps: true }, { seats: 1 });
  assert.deepEqual(on(at).columns.map((column) => column.length), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([on(at).home.length, on(at).stock.length], [4, 24]);
  for (const n of [7, 7, 7, 3]) at.play({ from: STOCK, to: 0, n });
  assert.equal(on(at).stock.length, 0);
  assert.deepEqual(on(at).columns.map((column, c) => column.length - c), [5, 5, 5, 4, 4, 4, 4]);
});

test('a card goes on the next one above it in any suit; only runs of one suit move together', () => {
  const at = laid({ suits: 4 }, ['9s 8s 7s', '9h 8s 7s', '0d', '8h', '6c']);
  assert.ok(goes(at, 0, 2, 3), 'the whole run on the ten of another suit');
  assert.ok(goes(at, 0, 3) && goes(at, 1, 3), 'one card from the end of a run');
  assert.ok(!goes(at, 1, 2, 3), 'not with a nine of another suit');
  assert.ok(goes(at, 4, 0) && goes(at, 4, 1));
  assert.ok(!goes(at, 3, 4) && !goes(at, 2, 0), 'never up, and only the next one');
});

test('any card or run goes into an empty column', () => {
  const at = laid({}, ['Ks 5s 4s', '9s']);
  assert.ok(goes(at, 0, 2) && goes(at, 0, 9) && goes(at, 0, 2, 2));
  assert.ok(!goes(at, 1, 2), 'but a column that is one run has nothing to gain by it');
  const early = laid({}, ['Ks 5s 4s', '9s 8s', '7s'], { stock: cards('As 2s 3s 4s 5s 6s 7s 8s 9s 0s') });
  assert.ok(goes(early, 1, 4, 2) && goes(early, 2, 9), 'unless a row is still to come: another card is dealt on it then');
});

test('a closed card is turned up as soon as nothing lies on it', () => {
  const at = laid({}, ['Ks 5s', '6s'], { closed: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  at.play({ from: 0, to: 1, n: 1 });
  assert.equal(on(at).closed[0], 0);
  assert.ok(at.notes.some((note) => note.kind === 'flip'));
});

test('no row is dealt over an empty column, unless the option says so or too few cards are left to fill them', () => {
  const nine = ['Ks 2s', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks'];
  const stock = cards('As 2s 3s 4s 5s 6s 7s 8s 9s 0s');
  const at = laid({}, nine, { stock });
  assert.ok(!can(at, ROW), 'ten cards can fill ten columns');
  at.refused(ROW);
  at.play({ from: 0, to: 9, n: 1 });
  assert.ok(can(at, ROW));
  at.play(ROW);
  assert.deepEqual(on(at).columns.map((column) => column.at(-1)! % 13), [9, 8, 7, 6, 5, 4, 3, 2, 1, 0], 'one on each, from the top of the stock');
  assert.ok(can(laid({ gaps: true }, nine, { stock }), ROW));
  assert.ok(can(laid({}, nine.slice(1), { stock }), ROW), 'eight cannot');
});

test('a whole run goes off by itself, wherever its last card comes from', () => {
  const almost = run('h').slice(0, -3);
  const moved = laid({ suits: 2 }, [`3s ${almost}`, '2s Ah'], { closed: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  moved.play({ from: 1, to: 0, n: 1 });
  assert.deepEqual(on(moved).columns[0], cards('3s'));
  assert.deepEqual([on(moved).home[0]!.length, on(moved).closed[0]], [13, 0], 'and the card under it is turned up');
  assert.ok(!(moved.moves() as Step[]).some((step) => step.from >= HOME), 'it stays off');
  const row = laid({ suits: 2, gaps: true }, [almost, '9s'], { stock: cards('2s 2s 2s 2s 2s 2s 2s 2s 2s Ah') });
  row.play(ROW);
  assert.deepEqual([on(row).home[0]!.length, on(row).columns[0]!.length], [13, 0], 'the ace came with a row');
  const mixed = laid({ suits: 2 }, [almost.replace('9h', '9s'), '3s Ah']);
  mixed.play({ from: 1, to: 0, n: 1 });
  assert.equal(on(mixed).home[0]!.length, 0, 'one card of another suit holds it back');
});

test('it is won when the last run is off', () => {
  const at = laid({}, [run('s').slice(0, -3), '5s As'], {});
  const board = on(at);
  board.home = board.home.map((_, n) => (n < 7 ? cards(run('s')) : []));
  board.columns[1] = cards('As');
  at.play({ from: 1, to: 0, n: 1 });
  assert.deepEqual(at.over?.winners, [0]);
  assert.deepEqual(at.over?.scores, [104]);
});

test('it says so when nothing can come of it any more, and then a player may give up', () => {
  const at = laid({}, ['Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks 4s']);
  assert.deepEqual(at.moves(), [{ give: true }]);
  assert.equal(at.over, null, 'moves can still be taken back');
  at.play({ give: true });
  assert.deepEqual(game.over(at.state), { winners: [], reason: 'No moves left', scores: [0] });
  start(game, {}, { seats: 1 }).refused({ give: true });
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  const ways: Partial<Options>[] = [{}, { gaps: true }, { layout: 'spiderette' }, { layout: 'spiderette', suits: 2 }];
  for (const some of ways) {
    for (let seed = 1; seed <= (FULL ? 12 : 2); seed++) {
      const at = start(game, { ...some, winnable: true } as Record<string, Value>, { seats: 1, seed });
      // What is won with the usual rules is won with a row over a gap too, so the search keeps to those.
      const board = on(at);
      const said = solve(rules.kind, { ...board, how: { ...board.how, full: 'able' } }, 60_000);
      assert.ok(said.won, `${JSON.stringify(some)}, seed ${seed}`);
      for (const step of said.path) if (!at.over) at.play(step);
      assert.deepEqual(at.over?.winners, [0]);
    }
  }
  assert.ok(game.check!({ ...usual, suits: 4, winnable: true, way: 'race' }), 'with four suits no such deals are known');
});

test('the better the player, the more runs go off', { skip: FULL ? false : 'it takes a minute: with FULL=1' }, () => {
  for (const options of [{ suits: 2, open: true, gaps: true }, { suits: 2 }, {}] as Record<string, Value>[]) {
    const [easy, medium, hard] = ([1, 2, 3] as const).map((level) => {
      let runs = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const at = start(game, options, { seats: 1, seed });
        const rng = rngOver(seeded(seed, level, 7, 1));
        while (!at.over) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng })!);
        runs += on(at).home.filter((pile) => pile.length).length;
      }
      return runs;
    }) as [number, number, number];
    assert.ok(hard > medium && medium > easy, `${JSON.stringify(options)}: ${easy}, ${medium} and ${hard} runs`);
  }
});

test('with all cards face up, a hint does not deal the stock away before the cards are put in order', () => {
  const at = start(game, { suits: 2, open: true, gaps: true }, { seats: 1 });
  const hint = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: rngOver(seeded(1, 2, 3, 4)), hint: true }) as Step;
  assert.notEqual(hint.from, STOCK);
});

test('a table for one: take back without limit, a hint, and nothing told of closed cards', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1, options: { suits: 2 } }).ok);
  const first = JSON.stringify(table.view(1).game);
  const { board: seen } = table.view(1).game as { board: Board };
  assert.equal(seen.pack.filter((card) => card < 0).length, 94, 'only the ten open cards are known');
  let made = 0;
  for (; made < 60; made++) {
    const view = table.view(1);
    const hint = game.bot(view.game as never, { seat: 0, level: 3, options: view.options as never, moves: view.moves as never, rng: rngOver(seeded(1, 2, 3, 4)) });
    if (!hint || !table.send(1, 'move', { move: hint }).ok) break;
  }
  assert.ok(made > 30);
  assert.ok((table.view(1).game as { board: Board }).board.stock.length < 50, 'rows were dealt on the way');
  for (; made; made--) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), first);
});
