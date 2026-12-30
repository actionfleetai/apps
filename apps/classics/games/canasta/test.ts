import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, rngOver, seeded, SPADES } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { finish, noPile } from './law.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 40000 });

/** By the number on the card: 1 is an ace, 13 a king. The second pack is `deck` 1. */
const of = (suit: number) => (n: number, deck = 0) => cardOf(suit, n - 1, deck);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKER = 52, OTHER = 53;
/** So many natural cards of a rank. */
const set = (n: number, many: number) => [c(n), d(n), h(n), s(n), c(n, 1), d(n, 1), h(n, 1), s(n, 1)].slice(0, many);

type Table = Trial<State, Move>;
/** A table with these hands, the first to play, and this pile. What is drawn is of no use to anybody. */
function table(hands: number[][], { pile = [s(13)], options = {}, down = [0, 0], scores }: { pile?: number[]; options?: Record<string, number | string | boolean>; down?: number[]; scores?: number[] } = {}): Table {
  const at = start(game, options, { seats: hands.length }) as Table;
  Object.assign(at.state, { hands: hands.map((hand) => [...hand]), pile: [...pile], from: pile.map(() => -1), stock: [c(5, 1), d(7, 1), c(9, 1), d(11, 1), c(6, 1), d(8, 1), c(10, 1), d(12, 1)].reverse() });
  Object.assign(at.state.own, { reds: at.state.own.reds.map(() => []), iced: false, down: at.state.own.need.map((_, side) => down[side] ?? 0) });
  if (scores) at.state.scores = scores;
  return at;
}
/** Puts a meld of a seat's on the table, before the turn. */
function lies(at: Table, seat: number, cards: number[], low: number): void {
  at.state.table.push({ kind: 'set', low: low - 1, cards, seat, by: cards.map(() => seat) });
  at.state.own.down[at.state.sides[seat]!] = 200;
  at.state.first[seat] = 0;
  at.state.turns = at.seats;
}
const REST = [c(13), d(12), h(11), c(8)];
const why = (at: Table, seat = at.turn[0]!) => noPile(at.state, at.state.hands[seat]!, seat);

test('the deal: eleven, thirteen or fifteen cards, and never a red three in a hand', () => {
  for (const [seats, cards] of [[2, 15], [3, 13], [4, 11]] as const) {
    for (let seed = 1; seed < 12; seed++) {
      const { hands, stock, pile, own } = start(game, {}, { seats, seed }).state as State;
      assert.ok(hands.every((hand) => hand.length === cards && !hand.some((card) => [d(3), h(3), d(3, 1), h(3, 1)].includes(card))));
      assert.equal(hands.flat().length + stock.length + pile.length + own.reds.flat().length, 108);
    }
  }
});

test('a wild card or a red three turned up freezes the pile, and is covered', () => {
  let iced = 0;
  for (let seed = 1; seed < 60; seed++) {
    const { pile, own } = start(game, {}, { seats: 4, seed }).state as State;
    assert.equal(own.iced, pile.length > 1);
    if (own.iced) iced++;
  }
  assert.ok(iced > 3);
});

test('the first melds have to count 50, 90 or 120, by the score, and 15 below nothing', () => {
  for (const [score, need] of [[-5, 15], [0, 50], [1495, 50], [1500, 90], [2995, 90], [3000, 120]] as const) {
    const at = start(game, { to: 5000 }, { seats: 4 }) as Table;
    at.state.scores = [score, 0, score, 0];
    at.state.phase = 'count';
    at.state.end = { by: 0, how: 'out' };
    at.play({ go: 'all' });
    assert.deepEqual(at.state.own.need, [need, 50]);
  }
});

test('a first meld that cannot reach enough is refused, and one begun has to be finished', () => {
  const low = table([[...set(5, 3), ...set(6, 3), h(8), h(10), h(12)], REST, REST, REST]).play({ draw: true });
  assert.match(low.refused({ lay: set(5, 3) }), /count 50. This way you reach 35/);
  const at = table([[...set(13, 3), ...set(8, 3), h(5), h(10), h(12)], REST, REST, REST]).play({ draw: true });
  at.play({ lay: set(13, 3) });
  assert.match(at.refused({ throw: h(5) }), /count 50. So far it is 30/);
  at.play({ lay: set(8, 3) }).play({ throw: h(5) });
  assert.deepEqual(at.state.own.down, [60, 0]);
});

