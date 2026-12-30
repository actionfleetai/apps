import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { game, SEVEN_OF_COINS, value, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000, beats: 7 });

/** Cards by what they are worth: 1 is an ace, 8 a jack, 9 a queen, 10 a king. */
const of = (suit: number) => (worth: number): Card => cardOf(suit, worth > 7 ? worth + 2 : worth - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);

type Options = Record<string, number | string | boolean>;
/** A table as it is wanted: these hands and these cards open. The stock is empty unless given. */
function set(options: Options, hands: Card[][], table: Card[], more: Partial<State> = {}): Trial<State, Move> {
  const at = start<State, Move>(game, options, { seats: hands.length });
  Object.assign(at.state, { hands, table, stock: [], ...more });
  return at;
}
/** What a card may take, each set as its values. */
const ways = (at: Trial<State, Move>, card: Card) => at.moves().filter((move) => move.card === card).map((move) => move.take!.map(value).sort((a, b) => a - b).join('+')).sort();
const move = (card: Card, ...take: Card[]): Move => ({ card, take: take.sort((a, b) => a - b) });

test('the deal: forty cards, three each and four open; nine or ten each in Scopone', () => {
  for (let seed = 1; seed < 80; seed++) {
    for (const [options, seats, each, open] of [[{}, 2, 3, 4], [{}, 3, 3, 4], [{}, 4, 3, 4], [{ deal: 'nine' }, 4, 9, 4], [{ deal: 'ten' }, 4, 10, 0]] as const) {
      const { state } = start<State, Move>(game, options as Options, { seats, seed });
      assert.ok(state.hands.every((hand) => hand.length === each));
      assert.equal(state.table.length, open);
      const all = [...state.hands.flat(), ...state.table, ...state.stock];
      assert.equal(new Set(all).size, 40);
      assert.ok(all.every((card) => value(card) >= 1 && value(card) <= 10));
      assert.ok(state.table.filter((card) => value(card) === 10).length < 3, 'three kings are dealt again');
    }
  }
});

test('a card takes one of the same value, or a set that adds up to it', () => {
  const at = set({}, [[c(7), c(9), c(2)], [h(1)]], [d(4), h(3), s(6), h(5)]);
  assert.deepEqual(ways(at, c(7)), ['3+4']);
  assert.deepEqual(ways(at, c(9)), ['3+6', '4+5']);
  assert.deepEqual(ways(at, c(2)), [''], 'nothing to take: it is laid down');
  at.play(move(c(7), d(4), h(3)));
  assert.deepEqual(at.state.table, [s(6), h(5)]);
  assert.deepEqual(new Set(at.state.taken[0]), new Set([c(7), d(4), h(3)]));
  at.play(move(h(1)));
  assert.deepEqual(at.state.table, [s(6), h(5), h(1)], 'a new card comes after the others');
});

test('a single card comes before a sum, unless the option is off', () => {
  const table = [d(7), s(7), h(3), h(4)];
  const strict = set({}, [[c(7), c(1)], [h(1)]], table);
  assert.deepEqual(ways(strict, c(7)), ['7', '7'], 'either seven, not three and four');
  assert.match(strict.refused(move(c(7), h(3), h(4))), /single card/);
  const free = set({ single: false }, [[c(7), c(1)], [h(1)]], table);
  assert.deepEqual(ways(free, c(7)), ['3+4', '7', '7']);
  free.play(move(c(7), h(3), h(4)));
});

test('a card that can take must take, and only what adds up', () => {
  const at = set({}, [[c(7), c(2)], [h(1)]], [d(4), h(3), s(6)]);
  assert.match(at.refused(move(c(7))), /has to/);
  assert.match(at.refused(move(c(7), d(4))), /add up/);
  assert.match(at.refused(move(c(2), d(4))), /lay it down/);
  assert.match(at.refused(move(h(1))), /not in your hand/);
  assert.match(at.refused({ deal: true }), /has been dealt/);
  at.play(move(c(2)));
});

test('taking all is a scopa, but not with the last card of the hand', () => {
  const at = set({ target: 0 }, [[c(7), c(5)], [h(2), h(5)]], [d(4), h(3)]);
  at.play(move(c(7), d(4), h(3)));
  assert.deepEqual(at.state.sweeps, [1, 0]);
  assert.ok(at.state.last!.sweep);
  assert.ok(at.notes.some((note) => note.kind === 'good'));
  at.play(move(h(2)));
  at.play(move(c(5)));
  at.state.table = [c(5)];
  at.play(move(h(5), c(5)));
  assert.deepEqual(at.state.sweeps, [1, 0], 'the last card clears the table for nothing');
  assert.equal(game.say(set({}, [[c(7)], [h(1)]], [d(4), h(3)]).state, 0, move(c(7), d(4), h(3))), '7 takes 3 + 4 of coins, scopa');
});

