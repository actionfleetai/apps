import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, high, rngOver, seeded, SPADES, suit, type Card } from '../../kit/rules/index.ts';
import { FULL, start, testGame, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 4000, beats: 8 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. Spades are trumps in all of these. */
const of = (which: number) => (number: number): Card => cardOf(which, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
type At = Trial<State, Move>;

/** Seat 0 attacks seat 1, with these hands. */
function set(options: Record<string, number | string | boolean>, hands: Card[][], stock: Card[] = []): At {
  const at = start(game, options, { seats: hands.length }) as At;
  Object.assign(at.state, { hands, stock, known: [], pile: [], closed: true, turn: 0, own: { trump: SPADES, defender: 1, led: 0, taking: false, done: [], fought: 1, shown: -1 } });
  return at;
}
const lies = (at: At) => (at.state.closed ? [] : at.state.pile.flatMap((play) => play.cards));
/** The moves with cards, as text: "7" for clubs seven. */
const cards = (at: At, seat = at.turn[0]!) => at.moves(seat).flatMap((move) => (move.cards ? [move.cards] : []));

test('the deal: six each, the last card names the trumps, and the lowest trump begins', () => {
  for (const pack of [24, 36, 52]) {
    const most = Math.min(6, pack / 6);
    for (let seats = 2; seats <= most; seats++) {
      for (let seed = 1; seed <= 12; seed++) {
        const { hands, stock, own, turn } = start(game, { pack }, { seats, seed }).state as State;
        assert.ok(hands.every((hand) => hand.length === 6));
        assert.equal(new Set([...hands.flat(), ...stock]).size, pack);
        const trumps = hands.map((hand) => Math.min(99, ...hand.filter((card) => suit(card) === own.trump).map(high)));
        if (stock.length) assert.equal(suit(stock[0]!), own.trump);
        else assert.equal(suit(hands[seats - 1]!.at(-1)!), own.trump, 'with none left over, the last card dealt');
        if (own.shown >= 0) {
          assert.equal(trumps[turn], Math.min(...trumps));
          assert.equal(high(own.shown), trumps[turn]);
        }
        assert.equal(own.defender, (turn + 1) % seats);
      }
    }
  }
});

test('everyone sees the card under the stock and the trump that was shown, and no other', () => {
  const at = start(game, {}, { seats: 3, seed: 4 }) as At;
  const view = at.view(null);
  assert.equal(view.stock[0], at.state.stock[0]);
  assert.ok(view.stock.slice(1).every((card: Card | null) => card === null));
  assert.deepEqual(view.hands.flat().filter((card: Card | null) => card !== null), at.state.own.shown < 0 ? [] : [at.state.own.shown]);
});

test('attack with one card, or with several of one rank, and never more than the defender holds', () => {
  const at = set({}, [[c(7), d(7), h(7), c(9)], [c(10), d(10)]]);
  assert.deepEqual(cards(at), [[c(7)], [d(7)], [c(7), d(7)], [h(7)], [c(7), h(7)], [d(7), h(7)], [c(9)]]);
  assert.match(at.refused({ cards: [c(7), c(9)] }), /one rank/);
  assert.match(at.refused({ done: true }), /Attack/);
});

test('a higher card of the suit beats, or a trump, and only a higher trump beats a trump', () => {
  const at = set({}, [[c(9), s(9), d(13)], [c(8), c(10), d(1), s(6), s(1)], [h(8)]]);
  at.play({ cards: [c(9), s(9)] });
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.moves(), [
    { cards: [c(10)], on: c(9) }, { cards: [s(6)], on: c(9) }, { cards: [s(1)], on: c(9) },
    { cards: [s(1)], on: s(9) }, { take: true },
  ]);
  assert.match(at.refused({ cards: [d(1)], on: c(9) }), /higher card of the suit, or with a trump/);
  at.play({ cards: [c(10)], on: c(9) });
  assert.deepEqual(at.turn, [1], 'one is still to be beaten');
  at.play({ cards: [s(1)], on: s(9) });
  assert.deepEqual(at.turn, [0, 2], 'now the others may add');
});

test('what is thrown in has a rank that lies on the table, on either side', () => {
  const at = set({}, [[c(9), d(9), h(11), d(8)], [c(10), c(11), c(12), c(13)], [h(10), s(9), h(7)]]);
  at.play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) });
  assert.deepEqual(cards(at, 0), [[d(9)]]);
  assert.deepEqual(cards(at, 2), [[s(9)], [h(10)]]);
  assert.match(at.refused({ cards: [d(8)] }, 0), /ranks that lie/);
  at.play({ cards: [h(10)] }, 2);
  assert.deepEqual(at.turn, [1], 'the defender answers before anyone adds more');
});