test('a meld: two natural cards at least, three wild ones at most, and one of each rank to a side', () => {
  const at = table([[...set(13, 2), h(8), s(8), c(2), d(2), JOKER, OTHER, h(5), c(3)], REST, REST, REST]).play({ draw: true });
  assert.match(at.refused({ lay: [h(8), JOKER, OTHER] }), /two natural/);
  assert.match(at.refused({ lay: [...set(13, 2), c(2), d(2), JOKER, OTHER] }), /three wild cards at most/);
  assert.match(at.refused({ lay: [c(13), h(8), JOKER] }), /one rank/);
  assert.match(at.refused({ lay: [c(13), d(13)] }), /three cards/);
  assert.match(at.refused({ lay: [c(2), d(2), JOKER] }), /Wild cards go on a meld/);
  assert.match(at.refused({ lay: [c(3), JOKER, OTHER] }), /Black threes/);
  at.play({ lay: [...set(13, 2), JOKER, OTHER] }).play({ lay: [c(2)], on: 12 });
  assert.match(at.refused({ lay: [d(2)], on: 12 }), /three wild cards at most/);
  assert.equal(at.state.table.length, 1);
});

test('any suits do, though only one of each kind is listed', () => {
  const at = table([[...set(13, 5), JOKER, h(5), h(6), h(7)], REST, REST, REST], { down: [60] }).play({ draw: true });
  assert.ok(!at.moves().some((move) => move.lay?.join() === [s(13), h(13), d(13)].join()));
  at.play({ lay: [s(13), h(13), d(13)] });
  assert.deepEqual(at.state.table[0]!.cards, [s(13), h(13), d(13)]);
});

test('a partner adds to the melds of the side; the others do not', () => {
  const at = table([REST, [s(9), ...REST], [s(9), ...REST], REST], { down: [60, 60] });
  lies(at, 0, set(9, 3), 9);
  at.play({ draw: true }).play({ throw: c(8) }).play({ draw: true });
  assert.match(at.refused({ lay: [s(9)] }), /two natural/);
  at.play({ throw: c(8) }).play({ draw: true }).play({ lay: [s(9)] });
  assert.deepEqual(at.state.table[0]!.by, [0, 0, 0, 2]);
});

test('the pile before the first meld: a natural pair, and enough with the top card alone', () => {
  const pile = [h(9), h(10), h(13)];
  assert.match(why(table([[c(13), JOKER, ...REST.slice(1)], REST, REST, REST], { pile }))!, /no melds yet, so the pile takes two natural kings/);
  // Three kings are 30. The nine and the ten under them do not help.
  const poor = table([[c(13), d(13), c(9), d(9), h(5), h(6)], REST, REST, REST], { pile });
  assert.match(why(poor)!, /count 50. With the K♥ you reach 30/);
  assert.match(poor.refused({ take: 3 }), /count 50/);
  const at = table([[c(13), d(13), c(2), c(9), d(9), h(5), h(6)], REST, REST, REST], { pile }).play({ take: 3 });
  assert.match(at.refused({ throw: h(5) }), /First lay down the K♥/);
  assert.match(at.refused({ lay: [c(9), d(9), h(9)] }), /First lay down the K♥/);
  at.play({ lay: [h(13), c(13), d(13), c(2)] }).play({ lay: [c(9), d(9), h(9)] }).play({ throw: h(5) });
  assert.equal(at.state.pile.length, 1);
});

test('until the first melds are down, the rest of the pile has to wait', () => {
  const at = table([[c(13), d(13), c(9), d(9), c(8), d(8), h(8), h(5), h(6)], REST, REST, REST], { pile: [h(9), h(13)] }).play({ take: 2 }).play({ lay: [h(13), c(13), d(13)] });
  assert.match(at.refused({ lay: [c(9), d(9), h(9)] }), /came with the pile/);
  at.play({ lay: [c(8), d(8), h(8)] }).play({ lay: [c(9), d(9), h(9)] });
});

