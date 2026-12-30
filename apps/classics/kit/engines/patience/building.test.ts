import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, KING, SPADES, rngOver, seeded, type Card } from '../../rules/index.ts';
import { building, BUILDING, together, type Board, type Building } from './building.ts';
import { CELL, HOME, STOCK, WASTE, type Step } from './kind.ts';
import { cardsOf, deal, patience, puzzleOf, winnable, type Patience } from './patience.ts';
import { BUILDS } from './samples.ts';
import { hope, solve } from './search.ts';

/** "7h" is the seven of hearts, "0" is ten: "Kc", "0s", "Ad". */
const card = (name: string, deck = 0): Card => cardOf('cdhs'.indexOf(name[1]!), 'A234567890JQK'.indexOf(name[0]!), deck);
const cards = (names: string): Card[] => (names ? names.split(' ').map((name) => card(name)) : []);
/** A board laid by hand. What is not named lies nowhere. */
const board = (how: Building, columns: string[], more: Partial<Board> = {}): Board => {
  const all = [...cardsOf(how)];
  return { ...BUILDING.lay({ ...how, columns: columns.map(() => [0, 0]), filled: 0 }, all), columns: columns.map(cards), closed: columns.map(() => 0), stock: [], ...more };
};
const has = (on: Board, from: number, to: number, n = 1): boolean => BUILDING.steps(on).some((step) => step.from === from && step.to === to && step.n === n);
const go = (on: Board, ...steps: Step[]): Board => steps.reduce((at, step) => {
  assert.ok(BUILDING.steps(at).some((one) => one.from === step.from && one.to === step.to && one.n === step.n), JSON.stringify(step));
  return BUILDING.after(at, step);
}, on);
/** The foundations with this many of clubs, diamonds, hearts and spades. */
const home = (...counts: number[]): Card[][] => counts.map((count, suit) => Array.from({ length: count }, (_, rank) => cardOf(suit % 4, rank, suit >> 2)));
const { klondike, yukon, freecell } = BUILDS as Record<string, Building>;

test('red on black, one lower, and runs together', () => {
  const on = board(klondike!, ['9s 8h 7s', '8d', '9d', 'Kc', '']);
  assert.ok(has(on, 0, 1), 'the black seven goes on the red eight');
  assert.ok(!has(on, 1, 2), 'not red on red');
  assert.ok(has(on, 3, 4) === false, 'a king alone in its column has nothing to gain by moving');
  assert.ok(!has(on, 1, 4), 'only kings into an empty column');
  assert.ok(!has(on, 0, 2, 2), 'a red eight does not go on a red nine');
  assert.ok(has(board(klondike!, ['8h 7s', '9c']), 0, 1, 2));
});

test('any card into an empty column, or none', () => {
  assert.ok(has(board(building({ columns: [] }), ['Ks 7h', '']), 0, 1));
  assert.ok(!has(board(building({ columns: [], empty: 'none' }), ['Ks 7h', '']), 0, 1));
});

test('an open card moves with all that lies on it, in order or not', () => {
  const on = board(yukon!, ['Kd 8h 2c Qs', '9s']);
  assert.ok(has(on, 0, 1, 3));
  const after = go(on, { from: 0, to: 1, n: 3 });
  assert.deepEqual(after.columns, [cards('Kd'), cards('9s 8h 2c Qs')]);
  assert.ok(!has(board(klondike!, ['Kd 8h 2c Qs', '9s']), 0, 1, 3), 'not where only runs do');
});

test('up as well as down, one by one', () => {
  const both = building({ columns: [], build: 'suit', both: true, move: 'one' });
  const on = board(both, ['7h', '8h', '3c 2c', '4c']);
  assert.ok(has(on, 0, 1) && has(on, 1, 0));
  assert.ok(!has(on, 2, 3, 2) && !has(board(both, ['6h', '8h']), 0, 1));
});

