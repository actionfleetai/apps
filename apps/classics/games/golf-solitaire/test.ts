import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, defaults, HEARTS, rank, rngOver, seeded, SPADES, type Card, type Values } from '../../kit/rules/index.ts';
import { CLEARING, free, type Board } from '../../kit/engines/patience/clearing.ts';
import { STOCK, WASTE, type Step } from '../../kit/engines/patience/kind.ts';
import { deal } from '../../kit/engines/patience/patience.ts';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { think } from './bot.ts';
import { known } from './deals.ts';
import { game, rules, type Move, type Round } from './rules.ts';
import { holeOver, strokes, toPar } from './score.ts';

type Options = Values<typeof rules.options>;
const usual = defaults(rules.options) as Options;
const board = (options: Partial<Options> = {}, seed = 1) => deal(rules, { ...usual, ...options }, rngOver(seeded(seed, 1, 1, 1)));
/** Ace is 1, king 13. */
const h = (n: number) => cardOf(HEARTS, n - 1), s = (n: number) => cardOf(SPADES, n - 1);
const JOKER = 52;

testGame(game, import.meta.url, { games: FULL ? 12 : 3 });

/** A hole with only these cards at the ends of its columns, one to a column. */
function hole(ends: Card[], on: Card, stock: Card[] = [], options: Partial<Options> = {}): Board {
  const lain = board(options);
  const across = lain.cards.length / (lain.how.places.at(-1)!.y + 1);
  return { ...lain, cards: lain.cards.map((_, place) => (place < across ? (ends[place] ?? null) : null)), waste: [on], stock };
}
/** A game that stands at such a hole. */
function at(ends: Card[], on: Card, stock: Card[] = [], options: Partial<Options> = {}, seats = 1) {
  const one = start(game, options, { seats });
  for (const round of one.state.boards) Object.assign(round.hole, hole(ends, on, stock, options));
  return one;
}
const goes = (on: Board) => CLEARING.steps(on).filter((step) => step.from !== STOCK).map((step) => step.from).sort();
const take = (from: number): Step => ({ from, to: WASTE, n: 1 });
const DRAW: Step = { from: STOCK, to: WASTE, n: 1 };

test('the deal: seven columns of five, one card up, sixteen in the stock', () => {
  const on = board();
  assert.deepEqual([on.cards.length, on.waste.length, on.stock.length], [35, 1, 16]);
  assert.deepEqual(on.cards.flatMap((_, place) => (free(on, place) ? [place] : [])), [28, 29, 30, 31, 32, 33, 34]);
  assert.equal(new Set([...on.cards, ...on.waste, ...on.stock]).size, 52);
  assert.equal(board({ jokers: 2 }).stock.length, 18);
});

test('eight columns of six: 48 cards of two packs, 28 in the stock', () => {
  const on = board({ layout: 'eight' });
  assert.deepEqual([on.cards.length, on.waste.length, on.stock.length], [48, 1, 28]);
  assert.equal(on.cards.filter((_, place) => free(on, place)).length, 8);
  assert.equal(new Set([...on.cards, ...on.waste, ...on.stock]).size, 77);
});

test('one up or one down, whatever the suit; an ace and a king do not go together', () => {
  assert.deepEqual(goes(hole([h(6), s(8), h(7), s(9), h(5)], s(7))), [0, 1]);
  assert.deepEqual(goes(hole([h(2), h(13), h(12)], s(1))), [0]);
  assert.deepEqual(goes(hole([h(1), h(12), h(13)], s(13))), [1]);
});

test('on a king: queens, nothing, or aces too', () => {
  const ends = [h(1), h(12)];
  assert.deepEqual(goes(hole(ends, s(13), [], { king: 'queen' })), [1]);
  assert.deepEqual(goes(hole(ends, s(13), [], { king: 'none' })), []);
  assert.deepEqual(goes(hole(ends, s(13), [], { king: 'corner' })), [0, 1]);
  // A king still goes on a queen, and round the corner on an ace.
  assert.deepEqual(goes(hole([h(13)], s(12), [], { king: 'none' })), [0]);
  assert.deepEqual(goes(hole([h(13)], s(1), [], { king: 'corner' })), [0]);
});