test('the pile once there are melds: a pair, one and a wild card, or a meld it fits', () => {
  const hands = (mine: number[]) => [[...mine, h(5), h(6), h(7)], REST, REST, REST];
  const pile = [h(9), h(13)], down = [60];
  assert.equal(why(table(hands([c(13), d(13)]), { pile, down })), null);
  assert.equal(why(table(hands([c(13), c(2)]), { pile, down })), null);
  assert.match(why(table(hands([c(13), c(10)]), { pile, down }))!, /two kings, one and a wild card, or a meld/);
  const at = table(hands([c(10)]), { pile });
  lies(at, 2, set(13, 2).concat(s(13)), 13);
  assert.equal(why(at), null);
  at.play({ take: 2 }).play({ lay: [h(13)] }).play({ throw: h(5) });
  assert.equal(at.state.table[0]!.cards.length, 4);
});

test('a frozen pile takes a natural pair from anyone, also with a meld of that rank', () => {
  const at = table([[c(13), JOKER, h(5), h(6), h(7)], REST, REST, REST], { pile: [c(2), h(9), h(13)] });
  lies(at, 0, [d(13), s(13), c(13, 1)], 13);
  assert.match(why(at)!, /frozen. It takes two natural kings/);
  at.state.hands[0]!.push(d(13, 1));
  assert.equal(why(at), null);
  at.play({ take: 3 });
  assert.match(at.refused({ lay: [h(13)] }), /two natural kings/);
  at.play({ lay: [h(13), c(13), d(13, 1)] });
  assert.equal(at.state.table[0]!.cards.length, 6);
});

test('a red three that froze the pile goes to whoever takes it, without another card', () => {
  const at = table([[c(13), d(13), h(5), h(6), h(7)], REST, REST, REST], { pile: [h(3), h(9), h(13)], down: [60] });
  at.state.own.iced = true;
  at.play({ take: 3 });
  assert.deepEqual([at.state.own.reds[0], at.state.hands[0]!.length], [[h(3)], 7]);
  at.play({ lay: [h(13), c(13), d(13)] }).play({ throw: h(5) });
  assert.equal(at.state.own.iced, false);
});

test('the pile that nobody can take: a black three or a wild card on top', () => {
  const hands = [[s(3), c(3, 1), ...REST], REST, REST, REST];
  assert.match(why(table(hands, { pile: [h(9), c(3)], down: [60] }))!, /black three/);
  assert.match(why(table(hands, { pile: [h(9), JOKER], down: [60] }))!, /wild card is on top/);
});

test('the pile always with a pair, as an option', () => {
  const at = table([[c(10), h(5), h(6)], REST, REST, REST], { pile: [h(9), h(13)], options: { pile: 'pair' } });
  lies(at, 0, set(13, 3), 13);
  assert.match(why(at)!, /always takes two natural kings/);
});

test('with one card left, a pile of one cannot be taken', () => {
  const at = table([[h(5)], REST, REST, REST], { pile: [h(13)] });
  lies(at, 0, [c(13), d(13), s(13)], 13);
  assert.match(why(at)!, /one card left/);
  at.state.pile = [h(9), h(13)];
  assert.equal(why(at), null);
});

test('red threes lie down when they are drawn, and another card comes', () => {
  const at = table([[...REST], REST, REST, REST]);
  at.state.stock.push(h(3));
  at.play({ draw: true });
  assert.deepEqual([at.state.own.reds[0], at.state.hands[0]!.length], [[h(3)], 5]);
});

test('without a canasta nobody goes out: two cards are kept', () => {
  const at = table([[...set(9, 4), h(5)], REST, REST, REST], { down: [60] }).play({ draw: true });
  at.play({ lay: set(9, 3) }).play({ lay: [s(9)] });
  assert.equal(at.state.hands[0]!.length, 2);
  assert.ok(!at.moves().some((move) => move.out));
  at.play({ throw: h(5) });
  assert.equal(at.state.phase, 'draw');
});

