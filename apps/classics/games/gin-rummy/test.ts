import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { answer, LAW, spread } from './law.ts';
import { game, type Move, type State } from './rules.ts';
import { arrange } from '../../kit/engines/melds/sets.ts';

testGame(game, import.meta.url, { longest: 12000 });

/** By the number on the card: 1 is an ace, 13 a king. */
const of = (suit: number) => (n: number) => cardOf(suit, n - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);

/** Nine cards in melds. */
const three = [h(4), h(5), h(6), c(9), d(9), s(9), s(1), s(2), s(3)];
/** A table past the first card, with these hands. The first draws `next`. */
function table(hands: number[][], next: number, options = {}): Trial<State, Move> {
  const at = start(game, { to: 0, ...options });
  at.play({ pass: true }).play({ pass: true });
  at.state.hands = hands.map((hand) => [...hand]);
  at.state.stock = [c(13), c(12), c(11), c(10), next];
  return at;
}

test('the first card is offered to one, then to the dealer', () => {
  const at = start(game);
  const up = at.state.pile[0];
  assert.deepEqual([at.turn, at.state.dealer], [[0], 1]);
  at.refused({ draw: true });
  at.play({ pass: true });
  assert.deepEqual(at.turn, [1]);
  at.play({ pass: true });
  assert.deepEqual(at.turn, [0]);
  assert.match(at.refused({ take: 1 }), /both let/);
  at.play({ draw: true });

  const taken = start(game).play({ pass: true }).play({ take: 1 });
  assert.match(taken.refused({ throw: up }), /just took/);
  taken.play({ throw: taken.state.hands[1][0] });
  assert.deepEqual([taken.turn, taken.state.phase], [[0], 'draw']);
});

test('a knock scores the difference, after cards are laid off', () => {
  // Left: 5 against K Q 8 7 and more; the 7♥ goes on the run, the 9♥ on the set.
  const at = table([[...three, d(5)], [h(7), h(9), c(13), d(13), d(12), c(2), c(3), c(4), d(1), s(6)]], c(12)).play({ draw: true }).play({ knock: c(12) });
  const shown = at.state.own.shown![1];
  assert.deepEqual(shown.adds.map((one) => one.card).sort((a, b) => a - b), [h(7), h(9)]);
  assert.equal(shown.left, 10 + 10 + 10 + 1 + 6);
  assert.deepEqual(at.over, { winners: [0], reason: 'Knocked', scores: [32, 0] });
});

test('no knock above the limit', () => {
  const at = table([[h(4), h(5), h(6), c(9), d(9), s(9), s(1), s(2), d(7), c(8)], three.map((card) => (card + 20) % 52)], c(12)).play({ draw: true });
  assert.ok(!at.moves().some((move) => move.knock !== undefined));
  at.refused({ knock: c(12) });
});

test('an undercut: the other has no more', () => {
  const at = table([[...three, d(5)], [d(1), d(2), d(3), c(7), d(7), h(7), s(11), h(11), d(11), h(3)]], c(12)).play({ draw: true }).play({ knock: c(12) });
  // The 3♥ goes on the run, and nothing is left.
  assert.deepEqual(at.over, { winners: [1], reason: 'Undercut', scores: [0, 30] });
});

test('as much on both sides is an undercut too', () => {
  const at = table([[...three, d(5)], [d(1), d(2), d(3), c(7), d(7), s(7), s(11), h(11), d(11), c(5)]], c(12)).play({ draw: true }).play({ knock: c(12) });
  assert.deepEqual(at.over, { winners: [1], reason: 'Undercut', scores: [0, 25] });
});

test('a card just taken does not go out again with a knock', () => {
  const at = table([[...three, d(5)], [c(1), c(4), d(1), d(13), h(13), s(6), s(7), s(12), d(12), h(1)]], c(12));
  at.state.pile = [c(8)];
  at.state.turns = 2;
  at.play({ take: 1 });
  assert.ok(!at.moves().some((move) => move.knock === c(8)));
  at.refused({ knock: c(8) });
  at.play({ knock: d(5) });
  assert.equal(at.state.own.shown![0].left, 8);
});

test('gin: nothing may be laid off, and nobody undercuts it', () => {
  const at = table([[...three, h(7)], [d(1), d(2), d(3), c(7), d(7), s(7), s(11), h(11), d(11), h(3)]], c(12)).play({ draw: true }).play({ knock: c(12) });
  assert.deepEqual(at.over, { winners: [0], reason: 'Gin', scores: [28, 0] });
  const old = table([[...three, h(7)], [d(1), d(2), d(3), c(7), d(7), s(7), s(11), h(11), d(11), h(3)]], c(12), { bonus: 20 }).play({ draw: true }).play({ knock: c(12) });
  assert.deepEqual(old.over!.scores, [23, 0]);
});

test('big gin: all eleven cards', () => {
  const hands = [[...three, h(7)], [d(1), d(2), d(3), c(7), d(7), s(7), s(11), h(11), d(11), h(3)]];
  assert.deepEqual(table(hands, h(8)).play({ draw: true }).play({ big: true }).over, { winners: [0], reason: 'Big gin', scores: [34, 0] });
  table(hands, h(8), { big: false }).play({ draw: true }).refused({ big: true });
});