test('as many as the free cells and columns let through', () => {
  const run = '0s 9h 8s 7h 6s 5h 4s';
  const most = (cells: string[], columns: string[], to: number) =>
    Math.max(0, ...BUILDING.steps(board(freecell!, [run, ...columns], { cells: cells.map((name) => (name ? card(name) : null)) })).filter((step) => step.from === 0 && step.to === to).map((step) => step.n));
  assert.equal(most(['', '', '', ''], ['8h'], 1), 0, 'only what fits');
  assert.equal(most(['', '', '', 'Kd'], ['8c'], 1), 4, 'the seven comes with three on it');
  assert.equal(most(['', '', 'Kc', 'Kd'], ['8c'], 1), 0, 'and not through two cells');
  assert.equal(most(['', '', 'Kc', 'Kd'], ['8c', ''], 1), 4, 'but with an empty column on the way');
  assert.equal(most(['', '', 'Kc', 'Kd'], ['8c', ''], 2), 3, 'which does not count when it is where they go');
  assert.equal(most(['', '', 'Kc', 'Kd'], ['8c', '', ''], 2), 6);
});
test('how many move as one is told', () => {
  const on = board(freecell!, ['8c', '', ''], { cells: [null, null, card('Kc'), card('Kd')] });
  assert.deepEqual([together(on), together(on, true)], [12, 6]);
  assert.equal(together({ ...on, how: { ...on.how, empty: 'king' } }), 3, 'a column for kings only helps nobody on their way');
  assert.equal(together({ ...on, how: { ...on.how, move: 'one' } }), 1);
});

test('a card goes into whichever free cell the player likes', () => {
  const on = board(freecell!, ['Kc 9h', 'Kd'], { cells: [null, card('4s'), null, null] });
  assert.deepEqual([0, 1, 2, 3].filter((n) => has(on, 0, CELL + n)), [0, 2, 3]);
  assert.deepEqual(go(on, { from: 0, to: CELL + 2, n: 1 }).cells, [null, card('4s'), card('9h'), null]);
});

test('by itself only what nothing needs any more', () => {
  const at = (...counts: number[]) => BUILDING.after(board(freecell!, ['5h', '9c 2s'], { home: home(...counts) }), { from: 1, to: CELL, n: 1 });
  assert.equal(at(4, 0, 4, 1).home[HEARTS]!.length, 4, 'the four of spades may want the red five');
  assert.equal(at(4, 0, 4, 1).home[SPADES]!.length, 2, 'a two always goes');
  const black = board(freecell!, ['5h', '9c 0d'], { home: home(4, 0, 4, 4) });
  assert.equal(BUILDING.after(black, { from: 1, to: CELL, n: 1 }).home[HEARTS]!.length, 5);
  const off = board({ ...freecell!, auto: 'off' }, ['5h', '9c 0d'], { home: home(4, 0, 4, 4) });
  assert.equal(BUILDING.after(off, { from: 1, to: CELL, n: 1 }).home[HEARTS]!.length, 4);
});

test('where any card brings others along, a two waits for the aces; where columns go up as well, nothing is safe', () => {
  const spades = (how: Building, ...counts: number[]) => BUILDING.after(board({ ...how, auto: 'safe' }, ['Ah 5c 2s', '9h', '0h'], { home: home(...counts) }), { from: 1, to: 2, n: 1 }).home[SPADES]!.length;
  const up = building({ columns: [], build: 'suit', both: true });
  assert.equal(spades({ ...yukon!, build: 'any' }, 0, 1, 0, 1), 1, 'the red ace may want it, and bring the five');
  assert.equal(spades({ ...yukon!, build: 'suit' }, 0, 1, 0, 1), 2);
  assert.equal(spades({ ...klondike!, build: 'any' }, 0, 1, 0, 1), 2, 'here an ace has nothing on it that comes along');
  assert.equal(spades(up, 0, 0, 0, 1), 1, 'the three may want it');
});

test('the stock: three at a time, turned over, and only so often', () => {
  const how = building({ columns: [], draw: 3, passes: 2 });
  const draw = { from: STOCK, to: WASTE, n: 3 };
  const first = go(board(how, ['Kc'], { stock: cards('2c 9h 8h 7h 6h') }), draw);
  assert.deepEqual(first.waste, cards('6h 7h 8h'), 'the third is on top');
  const over = go(first, { ...draw, n: 2 }, { from: WASTE, to: STOCK, n: 5 });
  assert.deepEqual(over.stock, cards('2c 9h 8h 7h 6h'), 'they come in the same order again');
  const last = go(over, draw, { ...draw, n: 2 });
  assert.ok(!has(last, WASTE, STOCK, 5), 'twice through, and no more');
});

