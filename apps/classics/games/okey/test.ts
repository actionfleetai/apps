import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrange } from '../../kit/engines/melds/sets.ts';
import { cardOf, isJoker, type Card } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { ACROSS, blocksIn, put, settle, sorted, stand, type Places } from './rack.ts';
import { game, type Move, type State } from './rules.ts';
import { done, lawFor, nextTo, pairUp, TILES, tileName } from './tiles.ts';

testGame(game, import.meta.url, { longest: 12000 });

/** By the number on the tile, and which of the two it is. */
const of = (colour: number) => (n: number, copy = 0): Card => cardOf(colour, n - 1, copy);
const black = of(0), red = of(1), green = of(2), blue = of(3);
const FALSE = 52;
/** In these tests the green 3 is turned up, so the green 4 is the joker. */
const UP = green(3), JOKER = green(4);

/** Thirteen tiles in sets and runs, and one that fits nowhere. */
const nearly = [red(5), red(6), red(7), black(9), blue(9), red(9), blue(11), blue(12), blue(13), blue(1), black(1), black(2), black(3), red(12)];
/** Nothing in it goes together. */
const poor = [black(4), black(7), black(12), red(1), red(3), red(10), green(6), green(8), green(13), blue(2), blue(5), blue(8), black(13, 1), red(8)];

/** A table on which these are the hands, and the first seat has drawn already. */
function table(hands: Card[][], options = {}): Trial<State, Move> {
  const at = start(game, { hands: 1, ...options }, { seats: hands.length });
  at.state.hands = hands.map((hand) => [...hand]);
  Object.assign(at.state.own, { up: UP, joker: JOKER });
  // Whatever is drawn is of no use to anybody.
  at.state.stock = [red(4, 1), black(6, 1), blue(4, 1), green(10, 1), red(2, 1), blue(7, 1)];
  return at;
}

test('106 tiles: fifteen for who begins, fourteen for the others, one turned up', () => {
  assert.equal(new Set(TILES).size, 106);
  for (const seats of [2, 3, 4]) {
    for (let seed = 1; seed < 40; seed++) {
      const { state, turn } = start(game, {}, { seats, seed });
      assert.deepEqual(state.hands.map((hand) => hand.length), [15, ...Array(seats - 1).fill(14)]);
      assert.deepEqual([turn, state.phase], [[0], 'play']);
      assert.equal(state.stock.length + state.hands.flat().length, 105);
      assert.ok(!isJoker(state.own.up), 'a false joker says nothing: another is turned up');
      assert.ok(!state.stock.includes(state.own.up) && !state.hands.flat().includes(state.own.up));
    }
  }
});

test('the joker is the next of its colour, and the 1 after the 13', () => {
  assert.equal(nextTo(green(3)), green(4));
  assert.equal(nextTo(green(3, 1)), green(4));
  assert.equal(nextTo(blue(13)), blue(1));
  assert.deepEqual([tileName(blue(1)), tileName(FALSE)], ['blue 1', 'false joker']);
});

test('what goes together', () => {
  const whole = (...tiles: Card[]) => !arrange(tiles, lawFor(JOKER)).dead.length;
  assert.ok(whole(red(5), black(5), blue(5)));
  assert.ok(!whole(red(5), red(5, 1), blue(5)), 'two of one colour are no set');
  assert.ok(whole(red(12), red(13), red(1)));
  assert.ok(whole(red(1), red(2), red(3)));
  assert.ok(!whole(red(13), red(1), red(2)), 'a run stops at the 1');
  assert.ok(whole(red(5), JOKER, red(7)), 'the joker stands for any tile');
  assert.ok(whole(red(5), JOKER, green(4, 1)), 'two jokers and one tile are a set too');
  assert.ok(whole(green(3), FALSE, green(5)), 'a false joker is the green 4');
  assert.ok(!whole(red(5), FALSE, red(7)), 'and nothing else');
  assert.ok(whole(black(4), red(4), FALSE));
});