test('going out: what counts for each side', () => {
  const at = table([[s(9, 1), h(6)], [c(1), JOKER], [c(13), c(4)], [c(3)]], { options: { to: 0 } });
  lies(at, 0, set(9, 6), 9);
  lies(at, 2, [...set(12, 5), c(2), OTHER], 12);
  lies(at, 1, set(1, 3), 1);
  at.state.own.reds = [[h(3)], [d(3), d(3, 1)]];
  at.state.stock.push(s(6));
  at.play({ draw: true });
  // Two sixes are left with the last nine: only one of them can be thrown.
  assert.ok(!at.moves().some((move) => move.out));
  at.state.hands[0]!.pop();
  at.play({ lay: [s(9, 1)] }).play({ throw: h(6) });
  assert.deepEqual(at.state.own.count, [
    { natural: 1, mixed: 1, melds: 70 + 50 + 20 + 50, reds: 100, out: 100, left: 15, total: 1175 },
    { natural: 0, mixed: 0, melds: 60, reds: 200, out: 0, left: 75, total: 185 },
  ]);
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'All cards played', scores: [1175, 185, 1175, 185] });
});

test('red threes: 800 for four, and against a side without melds', () => {
  const at = table([[s(9, 1)], REST, REST, REST], { options: { to: 0 } });
  lies(at, 0, set(9, 7), 9);
  at.state.own.reds = [[], [d(3), h(3), d(3, 1), h(3, 1)]];
  at.play({ draw: true }).play({ out: true });
  assert.equal(at.state.own.count![1]!.reds, -800);
  assert.equal(at.state.own.count![0]!.reds, 0);
});

test('a whole hand in one turn: 200, but not on a partner’s melds', () => {
  const hand = [...set(9, 7), ...set(13, 3)];
  const whole = table([hand, REST, REST, REST], { options: { to: 0 } }).play({ draw: true }).play({ out: true });
  assert.deepEqual([whole.state.own.count![0]!.out, whole.state.own.count![0]!.natural, whole.state.pile.at(-1)], [200, 1, c(5, 1)]);
  const helped = table([[s(12), ...hand], REST, REST, REST], { options: { to: 0 } });
  lies(helped, 2, set(12, 3), 12);
  assert.equal(helped.play({ draw: true }).play({ out: true }).state.own.count![0]!.out, 100);
});

test('black threes are laid down only as the last meld', () => {
  const at = table([[c(3), s(3), c(3, 1)], REST, REST, REST], { options: { to: 0 } });
  lies(at, 0, set(9, 7), 9);
  at.play({ draw: true });
  assert.match(at.refused({ lay: [c(3), s(3), c(3, 1)] }), /only to go out/);
  at.play({ out: true });
  assert.deepEqual(at.state.table.at(-1)!.cards, [c(3), s(3), c(3, 1)]);
  assert.equal(at.state.own.count![0]!.melds, 70 + 15);
});

test('a hand that can be played out is found, whatever its wild cards have to do', () => {
  const at = table([[], REST, REST, REST]);
  lies(at, 0, set(9, 5), 9);
  const can = (hand: number[]) => finish(at.state, hand, 0);
  assert.equal(can([JOKER, h(5)]), null);
  assert.deepEqual([can([JOKER, c(2), h(5)])!.lays.map(({ cards }) => cards.length), can([JOKER, c(2), h(5)])!.throws], [[2], h(5)]);
  // The pair needs a wild card too, so two are not enough for both.
  assert.equal(can([JOKER, c(2), c(5), d(5)]), null);
  assert.ok(can([JOKER, c(2), d(2), c(5), d(5)]));
  assert.equal(can([JOKER, c(2), c(3), s(3)]), null);
});