test('rows are dealt, and whole runs of a suit go off', () => {
  const how = BUILDS['spider, four suits']!;
  const run = 'Kh Qh Jh 0h 9h 8h 7h 6h 5h 4h 3h 2h';
  const on = board(how, [`3c ${run}`, 'Ah', '9s'], { closed: [1, 0, 0], stock: cards('4c 5c 6c') });
  assert.ok(has(on, STOCK, 0, 3));
  const off = go(on, { from: 1, to: 0, n: 1 });
  assert.deepEqual(off.columns, [cards('3c'), [], cards('9s')]);
  assert.deepEqual([off.closed[0], BUILDING.done(off).done], [0, 13], 'the card under it is turned up');
  assert.ok(!has(off, STOCK, 0, 3), 'no row while a column is empty');
  assert.ok(has({ ...off, how: { ...off.how, full: false } }, STOCK, 0, 3));
  assert.ok(has({ ...off, how: { ...off.how, full: 'able' } }, STOCK, 0, 3), 'two cards cannot fill three columns');
  assert.ok(!has(board({ ...how, full: 'able' }, ['9s 8h', '', '0c'], { stock: cards('4c 5c 6c') }), STOCK, 0, 3), 'three can');
  assert.ok(!has(board(how, ['9s 8h', '0c']), 0, 1, 2), 'only in suit do they move together');
  assert.ok(has(board(how, ['9s 8h', '9c']), 0, 1), 'but one goes on any suit');
});

test('back from home only where that is allowed', () => {
  const at = (back: boolean) => board({ ...klondike!, back }, ['7s'], { home: home(0, 0, 6, 0) });
  assert.ok(has(at(true), HOME + HEARTS, 0));
  assert.ok(!has(at(false), HOME + HEARTS, 0));
});

test('stuck is told, and is not the end', () => {
  const puzzle = puzzleOf({ kind: BUILDING, options: {}, how: () => klondike! });
  const on = board(klondike!, ['9s', '9c', '5d'], { closed: [0, 0, 0] });
  assert.equal(hope(BUILDING, on), false);
  assert.deepEqual(puzzle.actions(on), [{ give: true }]);
  assert.equal(puzzle.state(on), null, 'it can still be taken back');
  const ctx = { rng: rngOver(seeded(1, 2, 3, 4)), now: 0, note() {}, wake() {} };
  puzzle.act(on, { give: true }, ctx, 0);
  assert.equal(puzzle.state(on), 'stuck');
  const open = board(klondike!, ['9s', '0d', 'As']);
  assert.equal(hope(BUILDING, open), true);
  assert.ok(puzzle.act(open, { give: true }, ctx, 0), 'not while something can come of it');
});

test('the rest goes home by itself once nothing is closed', () => {
  const puzzle = puzzleOf({ kind: BUILDING, options: {}, how: () => klondike! });
  const told: string[] = [];
  const ctx = { rng: rngOver(seeded(1, 2, 3, 4)), now: 0, note: (kind: string) => void told.push(kind), wake() {} };
  const on = board(klondike!, ['Kc', 'Kd', 'Kh Ks Qs'], { home: home(12, 12, 12, 11), pack: cardsOf(klondike!) });
  puzzle.act(on, { from: 2, to: HOME + SPADES, n: 1 }, ctx, 0);
  assert.equal(puzzle.state(on), 'solved');
  assert.deepEqual([CLUBS, DIAMONDS, HEARTS, SPADES].map((suit) => on.home[suit]!.length), [KING + 1, KING + 1, KING + 1, KING + 1]);
  assert.equal(told.filter((kind) => kind === 'play').length, 5);
});

// ---------- the game around it ----------

const options = { winnable };
const easy: Patience<typeof options, Building, Board> = { kind: BUILDING, options, how: () => klondike!, known: () => '0001', daily: { options: { winnable: true }, best: 'fastest' } };

test('known deals: always one from the list, in many suits', () => {
  const faces = new Set<string>();
  for (let seed = 0; seed < 40; seed++) {
    const dealt = deal(easy, { winnable: true }, rngOver(seeded(seed, 1, 1, 1)));
    faces.add(dealt.pack.map((one) => one % 13).join());
    assert.equal(new Set(dealt.pack).size, 52);
  }
  assert.equal(faces.size, 1, 'one deal is known: number 12');
  const same = deal(easy, { winnable: false }, null as never, 12);
  assert.ok(faces.has(same.pack.map((one) => one % 13).join()));
  assert.ok(patience({ ...easy, known: () => undefined }).check!({ winnable: true, way: 'race' }), 'without a list it is not offered');
});