test('those who add nothing more say done, in any order, and think again once another card is beaten', () => {
  const at = set({}, [[c(9), d(9), h(13)], [c(10), d(10), c(12), c(13)], [h(10), h(7)]]);
  at.play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) });
  at.play({ done: true }, 2);
  assert.deepEqual(at.turn, [0]);
  at.play({ cards: [d(9)] }, 0).play({ cards: [d(10)], on: d(9) });
  assert.deepEqual(at.turn, [0, 2]);
  at.play({ done: true }, 0).play({ done: true }, 2);
  assert.ok(at.state.closed);
  assert.deepEqual(at.turn, [1], 'whoever beat them all attacks next');
  assert.equal(at.state.own.defender, 2);
  at.play({ cards: [c(12)] });
  assert.deepEqual(at.state.gone, [c(9), c(10), d(9), d(10)], 'beaten cards leave the game');
});

test('taking: the others may add a little more, then it all goes into the hand', () => {
  const at = set({}, [[c(9), d(9), h(13)], [h(8), h(6), d(7)], [h(9), h(7)]]);
  at.play({ cards: [c(9)] }).play({ take: true });
  assert.deepEqual(at.turn, [0, 2]);
  at.play({ done: true }, 2).play({ cards: [d(9)] }, 0);
  assert.deepEqual(at.turn, [0], 'nobody has to beat it, and whoever is done stays done');
  at.play({ done: true });
  assert.deepEqual(at.state.hands[1], [h(8), h(6), d(7), c(9), d(9)]);
  assert.deepEqual(at.turn, [2], 'whoever took misses the attack');
  assert.equal(at.state.own.defender, 0);
  assert.deepEqual(at.view(2).hands[1], [c(9), d(9), null, null, null], 'everyone knows what was taken');
});

test('taking: whoever was done may think again, now that nothing has to be beaten', () => {
  const at = set({}, [[c(9), h(9), h(13)], [c(10), h(8), d(7), d(8)], [d(9), h(7)]]);
  at.play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) }).play({ done: true }, 0).play({ cards: [d(9)] }, 2).play({ take: true });
  assert.deepEqual(at.turn, [0, 2]);
  assert.deepEqual(at.state.did, ['', 'takes', '']);
  at.play({ cards: [h(9)] }, 0).play({ done: true }, 0).play({ done: true }, 2);
  assert.deepEqual(at.state.hands[1], [h(8), d(7), d(8), c(9), c(10), d(9), h(9)]);
});

test('six cards at most, and it is over at once when no more may be added', () => {
  const first = [c(6), d(6), h(6)];
  const at = set({}, [[...first, h(7), s(7)], [c(9), d(9), h(9), c(10), d(10), h(10), h(1), c(1)]]);
  at.play({ cards: first }).play({ cards: [c(9)], on: c(6) }).play({ cards: [d(9)], on: d(6) }).play({ cards: [h(9)], on: h(6) });
  at.state.pile.push({ by: 0, cards: [c(7)] }, { by: 1, cards: [c(10)], on: c(7) }, { by: 0, cards: [d(7)] }, { by: 1, cards: [d(10)], on: d(7) });
  at.state.hands[1] = [h(10), h(1), c(1)];
  assert.deepEqual(cards(at), [[h(7)], [s(7)]], 'one more, not both');
  at.play({ cards: [h(7)] }).play({ cards: [h(10)], on: h(7) });
  assert.ok(at.state.closed);
  assert.deepEqual(at.turn, [1]);
});