test('seven pairs, with jokers and false jokers', () => {
  const six = [red(1), red(1, 1), red(5), red(5, 1), black(2), black(2, 1), blue(9), blue(9, 1), green(7), green(7, 1), blue(12), blue(12, 1)];
  assert.equal(done([...six, red(8), red(8, 1)], JOKER), 'pairs');
  assert.equal(done([...six, red(8), JOKER], JOKER), 'pairs');
  assert.equal(done([...six, JOKER, green(4, 1)], JOKER), 'pairs');
  assert.equal(done([...six, FALSE, FALSE + 64], JOKER), 'pairs');
  assert.equal(done([...six, FALSE, red(8)], JOKER), null);
  assert.equal(done([...six, red(8), blue(8)], JOKER), null);
  assert.equal(pairUp([red(1), red(1, 1), red(2), JOKER, green(4, 1)], JOKER).pairs.length, 2);
});

test('a turn: draw or take the last discard, then discard', () => {
  const at = table([[...poor, red(12, 1)], poor.map((tile) => tile ^ 64)], { hands: 0 });
  assert.match(at.refused({ draw: true }), /not a move/);
  at.play({ throw: red(12, 1) });
  assert.match(at.refused({ throw: at.state.hands[1]![0]! }), /Draw a tile first/);
  assert.match(at.refused({ take: 2 }), /that many/);
  at.play({ take: 1 });
  assert.match(at.refused({ throw: red(12, 1) }), /just took that tile\. Discard/);
  assert.match(at.refused({ finish: red(12, 1) }), /not a move/);
  at.play({ throw: at.state.hands[1]![0]! }).play({ draw: true });
  assert.deepEqual([at.state.hands[0]!.length, at.state.stock.length, at.state.phase], [15, 5, 'play']);
});

/** Finishes a hand in which the last tile is `last`; the others are poor. */
const finish = (hand: Card[], last: Card, options = {}) => table([[...hand, last], poor, poor.map((tile) => tile ^ 64)], options).play({ finish: last });
const pairs = [red(1), red(1, 1), red(5), red(5, 1), black(2), black(2, 1), blue(9), blue(9, 1), green(7), green(7, 1), blue(12), blue(12, 1), red(8), red(8, 1)];
const melds = [...nearly.slice(0, 13), black(4)];

test('sets and runs cost the others 2', () => {
  assert.deepEqual(finish(melds, red(12)).over, { winners: [0], reason: 'All tiles in sets and runs', scores: [20, 18, 18] });
});

test('a joker last costs 4, where that is played', () => {
  assert.deepEqual(finish(melds, JOKER).over, { winners: [0], reason: 'All tiles in sets and runs, a joker last', scores: [20, 16, 16] });
  assert.deepEqual(finish(melds, JOKER, { joker: false }).over!.scores, [20, 18, 18]);
});

test('seven pairs cost 4, or what the table says; with a joker last twice that', () => {
  assert.deepEqual(finish(pairs, red(12)).over, { winners: [0], reason: 'Seven pairs', scores: [20, 16, 16] });
  assert.deepEqual(finish(pairs, red(12), { pairs: 1 }).over!.scores, [20, 18, 18]);
  assert.deepEqual(finish(pairs, red(12), { pairs: 4 }).over!.scores, [20, 12, 12]);
  assert.deepEqual(finish(pairs, JOKER).over!.scores, [20, 12, 12]);
});

test('no finish while a tile is left over', () => {
  const at = table([[...nearly, red(3, 1)], poor]);
  assert.ok(!at.moves().some((move) => move.finish !== undefined));
  assert.match(at.refused({ finish: red(12) }), /not a move/);
});