test('a joker goes on any card, also on a king that stops everything else, and any card on a joker', () => {
  assert.deepEqual(goes(hole([JOKER, h(4)], s(13), [], { jokers: 2, king: 'none' })), [0]);
  assert.deepEqual(goes(hole([h(2), h(9), h(13)], JOKER, [], { jokers: 2, king: 'none' })), [0, 1, 2]);
});

test('only the last card of a column is free, and the stock is gone through once', () => {
  const one = start(game, {}, { seats: 1 });
  one.refused(take(0));
  one.refused({ from: WASTE, to: STOCK, n: 1 });
  one.refused({ from: STOCK, to: WASTE, n: 2 });
  one.refused({ next: true });
  one.refused({ next: false } as never);
  for (let n = 0; n < 16; n++) one.play(DRAW);
  one.refused(DRAW);
  assert.equal(one.state.boards[0]!.hole.waste.length, 17);
});

test('what is left counts, and once nothing fits the player ends the hole', () => {
  const one = at([h(6), h(9), h(2)], s(7));
  one.play(take(0));
  assert.ok(holeOver(one.state.boards[0]!.hole));
  assert.deepEqual(one.moves(), [{ next: true }]);
  assert.equal(one.over, null);
  one.play({ next: true });
  assert.deepEqual(one.over, { winners: [0], reason: '2 cards left, 3 under par', scores: [2] });
});

test('more than par is not won', () => {
  const one = at([h(2), h(2), h(2), h(9), h(9), h(9)], s(7));
  one.play({ next: true });
  assert.deepEqual(one.over, { winners: [], reason: '6 cards left, 1 over par', scores: [6] });
});

test('a cleared hole is over at once, and each card still in the stock takes one off', () => {
  const one = at([h(6), h(5)], s(7), [s(1), s(2), s(3)]);
  one.play(take(0));
  one.play(take(1));
  one.refused(DRAW);
  one.play({ next: true });
  assert.deepEqual(one.over, { winners: [0], reason: 'Cleared with 3 cards to spare, 8 under par', scores: [-3] });
  assert.equal(strokes(hole([], s(7))), 0, 'cleared with the last card: nothing, and not less');
});

test('a round: every hole is a new deal, the scores add up, and par is for all of them', () => {
  const one = start(game, { holes: 9 }, { seats: 1 });
  const deals = new Set<string>();
  const costs: number[] = [];
  for (let n = 0; n < 9; n++) {
    const round = (): Round => one.state.boards[0]!;
    assert.equal(round().card.length, n);
    assert.equal(round().hole.cards.filter((card) => card !== null).length, 35);
    deals.add(round().hole.pack.join());
    while (!holeOver(round().hole)) one.play(one.moves()![0]!);
    costs.push(strokes(round().hole));
    one.play({ next: true });
  }
  assert.equal(deals.size, 9);
  const sum = costs.reduce((a, b) => a + b, 0);
  assert.deepEqual(one.over?.scores, [sum]);
  assert.equal(one.over?.reason, `${sum} for the round, ${toPar(sum - 45)}`);
});

test('a round of deals that can be won has none twice, whatever their suits', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { hole, ahead } = (start(game, { holes: 18, winnable: true, king: 'none' }, { seats: 1, seed }).state as { boards: Round[] }).boards[0]!;
    assert.equal(new Set([hole.pack, ...ahead].map((pack) => pack.map(rank).join())).size, 18);
  }
});

test('par goes by the rules', () => {
  const par = (options: Partial<Options>) => (start(game, options, { seats: 1 }).state as { boards: Round[] }).boards[0]!.par;
  assert.deepEqual([par({}), par({ king: 'none' }), par({ king: 'corner' }), par({ jokers: 2 })], [5, 7, 3, 3]);
});

test('a race: the same deals for all, the lowest round wins, and equal rounds share it', () => {
  const same = start(game, { holes: 9 }, { seats: 3 });
  const [first, ...rest] = same.state.boards as Round[];
  for (const round of rest) assert.deepEqual([round.hole.pack, round.ahead], [first!.hole.pack, first!.ahead]);

  const race = at([h(6), h(5)], s(7), [], {}, 3);
  race.play(take(0), 0);
  race.play(take(1), 0);
  race.play({ next: true }, 0);
  assert.equal(race.over, null, 'the others go on: they may do as well');
  race.play(take(0), 1);
  race.play(take(1), 1);
  race.play({ next: true }, 1);
  Object.assign(race.state.boards[2]!.hole, hole([h(2)], s(7)));
  race.play({ next: true }, 2);
  assert.deepEqual(race.over, { winners: [0, 1], reason: 'The lowest score is 0, 5 under par', scores: [0, 0, 1] });
});