test('an attack is never larger than the hand it is for, also while it is being taken', () => {
  const at = set({}, [[c(9), d(9), h(9)], [c(10), d(6)], [s(9), s(10)]]);
  at.play({ cards: [c(9)] }).play({ take: true }).play({ cards: [d(9)] }, 0);
  assert.deepEqual(at.state.hands[1], [c(10), d(6), c(9), d(9)]);
  const beaten = set({}, [[c(9), d(9), h(9)], [c(10)], [s(9)]]).play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) });
  assert.deepEqual(beaten.state.out, [1], 'the last card beat it, so nobody may add another');
  assert.deepEqual(beaten.turn, [2]);
});

test('gentle start: five cards at most in the first attack, six from the second on', () => {
  const hands = () => [[c(6), d(6), h(6), s(6), c(7)], [c(9), d(9), h(9), s(9), c(10), d(10)]];
  for (const [fought, more] of [[0, 1], [1, 2]] as const) {
    const at = set({ five: true }, hands());
    at.state.own.fought = fought;
    at.play({ cards: [c(6), d(6), h(6), s(6)] }).play({ take: true });
    at.state.hands[0] = [cardOf(CLUBS, 5, 1), cardOf(DIAMONDS, 5, 1)];
    assert.equal(Math.max(...cards(at).map((one) => one.length)), more);
  }
});

test('neighbours: only those beside the defender throw in', () => {
  const hands = () => [[c(9), d(6)], [c(10), c(11)], [h(9), h(6)], [d(9), d(7)], [s(9), h(7)]];
  const after = (throwers: string) => set({ throwers }, hands()).play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) }).turn;
  assert.deepEqual(after('near'), [0, 2]);
  assert.deepEqual(after('all'), [0, 2, 3, 4]);
});

test('hands are filled to six: whoever began first, the defender last', () => {
  const at = set({}, [[c(9), d(6)], [c(10), c(11)], [h(9), h(6)]], [s(13), c(1), d(1), h(1), h(12), h(13), d(11), d(12), h(11), c(6), c(7), c(8)].slice(0, 11));
  at.play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) }).play({ done: true }, 0).play({ done: true }, 2);
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [6, 3, 6]);
  assert.ok(at.state.hands[1]!.includes(s(13)), 'the trump under the stock is drawn last');
  assert.deepEqual(at.state.out, []);
});

test('passing on: the same rank, before anything is beaten, if the next player holds enough', () => {
  const hands = () => [[c(9), d(9), h(6)], [h(9), s(9), h(13)], [c(12), h(12), d(12)]];
  assert.ok(set({}, hands()).play({ cards: [c(9)] }).moves().every((move) => !move.pass), 'only with the option');
  const at = set({ passing: true }, hands()).play({ cards: [c(9)] });
  assert.deepEqual(at.moves().filter((move) => move.pass), [{ cards: [h(9)], pass: true }, { cards: [s(9)], pass: true }, { cards: [h(9), s(9)], pass: true }]);
  at.play({ cards: [h(9)], pass: true });
  assert.equal(at.state.turn, 1);
  assert.equal(at.state.own.defender, 2);
  assert.deepEqual(at.turn, [2]);
  at.play({ cards: [c(12)], on: c(9) }).play({ cards: [h(12)], on: h(9) });
  assert.deepEqual(at.turn, [1, 0]);

  const full = set({ passing: true }, [[c(9), d(9)], [h(9), s(9), h(13)], [c(12), h(12)]]).play({ cards: [c(9), d(9)] });
  assert.ok(full.moves().every((move) => !move.pass), 'three cards for a hand of two');
  assert.match(full.refused({ cards: [h(9)], pass: true }), /cannot pass/);

  const late = set({ passing: true }, [[c(9), d(9)], [h(9), c(13), d(13)], [c(12), h(12), d(12)]]).play({ cards: [c(9), d(9)] }).play({ cards: [c(13)], on: c(9) });
  assert.ok(late.moves().every((move) => !move.pass), 'one is beaten already');
});