test('three more cards when the hands are empty; the next player goes on', () => {
  const at = set({}, [[c(2)], [h(1)]], [d(7), s(10)], { stock: [c(3), c(4), c(5), c(6), h(4), h(5)] });
  at.play(move(c(2)));
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [0, 1]);
  at.play(move(h(1)));
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [3, 3]);
  assert.equal(at.state.stock.length, 0);
  assert.ok(at.state.last!.dealt);
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.table.length, 4, 'nothing more is dealt to the table');
});

test('what is left at the end goes to whoever took last', () => {
  const at = set({ target: 0 }, [[c(7)], [h(2)]], [d(7), s(10), h(9)]);
  at.play(move(c(7), d(7)));
  at.play(move(h(2)));
  assert.deepEqual(new Set(at.state.taken[0]), new Set([c(7), d(7), s(10), h(9), h(2)]));
  assert.deepEqual(at.state.last!.rest.length, 3);
  assert.equal(at.state.last!.to, 0);
  assert.deepEqual(at.state.sweeps, [0, 0]);
});

/** A hand that is over with these heaps, and the seats' points for it. */
function counted(options: Options, heaps: Card[][], sweeps?: number[]) {
  const seats = heaps.length;
  const hands = heaps.map((_, seat) => (seat === seats - 1 ? [c(10)] : []));
  // Two cards of nobody's end the hand; a king that lies there is taken by the last seat.
  return set({ target: 0, ...options }, hands, [], { taken: heaps.map((heap) => [...heap]), sweeps: sweeps ?? heaps.map(() => 0), turn: seats - 1, taker: -1 }).play(move(c(10)));
}

test('counting: most cards, most coins, the seven of coins, the primiera, and scopas', () => {
  const { end } = counted({}, [[d(7), d(2), c(6), h(6), s(6)], [d(1), c(7), h(7)]], [0, 2]).state;
  assert.deepEqual(end!.cards, [5, 3]);
  assert.deepEqual(end!.coins, [2, 1]);
  assert.deepEqual(end!.most, { cards: 0, coins: 0, seven: 0, prime: 0 });
  assert.deepEqual(end!.prime, [21 + 18 * 3, 0], 'without spades there is no primiera');
  assert.deepEqual(end!.won, [4, 2]);
});

test('counting: what is shared gives no point', () => {
  const at = counted({}, [[d(7), c(1), h(5), s(4)], [d(1), c(7), h(5), s(4)]]);
  assert.deepEqual(at.state.end!.most, { cards: -1, coins: -1, seven: 0, prime: -1 });
  assert.deepEqual(at.over!.winners, [0]);
  const three = counted({}, [[d(6), c(1)], [d(1), c(7)], [d(7)]]);
  assert.equal(three.state.end!.most.cards, -1, 'two of three share the most');
});

test('the primiera counts the best of each suit: seven, six, ace, five, four, three, two, then courts', () => {
  const { end } = counted({}, [[d(1), c(5), h(4), s(3)], [d(6), c(2), h(10), s(8), s(9)]]).state;
  assert.deepEqual(end!.prime, [16 + 15 + 14 + 13, 18 + 12 + 10 + 10]);
  assert.equal(end!.most.prime, 0);
});

test('ace takes all: the whole table and no scopa, or only an ace that lies there', () => {
  const at = set({ ace: true }, [[c(1), c(2)], [h(1), s(1)], []], [d(4), h(3), s(9)]);
  assert.deepEqual(ways(at, c(1)), ['3+4+9']);
  at.play(move(c(1), d(4), h(3), s(9)));
  assert.deepEqual(at.state.sweeps, [0, 0, 0]);
  assert.deepEqual(at.state.table, []);
  at.play(move(h(1)));
  assert.deepEqual(at.state.table, [h(1)], 'on an empty table it is laid down');
  const lies = set({ ace: true }, [[c(1), c(2)], [h(1)]], [d(1), h(3)]);
  assert.deepEqual(ways(lies, c(1)), ['1']);
  assert.match(lies.refused(move(c(1), d(1), h(3))), /only that ace/);
  assert.match(set({ ace: true }, [[c(1), c(2)], [h(1)]], [d(4)]).refused(move(c(1), h(3))), /whole table/);
  const bare = set({ ace: true }, [[c(1), c(2)], [h(1)]], [d(1)]).play(move(c(1), d(1)));
  assert.deepEqual(bare.state.sweeps, [1, 0], 'ace on ace is an ordinary capture');
  assert.deepEqual(ways(set({}, [[c(1)], [h(1)]], [d(4), h(3)]), c(1)), [''], 'without the option an ace is a one');
});