test('the twin of the tile turned up: shown once, in the first turn, and only if it was dealt', () => {
  const twin = green(3, 1);
  const at = table([[...poor, red(12, 1)], [twin, ...poor.slice(1).map((tile) => tile ^ 64)], poor], { hands: 0 });
  assert.match(at.refused({ twin: true }), /not a move/);
  at.play({ throw: red(12, 1) }).play({ draw: true }).play({ twin: true });
  assert.deepEqual([at.state.own.shown, at.turn, at.view(0).known[1]], [1, [1], [twin]]);
  at.refused({ twin: true });
  at.play({ throw: twin });
  // Counted when the hand is over, whoever finishes it.
  at.state.hands[2] = [...melds];
  at.play({ draw: true }).play({ finish: at.state.got[0]! });
  assert.deepEqual(at.state.scores, [17, 18, 19]);

  const drawn = table([[...poor, red(12, 1)], poor.map((tile) => tile ^ 64)]).play({ throw: red(12, 1) });
  drawn.state.stock.push(twin);
  drawn.play({ draw: true });
  drawn.refused({ twin: true });
  const later = table([[...poor.slice(1), twin, red(12, 1)], poor.map((tile) => tile ^ 64)]);
  later.state.turns = 2;
  later.refused({ twin: true });
  table([[...poor, twin], poor], { twin: false }).refused({ twin: true });
});

test('with the stock gone, the last discard may still be taken; if not, nobody wins and the same player deals again', () => {
  const at = table([[...poor, red(12, 1)], [...nearly.slice(0, 12), red(12), blue(2, 1)]], { hands: 0 });
  at.state.stock = [];
  at.play({ throw: red(12, 1) });
  assert.deepEqual(at.moves(), [{ stop: true }, { take: 1 }]);
  const { dealer } = at.state;
  at.play({ stop: true });
  assert.deepEqual([at.state.end, at.state.scores, at.over], [{ by: -1, how: 'dry' }, [20, 20], null]);
  at.play({ go: 'all' });
  assert.deepEqual([at.state.no, at.state.dealer, at.state.phase], [1, dealer, 'play']);
});

test('a hand between two goes on until the stock is gone, however many discards are taken', () => {
  const at = start(game, {}, { seats: 2 });
  while (!at.state.end) {
    const { phase, turns, stock } = at.state;
    const throws = at.moves().filter((move) => move.throw !== undefined);
    at.play(phase === 'play' ? throws[turns % throws.length]! : !stock.length ? { stop: true } : turns % 4 > 1 ? { take: 1 } : { draw: true });
  }
  assert.deepEqual([at.state.end.how, at.state.stock.length], ['dry', 0]);
});

test('the game ends when someone has no points left', () => {
  const at = table([[...melds, red(12)], poor, poor.map((tile) => tile ^ 64)], { hands: 0 });
  at.state.scores = [5, 2, 9];
  assert.deepEqual(at.play({ finish: red(12) }).over, { winners: [2], reason: 'Out of points', scores: [5, 0, 7] });
  const tie = table([[...melds, red(12)], poor, poor.map((tile) => tile ^ 64)], { hands: 0 });
  tie.state.scores = [5, 1, 7];
  assert.deepEqual(tie.play({ finish: red(12) }).over, { winners: [0, 2], reason: 'Out of points', scores: [5, -1, 5] });
});

test('the game ends after a number of hands that somebody finished', () => {
  const at = finish(melds, red(12), { hands: 3 });
  assert.equal(at.over, null);
  at.play({ go: 'all' });
  assert.deepEqual([at.state.own.finished, at.state.turn, at.state.scores], [1, 1, [20, 18, 18]]);
  at.state.own.finished = 2;
  at.state.hands[1] = [...melds, red(12)];
  Object.assign(at.state.own, { up: UP, joker: JOKER });
  assert.deepEqual(at.play({ finish: red(12) }).over, { winners: [0, 1], reason: '3 hands played', scores: [18, 18, 16] });
});

