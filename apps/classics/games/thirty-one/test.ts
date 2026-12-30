import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES } from '../../kit/rules/index.ts';
import { FULL as FULL_RUN, start, testGame, type Trial } from '../../kit/test/harness.ts';
import { best, FULL, livesOf, TRIO, written } from './law.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 12000 });

/** By the number on the card: 1 is an ace, 13 a king. */
const of = (suit: number) => (n: number) => cardOf(suit, n - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const LOW = [c(2), d(3), h(4)], MID = [s(10), s(9), h(2)], HIGH = [h(13), h(12), h(9)];

/** A table with these hands. The seats draw `next`, and the first is to play. */
function table(hands: number[][], next: number[] = [], options = {}): Trial<State, Move> {
  // Not every deal lasts until somebody plays.
  for (let seed = 1; ; seed++) {
    const at = start<State, Move>(game, options, { seats: hands.length, seed });
    if (at.state.end) continue;
    at.state.hands = hands.map((hand) => [...hand]);
    at.state.stock = [c(4), c(5), c(6), c(7), d(4), d(5), d(6), ...[...next].reverse()];
    at.state.pile = at.state.pile.length > 1 ? [s(3), d(9), c(9)] : [s(3)];
    return at;
  }
}
const lives = (at: Trial<State, Move>) => at.state.scores.map((_, seat) => livesOf(at.state, seat));

test('what a hand is worth', () => {
  const worth = (hand: number[], trio = false) => written(best(hand, trio).points);
  assert.equal(worth([s(1), s(13), s(10)]), '31');
  assert.equal(worth([s(1), h(13), s(5)]), '16');
  assert.equal(worth([s(2), h(9), d(4)]), '9');
  assert.equal(worth([s(7), h(7), d(7)]), '7');
  assert.equal(worth([s(7), h(7), d(7)], true), '30½');
  assert.equal(worth([s(1), h(1), d(1)], true), '30½');
  // Of four cards, the three that count most.
  assert.deepEqual(best([s(2), s(9), s(8), s(13)], false).cards.sort((a, b) => a - b), [s(8), s(9), s(13)]);
  assert.equal(worth([h(2), s(5), c(5), d(5)], true), '30½');
  assert.equal(best([s(1), s(13), s(10), h(1)], true).points, FULL);
  assert.ok(TRIO < FULL);
});

test('draw and throw; a card taken may not go straight back', () => {
  const at = table([HIGH, MID, LOW], [c(12)]);
  assert.match(at.refused({ throw: h(9) }), /Draw a card first/);
  at.play({ take: 1 });
  assert.match(at.refused({ throw: s(3) }), /just took/);
  at.play({ throw: h(9) });
  assert.deepEqual([at.turn, at.state.pile, at.state.known[0]], [[1], [h(9)], [s(3)]]);
  at.play({ draw: true });
  at.refused({ knock: true });
  at.play({ throw: c(12) });
  assert.deepEqual(at.turn, [2]);
});

test('a knock: everyone else has one more turn, and the lowest loses a life', () => {
  const at = table([HIGH, MID, LOW], [c(12), c(11)]).play({ knock: true });
  assert.deepEqual([at.turn, at.state.own.knocker], [[1], 0]);
  assert.ok(!at.moves().some((move) => move.knock), 'nobody knocks twice');
  at.play({ draw: true }).play({ throw: c(12) }).play({ draw: true });
  assert.equal(at.state.phase, 'play');
  at.play({ throw: c(11) });
  assert.deepEqual([at.state.end, at.state.phase, lives(at), at.over], [{ by: 0, how: 'knock' }, 'count', [3, 3, 2], null]);
  assert.deepEqual(at.view(1).hands[2], LOW);
  at.play({ go: true }, 0).play({ go: true }, 2);
  assert.equal(at.state.phase, 'count');
  at.play({ go: true }, 1);
  assert.ok(at.state.no === 1 && at.state.dealer === 0);
});

const answer = (at: Trial<State, Move>, turns: number) => {
  for (let n = 0; n < turns; n++) at.play({ draw: true }).play({ throw: at.state.stock.length ? at.state.got[0]! : 0 });
  return lives(at);
};
test('whoever knocks and is lowest loses two, or one', () => {
  assert.deepEqual(answer(table([LOW, MID, HIGH], [c(12), c(11)]).play({ knock: true }), 2), [1, 3, 3]);
  assert.deepEqual(answer(table([LOW, MID, HIGH], [c(12), c(11)], { double: false }).play({ knock: true }), 2), [2, 3, 3]);
  // More than it has cannot be lost.
  assert.deepEqual(answer(table([LOW, MID], [c(12)], { lives: 1 }).play({ knock: true }), 1), [0, 1]);
});

test('a tie for the lowest: both lose, but not whoever knocked', () => {
  const tied = [c(2), d(4), h(3)];
  assert.deepEqual(answer(table([HIGH, LOW, tied], [c(12), c(11)]).play({ knock: true }), 2), [3, 2, 2]);
  assert.deepEqual(answer(table([LOW, HIGH, tied], [c(12), c(11)]).play({ knock: true }), 2), [3, 3, 2]);
});

test('31 ends the hand at once, and everyone else loses a life', () => {
  const at = table([[s(1), s(13), h(2)], MID, LOW], [s(12)]).play({ draw: true });
  assert.equal(at.state.phase, 'play', 'the fourth card has to go first');
  at.play({ throw: h(2) });
  assert.deepEqual([at.state.end, lives(at)], [{ by: 0, how: 'full' }, [3, 2, 2]]);
  // Also in the last turn after a knock. Then the knock costs no more than one.
  const late = table([HIGH, [s(1), s(13), h(2)], LOW], [s(12)]).play({ knock: true }).play({ draw: true }).play({ throw: h(2) });
  assert.deepEqual([late.state.end, lives(late)], [{ by: 1, how: 'full' }, [2, 3, 2]]);
});

test('31 in the deal', () => {
  let seen = 0;
  for (let seed = 1; seed < 400; seed++) {
    const { state, over } = start<State, Move>(game, { lives: 1 }, { seats: 8, seed });
    const full = state.hands.flatMap((hand, seat) => (best(hand, false).points === FULL ? [seat] : []));
    assert.equal(state.end?.how === 'dealt', full.length > 0);
    if (!full.length) continue;
    seen++;
    assert.deepEqual(state.sheet[0], state.hands.map((_, seat) => (full.includes(seat) ? 0 : -1)));
    if (full.length === 1) assert.deepEqual(over, { winners: full, reason: 'Thirty-one', scores: state.hands.map((_, seat) => (seat === full[0] ? 1 : 0)) });
  }
  assert.ok(seen > 3);
});

test('without lives a seat is out: no cards, no turn, no score to read', () => {
  const at = table([HIGH, MID, LOW], [c(12), c(11)], { lives: 1 }).play({ knock: true });
  answer(at, 2);
  assert.deepEqual([lives(at), at.turn, at.over], [[1, 1, 0], [0, 1], null]);
  at.play({ go: true }, 0).play({ go: true }, 1);
  assert.deepEqual([at.state.hands[2], at.state.dealer, at.turn], [[], 0, [1]]);
  at.state.hands = [HIGH, MID, []];
  at.state.stock.push(c(12), c(11));
  at.play({ draw: true }).play({ throw: c(11) }).play({ knock: true }).play({ draw: true }).play({ throw: c(12) });
  assert.deepEqual(at.over, { winners: [0], reason: 'Nobody else has a life left', scores: [1, 0, 0] });
});

test('a last chance: with no life left you play on, and then you are out', () => {
  const at = table([HIGH, MID, LOW], [c(12), c(11)], { lives: 1, chance: true }).play({ knock: true });
  answer(at, 2);
  at.play({ go: 'all' });
  assert.deepEqual([lives(at)[2], at.state.hands[2].length], [0, 3]);
  Object.assign(at.state, { hands: [[...HIGH], [...MID], [...LOW]], turn: 0, end: null, phase: 'draw' });
  at.state.stock.push(c(11), c(12));
  at.play({ knock: true });
  answer(at, 2);
  assert.deepEqual([lives(at), at.turn], [[1, 1, -1], [0, 1]]);
});

test('three of a kind counts 30½: below 31, above the rest', () => {
  const sevens = [c(7), d(7), h(7)];
  assert.deepEqual(answer(table([[s(1), s(13), s(9)], sevens], [c(12)], { trio: true }).play({ knock: true }), 1), [1, 3]);
  assert.deepEqual(answer(table([[s(1), s(13), s(9)], sevens], [c(12)]).play({ knock: true }), 1), [3, 2]);
});

test('the discards become the stock again', () => {
  const at = table([HIGH, MID], [c(12)]);
  at.state.stock = [c(12)];
  at.state.pile = [c(4), c(5), c(6)];
  at.state.from = [-1, 0, 1];
  at.play({ draw: true }).play({ throw: c(12) });
  assert.deepEqual([at.state.pile, at.state.stock.sort((a, b) => a - b)], [[c(12)], [c(4), c(5), c(6)]]);
});

test('nobody knocks: after forty turns each the hands are shown', () => {
  const at = table([MID, HIGH]);
  for (let n = 0; at.state.phase !== 'count'; n++) {
    assert.ok(n < 200);
    const top = at.state.phase === 'draw' ? null : at.moves().find((move) => move.throw === at.state.got[0]);
    at.play(top ?? { draw: true });
    if (at.state.phase === 'draw') at.state.hands = [[...MID], [...HIGH]];
  }
  assert.deepEqual([at.state.end, lives(at)], [{ by: -1, how: 'long' }, [2, 3]]);
});

test('a knock in the fortieth turn is still answered by everyone', () => {
  const at = table([HIGH, MID, LOW], [c(12), c(11)]);
  at.state.turns = 40 * 3 - 1;
  at.play({ knock: true });
  assert.equal(at.state.end, null);
  assert.deepEqual(answer(at, 2), [3, 3, 2]);
  assert.deepEqual(at.state.end, { by: 0, how: 'knock' });
});

test('forty turns each: who is out does not count', () => {
  const at = table([HIGH, MID, LOW], [c(12), c(11)], { lives: 1 }).play({ knock: true });
  answer(at, 2);
  at.play({ go: 'all' });
  Object.assign(at.state, { hands: [[...HIGH], [...MID], []], turns: 40 * 2 - 1, phase: 'draw' });
  at.play({ draw: true }).play({ throw: at.state.got[0]! });
  assert.deepEqual(at.state.end, { by: -1, how: 'long' });
});

const SWAP = { middle: true, trio: true, double: false, pack: 'short' };
const MIDDLE = { middle: true, trio: true };
test('swap with the table: one card, or all three', () => {
  const at = table([HIGH, MID, LOW], [], MIDDLE);
  assert.equal(at.moves().length, 9 + 3);
  assert.match(at.refused({ draw: true }), /not a move/);
  at.refused({ give: h(9), get: h(1) });
  at.refused({ give: c(2), get: d(9) });
  at.play({ give: h(9), get: d(9) });
  assert.deepEqual([at.state.hands[0].sort((a, b) => a - b), at.state.pile, at.state.known[0], at.turn], [[d(9), h(12), h(13)], [s(3), h(9), c(9)], [d(9)], [1]]);
  at.play({ all: true });
  assert.deepEqual([at.state.hands[1], at.state.pile, at.state.known[1]], [[s(3), h(9), c(9)], MID, [s(3), h(9), c(9)]]);
});

test('swap with the table: when all pass there are three new cards, and a knock ends it', () => {
  const at = table([HIGH, MID, LOW], [], MIDDLE);
  at.play({ pass: true }).play({ pass: true }).play({ pass: true });
  assert.deepEqual([at.state.pile.slice(-3), at.state.own.passes, at.turn], [[d(4), d(5), d(6)], 0, [0]]);
  at.play({ knock: true });
  assert.ok(!at.moves().some((move) => move.knock));
  at.play({ pass: true }).play({ pass: true });
  assert.deepEqual([at.state.end, lives(at)], [{ by: 0, how: 'knock' }, [3, 3, 2]]);
});

test('swap with the table: 31 ends it, and so does an empty stock', () => {
  const at = table([HIGH, MID, LOW], [], MIDDLE);
  at.state.pile = [h(1), c(9), d(9)];
  at.play({ give: h(9), get: h(1) });
  assert.deepEqual([at.state.end, lives(at)], [{ by: 0, how: 'full' }, [3, 2, 2]]);
  const dry = table([HIGH, MID], [], MIDDLE);
  dry.state.stock = [c(4), c(5)];
  dry.play({ pass: true }).play({ pass: true });
  assert.deepEqual([dry.state.end, lives(dry)], [{ by: -1, how: 'dry' }, [3, 2]]);
});

test('with no knock, a tie of everyone costs nothing', () => {
  const at = table([[s(10), h(2), d(3)], [h(10), s(2), d(2)]], [], MIDDLE);
  at.state.stock = [];
  at.play({ pass: true }).play({ pass: true });
  assert.deepEqual([at.state.end!.how, lives(at)], ['dry', [3, 3]]);
});

test('the computer player knocks with a good hand and not with a poor one', () => {
  const says = (hand: number[], level: 1 | 2 | 3) => {
    const at = table([hand, MID, LOW]);
    return game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  };
  for (const level of [2, 3] as const) {
    assert.deepEqual(says(HIGH, level), { knock: true });
    assert.ok(!says(LOW, level)!.knock);
  }
});

test('the count of a hand stays for a while when only the computer plays on', () => {
  const at = table([HIGH, MID, LOW]);
  at.state.phase = 'count';
  assert.ok(game.pace!(at.state, 1, 2) > 3000);
});

test('after two hundred hands the most lives win', () => {
  const at = table([HIGH, MID, LOW], [c(12), c(11)]).play({ knock: true });
  at.state.sheet = Array.from({ length: 199 }, () => [0, 0, 0]);
  answer(at, 2);
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Two hundred hands played', scores: [3, 3, 2] });
});

/** How often one player of a level wins against others of another. */
function wins(level: 1 | 2 | 3, others: 1 | 2 | 3, seats: number, games: number, options = {}): number {
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    const at = start<State, Move>(game, options, { seats, seed });
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(at.state.phase === 'count' ? { go: 'all' } : game.bot(at.view(seat), { seat, level: seat === seed % seats ? level : others, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!);
    }
    if (at.over.winners.includes(seed % seats)) won++;
  }
  return won;
}
test('the hard player beats three easy ones', () => {
  const won = wins(3, 1, 4, 24);
  assert.ok(won >= 12, `${won} of 24, where chance gives 6`);
});
test('each level beats the one below, at swapping too', { skip: !FULL_RUN && 'only with FULL=1' }, () => {
  for (const options of [{}, SWAP]) {
    for (const [level, others] of [[2, 1], [3, 2]] as const) {
      const won = wins(level, others, 4, 100, options);
      assert.ok(won > 28, `level ${level}: ${won} of 100, where chance gives 25`);
    }
  }
});
