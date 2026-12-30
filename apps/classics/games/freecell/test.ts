import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, defaults, KING, rank, rngOver, seeded, type Card, type Values } from '../../kit/rules/index.ts';
import { CELL, HOME, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { solve } from '../../kit/engines/patience/search.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { game, rules } from './rules.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const board = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));

testGame(game, import.meta.url);

test('the deal: every card open, seven or six to a column', () => {
  const on = board();
  assert.deepEqual(on.columns.map((column) => column.length), [7, 7, 7, 7, 6, 6, 6, 6]);
  assert.deepEqual(on.cells, [null, null, null, null]);
  assert.ok(on.closed.every((n) => n === 0));
});

test('Eight Off and Sea Towers begin with cards in the cells', () => {
  const off = board({ cells: 8, filled: true, build: 'suit', empty: 'king' });
  assert.deepEqual([off.columns.map((column) => column.length), off.cells.filter((card) => card !== null).length], [[6, 6, 6, 6, 6, 6, 6, 6], 4]);
  const sea = board({ columns: 10, cells: 4, filled: true, build: 'suit', empty: 'king' });
  assert.deepEqual([sea.columns.length, sea.columns[9]!.length, sea.cells.filter((card) => card !== null).length], [10, 5, 2]);
  assert.match(game.check!({ ...defaults(game.options), cells: 3, filled: true })!, /free cells/);
});

test('kings low: they lie at the bottom, and no card is lost', () => {
  for (let seed = 1; seed < 6; seed++) {
    const on = board({ low: true }, seed);
    for (const column of on.columns) {
      const kings = column.filter((card) => rank(card) === KING).length;
      assert.ok(column.slice(0, kings).every((card) => rank(card) === KING));
    }
    assert.equal(new Set(on.columns.flat()).size, 52);
  }
});

/** "7h" is the seven of hearts, "0" is ten. */
const card = (name: string): Card => cardOf('cdhs'.indexOf(name[1]!), 'A234567890JQK'.indexOf(name[0]!));
/** A game in the middle: these columns and cells. Every other card is home, so each suit has to begin below its lowest card here. */
const middle = (options: Partial<Options>, columns: string[], cells: string[] = []) => {
  const at = start(game, options, { seats: 1 });
  const on = at.state.boards[0]!;
  on.columns = on.columns.map((_, c) => (columns[c] ? columns[c]!.split(' ').map(card) : []));
  on.cells = on.cells.map((_, n) => (cells[n] ? card(cells[n]!) : null));
  const out = [...on.columns.flat(), ...on.cells.filter((one) => one !== null)];
  on.home = on.home.map((_, suit) => Array.from({ length: 13 }, (_, n) => cardOf(suit, n)).slice(0, Math.min(13, ...out.filter((one) => Math.floor(one / 13) === suit).map(rank))));
  on.best = rules.kind.gain(on);
  return { at, on, may: (from: number, to: number, n = 1) => (at.moves() as Step[]).some((step) => step.from === from && step.to === to && step.n === n) };
};
/** Eight columns that nothing fits on, in either way of building. */
const LOW = 'Ac Ad Ah As';

test('a run moves as far as the free cells let it, and twice as far by way of an empty column', () => {
  const run = `${LOW} 9s 8h 7s 6h 5s 4h`;
  const full = middle({ auto: 'off' }, [run, '9d', '9c', 'Kc', 'Kd', 'Ks', 'Kh', 'Qc'], ['Qd', 'Jd']);
  assert.ok(!full.may(0, 2, 5), 'five are too many for two free cells');
  full.at.refused({ from: 0, to: 2, n: 5 });
  const open = middle({ auto: 'off' }, [run, '9d', '9c', 'Kc', 'Kd', 'Ks', 'Kh'], ['Qd', 'Jd']);
  assert.ok(open.may(0, 2, 5), 'the empty column doubles it');
  assert.ok(open.may(0, 7, 3) && !open.may(0, 7, 4), 'but not on the way into itself');
  open.at.play({ from: 0, to: 2, n: 5 });
  assert.deepEqual(open.at.state.boards[0]!.columns[2], '9c 8h 7s 6h 5s 4h'.split(' ').map(card), 'all of them in one move');
});

test('Baker’s Game: only the same suit goes on, and kings alone into an empty column where that is the rule', () => {
  const own = middle({ build: 'suit', empty: 'king', auto: 'off' }, [`${LOW} 8c`, '9c', '9d', '9h', '9s', 'Kc 0d', 'Qh'], ['Kd']);
  assert.deepEqual([1, 2, 3, 4].map((to) => own.may(0, to)), [true, false, false, false]);
  assert.ok(own.may(CELL, 7), 'the king from its cell');
  assert.ok(!own.may(0, 7) && !own.may(6, 7));
});