test('asking a partner: yes ends the hand at once, no keeps it going', () => {
  const ready = () => {
    const at = table([[h(6)], REST, REST, REST], { options: { to: 0 } });
    lies(at, 0, set(9, 7), 9);
    lies(at, 0, [c(6), d(6), s(6)], 6);
    return at.play({ draw: true }).play({ ask: true });
  };
  const yes = ready();
  assert.deepEqual([yes.turn, yes.view(2).got, yes.view(2).own.asks], [[2], [], 0]);
  yes.refused({ out: true });
  yes.play({ yes: true });
  assert.deepEqual([yes.state.end, yes.over!.winners], [{ by: 0, how: 'out' }, [0, 2]]);
  const no = ready().play({ yes: false });
  assert.deepEqual(no.turn, [0]);
  assert.match(no.refused({ lay: [h(6)] }), /partner said no/);
  assert.ok(!no.moves().some((move) => move.out || move.ask));
  no.play({ throw: h(6) });
  assert.equal(no.state.phase, 'draw');
});

test('asking a partner after the pile was taken, but not once more is laid down', () => {
  const at = table([[c(13), d(13), h(6), c(8), d(8), h(8)], REST, REST, REST], { pile: [h(13)] });
  lies(at, 0, set(9, 7), 9);
  const asks = () => at.moves().some((move) => move.ask);
  at.play({ take: 1 });
  assert.ok(!asks());
  at.play({ lay: [h(13), c(13), d(13)] });
  assert.ok(asks());
  at.play({ lay: [c(8), d(8), h(8)] });
  assert.ok(!asks());
});

test('a no from a partner binds nobody else', () => {
  const at = table([[h(6)], [c(13), d(13)], REST, REST]);
  lies(at, 0, set(9, 7), 9);
  lies(at, 0, [c(6), d(6), s(6)], 6);
  lies(at, 1, set(1, 7), 1);
  Object.assign(at.state, { pile: [], from: [] });
  at.state.stock.push(h(13));
  at.play({ draw: true }).play({ ask: true }).play({ yes: false }).play({ throw: h(13) });
  assert.equal(why(at), null);
  at.play({ take: 1 }).play({ lay: [h(13), c(13), d(13)] });
  assert.deepEqual(at.state.end, { by: 1, how: 'out' });
});

test('a whole hand in one turn needs no count when its last card was drawn, but does with the pile', () => {
  const fours = set(4, 7), hand = [...fours.slice(1), ...set(5, 3)];
  const ready = () => {
    const at = table([hand, REST, REST, REST], { pile: [fours[0]!], options: { to: 0 } });
    at.state.own.need = [120, 50];
    at.state.stock.push(s(4, 1));
    return at;
  };
  assert.match(why(ready())!, /count 120/);
  const at = ready().play({ draw: true });
  assert.match(at.refused({ lay: [...hand.slice(0, 6), s(4, 1)] }), /count 120/);
  assert.equal(at.play({ out: true }).state.own.count![0]!.out, 200);
});

test('nothing rides along with cards laid down', () => {
  const at = table([[...set(13, 4), ...REST.slice(1)], REST, REST, REST], { down: [60] }).play({ draw: true });
  // Kings that are not the ones listed, so that the table passes the move on as it was sent.
  const lay = [d(13), h(13), s(13)];
  for (const more of [{ draw: true }, { stop: true }, { throw: 999 }, { out: true }, { ask: true }, { meld: [1] }, { other: 1 }]) at.refused({ lay, ...more } as Move);
  at.play({ lay });
});

test('two canastas to go out, as an option', () => {
  const at = table([[s(9, 1)], REST, REST, REST], { options: { out: 2, to: 0 } });
  lies(at, 0, set(9, 7), 9);
  at.play({ draw: true });
  assert.ok(!at.moves().some((move) => move.out));
  lies(at, 2, set(12, 7), 12);
  assert.ok(at.moves().some((move) => move.out));
});

test('without a stock: a card that fits has to be taken, and else the hand is over', () => {
  const at = table([[h(13), ...REST], REST, REST, REST], { options: { to: 0 } });
  at.state.stock = [h(5)];
  lies(at, 1, set(13, 3), 13);
  at.play({ draw: true }).play({ throw: h(13) });
  assert.deepEqual(at.moves(), [{ take: 2 }]);
  at.play({ take: 2 }).play({ lay: [h(13)] }).play({ throw: c(8) });
  assert.equal(at.over!.reason, 'No cards left to draw');
});

