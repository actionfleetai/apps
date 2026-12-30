import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 12000 });

/** By the number on the card: 1 is an ace, 13 a king. */
const of = (suit: number, deck = 0) => (n: number) => cardOf(suit, n - 1, deck);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKER = 52;

/** A table with these hands, the first to play, and this card face up. */
function table(hands: number[][], options = {}, up = s(13)): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  at.state.hands = hands.map((hand) => [...hand]);
  at.state.pile = [up];
  at.state.from = [-1];
  // Whatever is drawn is of no use to anybody.
  at.state.stock = [d(2), c(4), d(9), c(11), d(6), c(8), s(3), d(12), c(6)];
  return at;
}

test('the deal goes by the number of players', () => {
  for (const [seats, cards] of [[2, 10], [3, 7], [4, 7], [5, 6], [6, 6]]) assert.equal(start(game, {}, { seats }).state.hands[0].length, cards);
  assert.equal(start(game, { points: 'laid', double: false }, { seats: 2 }).state.hands[0].length, 13);
  const big = start(game, { cards: 7 }, { seats: 6 }).state;
  assert.equal(big.stock.length + big.pile.length + 42, 104);
});

test('draw, lay down, add, discard', () => {
  const at = table([[h(4), h(5), h(6), c(9), c(1)], [h(7), d(13), d(1), c(2)]]);
  assert.match(at.refused({ throw: c(9) }), /Draw/);
  at.play({ draw: true });
  at.refused({ draw: true });
  assert.match(at.refused({ meld: [h(4), h(5), c(9)] }), /set or a run/);
  at.play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(9) });
  at.play({ take: 1 });
  assert.match(at.refused({ throw: c(9) }), /just took/);
  at.play({ add: h(7), to: 0 });
  assert.deepEqual(at.state.table[0].cards, [h(4), h(5), h(6), h(7)]);
  assert.deepEqual(at.state.table[0].by, [0, 0, 0, 1]);
});

test('going out scores what the others hold, and double when it was all at once', () => {
  const all = table([[h(4), h(5), h(6)], [c(13), d(1), c(2)]]).play({ draw: true }).play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(6) });
  assert.deepEqual(all.over, { winners: [0], reason: 'All cards played', scores: [26, 0] });
  const once = table([[h(4), h(5), h(6)], [c(13), d(1), c(2)]], { double: false }).play({ draw: true }).play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(6) });
  assert.deepEqual(once.over!.scores, [13, 0]);
  const later = table([[h(4), h(5), h(6), c(7)], [c(13), d(1), c(2)]]).play({ draw: true }).play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(6) }).play({ draw: true }).play({ throw: d(12) });
  later.state.stock.push(h(7));
  later.play({ draw: true }).play({ add: h(7), to: 0 }).play({ throw: c(7) });
  assert.deepEqual(later.over!.scores, [13, 0]);
});

test('laying all cards down goes out, unless one has to be discarded', () => {
  const at = table([[h(4), h(5)], [c(13)]], {}, h(6)).play({ take: 1 }).play({ meld: [h(4), h(5), h(6)] });
  assert.deepEqual(at.over?.winners, [0]);
  const must = table([[h(4), h(5)], [c(13)]], { mustThrow: true }, h(6)).play({ take: 1 });
  assert.match(must.refused({ meld: [h(4), h(5), h(6)] }), /Keep one/);
});

test('adding only after a meld of your own', () => {
  const at = table([[h(4), h(5), h(6), c(9)], [h(7), d(8), d(1), c(2)]], { layoff: 'own' }).play({ draw: true }).play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(9) }).play({ draw: true });
  at.refused({ add: h(7), to: 0 });
});

test('aces: low, high or both, never round the corner', () => {
  const can = (aces: string, cards: number[]) => table([[...cards, c(9)], [c(13)]], { aces }).play({ draw: true }).moves().some((move) => move.meld?.join() === cards.join());
  const low = [h(1), h(2), h(3)], high = [h(12), h(13), h(1)], round = [h(13), h(1), h(2)];
  assert.deepEqual(['low', 'high', 'both'].map((aces) => [can(aces, low), can(aces, high), can(aces, round)]), [[true, false, false], [false, true, false], [true, true, false]]);
});

test('a joker stands for a card, at either end of a run', () => {
  const at = table([[h(5), h(6), JOKER, c(9), c(1)], [h(7), h(4), d(1), c(2)]], { jokers: 2 }).play({ draw: true });
  const melds = at.moves().flatMap((move) => (move.meld?.includes(h(5)) ? [move.meld] : []));
  assert.deepEqual(melds, [[JOKER, h(5), h(6)], [h(5), h(6), JOKER]]);
  at.play({ meld: [JOKER, h(5), h(6)] }).play({ throw: c(9) }).play({ draw: true });
  at.refused({ add: h(4), to: 0 });
  at.play({ add: h(7), to: 0 });
});