test('a race is won by the first who brings all home', () => {
  const game = patience({ ...easy, how: () => freecell!, open: true });
  const ctx = { rng: rngOver(seeded(3, 2, 3, 4)), now: 0, note() {}, wake() {} };
  const state = game.setup({ winnable: false, way: 'race' }, 2, ctx);
  const { won, path } = solve(BUILDING, state.boards[1]!, 20_000);
  assert.ok(won);
  for (const step of path) if (!game.over(state)) assert.ok(!game.play(state, 1, step, ctx));
  assert.deepEqual(game.over(state), { winners: [1], reason: 'Every card is home', scores: [0, 52] });
});

test('without a card face down a medium computer player looks ahead too', () => {
  const done = (open: boolean) => {
    const { act, actions, next, progress, state, view } = puzzleOf({ kind: BUILDING, options: {}, how: () => freecell!, open });
    let sum = 0;
    for (let n = 1; n <= 8; n++) {
      const rng = rngOver(seeded(n, 1, 1, 1));
      const on = deal({ kind: BUILDING, options: {}, how: () => freecell! }, {}, rng);
      while (!state(on)) assert.equal(act(on, next(view(on), { seat: 0, level: 2, options: {}, moves: actions(on), rng })!, { rng, now: 0, note() {}, wake() {} }), undefined);
      sum += progress(on).done;
    }
    return sum;
  };
  const [without, with_] = [done(false), done(true)];
  assert.ok(with_ > 1.5 * without, `${with_} against ${without}`);
});

test('with every column open, the hard player looks through the stock and then wins', () => {
  const rules = { kind: BUILDING, options: {}, how: (): Building => ({ ...klondike!, columns: klondike!.columns.map(([n]) => [n, 0] as const) }) } as Patience<{}, Building, Board>;
  const { next, act, make, view, actions, state } = puzzleOf(rules);
  // Of this deal it is known that it can be won.
  const seed = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => solve(BUILDING, make({}, rngOver(seeded(n, 1, 1, 1)), null as never), 2000).won)!;
  const on = make({}, rngOver(seeded(seed, 1, 1, 1)), null as never);
  const ctx = { note: () => {} } as never;
  for (let n = 0; n < 400 && !state(on); n++) {
    const move = next(view(on), { seat: 0, level: 3, options: {}, moves: actions(on), rng: rngOver(seeded(1, 1, 1, 1)) } as never)!;
    if (n < 24) assert.deepEqual(move, { from: STOCK, to: WASTE, n: 1 });
    act(on, move, ctx);
  }
  assert.equal(state(on), 'solved');
});

test('with guesses the computer player brings more home, from what a player sees', () => {
  const plain: Patience<{}, Building, Board> = { kind: BUILDING, options: {}, how: () => BUILDS['forty thieves']! };
  const done = (rules: Patience<{}, Building, Board>) => {
    const game = puzzleOf(rules);
    let sum = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const rng = rngOver(seeded(seed, 1, 1, 1));
      const on = deal(rules, {}, rng);
      for (let n = 0; n < 250 && !game.state(on); n++) {
        const seen = game.view(on);
        const move = game.next(seen, { seat: 0, level: 2, options: {}, moves: game.actions(on), rng })!;
        assert.equal(game.act(on, move, { rng, now: 0, note() {}, emit() {}, wake() {} } as never), undefined);
      }
      sum += game.progress(on).done;
    }
    return sum;
  };
  const [without, with_] = [done(plain), done({ ...plain, guesses: true })];
  assert.ok(with_ > without, `${with_} against ${without}`);
});

test('a whole column goes into an empty one only with `shift`, and while there are rows to deal', () => {
  const goes = (shift: boolean, stock: string) => has(board({ ...BUILDS['spider, one suit']!, shift }, ['Ks', ''], { stock: cards(stock) }), 0, 1);
  assert.deepEqual([goes(false, '2s 3s'), goes(true, '2s 3s'), goes(true, '')], [false, true, false]);
});