test('without a stock, a pair may take the pile or end the hand', () => {
  const at = table([[h(13), ...REST], [c(13), d(13), h(5), h(6)], REST, REST], { options: { to: 0 }, down: [0, 60] });
  at.state.stock = [h(7)];
  at.play({ draw: true }).play({ throw: h(13) });
  assert.deepEqual(at.moves(), [{ stop: true }, { take: 2 }]);
  at.play({ stop: true });
  assert.equal(at.state.own.count![1]!.out, 0);
});

test('a red three as the last card of the stock ends the hand', () => {
  const at = table([REST, REST, REST, REST], { options: { to: 0 } });
  at.state.stock = [h(3)];
  at.play({ draw: true });
  assert.deepEqual([at.state.own.count![0]!.reds, at.over!.reason], [-100, 'No cards left to draw']);
});

const FOOT = { foot: true, draw: 2, out: 2, pile: 'pair', to: 0 };
test('hand and foot: the second hand comes when the first is played, at once or with the next turn', () => {
  const at = start(game, FOOT, { seats: 4 }) as Table;
  assert.equal(at.state.hands.flat().length + at.state.stock.length + at.state.pile.length + at.state.own.reds.flat().length, 270);
  const before = at.state.stock.length;
  at.state.hands[0] = [...set(9, 3)];
  at.state.own.down = [60, 0];
  at.state.stock.push(h(5), h(6));
  at.play({ draw: true }).play({ lay: set(9, 3) }).play({ throw: h(5) });
  assert.equal(at.state.hands[0].length, 1);
  assert.deepEqual(at.state.own.foot, [true, true, true, true]);
  at.state.turn = 0;
  at.state.stock.push(...set(9, 5).slice(3));
  at.play({ draw: true }).play({ lay: set(9, 5).slice(3) }).play({ throw: h(6) });
  assert.deepEqual([at.state.own.foot, at.state.hands[0].length, at.turn], [[false, true, true, true], 11, [1]]);
  assert.ok(before - at.state.stock.length >= 11);
  at.state.turn = 1;
  at.state.own.down = [60, 60];
  at.state.stock.push(h(10), d(10));
  at.state.hands[1] = [s(10)];
  at.play({ draw: true }).play({ lay: [s(10), h(10), d(10)] });
  assert.deepEqual([at.turn, at.state.phase, at.state.hands[1].length], [[1], 'play', 11]);
});

test('hand and foot: the stock is spent when only second hands are left, and those count against their side', () => {
  const at = start(game, FOOT, { seats: 4 }) as Table;
  at.state.stock = at.state.stock.slice(0, 45);
  at.play({ draw: true });
  assert.equal(at.state.stock.length, 44);
  const card = at.moves().find((move) => move.throw !== undefined)!;
  at.play(card);
  if (!at.over) at.play({ stop: true });
  assert.ok(at.state.own.feet.every((foot) => foot.length === 11));
  assert.ok(at.state.own.count![0]!.left > 60);
});

test('a target is reached only by one side alone', () => {
  const at = table([[s(9, 1)], REST, REST, REST], { options: { to: 1500 }, scores: [1400, 1480, 1400, 1480] });
  lies(at, 0, set(9, 7), 9);
  at.play({ draw: true }).play({ out: true });
  assert.deepEqual([at.over!.winners, at.over!.reason], [[0, 2], 'Played to 1500 points']);
});

test('Medium and Hard beat Easy', () => {
  for (const [better, worse] of [[2, 1], [3, 1]] as const) {
    let points = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const at = start(game, { to: 0 }, { seats: 4, seed }) as Table;
      const luck = rngOver(seeded(seed, 3, 5, 7));
      while (!at.over) {
        const seat = at.turn[0]!;
        at.play(game.bot(at.view(seat), { seat, level: seat % 2 === seed % 2 ? better : worse, options: at.options as never, moves: at.moves(), rng: luck })!);
      }
      const { scores } = at.over;
      points += scores![seed % 2]! - scores![1 - (seed % 2)]!;
    }
    assert.ok(points > 0, `level ${better} against ${worse}: ${points}`);
  }
});