test('a free cell takes one card, and gives it back to a column or to its foundation', () => {
  const { at, may } = middle({ auto: 'off' }, ['9c', '8d 7d', '6h', 'Kc', 'Kd', 'Kh', 'Ks', 'Qs']);
  at.play({ from: 1, to: CELL, n: 1 });
  assert.ok(!may(2, CELL), 'it is taken');
  assert.ok(may(CELL, HOME + 1), 'diamonds are home up to the six');
  at.play({ from: 1, to: 0, n: 1 });
  at.play({ from: CELL, to: HOME + 1, n: 1 });
  at.refused({ from: HOME + 1, to: 7, n: 1 });
});

test('a card goes home by itself only when nothing could still be laid on it', () => {
  const lone = middle({}, ['5s Ks', '6d 7c 4h', '6h 0c', '3c 9c', '5d', 'Qd', 'Jh', 'Kh']);
  lone.at.play({ from: 0, to: CELL, n: 1 });
  assert.equal(lone.at.state.boards[0]!.home[3]!.length, 4, 'the five of spades waits: red fours are not home');
  const sure = middle({}, ['5s Ks', '6d 7c 9h', '6h 0c', '9c 8c', '5d 0d', 'Qd', 'Jh', 'Kh']);
  sure.at.play({ from: 0, to: CELL, n: 1 });
  assert.equal(sure.at.state.boards[0]!.home[3]!.length, 5);
});

test('the last cards go home by themselves, and by hand if that is the wish', () => {
  const columns = ['Kc Qd', 'Kd Qc', 'Kh', 'Ks'];
  const end = middle({ auto: 'end' }, columns);
  end.at.play({ from: 0, to: HOME + 1, n: 1 });
  assert.deepEqual(end.at.over, { winners: [0], reason: 'Solved', scores: [52] });
  const hand = middle({ auto: 'off' }, columns);
  hand.at.play({ from: 0, to: HOME + 1, n: 1 });
  assert.equal(hand.at.over, null);
});

test('with nothing left to do it can be given up, and not before', () => {
  start(game, {}, { seats: 1 }).refused({ give: true });
  const { at } = middle({ cells: 1 }, [`${LOW} Kc`, '2c Kd', '2d Ks', '2h Kh', '2s Qc', '3c Qs', '3d 0c', '3h 0s'], ['8c']);
  assert.ok((at.moves() as object[]).some((move) => 'give' in move));
  const result = () => at.over;
  assert.equal(result(), null, 'moves can still be taken back');
  at.refused({ give: false } as never);
  at.play({ give: true });
  assert.deepEqual(result(), { winners: [], reason: 'No moves left', scores: [0] });
});

test('the deals that are said to be won can be won, from the first card to the last', () => {
  const ways: Partial<Options>[] = [{}, { cells: 3 }, { cells: 2 }, { cells: 1 }, { cells: 6 }, { build: 'suit' }, { cells: 8, filled: true, build: 'suit', empty: 'king' }, { columns: 10, filled: true, build: 'suit', empty: 'king' }, { low: true }];
  for (const some of ways) {
    for (let seed = 1; seed <= (FULL ? 12 : 2); seed++) {
      const at = start(game, { ...some, winnable: true }, { seats: 1, seed });
      const said = solve(rules.kind, at.state.boards[0]!, 60_000);
      assert.ok(said.won, `${JSON.stringify(some)}, seed ${seed}`);
      for (const step of said.path) if (!at.over) at.play(step);
      assert.deepEqual(at.over?.winners, [0]);
    }
  }
});

/** How many cards each of these deals has home when a computer player of this level is done with it. */
const brought = (options: Partial<Options>, level: 1 | 2 | 3, deals: number): number[] =>
  Array.from({ length: deals }, (_, n) => {
    const at = start(game, options, { seats: 1, seed: n + 1 });
    for (let k = 0; k < 400 && !at.over; k++) at.play(game.bot(at.view(0) as never, { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    return at.over?.scores?.[0] ?? 0;
  });

test('hints lead home: whoever follows them wins', () => {
  for (const some of [{}, { cells: 3 }, { build: 'suit' }] as Partial<Options>[]) {
    const won = brought({ ...some, winnable: true }, 3, FULL ? 20 : 4).filter((cards) => cards === 52).length;
    assert.ok(won >= (FULL ? 18 : 3), `${JSON.stringify(some)}: ${won}`);
  }
});

test('each level of the computer player clearly brings more home than the one before', () => {
  const sum = (level: 1 | 2 | 3) => brought({}, level, FULL ? 20 : 8).reduce((all, cards) => all + cards, 0);
  const [easy, medium, hard] = [sum(1), sum(2), sum(3)];
  assert.ok(medium > 2 * easy && hard > 1.2 * medium, `${easy}, ${medium}, ${hard}`);
});

test('a table for one: take back to the first card', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1 }).ok);
  const first = JSON.stringify(table.view(1).game);
  let made = 0;
  while (made < 25 && table.view(1).phase === 'play' && table.send(1, 'move', { move: table.view(1).moves![0] }).ok) made++;
  assert.ok(made > 5);
  for (; made; made--) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), first);
});