test('several from the pile: the lowest has to be laid down at once', () => {
  const o = { points: 'laid', pile: 'any', aces: 'both', double: false, to: 500 };
  const at = table([[h(4), h(5), c(9), c(1)], [c(13), c(2), d(5)]], o);
  at.state.pile = [s(10), h(6), d(13), s(2)];
  at.state.from = [-1, 0, 1, 0];
  assert.deepEqual(at.moves(), [{ draw: true }, { take: 1 }, { take: 3 }]);
  assert.match(at.refused({ take: 4 }), /10♠/);
  at.play({ take: 3 });
  assert.match(at.refused({ throw: c(9) }), /First lay down the 6♥/);
  at.play({ meld: [h(4), h(5), h(6)] }).play({ throw: s(2) });
  assert.deepEqual(at.state.pile, [s(10), s(2)]);
  assert.deepEqual(at.state.known[0], [d(13)]);
});

test('points for melds: what you laid less what you hold, and an ace before a two is 1', () => {
  const o = { points: 'laid', pile: 'any', aces: 'both', double: false };
  const at = table([[h(1), h(2), h(3), s(1), c(1), d(1), c(12)], [c(13), c(2)]], o).play({ draw: true });
  at.play({ meld: [h(1), h(2), h(3)] }).play({ meld: [c(1), d(1), s(1)] }).play({ throw: c(6) });
  at.play({ draw: true }).play({ throw: d(12) }).play({ draw: true });
  at.play({ throw: s(3) }).play({ draw: true }).play({ throw: c(8) });
  at.state.stock.push(h(4));
  at.play({ draw: true }).play({ add: h(4), to: 0 }).play({ throw: c(12) });
  assert.deepEqual(at.over, { winners: [0], reason: 'All cards played', scores: [1 + 2 + 3 + 4 + 45, -12] });
});

test('the stock is made anew once; after that the fewest points left win', () => {
  const at = table([[c(9), c(1), d(4)], [c(13), c(2), d(1)]]);
  at.state.stock = [d(3)];
  at.play({ draw: true }).play({ throw: d(3) });
  assert.equal(at.state.again, 1);
  assert.deepEqual([at.state.stock.length, at.state.pile], [1, [d(3)]]);
  at.play({ draw: true }).play({ throw: s(13) });
  assert.equal(at.state.again, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'No cards left to draw', scores: [0, 1] });
});

test('a hand ends after 40 turns each', () => {
  const at = table([[c(9), c(1), d(4)], [c(13), c(2), d(1)]]);
  at.state.turns = 79;
  at.play({ draw: true }).play({ throw: c(6) });
  assert.deepEqual(at.over, { winners: [1], reason: '40 turns each', scores: [0, 1] });
});

test('nobody goes out: those with the least left share what the others have more', () => {
  const at = table([[c(9), c(1)], [c(2), c(8)], [c(13), c(7)]]);
  at.state.turns = 119;
  at.play({ draw: true }).play({ throw: c(6) });
  assert.deepEqual(at.over, { winners: [0, 1], reason: '40 turns each', scores: [4, 4, 0] });
});

test('played to a target, hand after hand', () => {
  const at = table([[h(4), h(5), h(6)], [c(13), d(1), c(2)]], { to: 100 });
  at.state.scores = [80, 40];
  at.state.sheet = [[80, 0], [0, 40]];
  at.play({ draw: true }).play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(6) });
  assert.deepEqual(at.over, { winners: [0], reason: 'Played to 100 points', scores: [106, 40] });
  const more = table([[h(4), h(5), h(6)], [c(13), d(1), c(2)]], { to: 100 }).play({ draw: true }).play({ meld: [h(4), h(5), h(6)] }).play({ throw: c(6) });
  assert.equal(more.over, null);
  more.play({ go: 'all' });
  assert.deepEqual([more.state.no, more.state.turn, more.state.hands.map((hand) => hand.length)], [1, 1, [10, 10]]);
});

test('a joker counts 15 wherever it lies, in the place of a low ace too', () => {
  const at = table([[JOKER, h(2), h(3), c(12)], [c(13), c(2)]], { points: 'laid', double: false, aces: 'both', jokers: 2 }).play({ draw: true });
  at.play({ meld: [JOKER, h(2), h(3)] }).play({ throw: c(12) });
  at.state.turns = 79;
  at.play({ draw: true }, 1).play({ throw: d(12) });
  assert.deepEqual(at.state.own.laid, [20, 0]);
});

test('one point shared by two still wins for them alone', () => {
  const at = table([[c(5)], [d(5)], [d(1), h(5)]]);
  at.state.turns = 119;
  at.play({ draw: true }).play({ throw: c(6) });
  assert.deepEqual(at.over, { winners: [0, 1], reason: '40 turns each', scores: [1, 1, 0] });
});

test('points for melds: five players have two packs', () => {
  const cards = (seats: number) => { const { stock, pile, hands } = start(game, { points: 'laid', double: false }, { seats }).state; return stock.length + pile.length + hands.flat().length; };
  assert.deepEqual([2, 4, 5, 6].map(cards), [52, 52, 104, 104]);
});

/** How many games the hard player wins against this level. */
function hardWins(level: 1 | 2, games: number, options = {}): number {
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    const at = start(game, options, { seed });
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: seat === seed % 2 ? 3 : level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    }
    if (at.over.winners.includes(seed % 2)) won++;
  }
  return won;
}
test('the hard player beats the easy one, and the medium one over several hands', () => {
  const easy = hardWins(1, 24), medium = hardWins(2, 12, { to: 100, jokers: 2 });
  assert.ok(easy >= 15, `${easy} of 24`);
  assert.ok(medium >= 8, `${medium} of 12`);
});