test('hands that nobody finishes do not go on for ever', () => {
  const at = table([[...poor, red(12, 1)], poor.map((tile) => tile ^ 64)]);
  at.state.sheet = Array.from({ length: 9 }, () => [0, 0]);
  at.state.stock = [];
  assert.deepEqual(at.play({ throw: red(12, 1) }).play({ stop: true }).over, { winners: [], reason: 'Ten hands without a finish', scores: [20, 20] });
});

test('the computer finishes when it can, with the joker last where that counts double', () => {
  const ask = (hand: Card[], options = {}) => {
    const at = table([hand, poor], options);
    return game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  };
  assert.deepEqual(ask([...melds, JOKER]), { finish: JOKER });
  assert.deepEqual(ask([...pairs, red(12)]), { finish: red(12) });
  // Six pairs and three odd tiles: it lets go of one of those, not of a pair.
  const one = ask([...pairs.slice(0, 12), red(12), black(6), green(10)])!;
  assert.ok([red(12), black(6), green(10)].includes(one.throw!));
});

test('the hard player beats easy ones', () => {
  let won = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const at = start(game, { hands: 1 }, { seed, seats: 2 });
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: seat === seed % 2 ? 3 : 1, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    }
    if (at.over.winners.includes(seed % 2)) won++;
  }
  assert.ok(won >= 17, `${won} of 24`);
});

// ---------- the rack ----------

const tiles = (places: Places) => places.filter((tile) => tile !== null);

test('sorted: what is whole stands together, in one row, with gaps between', () => {
  for (const sort of ['runs', 'sets', 'pairs'] as const) {
    for (let seed = 1; seed < 30; seed++) {
      const { state } = start(game, {}, { seed });
      const hand = state.hands[0]!, places = stand(sorted(hand, sort, state.own.joker));
      assert.equal(places.length, 2 * ACROSS);
      assert.deepEqual([...tiles(places)].sort((a, b) => a - b), [...hand].sort((a, b) => a - b));
    }
  }
  const places = stand(sorted(nearly, 'runs', JOKER));
  const covered = blocksIn(places, JOKER, false).reduce((sum, block) => sum + block.length, 0);
  assert.equal(covered, 13);
  // A run of thirteen has to go over both rows.
  assert.equal(tiles(stand(sorted([...Array.from({ length: 13 }, (_, n) => red(n + 1)), black(5)], 'runs', JOKER))).length, 14);
});

test('a tile moved to another place: into a gap, between others, or in exchange', () => {
  const rack = (upper: Places, lower: Places): Places => [...upper, ...Array(ACROSS - upper.length).fill(null), ...lower, ...Array(ACROSS - lower.length).fill(null)];
  const now = rack([1, 2, 3, null, 4], [5]);
  assert.deepEqual(put(now, 5, 3), rack([1, 2, 3, 5, 4], []));
  assert.deepEqual(put(now, 5, 1), rack([1, 5, 2, 3, 4], []));
  assert.deepEqual(put(now, 1, 2), rack([null, 2, 1, 3, 4], [5]));
  assert.deepEqual(put(now, 2, 1), now);
  const full = rack([1, 2, 3, 4, 6, 7, 8, 9, 10], [5]);
  assert.deepEqual(put(full, 5, 0), rack([5, 2, 3, 4, 6, 7, 8, 9, 10], [1]));
  assert.deepEqual(settle(now, [1, 2, 4, 5, 20]), [1, 2, null, null, 4, null, null, null, null, 5, null, null, null, null, null, null, null, 20]);
});

test('what stands side by side and is whole is marked', () => {
  const places = [...[red(5), red(6), red(7), red(8), null, blue(9), black(9), red(9), black(1)], ...[red(1), red(1, 1), null, JOKER, blue(2), blue(3), null, null, null]];
  assert.deepEqual(blocksIn(places, JOKER, false), [{ at: 0, length: 4 }, { at: 5, length: 3 }, { at: 12, length: 3 }]);
  assert.deepEqual(blocksIn(places, JOKER, true).map((block) => block.at), [9, 12]);
});