test('passing on between two goes back to the attacker', () => {
  const at = set({ passing: true }, [[c(9), d(13), h(13), h(12)], [h(9), c(6), d(6)]], [s(8), h(8), d(8)]).play({ cards: [c(9)] }).play({ cards: [h(9)], pass: true });
  assert.equal(at.state.own.defender, 0);
  at.play({ take: true });
  assert.deepEqual(at.turn, [1]);
  at.play({ done: true });
  assert.deepEqual(at.state.hands[1], [c(6), d(6), d(8), h(8), s(8)], 'the defender fills up last, though they began');
  assert.deepEqual(at.turn, [1], 'and with two, the same one attacks again');
});

test('whoever runs out is safe, and the last with cards loses', () => {
  const at = set({}, [[c(9)], [c(10), c(11)], [h(9), h(6)]]);
  at.play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) });
  assert.deepEqual(at.turn, [2], 'no cards, nothing to add');
  at.play({ done: true });
  assert.deepEqual(at.state.out, [0]);
  assert.equal(at.over, null);
  at.play({ cards: [c(11)] }).play({ take: true });
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'Only one is left with cards' });
});

test('if the last two run out together, it is a draw', () => {
  const at = set({}, [[c(9)], [c(10)]]).play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) });
  assert.deepEqual(at.over, { winners: [], reason: 'Nobody is left with cards' });
});

test('three can run out in one attack too', () => {
  const at = set({}, [[c(9)], [c(10), s(6)], [h(9)]]).play({ cards: [c(9)] }).play({ cards: [c(10)], on: c(9) });
  at.play({ cards: [h(9)] }).play({ cards: [s(6)], on: h(9) });
  assert.deepEqual(at.over, { winners: [], reason: 'Nobody is left with cards' });
});

test('a game that goes round for ever is stopped, and the most cards lose', () => {
  const at = set({}, [[c(9)], [c(10), c(11)]]);
  at.state.turns = 400;
  assert.deepEqual(at.over, { winners: [0], reason: 'It went on too long, and the most cards lose' });
});

test('the computer attacks low, keeps its trumps, and does not beat half of what it has to take', () => {
  const mind = rngOver(seeded(1, 2, 3, 4)), stock = [s(8), c(1), d(1), h(1), h(12), h(13)];
  const thinks = (at: At, level: 1 | 2 | 3) => game.bot(copy(at.view(at.turn[0]!)), { seat: at.turn[0]!, level, options: at.state.o, moves: at.moves(), rng: mind });
  assert.deepEqual(thinks(set({}, [[c(6), s(6), c(1), h(11)], [c(10), c(11), d(9), d(8)]], stock), 2), { cards: [c(6)] });
  for (const level of [2, 3] as const) assert.deepEqual(thinks(set({}, [[d(7), s(6)], [d(9), s(13), h(11), c(8)]], stock).play({ cards: [d(7)] }), level), { cards: [d(9)], on: d(7) });
  assert.deepEqual(thinks(set({}, [[d(7), h(7)], [d(9), c(11), c(8)]], stock).play({ cards: [d(7), h(7)] }), 2), { take: true });
});

test('a better computer player is last with cards less often', () => {
  const rounds = FULL ? 60 : 16;
  for (const [good, bad] of [[2, 1], [3, 2]] as const) {
    let lost = 0, played = 0;
    for (let seed = 1; seed <= rounds; seed++) {
      const at = start(game, {}, { seats: 2, seed }) as At, mind = rngOver(seeded(seed, 5, 6, 7));
      while (!at.over) {
        const seat = at.turn[0]!;
        at.play(game.bot(copy(at.view(seat)), { seat, level: seat === seed % 2 ? good : bad, options: at.state.o, moves: at.moves(seat), rng: mind })!, seat);
      }
      if (!at.over.winners.length) continue;
      played++;
      if (!at.over.winners.includes(seed % 2)) lost++;
    }
    assert.ok(lost * 2 < played, `level ${good} lost ${lost} of ${played} to level ${bad}`);
  }
});