test('napola: the coins in a row from the ace, three at least', () => {
  const coins = (...list: number[]) => list.map(d);
  const points = (heap: Card[], on = true) => counted({ napola: on }, [heap, [c(7), c(6), h(7), h(6), s(7), s(6), c(5), c(4), s(5), s(4), h(4)]]).state.end!.napola[0];
  assert.equal(points(coins(1, 2)), 0);
  assert.equal(points(coins(1, 2, 3)), 3);
  assert.equal(points(coins(1, 2, 3, 4, 5, 7)), 5);
  assert.equal(points(coins(2, 3, 4, 5)), 0);
  assert.equal(points(coins(1, 2, 3, 4, 5, 6, 7, 8, 9, 10)), 10);
  assert.equal(points(coins(1, 2, 3), false), 0);
});

test('four play as partners with one heap and one score', () => {
  const at = set({ target: 0, deal: 'nine' }, [[c(7)], [h(2)], [h(7)], [h(3)]], [d(7), s(10)]);
  at.play(move(c(7), d(7))).play(move(h(2))).play(move(h(7)));
  assert.equal(at.state.taken.length, 2);
  at.play(move(h(3)));
  assert.deepEqual(at.over!.winners, [0, 2]);
  assert.deepEqual(at.over!.scores, [4, 0, 4, 0], 'the cards, the coins, the seven and the primiera');
});

test('to 11: hand after hand, and a level score goes on', () => {
  const at = set({}, [[SEVEN_OF_COINS], [h(2)]], [s(7), s(10)], { scores: [5, 0] });
  at.play(move(SEVEN_OF_COINS, s(7))).play(move(h(2)));
  assert.deepEqual(at.state.scores, [8, 0]);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 1], 'anyone may deal');
  assert.match(at.refused(move(h(2))), /over/);
  at.play({ deal: true }, 1);
  assert.equal(at.state.no, 1);
  assert.deepEqual(at.turn, [1], 'the other one begins');
  assert.deepEqual(at.state.scores, [8, 0]);

  const end = (scores: number[], no = 0) => set({}, [[SEVEN_OF_COINS], [h(2)]], [s(7), s(10)], { scores, no }).play(move(SEVEN_OF_COINS, s(7))).play(move(h(2)));
  assert.deepEqual(end([8, 9]).over, { winners: [0], reason: 'Played to 11 points', scores: [11, 9] });
  assert.equal(end([8, 11]).over, null, 'level at 11: play on');
  assert.deepEqual(end([8, 12]).over!.winners, [1], 'both are there, and the higher wins');
  assert.deepEqual(end([1, 4], 59).over, { winners: [], reason: 'Stopped after 60 hands', scores: [4, 4] });
});

test('one hand: the most points win, and an even hand is a draw', () => {
  assert.deepEqual(counted({}, [[d(7), c(1), h(5), s(4)], [d(1), c(7), h(5), s(4)]], [0, 1]).over, { winners: [], reason: 'The hand was even', scores: [1, 1] });
  assert.equal(counted({}, [[d(7)], [c(1)]]).over!.reason, 'Most points in the hand');
  assert.deepEqual(counted({}, [[d(7)], [c(1), c(2)], [h(2)]]).over!.winners, [0]);
});

test('the computer player sees a scopa, and the seven of coins', () => {
  const best = (at: Trial<State, Move>, level: 2 | 3) => game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  for (const level of [2, 3] as const) {
    const filled = { stock: [c(5), c(6), h(4), h(5), s(1), s(2)] };
    assert.deepEqual(best(set({}, [[c(7), c(10), c(2)], [h(8), s(9), h(6)]], [d(4), h(3)], filled), level), move(c(7), h(3), d(4)));
    assert.deepEqual(best(set({}, [[c(7), c(10), c(2)], [h(8), s(9), h(6)]], [d(7), h(10), s(3)], filled), level), move(c(7), d(7)));
  }
});