test('the first card sets the limit, and spades count double', () => {
  let ace = 0, spades = 0;
  for (let seed = 1; seed < 60; seed++) {
    const { state } = start(game, { knock: -1, spades: true }, { seed });
    const up = state.pile[0];
    assert.equal(state.own.limit, up % 13 === 0 ? 0 : Math.min((up % 13) + 1, 10));
    assert.equal(state.own.double, up >= 39);
    if (up % 13 === 0) ace++;
    if (up >= 39) spades++;
  }
  assert.ok(ace && spades);
  const at = table([[...three, d(5)], [d(1), d(2), d(3), c(7), d(7), h(7), s(11), h(11), d(11), h(3)]], c(12));
  at.state.own.double = true;
  assert.deepEqual(at.play({ draw: true }).play({ knock: c(12) }).over!.scores, [0, 60]);
});

test('two cards left: nobody wins, and the same player deals again', () => {
  const at = table([[...three, d(5)], [d(1), d(2), d(3), c(7), d(7), h(7), s(11), h(11), d(11), h(3)]], c(12));
  at.state.stock = [c(13), c(12), c(11)];
  at.play({ draw: true }).play({ throw: c(11) });
  assert.deepEqual([at.state.end, at.over], [{ by: -1, how: 'dry' }, null]);
  at.play({ go: 'all' });
  assert.deepEqual([at.state.dealer, at.state.phase, at.state.no], [1, 'offer', 1]);
});

test('to 100: both see how the hand came out, then the next is dealt', () => {
  const at = table([[...three, d(5)], [h(7), h(9), c(13), d(13), d(12), c(2), c(3), c(4), d(1), s(6)]], c(12), { to: 100 }).play({ draw: true }).play({ knock: c(12) });
  assert.deepEqual([at.state.phase, at.turn, at.over], ['count', [0, 1], null]);
  assert.deepEqual(at.view(1).hands[0].length, 10);
  at.play({ go: true }, 0);
  assert.equal(at.state.phase, 'count');
  at.play({ go: true }, 1);
  assert.deepEqual([at.state.phase, at.state.dealer, at.state.scores], ['offer', 0, [32, 0]]);
});

test('to 100: the game is over with the hand that gets there', () => {
  const at = table([[...three, d(5)], [h(7), h(9), c(13), d(13), d(12), c(2), c(3), c(4), d(1), s(6)]], c(12), { to: 100 });
  at.state.scores = [70, 90];
  at.play({ draw: true }).play({ knock: c(12) });
  assert.deepEqual(at.over, { winners: [0], reason: 'Played to 100 points', scores: [102, 90] });
});

test('the best arrangement: a card that fits two melds goes where it saves the most', () => {
  // The 7♥ belongs to the run, and the other sevens are left; or to the set, and the 5♥ and 6♥ are.
  assert.equal(arrange([h(5), h(6), h(7), c(7), d(7)], LAW).left, 11);
  // With four of them, both.
  assert.equal(arrange([h(5), h(6), h(7), c(7), d(7), s(7)], LAW).left, 0);
});

test('whoever knocks leaves the fewest places to lay off', () => {
  // The 7♥ goes with the sevens: on the run, it would take the 8♥ and the 9♥ of the other.
  const at = table([[h(4), h(5), h(6), h(7), c(7), d(7), s(7), c(1), c(2), d(2)], [h(8), h(9), c(13), d(13), d(12), c(8), c(9), c(3), d(1), s(5)]], c(12)).play({ draw: true }).play({ knock: c(12) });
  assert.deepEqual(at.state.own.shown![1].adds, []);
  // Three sets take three cards more, three runs up to twelve. A long run stays one.
  assert.ok(spread([3, 4, 5].flatMap((n) => [c(n), d(n), h(n)])).melds.every((meld) => meld.kind === 'set'));
  assert.equal(spread([h(1), h(2), h(3), h(4), h(5), h(6), c(9)]).melds.length, 1);
});

test('hands without points do not wear out a game to 100', () => {
  const at = start(game);
  at.state.scores = [90, 20];
  at.state.sheet = Array.from({ length: 40 }, () => [0, 0]);
  at.state.phase = 'count';
  assert.equal(at.over, null);
});

test('laying off goes on: the 7 and then the 8, or both ends', () => {
  const melds = arrange([h(4), h(5), h(6)], LAW).melds;
  assert.equal(answer([h(8), h(7), h(3), h(2), c(13)], melds).left, 10);
  // The 7 is worth more in a set of its own than on the run.
  assert.equal(answer([h(7), c(7), d(7), h(8)], melds).left, 8);
});

test('the hard player beats the easy one', () => {
  let won = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const at = start(game, { to: 0 }, { seed });
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: seat === seed % 2 ? 3 : 1, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    }
    if (at.over.winners.includes(seed % 2)) won++;
  }
  assert.ok(won >= 15, `${won} of 24`);
});

test('where only gin counts, the hard player keeps two kings and throws a low card that fits nothing', () => {
  const throws = (knock: number) => {
    const at = table([[h(4), h(5), h(6), s(1), s(2), s(3), c(13), d(13), c(2), d(5)], three], d(1), { knock }).play({ draw: true });
    return (game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng }) as Move).throw;
  };
  assert.ok([c(2), d(5), d(1)].includes(throws(0)!), `${throws(0)}`);
  assert.ok([c(13), d(13)].includes(throws(10)!), `${throws(10)}`);
});