test('in a race hard computer players do not all play the same round', () => {
  const race = start(game, { holes: 9 }, { seats: 3 });
  const rng = rngOver(seeded(1, 2, 3, 4));
  while (!race.over) {
    const seat = race.turn[0]!;
    race.play(game.bot(race.view(seat) as never, { seat, level: 3, options: usual, moves: race.moves(seat) as Move[], rng })!, seat);
  }
  assert.ok(new Set(race.state.boards.map((round) => (round as Round).card.join())).size > 1);
});

test('together on one board: won or lost by all', () => {
  const one = at([h(2)], s(7), [], { way: 'together' } as never, 2);
  one.play({ next: true }, 1);
  assert.deepEqual([one.over?.winners, one.over?.scores], [[0, 1], [1, 1]]);
});

test('the holes to come are nowhere in what a player sees', () => {
  const one = start(game, { holes: 18 }, { seats: 1 });
  const seen = one.view(0) as { board: Round };
  assert.equal('ahead' in seen.board, false);
  assert.equal(seen.board.hole.pack.filter((card) => card === -1).length, 16, 'nor the stock');
});

test('a move can be taken back, also over the end of a hole', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1, options: { holes: 9 } }).ok);
  const begin = JSON.stringify(table.view(1).game);
  let made = 0;
  while ((table.view(1).game as { board: Round }).board.card.length < 1) {
    assert.ok(table.send(1, 'move', { move: table.view(1).moves![0] }).ok);
    made++;
  }
  for (; made; made--) assert.ok(table.send(1, 'undo').ok);
  assert.equal(JSON.stringify(table.view(1).game), begin);
});

test('the hard player keeps a run going, and draws when that is better', () => {
  // The six first, then five and four: the eight would end it.
  const on = hole([h(8), h(6), h(5), h(4)], s(7));
  assert.equal(think(on, CLEARING.steps(on)).from, 1);
  const mean = (level: 1 | 2 | 3) => {
    let sum = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const one = start(game, {}, { seats: 1, seed });
      const rng = rngOver(seeded(seed, 1, 2, 3));
      while (!one.over) one.play(game.bot(one.view(0) as never, { seat: 0, level, options: usual, moves: one.moves() as Move[], rng })!);
      sum += one.over.scores![0]!;
    }
    return sum / 24;
  };
  const [easy, medium, hard] = [mean(1), mean(2), mean(3)];
  assert.ok(hard + 2 < medium && medium + 1 < easy, `${easy.toFixed(1)}, ${medium.toFixed(1)}, ${hard.toFixed(1)}`);
});

/** A way to clear every column with all cards known, or null: every table once, runs before draws. */
function wayThrough(from: Board): Step[] | null {
  const seen = new Set<string>();
  const path: Step[] = [];
  const go = (on: Board): boolean => {
    if (CLEARING.won(on)) return true;
    const top = on.waste.at(-1)!;
    // Suits do not matter here, so tables that differ only in them are the same.
    const key = `${on.cards.map((card) => (card === null ? 0 : 1)).join('')}~${top >= JOKER ? 'j' : rank(top)}~${on.stock.length}`;
    if (seen.has(key)) return false;
    seen.add(key);
    for (const step of CLEARING.steps(on).sort((a, b) => a.from - b.from)) {
      path.push(step);
      if (go(CLEARING.after(on, step))) return true;
      path.pop();
    }
    return false;
  };
  return go(from) ? path : null;
}

test('the deals that are said to be won can be won, from the first card to the last', () => {
  for (const way of Object.keys(known)) {
    const [layout, king, jokers] = way.split('-') as [string, string, string];
    const options = { layout, king, jokers: Number(jokers), winnable: true };
    for (let seed = 1; seed <= (FULL ? 6 : 1); seed++) {
      const one = start(game, options, { seats: 1, seed });
      const path = wayThrough(one.state.boards[0]!.hole);
      assert.ok(path, `${way}, seed ${seed}`);
      for (const step of path) one.play(step);
      one.play({ next: true });
      assert.ok(one.over!.scores![0]! <= 0);
    }
  }
});
